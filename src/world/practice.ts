import * as T from 'three'
import { createStudent } from '../student.ts'
import { seatedPose } from '../character/gait.ts'
import type { Site } from './geometry.ts'
import { attachIrradiance } from './irradiance.ts'
import { PI, clamp, hypot, sin, lerp, practiceSpots } from './plan.ts'

// Truncating the icosahedron produces twenty six-sided panels and twelve
// five-sided ones. Give each panel a raised centre and a narrow seam.
function football(){
  const source=new T.IcosahedronGeometry(1,0)
  const pos=source.getAttribute('position')
  const surface=new T.BufferGeometry()
  const vertices:number[]=[],normals:number[]=[],colors:number[]=[]
  const corners=new Map<string,T.Vector3[]>()
  function patch(points:T.Vector3[],black:boolean){
    const center=points.reduce((a,p)=>a.add(p),new T.Vector3()).normalize()
    const right=points[0].clone().sub(center).normalize()
    const up=center.clone().cross(right).normalize()
    const angle=(p:T.Vector3)=>Math.atan2(up.dot(p),right.dot(p.clone().sub(center)))
    points.sort((a,b)=>angle(a)-angle(b))
    const add=(v:T.Vector3,edge=false)=>{
      vertices.push(...v.toArray())
      normals.push(...v.clone().normalize().lerp(center,.35).toArray())
      const value=edge?.033:black?.019:.921
      colors.push(value,value*.968,value*.925)
    }
    for(let i=0;i<points.length;i++){
      const a=points[i],b=points[(i+1)%points.length]
      const u=a.clone().lerp(center,.056).normalize()
      const v=b.clone().lerp(center,.056).normalize()
      add(center);add(u);add(v)
      add(u);add(a,true);add(v)
      add(v);add(a,true);add(b,true)
    }
  }
  for(let i=0;i<pos.count;i+=3){
    const pts=[0,1,2].map(k=>new T.Vector3().fromBufferAttribute(pos,i+k))
    const hex=[]
    for(let j=0;j<3;j++){
      const a=pts[j],b=pts[(j+1)%3]
      const p=a.clone().lerp(b,1/3).normalize().multiplyScalar(.981)
      const q=b.clone().lerp(a,1/3).normalize().multiplyScalar(.981)
      const id=a.toArray().join()
      if(!corners.has(id))corners.set(id,[])
      corners.get(id)!.push(p)
      hex.push(p,q)
    }
    patch(hex,false)
  }
  for(const points of corners.values())patch(points,true)
  source.dispose()
  surface.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  surface.setAttribute('normal',new T.Float32BufferAttribute(normals,3))
  surface.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  const ball=new T.Mesh(surface,new T.MeshStandardMaterial({vertexColors:true,roughness:.56,side:T.DoubleSide}))
  ball.name='Stitched football'
  ball.scale.setScalar(.112)
  ball.castShadow=ball.receiveShadow=true
  return ball
}

const smooth=(x:number)=>{const t=clamp(x,0,1);return t*t*(3-2*t)}
const duration=3.23,flight=2.15
const cycle=(at:number)=>Math.floor((at+1e-8)/duration)
function kick(t:number){
  const receive=smooth((t+1.46)/.392)-smooth((t+.92)/.38)
  const swing=smooth((t+.62)/.36)-smooth((t+.26)/.249)
  const strike=smooth((t+.25)/.295)-smooth((t-.067)/.428)
  return {z:.325*receive-.36*swing+.362*strike,h:.091*receive+.256*swing+.119*strike,force:swing-strike}
}

export function training(s:Site,scene:T.Scene){
  const ball=football()
  attachIrradiance(ball.material,s.m.uniforms,'actor')
  const [a,b]=practiceSpots.map(([x,z])=>new T.Vector3(x,.174,z))
  const direction=b.clone().sub(a).normalize()
  const spin=new T.Vector3(direction.z,0,-direction.x)
  // Static shadows are tinted per instance. The three moving meshes instead
  // share a dark material, since the radial map is white at its centre.
  const shade=s.m.shade.clone()
  shade.color.setHex(0x181523)
  const contact=new T.Mesh(new T.PlaneGeometry(.48,.48),shade)
  contact.rotation.x=-PI/2
  const group=new T.Group()
  group.name='Passing practice'
  group.add(ball,contact)
  scene.add(group)
  const pair=[a,b].map((v,i)=>{
    const sign=i?-1:1
    const model=createStudent(i?4:1,true,PI*i)
    s.contacts.add(model)
    const {root}=model
    root.position.copy(v).addScaledVector(direction,-sign*.635).addScaledVector(spin,sign*.095)
    root.position.y=.061
    root.rotation.y=Math.atan2(-direction.x*sign,-direction.z*sign)
    group.add(root)
    s.collision.circle(root.position.x,root.position.z,.274,1.74)
    const base=new T.Mesh(new T.PlaneGeometry(.95,.81),shade)
    base.rotation.x=-PI/2
    base.position.copy(root.position)
    base.position.y=.079
    group.add(base)
    return (dt:number,time:number)=>{
      const t=(time+duration*i+1.58)%(2*duration)-1.58
      const move=kick(t)
      const {body,limbs,torso,arms,head}=model
      model.animate(dt,0,s.m.uniforms.night.value,0,0,s.m.uniforms.dusk.value)
      const y=.921-.028*Math.abs(move.force)
      body.position.set(-.021,y,0)
      body.rotation.y=.11*move.force
      torso.rotation.set(-.084+.061*move.force,-move.force*.319,.068-.032*move.force)
      head.rotation.x=-.146-.151*Math.abs(move.force)
      head.rotation.y=move.force*.19
      for(const side of [0,1]){
        const leg=limbs[side]
        const pose=seatedPose(y,side?move.z:-.038,side?move.h:0)
        leg.hip.rotation.x=pose.hip
        leg.knee.rotation.x=pose.knee
        leg.ankle.rotation.x=pose.ankle
        const k=side?1:-1
        arms[side].shoulder.rotation.z=k*(.182+.327*Math.abs(move.force))
        arms[side].shoulder.rotation.x=k*move.force*.423-.071
        arms[side].elbow.rotation.x=.339+.167*Math.abs(move.force)
      }
    }
  })
  return (dt:number,t:number,x:number,z:number)=>{
    group.visible=hypot(x-(a.x+b.x)/2,z-(a.z+b.z)/2)<72
    if(!group.visible)return
    shade.opacity=s.m.shade.opacity
    // Derive both from the same integer. At exact multiples of 3.23,
    // separate division and remainder can round to opposite sides of a
    // kick and put the ball at the wrong player's feet for one frame.
    const pass=cycle(t)
    const elapsed=Math.max(0,t-pass*duration)
    const leg=pass%2
    const u=Math.min(1,elapsed/flight)
    // A rolling ball decelerates on grass before it reaches the opposite
    // foot. Angular travel is measured from the actual distance rolled.
    const d=lerp(leg,1-leg,u*(1.44-.44*u))
    ball.position.lerpVectors(a,b,d)
    ball.position.y+=.045*Math.max(0,sin(elapsed*PI/.28))**2*Math.exp(-elapsed*5.4)
    ball.quaternion.setFromAxisAngle(spin,d*a.distanceTo(b)/ball.scale.x)
    contact.position.copy(ball.position)
    contact.position.y=.086
    for(const pose of pair)pose(dt,t)
    // Emit one sound per contact, including at low or varying frame rates.
    // Frames stepped across for a cut or a seek do not play old impacts.
    if(dt<=.1&&dt>0){
      const kick=pass>cycle(t-dt)
      if(kick||cycle(t-flight)>cycle(t-dt-flight)){
        const touch=(kick?pass:cycle(t-flight)+1)%2===0?a:b
        return {x:touch.x,z:touch.z,kick}
      }
    }
  }
}
