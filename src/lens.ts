import { clamp, cos, lerp, max, min, sin } from './world/plan.ts'

export const defaultRange=5.08
export const pivot=1.51
export const closestRange=2.12
export const cameraMargin=1.55
export const firstPersonEye=1.595
export const firstPersonPitch=[-1.14,1.18] as const

// First-person optics follow the walker's natural head stabilization or bank
// with the bicycle frame while retaining partial horizon levelling.
export function firstPersonFrame(
  yaw:number,heading:number,bob=0,sway=0,lean=0,riding=false,tuck=0,
){
  if(riding){
    const h=lerp(1.548,1.472,tuck)+bob*.45
    const forward=lerp(.045,.135,tuck)
    const across=h*sin(lean)
    const dx=sin(heading)*forward+cos(heading)*across
    const dz=-cos(heading)*forward+sin(heading)*across
    return {dx,dy:h*cos(lean),dz,fovRatio:1.08+.045*tuck,roll:-lean*.68}
  }
  const lead=.078
  const dx=sin(yaw)*lead+cos(yaw)*sway
  const dz=-cos(yaw)*lead+sin(yaw)*sway
  return {dx,dy:firstPersonEye+bob,dz,fovRatio:1.065,roll:-lean*.28}
}

// Once the body fills the frame, switch to a narrower angle of view rather
// than putting the virtual lens inside the avatar or the scenery.
export function portraitLens(range:number){
  const amount=clamp((closestRange-range)/1.26,0,1)
  return {reach:max(range,closestRange),lift:.503*amount,ratio:1-.723*amount}
}
export const restingFov=(aspect:number)=>aspect<.86?70:60.5

// A student posing for a nearby camera follows it through a comfortable
// arc. Ease back to a candid profile well before it travels behind the head.
export function portraitPose(heading:number,yaw:number,height:number,distance:number){
  const angle=heading-yaw+Math.PI
  const turn=Math.atan2(sin(angle),cos(angle))
  const lift=Math.atan2(height,Math.max(.2,distance))
  const fade=(value:number,inner:number,outer:number)=>{
    const t=clamp((outer-Math.abs(value))/(outer-inner),0,1)
    return t*t*(3-2*t)
  }
  const strength=fade(turn,.71,1.24)*fade(lift,.35,.77)*fade(distance,3.35,6.7)
  return {turn:clamp(turn,-.794,.794),lift:clamp(lift,-.39,.39),strength}
}

// Shift to the right shoulder at walking distance, then return to a centred
// composition on close portraits, overhead views and narrow phone screens.
export function frame(aspect:number,yaw:number,pitch:number,distance:number,shoulder:number,lift=0){
  const close=clamp((distance-closestRange)/(defaultRange-closestRange),0,1)
  const width=clamp((aspect-.58)/.87,0,1)
  const shift=.831*width*close*(1-.78*clamp(pitch,0,1))*shoulder
  const focus=lerp(1.048,2.324,close)+.107*max(0,distance-defaultRange)
  const arm=cos(pitch)*distance
  const dx=-sin(yaw)*arm+cos(yaw)*shift
  const dz=cos(yaw)*arm+sin(yaw)*shift
  const dy=max(.27-pivot,focus+lift-pivot+sin(pitch)*distance)
  return {dx,dy,dz,full:Math.hypot(dx,dy,dz),pan:min(.025,shift*.026)}
}
