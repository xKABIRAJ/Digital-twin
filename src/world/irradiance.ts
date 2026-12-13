import * as T from 'three'
import { horizon } from './horizon.ts'
import { sample } from './textures.ts'
import { slices, siteUV } from './daylight.ts'
import { localFieldGLSL } from './plan.ts'

// The pitch has four cool floodlights. Keep the same light falloff on the
// turf, painted lines, seats and players, independent of the nearest path lamps.
export const stadiumLight=/* glsl */`
  ${localFieldGLSL}
  vec3 floodlights(vec3 point,float lamps){
    if(lamps<.001||point.x<161.||point.z> -107.||point.y>9.)return vec3(0.);
    vec2 localField=fieldCoords(point.xz);
    vec2 field=abs(localField);
    vec2 cone=(field-vec2(19.,32.))*vec2(.039,.03);
    float intensity=.23+.62*exp(-dot(cone,cone));
    float edge=1.-smoothstep(30.,43.,length(vec2(field.x,max(field.y-29.,0.))));
    vec2 tennis=abs(localField+vec2(56.4,2.57))/vec2(11.26,20.36);
    vec2 courts=abs(point.xz-vec2(195.,-159.))/vec2(22.5,40.91);
    float spill=1.-smoothstep(.93,1.23,min(max(tennis.x,tennis.y),max(courts.x,courts.y)));
    float gain=intensity*edge+.534*spill;
    return vec3(.55,.656,.741)*lamps*gain*(1.-smoothstep(4.,9.,point.y));
  }
`

// Each stored layer is a horizontal slice at y = .5, 1.5, ... 31.5 m.
// Interpolation is explicit so WebGL 2 can use an ordinary compressed image.
export const fieldSampling=/* glsl */`
  uniform sampler2D lightField;
  vec3 lightSlice(vec2 st,float h){
    float row=floor(h/${slices.columns}.);
    vec2 coord=(st+vec2(h-${slices.columns}.*row,row))/vec2(${slices.columns}.,${slices.rows}.);
    return textureLod(lightField,coord,0.).rgb;
  }
  vec3 fieldAt(vec3 point){
    float h=clamp(point.y-.5,0.,30.999);
    vec2 st=${siteUV('point.xz')};
    if(any(lessThan(st,vec2(.002)))||any(greaterThan(st,vec2(.998))))return vec3(1.,1.,0.);
    return mix(lightSlice(st,floor(h)),lightSlice(st,floor(h)+1.),fract(h));
  }
`

type Time={night:{value:number},dusk:{value:number}}
export function attachIrradiance(material:T.Material,clock:Time,mode:'walls'|'soffit'|'metal'|'actor'='walls'){
  const prepare=material.onBeforeCompile
  const cacheKey=material.customProgramCacheKey()
  const actor=mode==='actor'
  material.customProgramCacheKey=()=>cacheKey+' lighting '+mode
  material.onBeforeCompile=(shader,renderer)=>{
    prepare.call(material,shader,renderer)
    shader.uniforms.lightField={value:sample('volume_light')}
    shader.uniforms.blueHourAmount=clock.night
    shader.uniforms.duskAmount=clock.dusk
    shader.uniforms.horizonDepth={value:sample('horizon_depth')}
    if(!actor)shader.uniforms.grain={value:sample('brushed_concrete_04_diff')}
    shader.vertexShader='varying vec3 fieldPosition;\n'+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 localField=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        localField=instanceMatrix*localField;
      #endif
      fieldPosition=(modelMatrix*localField).xyz;
    `)
    shader.fragmentShader=fieldSampling+horizon+stadiumLight+`
      varying vec3 fieldPosition;
      uniform sampler2D grain;
      uniform float blueHourAmount;
      uniform float duskAmount;
    `+shader.fragmentShader.replace('#include <aomap_fragment>',`
      #include <aomap_fragment>
      vec3 fieldNormal=inverseTransformDirection(normal,viewMatrix);
      vec3 irradianceSample=fieldAt(fieldPosition+${actor?'.065':'.74'}*fieldNormal);
      float openAir=irradianceSample.r;
      float overhang=1.-openAir;
      float rangeFade=smoothstep(28.,49.,distance(cameraPosition,fieldPosition));
      float lit=rangeFade>0.?directVisibility(fieldPosition+.37*fieldNormal,irradianceSample.g,duskAmount,blueHourAmount):1.;
      float sunlight=mix(1.,.17+.83*lit,rangeFade);
      float lamps=blueHourAmount+.51*duskAmount;
      float shade=mix(.33,1.,sqrt(openAir));
      reflectedLight.indirectDiffuse*=shade;
      reflectedLight.directDiffuse*=sunlight;
      reflectedLight.directSpecular*=sunlight;
      vec3 bounce=mix(vec3(.047,.038,.026)*overhang,vec3(.38,.209,.078)*irradianceSample.b,lamps);
      bounce+=floodlights(fieldPosition,lamps)*(.346+.267*fieldNormal.y);
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*bounce;
    `)
    if(actor)return
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      // Project an uninterrupted grain over strips and corners rather than
      // stretching the same UV square over an entire floor slab.
      vec3 nField=abs(fieldNormal);
      vec2 plane=nField.y>.7?fieldPosition.xz:vec2(nField.x>nField.z?fieldPosition.z:fieldPosition.x,fieldPosition.y);
      float mineral=texture2D(grain,plane*.39).r;
      float grainScale=clamp((mineral-.156)*.49,-.047,.078);
      outgoingLight*=(1.+grainScale);
      ${mode==='walls'?'':`
        vec2 section=plane*${mode==='soffit'?'vec2(.75,.9)':'vec2(.77,.52)'};
        vec2 stride=abs(fract(section+.5)-.5);
        vec2 jointWidth=fwidth(section)+.0001;
        vec2 groove=(1.-smoothstep(vec2(0.),jointWidth+.006,stride))*.008/(jointWidth+.008);
        float dark=max(groove.x,groove.y);
        outgoingLight*=1.-.56*dark;
        vec3 view=normalize(vViewPosition);
        float rim=pow(1.-clamp(dot(view,normal),0.,1.),3.7);
        vec3 reflectDir=inverseTransformDirection(reflect(-view,normal),viewMatrix);
        vec3 sky=vec3(.08,.148,.196)*smoothstep(-.28,.61,reflectDir.y)*(.33+.67*openAir);
        outgoingLight+=sky*(.18+rim)*(1.-lamps*.91);
      `}
      ${mode==='soffit'?`
        float slat=abs(fract(plane.x*6.2+plane.y*.52)-.5);
        float rib=(1.-smoothstep(.004,.059,slat))*(1.-smoothstep(.029,.148,fwidth(plane.x)));
        outgoingLight*=1.-.26*rib;
        outgoingLight+=vec3(.59,.235,.051)*irradianceSample.b*lamps;
      `:''}
      #include <opaque_fragment>
    `)
  }
}
