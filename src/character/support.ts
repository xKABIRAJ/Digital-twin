import { cos, sin, lerp, clamp } from '../world/plan.ts'
import type { Collision } from '../world/collision.ts'

// On a kerb the feet can be on two different surfaces. The torso follows
// a damped vertical trajectory, while each sole samples the real mesh.
export class GroundSupport {
  height=0
  private velocity=0
  private x=0
  private z=0
  private c=1
  private s=0
  private clearance=0
  private ground:Pick<Collision,'floorHeight'>
  private width:number
  private scale:number
  constructor(ground:Pick<Collision,'floorHeight'>,width=1,scale=1){
    this.ground=ground
    this.width=width;this.scale=scale
  }
  reset(y:number){
    this.height=y
    this.velocity=0
  }
  update(dt:number,x:number,z:number,y:number,heading:number,vx:number,vz:number){
    this.x=x;this.z=z
    this.c=cos(heading);this.s=sin(heading)
    this.clearance=clamp(Math.hypot(vx,vz)/2.4,0,1)
    // On the way down flex the supporting knee ahead of the lip. On the
    // way up the leading foot lifts first. The upper body follows it.
    const ahead=y>.09?this.ground.floorHeight(x+vx*.15,z+vz*.15):y
    const target=ahead<y-.06?ahead:y
    // Exact solution of a critically damped spring over this frame.
    const k=17,decay=Math.exp(-k*dt)
    const gap=this.height-target
    const rate=this.velocity+k*gap
    this.height=target+(gap+rate*dt)*decay
    this.velocity=(this.velocity-k*rate*dt)*decay
  }
  lift(side:number,back:number,front:number,t:number){
    const {x,c,s,ground,height,clearance,scale,width}=this
    const centerX=x+side*.095*c*width,centerZ=this.z+side*.095*s*width
    const yAt=(d:number)=>ground.floorHeight(centerX-d*s*scale,centerZ+d*c*scale)
    // At rest use the sole footprint. During a stride leave enough room
    // for the heel to roll upward as the shoe crosses a vertical edge.
    const heel=.067+.183*clearance,toe=.179+.131*clearance
    const top=(d:number)=>Math.max(yAt(d+heel),yAt(d),yAt(d-toe))
    const a=top(back)
    if(!t)return (a-height)/scale
    const b=top(front)
    const u=clamp(a<b?t/.36:1-(1-t)/.4,0,1)
    return (lerp(a,b,u*u*(3-2*u))-height)/scale
  }
}
