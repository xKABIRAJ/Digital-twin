import { clamp } from './plan.ts'

export type SkyMode='day'|'sunset'|'night'

// A common projection for the ground, the volume and the shadow bakes.
// Keep near-square texels when the campus extends past the academic core.
export const lightBounds={x:-128,z:-288,width:576,depth:400}
export const slices={columns:5,rows:7,width:720,depth:500}
export const siteUV=(position:string,pad=0)=>{
  const {x,z,width,depth}=lightBounds
  return `((${position})-vec2(${x-pad}.,${z-pad}.))/vec2(${width+pad*2}.,${depth+pad*2}.)`
}

// Shared by real-time shadows, the sky and the offline occlusion bakes.
export const directions={
  day:[-.84,.58,.54],sunset:[-.104,.143,-1],night:[.2824,.454,-.845],
} as const
export function sunProjection(mode:'sunset'|'night'){
  const [x,y,z]=directions[mode]
  const slope=[x/y,z/y]
  const width=lightBounds.width+Math.abs(slope[0])*36,depth=lightBounds.depth+Math.abs(slope[1])*36
  return {
    slope,
    extent:[lightBounds.x-Math.max(0,slope[0])*36,lightBounds.z-Math.max(0,slope[1])*36,width,depth],
  }
}

export const timeFrom=(value:string|null):SkyMode=>
  value==='night'||value==='sunset'?value:'day'

const ease=(x:number)=>x*x*(3-2*x)
export function lightingWeights(night:number,sunset:number){
  const dark=ease(night),dusk=ease(sunset)
  return {day:1-dark-dusk,dusk,dark,lamps:dark+dusk*.51}
}

// A change can be reversed at any time. Keeping the two weights complementary
// prevents a brief flash when switching directly between dusk and night.
export function advanceLight(now:number,on:boolean,dt:number){
  return clamp(now+(on?1:-1)*dt*1.04,0,1)
}
