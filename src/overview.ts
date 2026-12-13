import type { PerspectiveCamera } from 'three'
import { areaName, clamp, cos, field, hypot, lerp, sin } from './world/plan.ts'

type Viewpoint=[x:number,y:number,z:number,targetX:number,targetY:number,targetZ:number,fov:number]

// The main stand, tennis courts and hall are hard to see together from
// ground level. Frame the nearest precinct without moving the walker.
function viewpoint(x:number,z:number):Viewpoint{
  const name=areaName(x,z)
  if(name==='体育馆')return [257,55,-175,299,5,-101,49]
  if(name==='运动场'||name==='网球场')
    return [224,55,-273,field.x+1,0,field.z+10,51]
  if(name==='学校正门'||name==='棕榈大道')return [-33,49,104,0,1,39,52]
  if(name==='红鸟广场'||name==='行政楼')return [-38,58,74,0,5,-9,47]
  if(name==='学生生活区')return [x-67,61,z+63,x,7,z-8,51]
  return [x-31,71,z+79,x,4,z-7,54]
}

export class Overview{
  private target:Viewpoint
  private radius:number
  private yaw:number
  private pitch:number
  private aim:number
  private tilt:number
  private zoom=1
  private scale=1
  constructor(x:number,z:number){
    const [a,b,c,u,v,w]=this.target=viewpoint(x,z)
    const d=hypot(a-u,c-w)
    this.radius=hypot(d,b-v)
    this.aim=this.yaw=Math.atan2(u-a,c-w)
    this.tilt=this.pitch=Math.atan2(b-v,d)
  }
  orbit(dx:number,dy:number){
    this.aim-=dx
    this.tilt=clamp(this.tilt+dy,Math.max(.37,Math.asin(45/this.radius)),1.563)
  }
  dolly(amount:number){
    this.zoom=clamp(this.zoom*Math.exp(amount),.41,1.42)
  }
  update(camera:PerspectiveCamera,dt:number,turn:number,tilt:number){
    this.orbit(-turn*dt*1.35,tilt*dt*.91)
    const ease=1-Math.exp(-dt*16)
    this.yaw=lerp(this.yaw,this.aim,ease)
    this.pitch=lerp(this.pitch,this.tilt,ease)
    this.scale=lerp(this.scale,this.zoom,ease)
    const [,,,x,y,z,angle]=this.target
    // Give narrow phones more room in both dimensions and keep the camera
    // high enough to clear the roofs, even when zoomed all the way in.
    const portrait=clamp((1.12-camera.aspect)*1.56,0,1)
    const r=this.radius*(1+.31*portrait),reach=r*cos(this.pitch)
    camera.position.set(x-reach*sin(this.yaw),y+r*sin(this.pitch),z+reach*cos(this.yaw))
    camera.lookAt(x,y,z)
    camera.fov=clamp((angle+18*portrait)*this.scale,19,77)
    // At this height a longer near plane resolves lane markings that are
    // just millimetres above the track. No nearby subject is in the frame.
    camera.near=2
    camera.updateProjectionMatrix()
  }
}
