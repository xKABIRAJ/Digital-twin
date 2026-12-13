import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { training } from './practice.ts'
import { studyGroup } from './terrace.ts'
import { quietStudy } from '../character/read.ts'
import { createStudent } from '../student.ts'
import { Site, type V3 } from './geometry.ts'
import { type Point, PI, TAU, abs, cos, sin, hypot, max, random, clamp, arc, river, mixAngle, lerp, field, oval as lanePath } from './plan.ts'

import { wardrobe } from '../character/finish.ts'
import { stepPose, strideFor, thigh, shin } from '../character/gait.ts'
import { GroundSupport } from '../character/support.ts'
import { deck } from './elevation.ts'
import { attachIrradiance } from './irradiance.ts'
import { roboDogs } from './robodogs.ts'

const white=0xeeeade

// Nearby walkers have the same articulated rig as the player. At a distance
// they become a single instanced draw, following the same continuous paths.
function students(s:Site,scene:T.Scene) {
  const rnd=random(614)
  const mesh=new T.InstancedMesh(new T.SphereGeometry(1,9,7),new T.MeshLambertMaterial(),1400)
  mesh.castShadow=true;mesh.receiveShadow=true
  mesh.frustumCulled=false
  mesh.name='Campus life'
  scene.add(mesh)
  const matrix=new T.Matrix4(),offset=new T.Matrix4(),rotation=new T.Quaternion(),scale=new T.Vector3(),pos=new T.Vector3(),color=new T.Color()
  const euler=new T.Euler()
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.setColorAt(0,color)
  const contact=new T.InstancedMesh(new T.PlaneGeometry(1,.79),s.m.shade,56)
  contact.frustumCulled=false
  scene.add(contact)
  const jobs:((dt:number,t:number,px:number,pz:number,level:number)=>void)[]=[]
  let count=0,visible=0,closest=Infinity
  const oval=(x:number,y:number,z:number,w:number,h:number,d:number,col:number,tilt=0,roll=0)=>{
    rotation.setFromEuler(euler.set(tilt,0,roll))
    offset.compose(pos.set(x,y,z),rotation,scale.set(w,h,d))
    offset.premultiply(matrix)
    mesh.setMatrixAt(count,offset)
    mesh.setColorAt(count++,color.setHex(col))
  }
  const person=(pattern:number,path:Point[],fraction:number,speed=1.26,closed=false,base=0)=>{
    const curve=new T.CatmullRomCurve3(path.map(([x,z])=>new T.Vector3(x,base,z)),closed)
    const length=curve.getLength()
    s.routes.push(curve)
    const p=new T.Vector3(),v=new T.Vector3()
    const running=speed>2.5
    const look=wardrobe(pattern,running)
    const {top,bag,head:hair,face:skin}=look
    const jeans=pattern===2||pattern===6?0x887761:look.jeans
    const height=(look.female?.895:.938)+rnd()*.058
    const stride=strideFor(speed/height,running?1:0)
    let phase=fraction,sign=1,progress=rnd()*TAU,facing=0,walk=0,wait=0
    let model:ReturnType<typeof createStudent>|undefined
    let dodge=0,glance=0,hello=-14
    const width=height*(.89+.054*(pattern%4))
    const support=base?undefined:new GroundSupport(s.collision,width,height)
    const balance={bank:0,drive:0,support}
    jobs.push((dt,time,px,pz,level)=>{
      curve.getPointAt(phase,p)
      curve.getTangentAt(phase,v)
      const approach=hypot(p.x-px,p.z-pz)
      const cross=(px-p.x)*v.z-(pz-p.z)*v.x
      const nearby=abs(level-base)<.71
      const stepAside=nearby&&approach<3.9&&abs(cross)<1.17
      const goal=stepAside?(Math.abs(dodge)>.31?Math.sign(dodge):cross>0?-1:1)*(1.17-abs(cross))*clamp((3.9-approach)/1.75,0,1):0
      const lateral=lerp(dodge,goal,1-Math.exp(-dt*6.7))
      if(!s.collision.blocked(p.x+v.z*lateral,p.z-v.x*lateral,base+.32,.26))dodge=lateral
      else if(!s.collision.blocked(p.x-v.z*lateral,p.z+v.x*lateral,base+.32,.26))dodge=-lateral
      else dodge=0
      p.x+=v.z*dodge
      p.z-=v.x*dodge
      const dist=hypot(p.x-px,p.z-pz)
      const ahead=((px-p.x)*v.x+(pz-p.z)*v.z)*sign
      const stopping=nearby&&dist<1.04&&ahead>0
      wait-=dt
      walk=lerp(walk,wait>0||stopping?0:1,1-Math.exp(-12*dt))
      phase+=sign*speed*dt*walk/length
      if(closed)phase%=1
      else if(phase>=1||phase<=0){phase=clamp(phase,0,1);sign*=-1;wait=1.8}
      facing=mixAngle(facing,Math.atan2(-v.x*sign,-v.z*sign),dt>0?1-Math.exp(-5*dt):1)
      progress=(progress+dt*TAU*stride.frequency*walk)%TAU
      const active=model?.root.visible
      if(model)model.root.visible=false
      if(dist>122)return
      const y=base||s.collision.floorHeight(p.x,p.z)
      offset.makeRotationX(-PI/2)
      offset.setPosition(p.x,y+.04,p.z)
      contact.setMatrixAt(visible,offset)
      contact.setColorAt(visible++,color.setHex(0x241d2e))
      if(dist<38){
        if(!model){
          model=createStudent(pattern,running,fraction*TAU)
          s.contacts.add(model)
          model.root.scale.set(width,height,height)
          scene.add(model.root)
        }
        const {root,animate}=model
        root.visible=true
        if(support){
          if(!active||dt>.1)support.reset(y)
          support.update(dt,p.x,p.z,y,-facing,v.x*sign*walk*speed,v.z*sign*walk*speed)
        }
        root.position.set(p.x,support?.height??y,p.z)
        root.rotation.y=facing
        const attentive=dist<5&&ahead>-.1&&nearby&&!running
        if(attentive&&dist<4.1&&time-hello>12&&pattern%3!==0)hello=time
        const turn=mixAngle(facing,Math.atan2(p.x-px,p.z-pz),1)-facing
        glance=lerp(glance,attentive?clamp(turn,-.78,.78):0,1-Math.exp(-dt*6))
        const wave=clamp(Math.min(time-hello,1.81-time+hello)*3.2,0,1)
        animate(dt,walk*speed/height,s.m.uniforms.night.value,glance,wave,s.m.uniforms.dusk.value,balance)
        if(nearby&&wave>0&&dist<closest){
          s.greeting={x:p.x,z:p.z,wave}
          closest=dist
        }
        return
      }
      // Match the detailed skeleton's proportions and foot targets all the
      // way to the far cut-off. Four ellipsoids approximate each leg here.
      rotation.setFromEuler(euler.set(0,facing,0))
      const pose=stepPose(progress,running?1:0,walk,stride.stance,stride.reach)
      matrix.compose(pos.set(p.x,y,p.z),rotation,scale.set(width,height,height))
      const b=pose.pelvis
      const forward=running?-.129:-.03
      oval(0,b+.283,forward*.46,.211,.327,.146,top,forward)
      oval(0,b-.004,0,.184,.122,.128,jeans)
      if(!running)oval(0,b+.281,.186,.167,.235,.099,bag)
      oval(0,b+.558,forward,.06,.084,.055,skin)
      oval(0,b+.686,forward,.092,.124,.101,skin)
      oval(0,b+.757,forward+.021,.096,.074,.109,hair)
      oval(0,b+.688,forward+.061,.094,look.bob?.122:.091,.075,hair)
      if(look.cap)oval(0,b+.776,forward-.043,.105,.055,.149,top)
      if(look.pony||look.bun)oval(0,b+.694,forward+.134,.044,look.pony?.101:.05,.044,hair,.29)
      for(const side of [-1,1]){
        const {hip,knee}=pose.legs[side===-1?0:1]
        const ky=b-thigh*cos(hip),kz=-thigh*sin(hip)
        const bend=hip+knee
        const footY=ky-shin*cos(bend),footZ=kz-shin*sin(bend)
        oval(side*.095,(b+ky)*.5,kz*.5,.085,.258,.093,jeans,hip)
        oval(side*.095,(ky+footY)*.5,(kz+footZ)*.5,.062,.256,.071,running?skin:jeans,bend)
        if(running)oval(side*.095,footY+.072*cos(bend),footZ+.072*sin(bend),.049,.133,.055,white,bend)
        oval(side*.095,footY-.042,footZ-.056,.063,.058,.141,white)
        const arm=.143-hip*.96
        const elbow=arm+(running?1.09:.27)
        const y=b+.447-.307*cos(arm),z=forward-.307*sin(arm)
        oval(side*.203,y+.158*cos(arm),z+.158*sin(arm),.074,.202,.079,look.jacket?pattern===0?0x99403d:white:top,arm)
        oval(side*.228,y-.15*cos(elbow),z-.15*sin(elbow),.057,.173,.057,look.tee?skin:top,elbow)
        oval(side*.237,y-.333*cos(elbow),z-.333*sin(elbow),.035,.083,.046,skin,elbow)
      }
    })
  }
  for(const i of [-1,1]){
    const edge:Point[]=[[i*20,2],[i*17.4,-3],[i*15,-10],[i*10,-16],[i*5,-20],[i*4,-31],[i*4,-46]]
    person(i<0?1:3,edge,i<0?.205:.36)
    if(i<0)person(0,edge.map(([x,z])=>[x+1.12,z]),.209)
    person(i>0?4:5,[[i*3,-28],[i*5.8,-43],[i*8.7,-56],[i*10,-68]],i<0?.4:.03,1.04)
    person(i>0?6:2,[[i*46,-61],[i*46,-110],[i*45,-151],[i*42.2,-185]],.32,1.35)
    person(i>0?3:7,[[i*11,-199],[i*11,-210],[i*9.5,-221]],.02,1.14)
    person(i>0?7:1,[[i*8.14,69],[i*8.11,60],[i*7.56,52],[i*7.47,33]],i>0?.21:.47)
    person(i>0?2:6,[[i*40,9],[i*56,10],[i*96,10]],i>0?.30:.82)
  }
  // Promenade along the outer ring, leaving the four crossing paths clear.
  const promenade=(side:number):Point[]=>[
    ...arc(16.02,side*2.924,side*.395,0,0,28),
    [side*4.4,-17.6],[side*2.85,-23],[side*2.73,-34]
  ]
  person(4,promenade(-1),.077,1.07)
  person(2,promenade(1).reverse(),.744,1.3)
  person(6,[[-28,-85],[-9,-85],[9,-85],[18,-85]],.325)
  person(7,[[-28,-85],[-9,-85],[9,-85],[18,-85]],.302)
  person(1,[[33,-168],[10,-168],[-12,-168],[-29,-168]],.08)
  person(4,[[25,-194],[3,-194],[-26,-194]],.278)
  person(5,[[8,-120],[0,-114],[-9,-114]],.43)
  // Two separate paths on the sky garden pass either side of the skylight.
  // Their base height is also used by the avoidance and reachability tests.
  for(const side of [-1,1]){
    const path:Point[]=[[-43,0],[-20,0],[-11,0],[-9,.25],[-8,3.78],[-5,6.27],[0,6.91],[5,6.27],[8,3.78],[9,.25],[11,0],[20,0],[43,0]]
      .map(([x,d])=>[x*side,deck.z+side*d])
    person(side===1?6:0,path,side===1?.33:.56,1.16,false,deck.y)
  }
  person(1,[[119,-4.56],[146,-4.6],[169,-4.61],[194,-4.48]],.197,1.13)
  person(2,[[119,-3.66],[146,-3.69],[169,-3.68],[194,-3.57]],.193,1.13)
  person(5,[[191,-3.15],[160,-3.21],[131,-3.185]],.39,1.28)
  person(0,[[132,27.9],[132,36.5],[132,46.5],[132,61.94]],.4,1.233)
  person(1,[[150,-104],[186,-104],[216,-103],[232,-103],[241,-106]],.9,1.17)
  person(6,[[223.1,-34],[227.43,-48],[229.1,-82],[230.4,-105],[232.5,-160],[238.7,-193]],.49,1.35)
  person(0,[[236,-122],[248,-129],[263,-130],[282,-130],[308,-131],[343,-129],[369,-122]],.36,1.26)
  person(3,[[271,-71],[269,-54],[248,-47],[220,-45],[190,-45],[154,-45]],.19,1.16)
  person(5,[[264,-48],[295,-60],[332,-72],[356,-68],[392,-47]],.59,1.26)
  for(const j of [0,1,2]){
    const r=field.radius+field.lane*(1.5+j*2)
    person(j+2,lanePath(r,true).reverse(),[.112,.51,.034][j],3.48+j*.36,true)
  }
  return (dt:number,t:number,x:number,z:number,level:number)=>{
    count=visible=0
    closest=4.74
    s.greeting=undefined
    for(const job of jobs)job(dt,t,x,z,level)
    mesh.count=count;contact.count=visible
    for(const m of [mesh,contact]){
      m.visible=m.count>0
      m.instanceMatrix.needsUpdate=true
      if(m.instanceColor)m.instanceColor.needsUpdate=true
    }
  }
}

function swan(scene:T.Scene,location:number,side:number,phase:number,wake:T.Vector3){
  const root=new T.Group()
  root.name='Black swan'
  // A single feathered body and a separate neck can nod independently.
  const paint=new T.MeshPhongMaterial({vertexColors:true,specular:0x393940,shininess:15})
  const pieces:T.BufferGeometry[]=[]
  const black=0x1f212a
  const piece=(geo:T.BufferGeometry,col:number)=>{
    const pos=geo.getAttribute('position'),c=new T.Color(col)
    const colors=new Float32Array(pos.count*3)
    for(let i=0;i<pos.count;i++)c.toArray(colors,i*3)
    geo.setAttribute('color',new T.BufferAttribute(colors,3))
    pieces.push(geo)
  }
  const ellipse=(col:number,pt:V3,r:V3,pitch=0,yaw=0,small=false)=>{
    const g=new T.SphereGeometry(1,small?8:15,small?5:10)
    g.scale(...r);g.rotateX(pitch);g.rotateY(yaw);g.translate(...pt)
    piece(g,col)
  }
  const mount=()=>{
    const model=new T.Mesh(mergeGeometries(pieces,false),paint)
    model.castShadow=model.receiveShadow=true
    root.add(model)
    pieces.length=0
    return model
  }
  ellipse(black,[0,.051,.011],[.228,.205,.461])
  ellipse(0x272935,[0,.12,.266],[.148,.12,.322],-.242)
  const rng=random(40+location)
  for(const i of [-1,1]){
    ellipse(0xe9e5db,[i*.176,.129,.257],[.041,.039,.201],-.24,-i*.22)
    for(let j=0;j<12;j++){
      const t=j/12
      const col=j%2?0x2e303a:0x272932
      ellipse(col,[i*(.191-.136*t),.116+.116*t,.13+.142*t],[.058,.077,.263-.07*t],-.15-.32*t,-i*.19,true)
    }
    for(let j=0;j<21;j++){
      const t=rng()
      ellipse(j%3?0x242530:0x3d3e47,[i*(.134+.044*sin(j)),.162+t*.059,.006+t*.295],[.046,.042,.085+.046*t],-.21-t*.64,-i*rng()*.21,true)
    }
  }
  mount()
  const curve=new T.CatmullRomCurve3([[0,.083,-.229],[0,.196,-.334],[0,.29,-.339],
    [0,.495,-.253],[0,.655,-.275],[0,.736,-.363],[0,.725,-.482]].map(p=>new T.Vector3(...p)))
  const tube=new T.TubeGeometry(curve,32,.048,10)
  const {position,uv}=tube.attributes
  for(let i=0;i<position.count;i++){
    const t=uv.getX(i),center=curve.getPointAt(t)
    const width=.98+1.846*Math.exp(-t*8.3)+.33*t**9
    const p=new T.Vector3().fromBufferAttribute(position,i).sub(center).multiplyScalar(width).add(center)
    position.setXYZ(i,p.x,p.y,p.z)
  }
  tube.computeVertexNormals()
  piece(tube,black)
  ellipse(0x1b1c25,[0,.734,-.449],[.067,.072,.107],-.08)
  ellipse(0xc83d30,[0,.688,-.577],[.037,.031,.096],-.409)
  ellipse(0xfde0ce,[0,.661,-.635],[.031,.023,.017],-.409)
  ellipse(0x8a2724,[0,.646,-.659],[.027,.015,.023],-.372)
  for(const i of [-1,1]){
    ellipse(0xcf9d6a,[i*.053,.736,-.507],[.009,.012,.014],0,0,true)
    ellipse(0x191522,[i*.06,.737,-.509],[.007,.01,.01],0,0,true)
  }
  const head=mount()
  scene.add(root)
  root.scale.setScalar(.961+.071*side)
  const positionAt=(a:number)=>{
    const q=location+cos(a)*3.2
    const {x,w}=river(q)
    return [x+side*w*.39+sin(a)*1.34,-q]
  }
  return (time:number,x:number,z:number)=>{
    if(hypot(x,z+location)>69){root.visible=false;wake.set(500,500,0);return}
    root.visible=true
    const a=time*.105+phase
    const [u,v]=positionAt(a),[nextX,nextZ]=positionAt(a+.013)
    root.position.set(u,.078+.008*cos(time*2.17+phase),v)
    root.rotation.y=Math.atan2(u-nextX,v-nextZ)
    root.rotation.z=.026*sin(time*1.61+phase)
    head.rotation.y=.148*sin(a*4.8)+.095*cos(a*9.)
    head.rotation.x=.041*sin(a*8.1)-.59*max(0,sin(time*.326+phase))**21
    wake.set(u,v,root.rotation.y)
  }
}

export function campusLife(s:Site,scene:T.Scene){
  const people=students(s,scene)
  const cafe=studyGroup(s,scene)
  const library=quietStudy(s,scene)
  const team=training(s,scene)
  const dogs=roboDogs(s,scene,attachIrradiance)
  s.robodogs=dogs.directory
  const swans=[swan(scene,76,1,.6,s.swans[0]),swan(scene,75,-1,1.74,s.swans[1]),swan(scene,154,-1,2.95,s.swans[2])]
  return (dt:number,t:number,x:number,z:number,level:number)=>{
    people(dt,t,x,z,level)
    cafe(t,x,z)
    library(t,x,z)
    dogs.update(dt,t,x,z,level)
    for(const glide of swans)glide(t,x,z)
    return team(dt,t,x,z)
  }
}
