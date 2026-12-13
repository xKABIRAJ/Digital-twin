import * as T from 'three'
import { cameraMargin, closestRange, defaultRange, firstPersonFrame, firstPersonPitch, frame, pivot, portraitLens, portraitPose, restingFov } from './lens.ts'
import { BicyclePhysics } from './cycling.ts'
import type { Balance } from './character/gait.ts'
import { GroundSupport } from './character/support.ts'
import type { Contacts } from './character/contacts.ts'
import { Acknowledgement, type Greeting } from './character/greeting.ts'
import { createStudent } from './student.ts'
import { Overview } from './overview.ts'
import { type Collision } from './world/collision.ts'
import { createActiveBicycle, type ActiveBicycle, type CycleFleet, type ParkedCycle } from './world/cycles.ts'
import type { SeatSpot } from './world/geometry.ts'
import { type Place, PI, TAU, sin, cos, abs, clamp, lerp, hypot, max, min, mixAngle } from './world/plan.ts'
import { deck, levelAt, aboveDeck, stairAt } from './world/elevation.ts'
import { painted, type Surfaces } from './world/materials.ts'

export type Movement = { right:number,forward:number,turn:number,tilt:number,run:boolean,brake?:boolean }
const slow=2.75, fast=6.45
const angleDiff=(a:number,b:number)=>Math.atan2(sin(b-a),cos(b-a))
const footShade=() => new T.Mesh(
  new T.PlaneGeometry(1.25,.92),
  new T.MeshBasicMaterial({
    map:painted(128,128,c=>{
      const g=c.createRadialGradient(64,64,0,64,64,64)
      g.addColorStop(0,'#141322d1')
      g.addColorStop(.36,'#211a2b7a')
      g.addColorStop(1,'#18152500')
      c.fillStyle=g;c.fillRect(0,0,128,128)
    }),
    depthWrite:false,transparent:true,opacity:.56,
  })
)

export class Player {
  x=0
  z=0
  heading=0
  yaw=0
  pitch=0
  distance=defaultRange
  speed=0
  private vx=0
  private vz=0
  level=0
  private y=0
  private cameraY=0
  private aim=0
  private tilt=0
  private zoom=defaultRange
  private boom=defaultRange
  readonly avatar=createStudent()
  private contact=footShade()
  firstPerson=false
  private savedFpvPitch?:number
  private fpvPhase=0
  riding=false
  seated?:SeatSpot
  private preSitX=0
  private preSitZ=0
  readonly bikePhysics=new BicyclePhysics()
  cycleClick=false
  private mountedCycleId:number|null=null
  private activeBike?:ActiveBicycle
  private cycleTuck=0
  private cycleSprintInput=false
  private lookHold=0
  get subjectDistance(){
    if((this.firstPerson&&!this._photo)||!this.avatar.root.visible)return Math.max(12,this.distance*6)
    // The depth buffer uses optical-axis distance. Focus on the front
    // surface of the face or backpack, slightly ahead of the body's origin.
    const p=this.camera.position
    const h=p.y-this.y-(this.seated?this.seated.y+.68:this.riding?1.49:1.57)
    const along=(p.z-this.z)*cos(this.yaw)-(p.x-this.x)*sin(this.yaw)
    return Math.max(.25,along*cos(this.pitch)+h*sin(this.pitch)-.116)
  }
  showAvatar=true
  private _photo=false
  private overview?:Overview
  private groundNear:number
  get aerial(){return this.overview!==undefined}
  private pitchBounds():readonly [number,number]{
    return this.firstPerson&&!this._photo?firstPersonPitch:[-.34,1.16]
  }
  setFirstPerson(on:boolean){
    this.firstPerson=on
    this.savedFpvPitch=undefined
    const [lo,hi]=this.pitchBounds()
    this.tilt=clamp(this.tilt,lo,hi)
    this.pitch=clamp(this.pitch,lo,hi)
    if(!on)this.avatar.setFirstPersonMask(false)
  }
  setOverview(on:boolean){
    if(on&&this.photo){
      this.overview=new Overview(this.x,this.z)
    }else if(this.overview){
      this.overview=undefined
      this.camera.near=this.groundNear
      this.camera.updateProjectionMatrix()
    }
  }
  set photo(enabled:boolean){
    const was=this._photo
    this._photo=enabled
    if(enabled&&!was){
      this.avatar.setFirstPersonMask(false)
      if(this.firstPerson){
        this.savedFpvPitch=this.pitch
        this.tilt=this.pitch=clamp(this.pitch,-.28,.72)
      }
    }else if(!enabled){
      this.setOverview(false)
      this.zoom=max(this.zoom,closestRange)
      if(this.firstPerson&&this.savedFpvPitch!==undefined){
        this.tilt=this.pitch=clamp(this.savedFpvPitch,...firstPersonPitch)
        this.savedFpvPitch=undefined
      }
    }
  }
  get photo(){return this._photo}
  private shoulder=1
  private posing=0
  private reply=new Acknowledgement()
  footfall=0
  strikePosition(out:T.Vector3){
    const ankle=this.avatar.limbs[this.footfall===-1?0:1].ankle
    return ankle.localToWorld(out.set(0,-.096,-.047))
  }
  private balance:Balance={bank:0,drive:0}
  private support:GroundSupport
  private twoSteps=0
  private sprint=0
  constructor(
    scene:T.Scene,
    public camera:T.PerspectiveCamera,
    private collision:Collision,
    start:Place,
    contacts:Contacts,
    private cycles?:CycleFleet,
    surfaces?:Surfaces,
    private seats?:SeatSpot[],
  ){
    this.groundNear=camera.near
    this.support=new GroundSupport(collision)
    this.contact.rotation.x=-Math.PI/2
    contacts.add(this.avatar)
    scene.add(this.avatar.root,this.contact)
    if(surfaces){
      this.activeBike=createActiveBicycle(surfaces)
      this.activeBike.root.visible=false
      scene.add(this.activeBike.root)
    }
    this.visit(start)
  }
  nearbyCycle(maxDist=2.45):ParkedCycle|undefined{
    if(this.riding||!this.cycles||this.level>.2||stairAt(this.x,this.z,this.level))return undefined
    return this.cycles.nearest(this.x,this.z,maxDist)
  }
  nearbySeat(maxDist=2.15):SeatSpot|undefined{
    if(this.riding||this.seated||!this.seats||this.level>.25||stairAt(this.x,this.z,this.level))return undefined
    let best:SeatSpot|undefined,bestD=maxDist
    for(const seat of this.seats){
      const d=hypot(seat.x-this.x,seat.z-this.z)
      if(d<bestD){bestD=d;best=seat}
    }
    return best
  }
  toggleSit():'sat'|'stood'|'none'{
    if(this.seated){
      const seat=this.seated
      this.seated=undefined
      const candidates:[number,number][]=[
        [seat.standX,seat.standZ],
        [seat.x+sin(seat.heading)*.82,seat.z-cos(seat.heading)*.82],
        [this.preSitX,this.preSitZ],
      ]
      for(const [sx,sz] of candidates){
        if(!this.collision.blocked(sx,sz,1.25)&&!stairAt(sx,sz,this.level)){
          this.x=sx;this.z=sz
          break
        }
      }
      this.y=this.level||this.collision.floorHeight(this.x,this.z)
      this.support.reset(this.y)
      this.avatar.resetMotion()
      this.stop()
      this.sync(0,0)
      return 'stood'
    }
    const seat=this.nearbySeat()
    if(!seat)return 'none'
    this.preSitX=this.x
    this.preSitZ=this.z
    this.seated=seat
    this.x=seat.x
    this.z=seat.z
    this.y=this.level||this.collision.floorHeight(seat.standX,seat.standZ)
    this.support.reset(this.y)
    this.heading=seat.heading
    this.aim=this.yaw+angleDiff(this.yaw,seat.heading)
    if(this.firstPerson&&!this._photo)this.yaw=this.aim
    this.stop()
    this.sync(0,0)
    return 'sat'
  }
  private dismount(stepAside=true){
    if(!this.riding)return
    const parkX=this.x,parkY=this.y,parkZ=this.z,parkYaw=this.heading
    if(this.mountedCycleId!==null&&this.cycles){
      this.cycles.park(this.mountedCycleId,parkX,parkY,parkZ,parkYaw)
    }
    this.mountedCycleId=null
    this.riding=false
    this.cycleClick=false
    this.cycleTuck=0
    this.cycleSprintInput=false
    this.bikePhysics.reset()
    if(this.activeBike)this.activeBike.root.visible=false
    if(stepAside){
      const offsets:[number,number][]=[
        [-cos(parkYaw)*.55,-sin(parkYaw)*.55],
        [cos(parkYaw)*.55,sin(parkYaw)*.55],
        [-sin(parkYaw)*.62,cos(parkYaw)*.62],
      ]
      for(const [ox,oz] of offsets){
        const nx=parkX+ox,nz=parkZ+oz
        if(!this.collision.blocked(nx,nz,1.25)&&Math.abs(levelAt(nx,nz,this.level)-this.level)<.1&&!stairAt(nx,nz,this.level)){
          this.x=nx;this.z=nz
          break
        }
      }
      this.y=this.level||this.collision.floorHeight(this.x,this.z)
      this.support.reset(this.y)
    }
    this.avatar.root.rotation.order='XYZ'
    this.avatar.root.rotation.set(0,-this.heading,0)
    this.avatar.setFirstPersonMask(false)
    this.avatar.resetMotion()
    this.stop()
  }
  toggleRide():'mounted'|'dismounted'|'none'{
    if(this.seated)this.toggleSit()
    if(this.riding){
      this.dismount(true)
      this.sync(0,0)
      return 'dismounted'
    }
    const candidate=this.nearbyCycle()
    if(!candidate||!this.cycles||!this.activeBike)return 'none'
    const bike=this.cycles.checkout(candidate.id)
    if(!bike)return 'none'
    this.mountedCycleId=bike.id
    this.riding=true
    this.cycleClick=false
    this.cycleTuck=0
    this.cycleSprintInput=false
    this.activeBike.setColor(bike.color)
    this.activeBike.root.visible=true
    // Keep the player's clear standing position outside any rack collision box,
    // and choose an unobstructed initial heading closest to current gaze.
    let bestHeading=this.yaw
    if(this.collision.blocked(this.x+sin(bestHeading)*.85,this.z-cos(bestHeading)*.85,1.25)){
      const away=Math.atan2(this.x-bike.x,-(this.z-bike.z))
      const options=[bike.yaw,bike.yaw+PI,away,this.yaw+PI]
      let bestScore=Infinity
      for(const h of options){
        const blocked=this.collision.blocked(this.x+sin(h)*.9,this.z-cos(h)*.9,1.25)
        const score=abs(angleDiff(this.yaw,h))+(blocked?8:0)
        if(score<bestScore){bestScore=score;bestHeading=h}
      }
    }
    this.heading=bestHeading
    this.aim=this.yaw+angleDiff(this.yaw,bestHeading)
    if(this.firstPerson&&!this._photo)this.yaw=this.aim
    this.bikePhysics.reset()
    this.stop()
    this.sync(0,0)
    return 'mounted'
  }
  visit(spot:Place){
    if(this.riding)this.dismount(false)
    this.seated=undefined
    ;[this.x,this.z]=spot.spawn
    this.level=spot.upper?deck.y:0
    this.cameraY=this.y=this.level||this.collision.floorHeight(this.x,this.z)
    this.support.reset(this.y)
    this.balance.support=undefined
    this.heading=this.yaw=this.aim=spot.yaw
    const [lo,hi]=this.pitchBounds()
    this.tilt=this.pitch=clamp(spot.pitch??.054,lo,hi)
    this.distance=this.zoom=defaultRange
    this.boom=defaultRange+1
    this.twoSteps=this.sprint=0
    this.posing=0
    this.lookHold=0
    this.reply.reset()
    this.avatar.resetMotion()
    this.stop()
    this.sync(0,0)
    if(this.aerial)this.setOverview(true)
  }
  stop(){
    this.vx=this.vz=this.speed=this.footfall=0
    this.cycleClick=false
    this.balance.drive=this.balance.bank=0
  }
  center(){
    if(this.aerial){this.setOverview(true);return}
    this.aim=this.yaw+angleDiff(this.yaw,this.heading)
    this.tilt=.02
    this.zoom=defaultRange
    this.lookHold=0
  }
  facePath(yaw:number){
    this.aim=mixAngle(this.yaw,yaw,1)
    this.tilt=.24
    this.zoom=defaultRange
  }
  orbit(dx:number,dy:number){
    if(this.overview){this.overview.orbit(dx,dy);return}
    this.lookHold=1.15
    const [lo,hi]=this.pitchBounds()
    this.aim-=dx
    this.tilt=clamp(this.tilt+dy,lo,hi)
  }
  // Relative mouse motion should reach the next frame without the slow easing
  // used by navigation, keyboard orbit and return-to-centre.
  mouseLook(dx:number,dy:number){
    this.lookHold=1.15
    const [lo,hi]=this.pitchBounds()
    this.aim=this.yaw=this.yaw+dx
    this.tilt=this.pitch=clamp(this.pitch+dy,lo,hi)
  }
  dolly(delta:number){
    if(this.overview){this.overview.dolly(delta);return}
    this.zoom=clamp(this.zoom*Math.exp(delta),this.photo?.86:closestRange,10.9)
  }
  update(dt:number,input:Movement,night:number,dusk=0,peer?:Greeting,wet=0){
    if(this.overview){
      this.overview.update(this.camera,dt,input.turn,input.tilt)
      this.contact.visible=this.avatar.root.visible=false
      if(this.activeBike)this.activeBike.root.visible=false
      return
    }
    this.lookHold=max(0,this.lookHold-dt)
    if(input.turn||input.tilt)this.lookHold=.85
    const [lo,hi]=this.pitchBounds()
    this.aim+=input.turn*dt*1.92
    this.tilt=clamp(this.tilt+input.tilt*dt*1.2,lo,hi)

    if(this.seated){
      if(!this.photo&&hypot(input.right,input.forward)>.15){
        this.toggleSit()
      }else{
        const turn=(this.aim-this.yaw)*(1-Math.exp(-21*dt))
        this.yaw+=clamp(turn,-18*dt,18*dt)
        this.pitch=lerp(this.pitch,this.tilt,1-Math.exp(-21*dt))
        this.distance=lerp(this.distance,this.zoom,1-Math.exp(-15*dt))
        this.vx=this.vz=this.speed=this.footfall=0
        this.cameraY=lerp(this.cameraY,this.y,1-Math.exp(-19*dt))
        this.reply.update(dt,this.x,this.z,this.heading,0,this.photo?undefined:peer)
        this.sync(dt,night,dusk)
        return
      }
    }

    if(this.riding){
      const px=this.x,pz=this.z
      const throttle=clamp(input.forward,-1,1)
      let steerInput=clamp(input.right,-1,1)
      const manualSteer=abs(input.right)>=.08
      if(!manualSteer&&throttle>0){
        steerInput=clamp(angleDiff(this.heading,this.yaw)*1.1,-.85,.85)
      }
      const hx=sin(this.heading)*.55,hz=-cos(this.heading)*.55
      const hAhead=this.level||this.collision.floorHeight(this.x+hx,this.z+hz)
      const hBehind=this.level||this.collision.floorHeight(this.x-hx,this.z-hz)
      const slope=clamp((hAhead-hBehind)/1.1,-.35,.35)
      const footing=this.level===0?this.collision.footing(this.x,this.z):'stone'
      this.cycleSprintInput=input.run&&throttle>0
      const step=dt>0&&!this.photo
        ?this.bikePhysics.step(dt,{throttle,steer:steerInput,sprint:this.cycleSprintInput,brake:!!input.brake},{footing,slope,wet})
        :{distance:0,yawDelta:0,click:false}
      this.cycleClick=step.click
      this.heading+=step.yawDelta

      if(this.firstPerson&&!this.photo&&manualSteer){
        this.aim+=step.yawDelta
        this.yaw+=step.yawDelta
      }else if(!this.firstPerson&&!this.photo&&this.lookHold<=0&&abs(this.bikePhysics.speed)>.6&&(manualSteer||throttle>0)){
        const targetAim=this.yaw+angleDiff(this.yaw,this.heading)
        this.aim=lerp(this.aim,targetAim,1-Math.exp(-(manualSteer?3.2:1.5)*dt))
      }

      const turn=(this.aim-this.yaw)*(1-Math.exp(-21*dt))
      const limit=(this.firstPerson&&!this.photo?18:this.speed>4?6.2:14)*dt
      this.yaw+=clamp(turn,-limit,limit)
      this.pitch=lerp(this.pitch,this.tilt,1-Math.exp(-21*dt))
      this.distance=lerp(this.distance,this.zoom,1-Math.exp(-15*dt))

      const dist=step.distance
      if(abs(dist)>0){
        const steps=max(1,Math.ceil(abs(dist)/.13))
        const dx=sin(this.heading)*dist/steps
        const dz=-cos(this.heading)*dist/steps
        for(let j=0;j<steps;j++){
          const ox=this.x,oz=this.z
          this.collision.move(this,dx,dz,this.level)
          const level=levelAt(this.x,this.z,this.level)
          const onStair=stairAt(this.x,this.z,this.level)
          if(abs(this.level-level)>.26||(onStair&&onStair.along>-.15)){
            this.x=ox;this.z=oz
            this.bikePhysics.speed*=.12
            break
          }
          this.level=level
        }
      }
      const moved=hypot(this.x-px,this.z-pz)
      const expected=abs(dist)
      if(dt>0&&expected>1e-4&&moved<expected*.84){
        this.bikePhysics.speed*=clamp(moved/expected,0,1)
      }
      this.vx=dt>0?(this.x-px)/dt:0
      this.vz=dt>0?(this.z-pz)/dt:0
      this.speed=hypot(this.vx,this.vz)
      this.balance.bank=this.bikePhysics.lean
      this.balance.drive=this.bikePhysics.pitch
      this.y=this.level||this.collision.floorHeight(this.x,this.z)
      if(this.level){
        this.support.reset(this.y)
        this.balance.support=undefined
      }else{
        this.support.update(dt,this.x,this.z,this.y,this.heading,this.vx,this.vz)
        this.balance.support=undefined
      }
      const smoothY=this.support.height
      this.cameraY=lerp(this.cameraY,smoothY,1-Math.exp(-19*dt))
      this.reply.update(dt,this.x,this.z,this.heading,this.speed,this.photo?undefined:peer)
      this.sync(dt,night,dusk)
      return
    }

    this.cycleClick=false
    // Limit abrupt drags while sprinting past a corner. Pointer-lock input
    // sets both angles together in mouseLook and stays frame-synchronous.
    const turn=(this.aim-this.yaw)*(1-Math.exp(-21*dt))
    const limit=(this.firstPerson&&!this.photo?18:this.speed>3?4.8:14)*dt
    this.yaw+=clamp(turn,-limit,limit)
    this.pitch=lerp(this.pitch,this.tilt,1-Math.exp(-21*dt))
    this.distance=lerp(this.distance,this.zoom,1-Math.exp(-15*dt))
    const m=max(1,hypot(input.right,input.forward))
    const a=input.right/m,b=input.forward/m
    const stairs=stairAt(this.x,this.z,this.level)
    const speed=lerp(input.run?fast:slow,input.run?3.02:1.42,stairs?.weight??0)
    this.twoSteps=lerp(this.twoSteps,input.run?1:0,1-Math.exp(-12*dt))
    const vx=(a*cos(this.yaw)+b*sin(this.yaw))*speed
    const vz=(a*sin(this.yaw)-b*cos(this.yaw))*speed
    const f=1-Math.exp(-(a||b?14:21)*dt)
    this.vx=lerp(this.vx,vx,f)
    this.vz=lerp(this.vz,vz,f)
    const oldHeading=this.heading,oldSpeed=this.speed
    if(a||b)this.heading=mixAngle(this.heading,Math.atan2(vx,-vz),1-Math.exp(-18*dt))
    const px=this.x,pz=this.z
    const steps=max(1,Math.ceil(dt*hypot(this.vx,this.vz)/.16))
    for(let j=0;j<steps;j++){
      const ox=this.x,oz=this.z
      this.collision.move(this,dt*this.vx/steps,dt*this.vz/steps,this.level)
      const level=levelAt(this.x,this.z,this.level)
      if(Math.abs(this.level-level)>.26){
        this.x=ox;this.z=oz
        break
      }
      this.level=level
    }
    this.speed=dt>0?hypot(this.x-px,this.z-pz)/dt:0
    if(dt>0){
      const rate=(this.heading-oldHeading)/dt
      const turn=-clamp(rate*.035,-.22,.22)*clamp(this.speed/5,0,1)
      const lean=clamp((this.speed-oldSpeed)*.00252/dt,-.062,.135)
      this.balance.bank=lerp(this.balance.bank,turn,1-Math.exp(-10.8*dt))
      this.balance.drive=lerp(this.balance.drive,lean,1-Math.exp(-9.2*dt))
    }
    this.y=this.level||this.collision.floorHeight(this.x,this.z)
    const ramp=stairAt(this.x,this.z,this.level)
    if(ramp||stairs||this.level){
      this.support.reset(this.y)
      this.balance.support=undefined
    }else{
      // Anticipation uses the actual motion after collision and sliding.
      this.support.update(dt,this.x,this.z,this.y,this.heading,dt?(this.x-px)/dt:0,dt?(this.z-pz)/dt:0)
      this.balance.support=this.support
    }
    const smoothY=ramp?lerp(this.y,ramp.height,ramp.weight):this.support.height
    this.cameraY=lerp(this.cameraY,smoothY,1-Math.exp(-19*dt))
    this.reply.update(dt,this.x,this.z,this.heading,this.speed,this.photo?undefined:peer)
    this.sync(dt,night,dusk)
  }
  private sync(dt:number,night:number,dusk=0) {
    const {camera,x,y,z,distance,yaw,pitch,avatar}=this
    const ramp=stairAt(x,z,this.level)
    const bodyY=ramp?lerp(y,ramp.height,ramp.weight):this.support.height

    if(this.riding){
      const sprinting=this.cycleSprintInput&&this.bikePhysics.speed>1
      this.cycleTuck=lerp(this.cycleTuck,sprinting?1:0,1-Math.exp(-8.5*dt))
      if(this.activeBike){
        this.activeBike.root.position.set(x,bodyY,z)
        this.activeBike.root.rotation.y=-this.heading
        this.activeBike.update(this.bikePhysics)
      }
      avatar.root.position.set(x,bodyY,z)
      avatar.root.rotation.order='YXZ'
      avatar.root.rotation.set(this.bikePhysics.pitch,-this.heading,-this.bikePhysics.lean)
      this.footfall=0
      avatar.animateCycling(dt,{
        speed:this.bikePhysics.speed,
        steer:this.bikePhysics.steer,
        lean:this.bikePhysics.lean,
        crankAngle:this.bikePhysics.crankAngle,
        sprint:sprinting,
      },night,dusk,this.reply.glance)
      avatar.head.rotation.x+=this.reply.nod
      avatar.expression[2]=max(avatar.expression[2],this.reply.smile)
    }else if(this.seated){
      if(this.activeBike)this.activeBike.root.visible=false
      avatar.root.position.set(x,0,z)
      avatar.root.rotation.order='XYZ'
      avatar.root.rotation.set(0,-this.heading,0)
      this.footfall=0
      avatar.animateSeated(dt,this.seated.y,bodyY,night,dusk,this.reply.glance)
      avatar.head.rotation.x+=this.reply.nod
      avatar.expression[2]=max(avatar.expression[2],this.reply.smile)
    }else{
      if(this.activeBike)this.activeBike.root.visible=false
      avatar.root.position.set(x,bodyY,z)
      avatar.root.rotation.order='XYZ'
      avatar.root.rotation.set(0,-this.heading,0)
      this.balance.climb=ramp?{...ramp,forward:-cos(this.heading)*ramp.side,
        across:sin(this.heading)*ramp.side,double:this.twoSteps}:undefined
      this.footfall=avatar.animate(dt,this.speed,night,this.reply.glance,0,dusk,this.balance)
      avatar.head.rotation.x+=this.reply.nod
      avatar.expression[2]=max(avatar.expression[2],this.reply.smile)
    }

    this.contact.position.set(x,y+.034,z)
    this.contact.rotation.z=-this.heading
    const sprintTarget=this.riding
      ?clamp((abs(this.bikePhysics.speed)-2.6)/7.8,0,1)
      :clamp((this.speed-slow)/(fast-slow),0,1)
    this.sprint=lerp(this.sprint,sprintTarget,1-Math.exp(-dt*5.7))
    this.shoulder=lerp(this.shoulder,this.photo?0:1,1-Math.exp(-dt*12))

    if(this.firstPerson&&!this.photo){
      this.posing=0
      if(this.riding){
        const pedaling=!this.bikePhysics.coasting&&abs(this.bikePhysics.speed)>.3?1:.2
        const bob=sin(this.bikePhysics.crankAngle*2)*(.005+.008*this.cycleTuck)*pedaling
        const fp=firstPersonFrame(yaw,this.heading,bob,0,this.bikePhysics.lean,true,this.cycleTuck)
        const fov=restingFov(camera.aspect)*fp.fovRatio+5.6*this.sprint
        if(abs(fov-camera.fov)>.008){
          camera.fov=fov
          camera.updateProjectionMatrix()
        }
        camera.position.set(x+fp.dx,this.cameraY+fp.dy,z+fp.dz)
        camera.rotation.set(-pitch,-yaw,fp.roll,'YXZ')
        if(this.activeBike)this.activeBike.root.visible=true
        avatar.root.visible=this.showAvatar
        avatar.setFirstPersonMask(true)
        this.contact.visible=false
      }else if(this.seated){
        const fov=restingFov(camera.aspect)*1.065
        if(abs(fov-camera.fov)>.008){
          camera.fov=fov
          camera.updateProjectionMatrix()
        }
        camera.position.set(x+sin(yaw)*.078,this.seated.y+.72,z-cos(yaw)*.078)
        camera.rotation.set(-pitch,-yaw,0,'YXZ')
        avatar.setFirstPersonMask(false)
        avatar.root.visible=false
        this.contact.visible=false
      }else{
        const move=clamp(this.speed/slow,0,1.4)
        this.fpvPhase=(this.fpvPhase+dt*(this.speed>3.5?11.2:8.2)*clamp(this.speed/1.8,0,1.35))%TAU
        const bob=sin(this.fpvPhase*2)*.013*clamp(move,0,1.15)
        const sway=cos(this.fpvPhase)*.01*clamp(move,0,1.05)
        const fp=firstPersonFrame(yaw,this.heading,bob,sway,this.balance.bank,false,0)
        const fov=restingFov(camera.aspect)*fp.fovRatio+3.2*this.sprint
        if(abs(fov-camera.fov)>.008){
          camera.fov=fov
          camera.updateProjectionMatrix()
        }
        camera.position.set(x+fp.dx,this.cameraY+fp.dy,z+fp.dz)
        camera.rotation.set(-pitch,-yaw,fp.roll,'YXZ')
        avatar.setFirstPersonMask(false)
        avatar.root.visible=false
        this.contact.visible=true
      }
      return
    }

    avatar.setFirstPersonMask(false)
    const viewDistance=this.riding&&!this.photo?distance*1.08:distance
    const lens=portraitLens(viewDistance)
    const fov=restingFov(camera.aspect)*lens.ratio+(this.riding?6.5:4.8)*this.sprint
    if(Math.abs(fov-camera.fov)>.008){
      camera.fov=fov
      camera.updateProjectionMatrix()
    }
    const {dx,dy,dz,full,pan}=frame(camera.aspect,yaw,pitch,lens.reach,this.shoulder,lens.lift)
    const critical=(softness:number)=>this.collision.cameraRange(x,this.cameraY+pivot,z,dx/full,dy/full,dz/full,full,softness)
    let reach=critical(this.photo?0:cameraMargin)
    if(dt&&!this.photo&&this.speed>1){
      // Look a fraction of a stride ahead to absorb an obstruction before
      // it reaches the lens. A predicted corner never overrides clearance.
      const lead=.112
      const yawAhead=yaw+clamp(this.aim-yaw,-.28,.28)
      const future=frame(camera.aspect,yawAhead,pitch,lens.reach,this.shoulder,lens.lift)
      const next=this.collision.cameraRange(x+this.vx*lead,this.cameraY+pivot,z+this.vz*lead,
        future.dx/full,dy/full,future.dz/full,full,1.17)
      reach=min(reach,max(2.18,next+.32))
    }
    let hard=reach<this.boom&&dt?critical(0):full
    if(z< -92 && z> -148){
      for(let t=.16;t<hard;t+=.12){
        const k=t/full,u=x+dx*k,v=z+dz*k,h=this.cameraY+pivot+dy*k
        if((aboveDeck(u,v)&&h>deck.y-.93&&h<deck.y+.18) || h<levelAt(u,v,0)+.18){
          hard=max(.25,t-.14)
          reach=min(reach,hard)
          break
        }
      }
    }
    const approach=1-Math.exp(-(reach<this.boom?14:8.6)*dt)
    this.boom=dt?min(hard,max(this.boom-21.6*dt,lerp(this.boom,reach,approach))):reach
    const k=min(1,this.boom/full)
    camera.position.set(x+dx*k,max(.28,this.cameraY+pivot+dy*k),z+dz*k)
    camera.rotation.set(-pitch,pan-yaw,0,'YXZ')
    avatar.root.visible=this.showAvatar&&this.boom>1.32
    if(this.riding){
      if(this.activeBike)this.activeBike.root.visible=this.boom>1.32
      this.contact.visible=false
    }else{
      this.contact.visible=!this.seated&&avatar.root.visible
    }
    if(this.photo||this.posing>.001){
      const eyeHeight=this.seated?this.seated.y+.68:this.riding?1.52:1.65
      const pose=portraitPose(this.heading,yaw,camera.position.y-bodyY-eyeHeight,hypot(dx,dz)*k)
      this.posing=lerp(this.posing,this.photo?pose.strength:0,1-Math.exp(-dt*9.6))
      avatar.poseForCamera(pose.turn,pose.lift,this.posing)
    }
  }
}
