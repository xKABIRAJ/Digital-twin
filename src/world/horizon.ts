import { sunProjection } from './daylight.ts'

// Orthographic height maps of the whole site, including the projecting roofs.
// Use the projection from the baker verbatim to keep far and near shadows aligned.
function projection(mode:'sunset'|'night'){
  const {slope,extent}=sunProjection(mode)
  const values=(v:number[])=>v.map(n=>n.toFixed(7)).join(',')
  return 'vec2('+values(slope)+'),vec4('+values(extent)+'),'+(mode==='sunset'?'0.':'.5')
}
export const horizon=/* glsl */`
  uniform sampler2D horizonDepth;
  float skylineVisibility(vec3 p,vec2 slope,vec4 extent,float row){
    vec2 uv=(p.xz-p.y*slope-extent.xy)/extent.zw;
    if(any(lessThan(uv,vec2(.001)))||any(greaterThan(uv,vec2(.999))))return 1.;
    uv.y=uv.y*.5+row;
    // Filter comparisons, not heights. Keep soft contact on distant walls
    // while avoiding dark seams where a near roof cuts across a background.
    vec2 pixel=1./vec2(textureSize(horizonDepth,0));
    vec2 d=vec2(.88,.36)*pixel;
    vec4 top=vec4(textureLod(horizonDepth,uv+d,0.).r,textureLod(horizonDepth,uv-d,0.).r,
      textureLod(horizonDepth,uv+vec2(-d.x*.5,d.y*1.92),0.).r,
      textureLod(horizonDepth,uv+vec2(d.x*.5,-d.y*1.92),0.).r);
    return dot(smoothstep(vec4(-.49),vec4(.21),p.y+.156-52.*top),vec4(.25));
  }
  float directVisibility(vec3 p,float dayVisibility,float dusk,float night){
    float light=dayVisibility*max(0.,1.-night-dusk);
    if(dusk>.001)light+=dusk*skylineVisibility(p,${projection('sunset')});
    if(night>.001)light+=night*skylineVisibility(p,${projection('night')});
    return light;
  }
`
