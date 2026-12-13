import * as T from 'three'
import { clamp, lerp, random } from './plan.ts'

// A seamless map of depressions in the paths. It lives in campus coordinates
// so a puddle crosses a paving joint without being repeated on every slab.
export function drainage(){
  const n=512
  const randomValue=random(7834)
  const layer=new Float32Array(n*n)
  const fade=(t:number)=>t*t*(3-2*t)
  for(let count=8;count<=256;count*=2){
    const values=Float32Array.from({length:count**2},()=>randomValue()-.5)
    const at=(x:number,y:number)=>values[(y%count)*count+(x%count)]
    const gain=.656*(8/count)**.676
    for(let y=0;y<n;y++){
      const v=y*count/n,j=Math.floor(v),fy=fade(v-j)
      for(let x=0;x<n;x++){
        const u=x*count/n,i=Math.floor(u),fx=fade(u-i)
        layer[y*n+x]+=gain*lerp(lerp(at(i,j),at(i+1,j),fx),lerp(at(i,j+1),at(i+1,j+1),fx),fy)
      }
    }
  }
  const pixels=Uint8Array.from(layer,h=>clamp(128+255*h,0,255))
  const map=new T.DataTexture(pixels,n,n,T.RedFormat)
  map.magFilter=T.LinearFilter
  map.minFilter=T.LinearMipMapLinearFilter
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.generateMipmaps=map.needsUpdate=true
  return map
}

export const moisture=/* glsl */`
  uniform sampler2D hollows;
  uniform float wetness;
  uniform vec3 tracks[4];
  // Each step disturbs the film at the actual position of the supporting
  // shoe. The train of concentric capillary waves expands and fades.
  vec2 ripplesAt(vec2 p,float t){
    vec2 tilt=vec2(0.);
    for(int i=0;i<4;i++){
      vec3 stamp=tracks[i];
      float age=t-stamp.z;
      if(age<0.||age>1.27)continue;
      vec2 off=p-stamp.xy;
      float r=length(off);
      float k=r-.864*age;
      float wave=cos(67.*k)*exp(-47.*k*k-2.79*age);
      tilt+=off/(r+.011)*wave;
    }
    return tilt;
  }
  float dripPool(vec2 p,float exposure,float grain,float porous){
    float broad=texture2D(hollows,p*.047+vec2(.392,.762)).r;
    float fine=texture2D(hollows,mat2(.231,.318,-.318,.231)*p).r;
    float basin=.8*broad+.2*fine+.033*grain;
    return smoothstep(.487,.569,basin+.064*porous)*smoothstep(.26,.715,exposure);
  }
`
