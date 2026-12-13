import * as T from 'three'
import { createStudent } from '../student.ts'
import { type Site, rotated } from '../world/geometry.ts'
import { painted } from '../world/materials.ts'
import { sin, cos, PI, random, hypot } from '../world/plan.ts'
import { seatedPose } from './gait.ts'
import { grip } from './portraits.ts'
import { Part } from './mesh.ts'
import { studentMaterial, wardrobe } from './finish.ts'

let paper:T.MeshStandardMaterial
function notebook(variant:number){
  // A spread from an architectural sketchbook, in two gently sloping leaves.
  const book=new T.Group()
  const b=new Part(wardrobe(variant))
  const {mat}=studentMaterial()
  const cover=[0x355c61,0x8b472b,0x3965a7][variant%3]
  if(!paper){
    const pages=painted(768,512,c=>{
      c.fillStyle='#fff4da'
      c.fillRect(0,0,768,512)
      const rand=random(884)
      for(let j=0;j<2;j++){
        const x=j*384
        const start=j?79:52
        const shade=c.createLinearGradient(361,0,407,0)
        shade.addColorStop(0,'#83512f00');shade.addColorStop(.52,'#5b3b206c');shade.addColorStop(1,'#83512f00')
        c.fillStyle=shade;c.fillRect(x,0,384,512)
        c.fillStyle='#29404c'
        c.font='bold 18px Georgia'
        c.fillText(j?'Section drawings':'The arc and the span',x+39,38)
        for(let i=0;i<28;i++){
          const y=start+14.7*i
          if((j&&i<12)||(!j&&i>16&&i<=25))continue
          for(let u=0;u<278;){
            const w=rand()*27+9
            c.fillRect(x+42+u,y,w,4.4)
            u+=w+6
          }
        }
        c.font='16px Georgia';c.fillText(String(42+j),x+(j?334:28),489)
      }
      for(let j=0;j<3;j++){
        c.strokeStyle=j===2?'#b97035':'#385467';c.lineWidth=j===1?2:4
        c.beginPath();c.ellipse(566,218,91+23*j,125+8*j,0,PI,2*PI);c.stroke()
      }
      c.fillStyle='#5f8886';c.fillRect(422,218,298,7)
      for(let j=0;j<20;j++)c.fillRect(44+j*15,309+13*sin(j*.46),6,96-13*sin(j*.46))
    })
    paper=new T.MeshStandardMaterial({map:pages,roughness:.95})
  }
  for(const side of [-1,1]){
    const roll=side*.105
    b.box(cover,[side*.08,-.007,0],[.161,.006,.223],.002,[0,0,roll])
    b.box(0xdaceb3,[side*.078,.001,0],[.156,.011,.214],.001,[0,0,roll])
    const page=new T.PlaneGeometry(.156,.214)
    const uv=page.getAttribute('uv')
    for(let i=0;i<uv.count;i++)uv.setX(i,uv.getX(i)*.5+(side>0?.5:0))
    page.rotateX(-PI/2)
    const leaf=new T.Mesh(page,paper)
    leaf.rotation.z=roll
    leaf.position.set(.078*side,.007,0)
    leaf.receiveShadow=true
    book.add(leaf)
  }
  b.box(cover,[0,-.013,0],[.014,.016,.225],.005)
  b.box(0xb24929,[.019,-.004,-.061],[.009,.001,.136],0)
  b.attach(book,mat)
  return book
}

type Seat=Site['readers'][number]
function reader(s:Site,scene:T.Scene,seat:Seat) {
  const {variant,x,z,yaw}=seat
  const model=createStudent(variant,false,variant*1.53,true)
  s.contacts.add(model)
  const {root,arms,body,head,torso,limbs,bag,fingers}=model
  const book=notebook(variant)
  root.add(book,bag)
  root.name='Reading on the terrace'
  root.position.set(x,0,z)
  root.rotation.y=yaw
  scene.add(root)
  const female=wardrobe(variant).female
  const scale=female?.922:.969
  root.scale.setScalar(scale)
  const pelvis=.481/scale+.099
  const legs=limbs.map((_,i)=>{
    const front=.415+.066*cos(i*PI+variant*.81)
    const at=rotated(x,z,(i?1:-1)*.095*scale,-front*scale,yaw)
    return seatedPose(pelvis,front,s.collision.floorHeight(...at)/scale)
  })
  // Set the pack next to the reader, with the back panel against the slats.
  const hand=variant%2?1:-1
  bag.position.set(.626*hand,.495/scale,.084)
  let last=0
  return (t:number,px:number,pz:number)=>{
    const d=hypot(px-x,pz-z)
    root.visible=d<55
    if(!root.visible)return
    if(last&&d>19&&t-last<.086)return
    model.animate(Math.min(.11,t-last),0,s.m.uniforms.night.value,0,0,s.m.uniforms.dusk.value)
    last=t
    const phase=t+2.25*variant
    const breath=sin(phase*1.87),look=Math.max(0,cos(.49*phase))**10
    const lean=-.17+.008*breath+.081*look
    body.position.set(0,pelvis,0)
    body.rotation.set(0,0,0)
    torso.rotation.set(lean,0,.008*cos(phase))
    torso.position.y=.041+.003*breath
    head.rotation.set(-.399+.457*look+.016*cos(phase),.059*sin(phase*2.4)+.27*look,.027*sin(phase*.65))
    bag.position.y=.495/scale
    bag.rotation.set(.103,PI+hand*.185,-.022)
    book.position.set(0,pelvis+.231+.007*breath,-.464+.035*look)
    book.rotation.set(.418+.013*breath,0,.007*sin(phase))
    for(let i=0;i<2;i++){
      const {hip,knee,ankle}=limbs[i]
      hip.rotation.x=legs[i].hip
      knee.rotation.x=legs[i].knee
      ankle.rotation.x=legs[i].ankle
      const side=i?1:-1
      const {shoulder,elbow}=arms[i]
      shoulder.rotation.set(.21-.034*look,0,.086*side)
      elbow.rotation.set(1.577-.044*look,.104*side,0,'YXZ')
      fingers[i].rotation.set(.32,-.30*side,-.07*side)
      grip(fingers[i],.19)
    }
  }
}

export function quietStudy(s:Site,scene:T.Scene){
  const readers=s.readers.map(seat=>reader(s,scene,seat))
  return (t:number,x:number,z:number)=>{
    for(const update of readers)update(t,x,z)
  }
}
