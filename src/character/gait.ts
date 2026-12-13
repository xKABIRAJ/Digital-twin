import { deck, rise, tread, type Stair } from '../world/elevation.ts'
import { PI, TAU, clamp, cos, sin, lerp } from '../world/plan.ts'

// Measurements are in the unscaled skeleton's local space. Offset is positive
// behind the hip. A negative foot angle raises the heel while pushing off.
// These lengths also drive the actual rig and the height of the sneaker sole.
export const thigh=.428, shin=.416, sole=.096, restingHeight=.934
const maxReach=thigh+shin-.0025
const smooth=(t:number)=>t*t*(3-2*t)

export function strideFor(speed:number,run:number){
  // Running gains stride length from flight. Overreaching at touchdown
  // would force the shared hip down even before weight transfers to the foot.
  const reach=lerp(.346,.348,run)*clamp(speed/2.62,.714,1)
  const stance=lerp(.514,.20,run)
  return {reach,stance,frequency:clamp(speed*stance/(2*reach),.6,2.35)}
}

type Foot={z:number,height:number,pitch:number,planted:boolean,lift?:number}
type Support={lift:(side:number,back:number,front:number,t:number)=>number}
function target(t:number,run:number,motion:number,stance:number,reach:number,side:number,support?:Support):Foot{
  const planted=t<=stance
  const u=clamp((t-stance)/(1-stance),0,1)
  const v=clamp(t/stance,0,1)
  const heel=.124-.043*run, toe=.37+.354*run
  const wave=sin(PI*u)
  const pitch=motion*(planted
    ? heel*(1-smooth(clamp(v*3,0,1)))-toe*smooth(clamp((v-.53)/.47,0,1))
    : lerp(-toe,heel,smooth(u))-(.161+.46*run)*wave)
  const height=sole*cos(pitch)+Math.max(.067*sin(pitch),-.179*sin(pitch))
    +wave*motion*(.102+run*(.143+.343*(1-u)**4))
  // A Hermite recovery arc matches the backwards speed of the supporting
  // foot at both ends. The ankle folds up behind, then sweeps back into
  // contact, so the knee never has to reverse in a single frame.
  const slope=2*(1-stance)/stance
  const ease=u*(1-u)
  const swing=1-2*smooth(u)+slope*ease*(1-2*u)*(1-1.8*ease)
  const shift=lerp(.129,.292,run)
  const z=motion*reach*((planted?2*v-1:swing)+shift)
  // Extrapolate the stance line to both contacts. Their world positions
  // stay fixed through a steady stride, even while the shoe swings forward.
  const stride=2*reach*motion/stance
  const back=stride*t+motion*reach*(shift-1)
  return {z,height,pitch,planted,lift:support?.lift(side,back,back-stride,u)}
}

function solve(foot:Foot,pelvis:number){
  // Terrain offsets affect the ankle after the pelvis has been solved.
  // A short drop can put a shoe in flight without jerking the hips down.
  const dy=pelvis-foot.height-(foot.lift??0)
  const length=clamp(Math.hypot(dy,foot.z),.07,maxReach)
  const hip=Math.atan2(-foot.z,dy)+Math.acos(clamp((thigh**2+length**2-shin**2)/(2*thigh*length),-1,1))
  const knee=-Math.acos(clamp((length**2-thigh**2-shin**2)/(2*thigh*shin),-1,1))
  return {hip,knee,ankle:foot.pitch-hip-knee,planted:foot.planted}
}

// Seated soles are pinned independently to the measured ground under the
// bench. The same two-bone solver handles asymmetric foot placement.
export function seatedPose(pelvis:number,front:number,ground:number){
  return solve({planted:true,z:-front,pitch:0,height:ground+sole},pelvis)
}

export type Climb=Stair & {forward:number,across:number,double:number}
export type Balance={bank:number,drive:number,climb?:Climb,support?:Support}
function poseAt(left:Foot,right:Foot,goal:number){
  const pelvis=Math.min(goal,left.height+Math.sqrt(maxReach**2-left.z**2),
    right.height+Math.sqrt(maxReach**2-right.z**2))
  return {pelvis,legs:[solve(left,pelvis),solve(right,pelvis)]}
}

export function stepPose(phase:number,run:number,motion:number,stance:number,reach:number,support?:Support){
  const left=target(phase/TAU%1,run,motion,stance,reach,-1,support)
  const right=target((phase/TAU+.5)%1,run,motion,stance,reach,1,support)
  // Both feet constrain a single pelvis. The walk rises over the planted leg,
  // while the run peaks during flight. Avoid stretching the leg at heel strike.
  const bob=cos(2*(phase-PI*stance))
  const rise=lerp(.892+.014*bob,.876-.012*bob,run)
  return poseAt(left,right,lerp(restingHeight,rise,motion))
}

const blend=(a:number,b:number,t:number)=>lerp(a,b,smooth(clamp(t,0,1)))
const surface=(s:number)=>clamp(s/tread+.5,0,deck.steps)*rise
const shoeCenter=.057

// Place the centre of each sole on an actual tread. For a walking student
// consecutive contacts are one tread apart. A running student skips one tread.
// Distance, not elapsed time, drives the cycle so that a planted foot cannot
// slide down the stairs, even during acceleration.
const wrap=(t:number)=>(t%2+2)%2
function cycle(climb:Climb,index:number,stride:number){
  const direction=Math.sign(climb.forward)||1
  const length=stride*tread
  const time=(climb.along*direction+shoeCenter+(stride-1)*tread*.5)/length
  // A descending stride lands underneath the hips. A long contact here
  // would straighten the leading knee while it is still two treads below.
  const contact=stride===1?1:direction>0?.64:.47
  const start=(1-contact)*.5
  const t=wrap(time+index-start)+start
  const u=clamp((t-start-contact)/(2-contact),0,1)
  const distance=(t-.5)*length
  const last=climb.along+(shoeCenter-distance)*direction
  const a=surface(last),b=surface(last+2*length*direction)
  const amount=smooth(u)
  const arc=sin(PI*u)
  const toeOff=smooth(clamp((t-start-.66*contact)/(.34*contact),0,1))
  const landing=direction<0?.176:0
  const plant=landing*(1-smooth(clamp((t-start)/(.43*contact),0,1)))
  const pitch=-lerp(.24*toeOff+plant,landing,amount)
  const height=lerp(a,b,amount)-climb.height+sole*cos(pitch)-.18*sin(pitch)
    +arc*((stride===1?.249:.323)+(direction<0?.054:.036))
  const z=distance-2*length*amount
  return {z,height,pitch,planted:u===0,phase:wrap(time-start)*PI}
}

function mixFoot(a:Foot,b:Foot,t:number){
  return {z:lerp(a.z,b.z,t),height:lerp(a.height,b.height,t),pitch:lerp(a.pitch,b.pitch,t),
    planted:t>.5?b.planted:a.planted}
}

export function stairPose(climb:Climb,motion:number,phase:number){
  const {forward,across,double,along,height}=climb
  const straight=smooth(clamp((Math.abs(forward)-.56)/.37,0,1))
  const samples=[0,1].map(index=>({walk:cycle(climb,index,1),run:cycle(climb,index,2)}))
  const foot=(index:number)=>{
    const side=index===0?-1:1
    const {walk,run}=samples[index]
    const placed=mixFoot(walk,run,double)
    const center=along+side*.095*across+shoeCenter*forward
    // When stopping, centre the foot on the nearest tread. For sideways
    // movement, use short alternating steps with extra toe clearance.
    const support=clamp(Math.floor(center/tread)+1,0,deck.steps)
    const shift=clamp((center-(support-.5)*tread)*forward,-.18,.18)
    const wave=sin(phase+PI*index)*motion
    const rest={z:shift+.11*wave*(1-straight),
      height:sole+support*rise-height+.14*Math.max(0,wave)*(1-straight),pitch:0,planted:wave<=0}
    return mixFoot(rest,placed,straight*motion)
  }
  const u=samples[0].walk.phase,v=samples[0].run.phase
  const step=double>.5?v:u
  const down=forward<0
  const walk=(down?.837:.851)-.015*cos(2*u)
  const run=down?.826-.013*cos(2*v):.834+.014*cos(2*v)
  const arc=blend(walk,run,double)
  const stance=lerp(.896,arc,motion)
  return {...poseAt(foot(0),foot(1),stance),phase:step,straight}
}
