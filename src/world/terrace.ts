import * as T from 'three'
import { createStudent } from '../student.ts'
import { wardrobe } from '../character/finish.ts'
import { seatedPose } from '../character/gait.ts'
import { grip } from '../character/portraits.ts'
import { type Site, type V3, rotated } from './geometry.ts'
import { sin, cos, PI, hypot, clamp } from './plan.ts'
import { painted } from './materials.ts'

const paperCup=new T.CylinderGeometry(1,.76,1,18)
const sleeve=new T.CylinderGeometry(1,.872,1,18)
const surface=.8705
const warm=0xf9f1dc,coal=0x272930

// Set out two drinks, a pen, a phone and a draft of the central waterway.
export function setupTable(s:Site,x:number,z:number,yaw:number,east:boolean){
  const spot=(u:number,h:number,v:number):V3=>{
    const [px,pz]=rotated(x,z,u,v,yaw)
    return [px,surface+h,pz]
  }
  for(const direction of [-1,1]){
    const [u,v]=direction===1?[-.316,.127]:[.405,-.142]
    s.instance(paperCup,s.m.solid,warm,...spot(u,.061,v),.044,.122,.044,yaw)
    s.instance(sleeve,s.m.solid,east?0xad643f:0x287776,...spot(u,.06,v),.043,.061,.043,yaw)
    s.cylinder(...spot(u,.125,v),.047,.009,coal)
    s.cylinder(...spot(u,.131,v),.043,.008,coal)
    s.box(...spot(u,.136,v+.021),.04,.004,.012,0x424047,yaw)
    const [a,,b]=spot(u,0,v)
    s.shade(a,b,.187,.181,surface+.001,yaw,0x422e22)
  }
  const [u,h,v]=spot(.052,.003,0)
  const plan=painted(512,384,c=>{
    c.fillStyle='#efe9d5'
    c.fillRect(0,0,512,384)
    c.fillStyle=east?'#24517b':'#424546'
    c.fillRect(17,19,478,345)
    c.fillStyle='#fff'
    c.font='bold 19px Arial'
    c.fillText('WATERWAY    /    SECTION  '+(east?'A':'B'),38,58)
    c.lineWidth=2;c.strokeStyle='#fdf2dd'
    for(let k=0;k<7;k++)c.strokeRect(40,89+k*21,128,21)
    for(let k=0;k<5;k++)c.strokeRect(306,131+k*21,159,21)
    for(let k=0;k<11;k++){
      c.strokeRect(40+k*11.6,89,11.6,147)
      c.strokeRect(306+k*14.45,131,14.45,105)
    }
    c.fillRect(28,236,456,4)
    c.fillRect(112,277,274,4)
    for(let i=0;i<3;i++){
      c.beginPath()
      c.ellipse(237,236,43+i*7,50+i*9,0,PI,2*PI)
      c.stroke()
    }
    c.font='12px Arial'
    c.fillText('HKUST (GZ)   /   STUDIO      1:200',40,338)
  })
  const sheet=s.label(plan,u,h,v,.348,.261,yaw)
  sheet.rotation.set(-PI/2,yaw-.08,0,'YXZ')
  s.box(...spot(.054,.001,0),.352,.003,.265,warm,yaw-.08,s.m.solid,false)
  s.rod(spot(-.085,.009,-.17),spot(.033,.009,-.188),.006,east?0x982e33:0xb69033,s.m.metal,false)
  s.rod(spot(.033,.009,-.188),spot(.053,.009,-.191),.004,coal,s.m.metal,false)
  s.box(...spot(.30,.008,.098),.08,.014,.153,0x91989d,yaw+.31,s.m.metal)
  s.box(...spot(.30,.016,.098),.077,.004,.147,0x1d2b38,yaw+.31,s.m.glass,false)
  // Register the unoccupied 3rd café chair (index 2, angle = PI * 1.48) around this study table.
  const angle=PI*1.48
  const [cx,cz]=rotated(x,z,sin(angle)*.865,cos(angle)*.865,yaw)
  const chairYaw=yaw+angle
  const [standX,standZ]=rotated(cx,cz,.56,.36,chairYaw)
  s.seats.push({x:cx,z:cz,y:.515,heading:-chairYaw,standX,standZ,kind:'chair'})
}

type Seat=Site['tables'][number]
function seated(s:Site,scene:T.Scene,seat:Seat){
  const {variant,x,z,yaw,partner}=seat
  const model=createStudent(variant,false,variant*.91,true)
  s.contacts.add(model)
  const {root,body,torso,head,bag,arms,limbs,fingers}=model
  root.name='Outdoor study'
  root.position.set(x,0,z)
  root.rotation.y=yaw
  const scale=wardrobe(variant).female?.926:.973
  root.scale.setScalar(scale)
  root.add(bag)
  scene.add(root)
  const height=.515/scale+.10
  const legs=limbs.map((_,i)=>{
    const forward=.396+.039*cos(i*PI+variant*.81)
    const at=rotated(x,z,(i?1:-1)*.095*scale,-forward*scale,yaw)
    return seatedPose(height,forward,s.collision.floorHeight(...at)/scale)
  })
  bag.position.set(partner*.47/scale,.082/scale,.081)
  let last=0
  return (time:number,px:number,pz:number)=>{
    const d=hypot(x-px,z-pz)
    root.visible=d<46
    if(!root.visible||(d>18&&time-last<.081))return
    const t=time+(x>0?0:3.62)
    model.animate(Math.min(.12,time-last),0,s.m.uniforms.night.value,0,0,s.m.uniforms.dusk.value)
    last=time
    const turn=partner*sin(t*.753)
    const explain=clamp((turn-.04)*2.37,0,1)
    const nod=clamp((-turn-.18)*1.19,0,1)*sin(6*t+.3)
    const glance=Math.max(0,cos(t*.96+partner*.21))**8
    const syllables=.5+.24*sin(t*17.61)+.19*sin(t*26.74)+.09*cos(t*45)
    model.expression[1]=explain*clamp(syllables,0,1)*.72
    model.expression[2]=.23+.41*Math.max(0,-turn)
    const lean=-.137-.036*glance+.009*cos(t*1.98)
    body.position.set(0,height,0)
    body.rotation.set(0,0,0)
    torso.position.y=.041+.003*sin(2*t)
    torso.rotation.set(lean,partner*.058,0)
    head.rotation.set(.119+.056*nod-.428*glance,partner*(.214-.132*glance+.037*cos(3*t)),.044*sin(t+partner))
    bag.position.y=.082/scale
    bag.rotation.set(-.125,partner*1.187,.016)
    for(let i=0;i<2;i++){
      const side=i?1:-1
      const {hip,knee,ankle}=limbs[i]
      hip.rotation.x=legs[i].hip
      knee.rotation.x=legs[i].knee
      ankle.rotation.x=legs[i].ankle
      const {shoulder,elbow}=arms[i]
      if(side===partner){
        const point=explain*(.69+.31*sin(5.13*t+variant))
        shoulder.rotation.set(1.051-lean+.06*point,0,.082*side)
        elbow.rotation.set(.509+.375*point,(.262+.098*point)*side,0,'YXZ')
        fingers[i].rotation.set(-.047-.118*point,side*(1.22-.74*point),.034*side)
        grip(fingers[i],.16+.29*point,point)
      }else{
        shoulder.rotation.set(-.052-lean,0,.154*side)
        elbow.rotation.set(1.492+.024*sin(2*t),.288*side,0,'YXZ')
        fingers[i].rotation.set(.006,1.256*side,.11*side)
        grip(fingers[i],.21)
      }
    }
  }
}

export function studyGroup(s:Site,scene:T.Scene){
  const seats=s.tables.map(seat=>seated(s,scene,seat))
  return (t:number,x:number,z:number)=>{
    for(const update of seats)update(t,x,z)
  }
}
