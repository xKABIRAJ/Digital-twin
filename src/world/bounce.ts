import * as T from 'three'
import { drainage, moisture } from './damp.ts'
import { horizon } from './horizon.ts'
import { siteUV } from './daylight.ts'
import { stadiumLight } from './irradiance.ts'
import { sample } from './textures.ts'
import type { Surfaces } from './materials.ts'

// The mirrored camera is shared with the water. Polished pavers use rougher
// mip levels and a Fresnel response. A road never reads back a sharp mirror.
export function pathLighting(s:Surfaces,texture:T.Texture,matrix:T.Matrix4){
  texture.generateMipmaps=true
  texture.minFilter=T.LinearMipMapLinearFilter
  const groundLight=sample('ground_light')
  groundLight.wrapT=groundLight.wrapS=T.ClampToEdgeWrapping
  const nearMirror:{value:T.Texture|null}={value:null}
  const uniforms={
    groundLight:{value:groundLight},
    wetness:s.uniforms.damp,
    tracks:s.uniforms.footfalls,
    hollows:{value:drainage()},
    nightMix:s.uniforms.night,
    duskMix:s.uniforms.dusk,
    horizonDepth:{value:sample('horizon_depth')},
    skyVeil:s.uniforms.clouds,
    elapsed:s.uniforms.elapsed,
    nearMirror,
    reflectedMatrix:{value:matrix},
  }
  for(const mat of [s.paving,s.granite,s.lawn,s.road]){
    const hard=mat!==s.lawn
    const polish=mat===s.granite?.86:mat===s.paving?.54:mat===s.road?.165:0
    const prepare=mat.onBeforeCompile
    const base=mat.customProgramCacheKey()
    mat.customProgramCacheKey=()=>base+String(polish)
    mat.onBeforeCompile=(shader,renderer)=>{
      prepare.call(mat,shader,renderer)
      Object.assign(shader.uniforms,uniforms)
      shader.vertexShader='varying vec3 surface;\n'+shader.vertexShader.replace('#include <project_vertex>',`
        #include <project_vertex>
        surface=(modelMatrix*vec4(transformed,1.)).xyz;
      `)
      shader.fragmentShader=horizon+moisture+stadiumLight+`
        varying vec3 surface;
        uniform float elapsed;
        uniform float nightMix;
        uniform float duskMix;
        uniform sampler2D groundLight;
        uniform sampler2D skyVeil;
        uniform sampler2D nearMirror;
        uniform mat4 reflectedMatrix;
      `+shader.fragmentShader.replace('#include <aomap_fragment>',`
        #include <aomap_fragment>
        vec2 siteUv=${siteUV('surface.xz')};
        vec3 lighting=texture2D(groundLight,siteUv).rgb;
        float elevated=smoothstep(.45,3.,surface.y);
        lighting=mix(lighting,vec3(.89,1.,.11),elevated);
        float d=distance(cameraPosition,surface);
        float openSky=lighting.r;
        float indirect=.28+.72*openSky*openSky;
        vec2 cloudUv=vec2(.23,.398)+surface.xz*vec2(.00081,.00139)+elapsed*vec2(.00049,.00007);
        float lamps=nightMix+.51*duskMix;
        float cloudShade=1.-.18*texture2D(skyVeil,cloudUv).r*(1.-lamps);
        float keyVisibility=d>30.?directVisibility(surface,lighting.g,duskMix,nightMix):1.;
        float distant=mix(1.,.09+.91*keyVisibility,smoothstep(30.,50.,d));
        float shade=distant*cloudShade;
        reflectedLight.directDiffuse*=shade;
        reflectedLight.directSpecular*=shade;
        reflectedLight.indirectDiffuse*=indirect;
        // Warm radiosity from nearby façades during the day and a pool of
        // indirect light from the windows and linear fixtures at night.
        vec3 bounced=mix(vec3(.082,.053,.027),vec3(.274,.149,.061),lamps);
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*bounced*lighting.b;
        reflectedLight.indirectDiffuse+=diffuseColor.rgb*floodlights(surface,lamps)*${mat===s.road?'.71':'.91'};
      `)
      if(!hard)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight*=mix(vec3(1.),vec3(.663,.774,.735),wetness*openSky);
        #include <opaque_fragment>
      `)
      if(hard)shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        if(cameraPosition.y>.151&&surface.y<.36){
          vec3 v=normalize(cameraPosition-surface);
          vec3 worldNormal=inverseTransformDirection(normal,viewMatrix);
          vec4 clip=reflectedMatrix*vec4(surface.x,-surface.z,0.,1.);
          vec2 st=clip.xy/max(.01,clip.w);
          vec2 border=smoothstep(vec2(.01),vec2(.116),.5-abs(st-.5));
          float fresnel=pow(1.-clamp(dot(v,worldNormal),0.,1.),3.);
          float film=.45+.55*smoothstep(.25,.72,1.-roughnessFactor+patchwork*.11);
          float polish=${polish.toFixed(4)}*film;
          vec2 distortion=worldNormal.xz*(.039+.041*roughnessFactor);
          float lod=2.4+2.6*roughnessFactor-1.46*polish;
          float wet=wetness*smoothstep(.09,.67,openSky);
          float puddle=0.;
          if(wetness>.001){
            puddle=wetness*dripPool(surface.xz,openSky,patchwork,${mat===s.road?'1.':'0.'});
            float layer=.24*wet+.76*puddle;
            outgoingLight*=mix(vec3(1.),vec3(.536,.579,.614),wet);
            distortion*=1.-.906*layer;
            distortion+=puddle*(.006+.021*clamp(6./d,.0,1.))*ripplesAt(surface.xz,elapsed);
            lod=mix(lod,.37,layer);
          }
          vec3 local=textureLod(nearMirror,st+distortion,lod).rgb;
          vec3 spread=textureLod(nearMirror,st+distortion*1.6,lod+.82).rgb;
          vec3 refl=min(vec3(2.1),mix(local,spread,.42));
          float strength=polish*(.067+.62*fresnel)*border.x*border.y*(.82+.7*lamps);
          float coat=(.049*wet+.132*puddle+(.14*wet+.625*puddle)*fresnel)*border.x*border.y;
          strength=mix(strength,min(.88,coat+strength*.84),wetness);
          outgoingLight=mix(outgoingLight,refl,strength);
        }
        #include <opaque_fragment>
      `)
    }
  }
  // Timber sheds water through the joints. A shallower, rougher reflection
  // follows the board grain, confined to the upward-facing walkway planks.
  const {timber}=s
  const prepare=timber.onBeforeCompile
  const cacheKey=timber.customProgramCacheKey()
  timber.customProgramCacheKey=()=>cacheKey+' teak'
  timber.onBeforeCompile=(shader,renderer)=>{
    prepare.call(timber,shader,renderer)
    Object.assign(shader.uniforms,uniforms)
    shader.fragmentShader=`
      uniform sampler2D nearMirror;
      uniform mat4 reflectedMatrix;
      uniform float wetness;
    `+shader.fragmentShader.replace('#include <opaque_fragment>',`
      if(wetness>.001&&cameraPosition.y>.151){
        float coat=wetness*smoothstep(.51,.9,fieldNormal.y)*smoothstep(.15,.72,openAir);
        outgoingLight*=1.-.32*coat;
        if(coat>.01&&fieldPosition.y<.161){
          vec4 clip=reflectedMatrix*vec4(fieldPosition.x,-fieldPosition.z,0.,1.);
          vec2 st=clip.xy/max(.01,clip.w);
          vec2 border=smoothstep(vec2(.01),vec2(.12),.5-abs(st-.5));
          vec3 v=normalize(cameraPosition-fieldPosition);
          float fresnel=pow(1.-clamp(dot(v,fieldNormal),0.,1.),3.);
          vec3 reflection=textureLod(nearMirror,st+.049*fieldNormal.xz,2.1).rgb;
          outgoingLight=mix(outgoingLight,min(reflection,vec3(2.1)),coat*border.x*border.y*(.105+.441*fresnel));
        }
      }
      #include <opaque_fragment>
    `)
  }
  return (renderingMirror:boolean)=>{nearMirror.value=renderingMirror?null:texture}
}
