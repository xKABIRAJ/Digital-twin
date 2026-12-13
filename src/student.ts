import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { trousers } from './character/denim.ts'
import { PI, TAU, sin, cos, abs, lerp, clamp, mixAngle } from './world/plan.ts'
import { Part, joint } from './character/mesh.ts'
import { studentMaterial, wardrobe } from './character/finish.ts'
import { makeHead } from './character/face.ts'
import { grip } from './character/portraits.ts'
import { arm, legs, sweater } from './character/outfit.ts'
import { backpack } from './character/pack.ts'
import { Carry } from './character/carry.ts'
import { type Balance, seatedPose, stairPose, stepPose, strideFor, restingHeight, thigh, shin, sole } from './character/gait.ts'

function assemble(variant:number,sport:boolean,seated:boolean){
  const root=new T.Group()
  root.name=variant===-1?'Student':'Passer-by'
  const body=joint(root,0,restingHeight,0),torso=joint(body,0,.041,0),head=joint(torso,0,.641,-.02)
  const {mat,nightTint,duskTint}=studentMaterial()
  const builder=new Part(wardrobe(variant,sport))
  const fit=builder.look.female?1.022:1.04
  const shape=(variant+1)*2.17
  head.scale.set(fit+.048*sin(shape),fit+.038*sin(shape*1.7),fit-.029*sin(shape))
  makeHead(head,mat,builder)
  sweater(torso,mat,builder,!seated)
  const arms=[arm(torso,-1,mat,builder),arm(torso,1,mat,builder)]
  const limbs=[legs(body,-1,mat,builder),legs(body,1,mat,builder)]
  if(!sport)trousers(body,limbs,builder.look)
  const {bag,charm}=backpack(torso,mat,builder)
  const joints={body,torso,head,bag,charm,
    left:arms[0].shoulder,right:arms[1].shoulder,elbowL:arms[0].elbow,elbowR:arms[1].elbow,
    hipL:limbs[0].hip,hipR:limbs[1].hip,kneeL:limbs[0].knee,kneeR:limbs[1].knee,ankleL:limbs[0].ankle,ankleR:limbs[1].ankle}
  for(const [key,object] of Object.entries(joints))object.name=key
  return {root,nightTint,duskTint}
}

const upperArm=.307,forearmGrip=.318
const qBody=new T.Quaternion(),qTorso=new T.Quaternion()
const armTarget=new T.Vector3(),uDir=new T.Vector3(),pole=new T.Vector3()
const xAxis=new T.Vector3(),yAxis=new T.Vector3(),zAxis=new T.Vector3(),inPlane=new T.Vector3()
const armMat=new T.Matrix4()

// A wardrobe is built once. Cloned skeletons can keep independent poses while
// sharing their meshes, textures and night-time light response.
const templates=new Map<number,ReturnType<typeof assemble>>()
export function createStudent(variant=-1,sport=false,seed=0,seated=false){
  const key=variant+(sport?10:seated?20:0)
  if(!templates.has(key))templates.set(key,assemble(variant,sport,seated))
  const template=templates.get(key)!
  const root=clone(template.root),{nightTint,duskTint}=template
  const joint=(name:string)=>root.getObjectByName(name)!
  const body=joint('body'),torso=joint('torso'),head=joint('head')
  const lids=['Expression','Blink'].map(name=>(joint(name) as T.Mesh).morphTargetInfluences!)
  const eyes=[joint('EyeL'),joint('EyeR')]
  const hair=joint('Hairstyle')
  const fingers=['FingersL','FingersR'].map(name=>joint(name) as T.SkinnedMesh)
  const bag=joint('bag'),charm=joint('charm')
  const cords=variant===-1?[joint('DrawcordL'),joint('DrawcordR')]:[]
  let load=!sport&&!seated?new Carry():undefined
  const arms=['L','R'].map(s=>({shoulder:joint(s==='L'?'left':'right'),elbow:joint('elbow'+s)}))
  const limbs=['L','R'].map(s=>({hip:joint('hip'+s),knee:joint('knee'+s),ankle:joint('ankle'+s)}))
  let phase=seed,time=seed,motion=0,previous=seed,cycleTuck=0
  function setFirstPersonMask(hideUpper:boolean){
    const show=!hideUpper
    head.visible=bag.visible=show
    for(const cord of cords)cord.visible=show
    for(const child of torso.children)if((child as T.Mesh).isMesh)child.visible=show
  }
  function animate(dt:number,speed:number,night:number,glance=0,greet=0,dusk=0,balance?:Balance){
    time+=dt
    const run=clamp((speed-2.8)/(sport?.81:2.6),0,1)
    motion=lerp(motion,Math.min(1,speed/.9),1-Math.exp(-18*dt))
    const {reach,stance,frequency}=strideFor(speed,run)
    phase=(phase+dt*TAU*frequency*motion)%TAU
    const pose=stepPose(phase,run,motion,stance,reach,balance?.support)
    let beat=phase
    const ramp=balance?.climb
    if(ramp){
      const climb=stairPose(ramp,motion,phase)
      const k=ramp.weight
      beat=mixAngle(phase,climb.phase,k*climb.straight*motion)
      phase=(beat+TAU)%TAU
      pose.pelvis=lerp(pose.pelvis,climb.pelvis,k)
      for(const [i,leg] of pose.legs.entries()){
        const next=climb.legs[i]
        leg.hip=lerp(leg.hip,next.hip,k)
        leg.knee=lerp(leg.knee,next.knee,k)
        leg.ankle=lerp(leg.ankle,next.ankle,k)
      }
    }
    const strike=(sin(previous)<0)!==(sin(beat)<0)&&speed>.25?(sin(beat)<0?1:-1):0
    previous=beat
    const bank=balance?.bank??0,drive=balance?.drive??0
    const breath=sin(time*2.28)
    const effort=Math.max(run,(ramp?.weight??0)*(ramp?.double??0))
    const rhythm=beat+PI*(.5-stance)
    const swing=cos(rhythm)*motion
    body.position.y=pose.pelvis
    body.position.z=0
    const relaxed=(1-motion)*sin(.61*time+2*seed)
    body.rotation.set(0,-(.109-.095*(ramp?.weight??0))*swing+.024*relaxed,0)
    body.position.x=.018*motion*cos(beat)+.011*relaxed
    torso.position.y=.041+(.005-.003*motion)*breath
    torso.rotation.set(-.025-motion*(.066+effort*.12)-drive,.20*swing-.047*relaxed,.019*sin(beat)*motion-.02*relaxed+bank)
    head.rotation.x=.011*breath+motion*(.04+effort*.105)+drive*.58
    head.rotation.y=-.102*swing+(.074*sin(time*1.09)+.046*sin(time*.69))*(1-motion)+glance
    head.rotation.z=.014*sin(time*.84)*(1-motion)-.57*bank
    // Small changes of fixation between blinks also show up on readers
    // and the students talking on the terrace.
    const scan=.036*Math.tanh(6*sin(2.41*time+seed))+.016*sin(4.91*time)
    for(const eye of eyes)eye.rotation.set(.016*sin(2.7*time),scan+.047*glance,0,'YXZ')
    const blink=.985*clamp(1-abs(time%4.31-1.7)*11,0,1)
    for(const morph of lids)morph[0]=blink
    lids[0][2]=Math.max(greet*.89,(.117+.087*sin(time*.81+seed))*(1.-run))
    hair.rotation.x=.004*breath+motion*.018*sin(beat*2)
    hair.rotation.z=.003*sin(time*2.1)+.018*swing
    if(load){
      load.update(dt,beat,motion,effort,bank,drive)
      const {lift,rock,sway,swing,trail}=load
      bag.rotation.set(.036+rock,0,sway)
      bag.position.set(.395*sin(sway),.027+lift,.119-.395*sin(rock))
      charm.rotation.set(-.218+trail,.38*swing,.084+swing+.027*breath)
      for(let i=0;i<cords.length;i++){
        const side=i===0?-1:1
        cords[i].rotation.set(Math.max(0,-trail*.58+.59*motion*effort+.063*motion*(1+side*swing)),0,
          swing*.67+.066*motion*sin(beat+side*.9))
      }
    }
    nightTint.value=night
    duskTint.value=dusk
    for(let i=0;i<2;i++){
      const side=i===0?-1:1
      const a=rhythm+PI*i
      const {hip,knee,ankle}=limbs[i]
      const leg=pose.legs[i]
      hip.rotation.set(leg.hip,0,0)
      knee.rotation.set(leg.knee,0,0)
      ankle.rotation.set(leg.ankle,0,0)
      const hold=.255+motion*(.105+.55*run+.044*cos(a))
      grip(fingers[i],side===1?hold*(1-greet):hold)
      fingers[i].rotation.set(.086,side*(-.12-.19*motion-.16*run),-side*.133)
      const {shoulder,elbow}=arms[i]
      shoulder.rotation.y=0
      shoulder.rotation.z=side*(.092+.009*breath+.088*motion+.28*abs(bank))-.291*bank
      shoulder.rotation.x=-.099+.045*relaxed*side-motion*(cos(a)*(.414+effort*.321)+.006+effort*.188)
      elbow.rotation.y=0
      elbow.rotation.x=.211-.042*relaxed*side+motion*(.208+effort*.875-(.081+effort*.133)*cos(a))
      if(greet&&side===1){
        shoulder.rotation.z=lerp(shoulder.rotation.z,1.17,greet)
        shoulder.rotation.x=lerp(shoulder.rotation.x,.54,greet)
        elbow.rotation.x=lerp(elbow.rotation.x,.56,greet)
      }
      elbow.rotation.z=side===1?greet*(1.28+sin(time*11.)*.31):0
    }
    return strike
  }
  function animateCycling(
    dt:number,
    state:{speed:number,steer:number,lean:number,crankAngle:number,sprint:boolean},
    night:number,dusk=0,glance=0,
  ){
    time+=dt
    const sprintGoal=state.sprint&&state.speed>1?1:0
    cycleTuck=lerp(cycleTuck,sprintGoal,1-Math.exp(-8.5*dt))
    const rolling=clamp(abs(state.speed)/2.2,0,1)
    const crank=state.crankAngle
    const rock=sin(crank)*(.021+.024*cycleTuck)*rolling
    const pelvisY=lerp(.922,.962,cycleTuck)+.007*abs(sin(crank))*cycleTuck*rolling
    const pelvisZ=lerp(.205,.142,cycleTuck)
    const pelvisX=.011*sin(crank)*rolling*(1+.55*cycleTuck)
    body.position.set(pelvisX,pelvisY,pelvisZ)
    body.rotation.set(0,-.032*sin(crank)*rolling,rock)

    const breath=sin(time*(2.35+1.05*cycleTuck))
    torso.position.y=.041+.004*breath
    const torsoPitch=lerp(-.44,-.56,cycleTuck)+.011*breath
    const torsoYaw=.026*sin(crank)*rolling-state.steer*.075
    const torsoRoll=-.46*rock+state.steer*.042
    torso.rotation.set(torsoPitch,torsoYaw,torsoRoll)

    head.rotation.x=-torsoPitch*.86+.01*breath
    head.rotation.y=state.steer*.28+glance-torsoYaw*.6
    head.rotation.z=-state.lean*.22-torsoRoll*.5
    const scan=.034*Math.tanh(6*sin(2.41*time+seed))+.014*sin(4.91*time)
    for(const eye of eyes)eye.rotation.set(.014*sin(2.7*time),scan+.047*glance,0,'YXZ')
    const blink=.985*clamp(1-abs(time%4.31-1.7)*11,0,1)
    for(const morph of lids)morph[0]=blink
    lids[0][2]=(.14+.075*sin(time*.81+seed))*(1-.42*cycleTuck)
    hair.rotation.x=.005*breath+.022*rolling
    hair.rotation.z=.004*sin(time*2.1)-state.lean*.06

    if(load){
      load.update(dt,crank,rolling*.55,cycleTuck,state.lean*.35,.16)
      const {lift,rock:bagRock,sway,swing,trail}=load
      bag.rotation.set(.055+bagRock*.45,0,sway*.5)
      bag.position.set(.24*sin(sway),.027+lift*.4,.119-.22*sin(bagRock))
      charm.rotation.set(-.34+trail*.5,.28*swing,.08+swing*.6+.025*breath)
      for(let i=0;i<cords.length;i++){
        const side=i===0?-1:1
        cords[i].rotation.set(.34+.12*cycleTuck+.03*sin(crank+side),0,state.lean*.22+.03*side)
      }
    }
    nightTint.value=night
    duskTint.value=dusk

    qBody.setFromEuler(body.rotation).invert()
    qTorso.setFromEuler(torso.rotation).invert()
    const maxLeg=thigh+shin-.0025
    const maxArm=upperArm+forearmGrip-.004
    const steerYaw=-state.steer
    const cs=cos(steerYaw),ss=sin(steerYaw)

    for(let i=0;i<2;i++){
      const side=i===0?-1:1
      // 2-bone leg IK onto spinning left (crank + PI) and right (crank) pedals
      // around bottom bracket [0, 0.321, +0.073] at crank radius 0.1456.
      const a=crank+(i===0?PI:0)
      const pedalY=.321+.1456*cos(a)+.0125
      const pedalZ=.073-.1456*sin(a)
      const footPitch=-.06+.11*sin(a)*rolling
      const dFoot=-.068
      const ankleY=pedalY+sole*cos(footPitch)+dFoot*sin(footPitch)
      const ankleZ=pedalZ+sole*sin(footPitch)-dFoot*cos(footPitch)
      const hipY=pelvisY+side*.095*sin(rock)
      const hipZ=pelvisZ-side*.095*sin(body.rotation.y)
      const dy=hipY-ankleY,dz=ankleZ-hipZ
      const legLen=clamp(Math.hypot(dy,dz),.08,maxLeg)
      const hipX=Math.atan2(-dz,dy)+Math.acos(clamp((thigh*thigh+legLen*legLen-shin*shin)/(2*thigh*legLen),-1,1))
      const kneeX=-Math.acos(clamp((legLen*legLen-thigh*thigh-shin*shin)/(2*thigh*shin),-1,1))
      const ankleX=footPitch-hipX-kneeX
      const splay=side*.042-rock*.75
      const {hip,knee,ankle}=limbs[i]
      hip.rotation.set(hipX,0,splay)
      knee.rotation.set(kneeX,0,0)
      ankle.rotation.set(ankleX,0,-splay)

      // 3D 2-bone arm IK tracking the turning handlebar grips [±0.23, 1.063, -0.31]
      // rotated around head-tube [0, 0.844, -0.372] by -state.steer.
      const relX=side*.23,relZ=.062
      const gripX=relX*cs+relZ*ss
      const gripY=1.063-.012*abs(state.steer)
      const gripZ=-.372-relX*ss+relZ*cs
      const {shoulder,elbow}=arms[i]
      armTarget.set(gripX,gripY,gripZ)
        .sub(body.position).applyQuaternion(qBody)
        .sub(torso.position).applyQuaternion(qTorso)
        .sub(shoulder.position)
      const dist=armTarget.length()
      const d=clamp(dist,.12,maxArm)
      const bend=Math.acos(clamp((d*d-upperArm*upperArm-forearmGrip*forearmGrip)/(2*upperArm*forearmGrip),-1,1))
      uDir.copy(armTarget).divideScalar(Math.max(1e-5,dist))
      pole.set(side*.34,-.86,.42)
      xAxis.crossVectors(pole,uDir).normalize()
      inPlane.crossVectors(xAxis,uDir).normalize()
      const cosA=(upperArm+forearmGrip*cos(bend))/d
      const sinA=(forearmGrip*sin(bend))/d
      yAxis.copy(uDir).multiplyScalar(-cosA).addScaledVector(inPlane,sinA).normalize()
      zAxis.crossVectors(xAxis,yAxis).normalize()
      armMat.makeBasis(xAxis,yAxis,zAxis)
      shoulder.rotation.setFromRotationMatrix(armMat)
      elbow.rotation.set(bend,0,0)
      grip(fingers[i],.82)
      fingers[i].rotation.set(.26,-side*.18,-side*.46)
    }
  }
  function animateSeated(dt:number,seatHeight:number,groundHeight:number,night:number,dusk=0,glance=0){
    time+=dt
    const breath=sin(time*1.95)
    const pelvis=seatHeight+.078
    body.position.set(0,pelvis,0)
    body.rotation.set(0,0,0)
    torso.position.y=.041+.0035*breath
    torso.rotation.set(.045+.008*breath,.025*sin(time*.62),.009*cos(time*.78))
    head.rotation.x=-.02+.01*breath
    head.rotation.y=.085*sin(time*.92)+.045*sin(time*.53)+glance
    head.rotation.z=.018*sin(time*.71)
    const scan=.034*Math.tanh(6*sin(2.31*time+seed))+.014*sin(4.71*time)
    for(const eye of eyes)eye.rotation.set(.014*sin(2.5*time),scan+.047*glance,0,'YXZ')
    const blink=.985*clamp(1-abs(time%4.31-1.7)*11,0,1)
    for(const morph of lids)morph[0]=blink
    lids[0][2]=.135+.07*sin(time*.79+seed)
    hair.rotation.x=.004*breath
    hair.rotation.z=.004*sin(time*1.9)
    if(load){
      load.update(dt,0,0,0,0,0)
      bag.rotation.set(.04,0,0)
      bag.position.set(0,.027,.119)
      charm.rotation.set(-.21,0,.06+.02*breath)
      for(let i=0;i<cords.length;i++)cords[i].rotation.set(.03,0,0)
    }
    nightTint.value=night
    duskTint.value=dusk
    for(let i=0;i<2;i++){
      const side=i===0?-1:1
      const leg=seatedPose(pelvis,i===0?.42:.455,groundHeight)
      const {hip,knee,ankle}=limbs[i]
      hip.rotation.set(leg.hip,0,side*.035)
      knee.rotation.set(leg.knee,0,0)
      ankle.rotation.set(leg.ankle,0,-side*.035)
      const {shoulder,elbow}=arms[i]
      shoulder.rotation.set(.12+.008*breath,0,side*(.105+.008*breath))
      elbow.rotation.set(1.08-.012*breath,0,-side*.16)
      grip(fingers[i],.24)
      fingers[i].rotation.set(.16,-side*.22,-side*.14)
    }
  }
  function poseForCamera(turn:number,lift:number,strength:number){
    if(strength<=.001)return
    const yaw=turn-body.rotation.y-torso.rotation.y
    const pitch=lift-torso.rotation.x
    // The neck carries most of the turn. The eyes cover the remaining
    // angle and converge slightly on the lens in close-up.
    head.rotation.y=lerp(head.rotation.y,yaw*.76,strength)
    head.rotation.x=lerp(head.rotation.x,pitch*.69,strength)
    head.rotation.z+=.032*strength
    for(const eye of eyes){
      eye.rotation.y=lerp(eye.rotation.y,yaw*.24+eye.position.x*.435,strength)
      eye.rotation.x=lerp(eye.rotation.x,pitch*.31,strength)
    }
    for(const eyelid of lids)eyelid[0]*=1-strength*.91
    // Ease back to the student's idle expression as the camera orbits away.
    lids[0][2]=lerp(lids[0][2],.61+.062*sin(time*1.73),strength)
  }
  animate(0,0,0)
  function resetMotion(){
    if(load)load=new Carry()
    motion=0
    cycleTuck=0
    previous=phase
  }
  return {root,animate,animateCycling,animateSeated,setFirstPersonMask,resetMotion,poseForCamera,body,torso,head,limbs,arms,bag,fingers,expression:lids[0]}
}
