import * as T from 'three'
import { type Site, rotated, type V3 } from './geometry.ts'
import { type Point, field, behindStand as at, PI, rect, arc, ellipse, hypot } from './plan.ts'
import { painted } from './materials.ts'
import { attachIrradiance } from './irradiance.ts'

const green=0x165648,aluminium=0xb5c4ca,white=0xf6f5ea
export function meshFence(s:Site){
  // Diamond mesh for the wire fence. Crossbars and capped uprights remain
  // solid even when the mesh fades out in the distance.
  const texture=painted(128,128,c=>{
    c.strokeStyle='#ffffff'
    c.lineWidth=2.11
    for(let i=-4;i<9;i++){
      c.beginPath();c.moveTo(i*32,0);c.lineTo(i*32-128,128);c.stroke()
      c.beginPath();c.moveTo(i*32,0);c.lineTo(i*32+128,128);c.stroke()
    }
  })
  texture.wrapS=texture.wrapT=T.RepeatWrapping
  const wire=new T.MeshLambertMaterial({name:'Green chain link',map:texture,color:0x144738,
    side:T.DoubleSide,alphaTest:.39,alphaToCoverage:true})
  attachIrradiance(wire,s.m.uniforms,'metal')
  return (path:Point[],height:number)=>{
    s.collision.path(path,height,.092,false)
    let distance=0
    const post=(x:number,z:number)=>{
      s.cylinder(x,height*.5,z,.047,height+.12,green,.047,0,s.m.metal,false)
      s.cylinder(x,.114,z,.088,.228,aluminium,.088,0,s.m.solid,false)
    }
    const surface=s.batch(wire,...path[0],false)
    for(let i=1;i<path.length;i++){
      const [a,b]=path[i-1],[x,z]=path[i]
      const len=hypot(x-a,z-b),bays=Math.ceil(len/3.3)
      if(len<.001)continue
      for(let j=0;j<bays;j++)post(a+(x-a)*j/bays,b+(z-b)*j/bays)
      for(const h of [.133,height-.025])s.segment([a,b],[x,z],h,.051,.054,green,s.m.metal,false)
      const k=surface.vertex(a,.126,b,white,distance*2.32,0)
      surface.vertex(x,.126,z,white,(distance+len)*2.32,0)
      surface.vertex(x,height,z,white,(distance+len)*2.32,height*2.32)
      surface.vertex(a,height,b,white,distance*2.32,height*2.32)
      surface.indices.push(k,k+1,k+2,k,k+2,k+3)
      distance+=len
    }
    post(...path[path.length-1])
  }
}

function matchNet(s:Site){
  const net=painted(128,128,c=>{
    c.fillStyle='#faf5e9'
    for(let i=0;i<=8;i++){
      c.fillRect(0,i*16-1,128,2)
      c.fillRect(i*16-1,0,2,128)
    }
  })
  net.wrapS=net.wrapT=T.RepeatWrapping
  const mat=new T.MeshLambertMaterial({name:'Tennis net',color:0x1b3035,map:net,side:T.DoubleSide,
    alphaToCoverage:true,alphaTest:.292})
  attachIrradiance(mat,s.m.uniforms,'actor')
  return mat
}

function tennis(s:Site,mat:T.Material,x:number,z:number,angle:number){
  const at=(u:number,v:number)=>rotated(x,z,u,v,angle)
  const shape=rect(x,z,7.57,16.4,angle)
  s.ground(shape,.052,0x2479bf,s.m.road)
  s.map('court',shape)
  s.line(shape,.061,.007,.061,white,s.m.solid,true,false)
  const line=(a:number,b:number,c:number,d:number)=>s.segment(at(a,b),at(c,d),.061,.007,.052,white,s.m.solid,false)
  for(const i of [-1,1]){
    line(i*2.842,-8.19,i*2.842,8.19)
    line(-2.84,4.41*i,2.84,4.41*i)
    line(0,i*8.18,0,i*8.01)
    const [a,b]=at(i*4.19,0)
    s.cylinder(a,.551,b,.056,1.075,green)
    s.cylinder(a,1.092,b,.058,.075,aluminium)
  }
  line(0,-4.41,0,4.41)
  s.collision.box(x,z,8.44,.078,1.09,angle)
  const surf=s.batch(mat,x,z,false)
  const top=(u:number):V3=>{
    const [a,b]=at(u,0)
    return [a,.967+.09*(u/4.19)**2,b]
  }
  for(let j=-4;j<4;j++){
    const a=j*4.19/4,b=(j+1)*4.19/4
    const [l,h,m]=top(a),[p,t,q]=top(b)
    const k=surf.vertex(l,.084,m,white,a*2.25,0)
    surf.vertex(p,.084,q,white,b*2.25,0);surf.vertex(p,t,q,white,b*2.25,t*2.25);surf.vertex(l,h,m,white,a*2.25,h*2.25)
    surf.indices.push(k,k+1,k+2,k,k+2,k+3)
    s.rod(top(a),top(b),.031,white,s.m.solid,false)
  }
}
function basketball(s:Site,x:number,z:number){
  const outline=rect(x,z,18.9,10.2)
  s.ground(outline,.05,0x306e9b,s.m.road)
  s.map('court',outline)
  const line=(pts:Point[],loop=false)=>s.line(pts,.061,.006,.048,white,s.m.solid,loop,false)
  line(outline,true)
  line([[x,z-5.1],[x,z+5.1]])
  line(ellipse(x,z,1.35,1.35,24),true)
  for(const side of [-1,1]){
    const u=x+side*8.19
    const lane=rect(x+side*7.47,z,3.94,3.37)
    s.ground(lane,.055,0xe47667,s.m.road)
    line(lane,true)
    line(ellipse(x+side*5.52,z,1.24,1.24,30),true)
    line(arc(4.56,0,PI,0,0,36).map(([a,b])=>[u-side*a,z+b]))
    const post=x+side*10.23
    s.box(post,1.624,z,.245,3.2,.226,green)
    s.box(post,.84,z,.525,1.61,.443,0x196052)
    s.collision.box(post,z,.56,.49,3.23)
    s.rod([post,3.14,z],[u+side*.37,3.482,z],.092,green)
    s.rod([post,2.32,z],[u+side*.37,3.364,z],.068,green)
    s.box(u+side*.405,3.49,z,.095,1.068,1.82,0xe0e4dd)
    for(const k of [-1,1]){
      s.box(u+side*.346,3.315+.211*k,z,.018,.038,.619,0xd33d1b)
      s.box(u+side*.346,3.315,z+.296*k,.018,.421,.038,0xd33d1b)
    }
    s.box(u+side*.281,3.097,z,.197,.041,.131,0xba471c)
    for(const [i,[a,b]] of ellipse(u,z,.234,.234,12).entries()){
      const angle=(i+1)*PI/6
      s.rod([a,3.1,b],[u+.234*Math.sin(angle),3.1,z-.234*Math.cos(angle)],.016,0xe85527,s.m.metal,false)
      s.rod([a,3.1,b],[u+.14*Math.sin(angle),2.744,z-.14*Math.cos(angle)],.008,white,s.m.solid,false)
    }
  }
}
function lamp(s:Site,x:number,z:number,angle:number){
  s.cylinder(x,3.65,z,.077,7.3,aluminium)
  s.collision.circle(x,z,.105,7.46)
  s.box(x,7.14,z,1.58,.093,.17,green,angle,s.m.metal)
  for(const i of [-1,1]){
    const [a,b]=rotated(x,z,i*.43,.104,angle)
    s.box(a,7.28,b,.66,.32,.181,green,angle,s.m.metal)
    const [u,v]=rotated(a,b,0,.108,angle)
    s.box(u,7.255,v,.574,.255,.062,white,angle,s.m.lamp,false)
  }
  s.lightPool(...rotated(x,z,0,4.34,angle),14,13,.073,angle,0x425474)
}

export function sportsCourts(s:Site,fence:ReturnType<typeof meshFence>){
  const net=matchNet(s)
  // Three courts behind the grandstand, parallel to one another. Leave
  // an entrance at each end on the common walkway beside the seating.
  const edge=rect(...at(0,0),22.53,40.73,field.yaw)
  s.ground(edge,.041,0x46b38c,s.m.road)
  s.map('lawn',edge)
  fence([at(11.24,-17.73),at(11.24,-20.33),at(-11.24,-20.33),at(-11.24,20.33),at(11.24,20.33),at(11.24,17.73)],3.44)
  fence([at(11.24,-15.41),at(11.24,15.41)],3.44)
  for(const i of [-1,0,1])tennis(s,net,...at(0,13.381*i),field.yaw+PI/2)
  for(const i of [-1,1])for(const j of [-1,1])lamp(s,...at(i*10.9,j*6.68),field.yaw-i*PI/2)

  // Separate block between the academic buildings and the athletics track.
  const courts=rect(195,-159,45,81.82)
  s.ground(courts,.041,0x3b9672,s.m.road)
  s.map('lawn',courts)
  for(const i of [-1,0,1])tennis(s,net,195+13.71*i,-172.47,0)
  for(const j of [-1,1])for(const i of [-1,1])basketball(s,195+10.95*i,-145.68+j*5.91)
  for(let j=-2;j<=2;j++){
    const x=195+j*8.59
    const outline=rect(x,-191.68,6.11,12.3)
    s.ground(outline,.051,0x427da6,s.m.road)
    s.map('court',outline)
    for(const w of [4.75,6.11])s.line(rect(x,-191.68,w,12.3),.058,.008,.047,white,s.m.solid,true,false)
    for(const k of [-1,1])s.box(x,.058,-191.68+3.48*k,6.1,.008,.045,white,0,s.m.solid,false)
    s.box(x,.058,-191.68,.047,.008,12.27,white,0,s.m.solid,false)
    s.box(x,1.32,-191.68,6.48,.076,.047,white,0,s.m.solid,false)
    for(const k of [-1,1])s.cylinder(x+3.24*k,.703,-191.68,.044,1.395,green)
    s.collision.box(x,-191.68,6.57,.096,1.37)
  }
  for(const i of [-1,1]){
    tennis(s,net,195+i*11,-125.73,PI/2)
    const x=195+i*22.425
    fence([[x,-160.37],[x,-199.84],[195,-199.84]],3.11)
    fence([[x,-157.63],[x,-118.16],[195,-118.16]],3.11)
    for(const v of [-191,-173,-152,-132,-120])lamp(s,x-i*.26,v,-i*PI/2)
  }
}
