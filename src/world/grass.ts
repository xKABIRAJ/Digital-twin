import * as T from 'three'
import type { Site } from './geometry.ts'
import { bounds, field, localFieldGLSL } from './plan.ts'

// A height mask keeps individual blades inside the actual lawn polygons.
// Snap the population grid to world coordinates as the player crosses a cell.
// Nothing grows through paving, flowerbeds, crossings or the raised walkway.
export function grassBlades(s:Site,small:boolean){
  const size=3072
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const c=canvas.getContext('2d')!
  const spanX=bounds.x1-bounds.x0,spanZ=bounds.z1-bounds.z0
  c.setTransform(size/spanX,0,0,size/spanZ,-bounds.x0*size/spanX,-bounds.z0*size/spanZ)
  for(const {pts,y,lawn} of s.turf){
    c.beginPath()
    pts.forEach(([x,z],i)=>i===0?c.moveTo(x,z):c.lineTo(x,z))
    c.fillStyle='rgb('+Math.round(y*1000)+',255,0)'
    if(!lawn)c.fillStyle='#000'
    c.closePath();c.fill()
  }
  const rgba=c.getImageData(0,0,size,size).data
  const height=new Uint8Array(size*size)
  // Canvas antialiasing also covers pixels outside a curved edge. Reject
  // those partial cells so individual tufts cannot grow out of the paving.
  for(let i=0;i<height.length;i++){
    if(rgba[i*4+1]>246&&rgba[i*4+3]>246)height[i]=rgba[i*4]
  }
  const mask=new T.DataTexture(height,size,size,T.RedFormat)
  mask.needsUpdate=true
  const centre=new T.Vector2()
  const geometry=new T.InstancedBufferGeometry()
  // Each individual leaf has a bent middle and a pointed tip.
  geometry.setAttribute('position',new T.Float32BufferAttribute([-.58,0,0,.58,0,0,-.39,.56,0,.39,.56,0,0,1,0],3))
  geometry.setAttribute('normal',new T.Float32BufferAttribute(Array.from({length:5},()=>[0,1,0]).flat(),3))
  geometry.setIndex([0,1,2,2,1,3,2,3,4])
  // Two densities, one draw. The short blades near the observer cover the
  // space between the taller tufts, and fade before reaching the outer grid.
  const count=small?154:244,detail=small?93:212
  geometry.instanceCount=count**2+detail**2
  const mat=new T.MeshLambertMaterial({side:T.DoubleSide,name:'Grass blades'})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.lawnMask={value:mask}
    shader.uniforms.walker={value:centre}
    shader.uniforms.breeze=s.m.uniforms.elapsed
    shader.uniforms.night=s.m.uniforms.night
    shader.uniforms.dusk=s.m.uniforms.dusk
    shader.uniforms.damp=s.m.uniforms.damp
    shader.vertexShader=`
      ${localFieldGLSL}
      uniform sampler2D lawnMask;
      uniform vec2 walker;
      uniform float breeze;
      uniform float night;
      uniform float dusk;
      uniform float damp;
      varying vec3 leafTint;
      varying vec3 leafLight;
      vec3 grassNoise(vec2 p){
        vec3 a=fract(p.xyx*vec3(.1031,.1030,.0973));
        a+=dot(a,a.yxz+33.33);
        return fract((a.xxy+a.yzz)*a.zyx);
      }
    `+shader.vertexShader.replace('#include <begin_vertex>',`
      bool closeBlade=gl_InstanceID>=${count**2};
      int id=closeBlade?gl_InstanceID-${count**2}:gl_InstanceID;
      int width=closeBlade?${detail}:${count};
      float gap=closeBlade?.034:.089;
      vec2 cell=floor(walker/gap)+vec2(float(id%width),float(id/width))-floor(.5*float(width));
      vec3 rng=grassNoise(cell+(closeBlade?vec2(91.,37.):vec2(0.)));
      vec2 p=(cell+rng.xy)*gap;
      vec2 lawnUV=(p-vec2(${bounds.x0}.,${bounds.z0}.))/vec2(${spanX}.,${spanZ}.);
      float elevation=texture2D(lawnMask,lawnUV).r*.255;
      float dist=length(walker-p);
      float strength=1.-smoothstep(.285,.482,dist/(float(width)*gap));
      bool pitch=all(lessThan(abs(fieldCoords(p)),vec2(${field.width/2},${field.length/2})));
      float angle=rng.z*6.283;
      vec2 axis=vec2(cos(angle),sin(angle));
      float t=position.y;
      float gust=.018*sin(dot(p,vec2(1.3,.79))+breeze*2.);
      float blade=closeBlade?.64:1.;
      float cut=pitch?.65:1.;
      vec2 curl=vec2(-axis.y,axis.x)*(.015+.043*rng.y)+gust;
      float pressed=1.-smoothstep(.09,.34,dist);
      curl+=pressed*.047*(p-walker)/max(.075,dist);
      vec2 shape=blade*(axis*position.x*(.007+.011*rng.x)+t*t*curl*cut);
      float h=step(.011,elevation)*strength;
      float above=t*h*(.036+.074*rng.z)*blade*cut*(1.-.79*pressed);
      vec3 transformed=vec3(p.x+h*shape.x,elevation-.006+above,p.y+h*shape.y);
      float patchTone=.51+.24*sin(dot(p,vec2(2.5,.913)))+.23*cos(dot(p,vec2(4.11,-3.76)));
      float warm=.58*rng.y+.42*patchTone;
      vec3 tip=mix(vec3(.088,.274,.059),vec3(.342,.456,.098),warm);
      leafTint=mix(vec3(.031,.083,.014),tip,t)*(.73+.49*rng.x);
      leafTint*=mix(vec3(1.),vec3(.63,.81,.71),damp);
      float lamps=night+.51*dusk;
      leafLight=pitch?leafTint*vec3(.331,.429,.497)*lamps:vec3(0.);
      leafLight+=t*t*vec3(.026,.041,.009)*(.67+.33*rng.z)*(1.-lamps);
    `)
    shader.fragmentShader='varying vec3 leafTint; varying vec3 leafLight;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      diffuseColor.rgb=leafTint;
      totalEmissiveRadiance+=leafLight;
    `).replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      normal*=faceDirection;
    `)
  }
  const mesh=new T.Mesh(geometry,mat)
  mesh.receiveShadow=true
  mesh.frustumCulled=false
  return {mesh,move:(x:number,z:number,level:number)=>{
    centre.set(x,z)
    mesh.visible=level<1.2
  }}
}
