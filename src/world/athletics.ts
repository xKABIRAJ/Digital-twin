import * as T from 'three'
import { type Site, type V3, rotated } from './geometry.ts'
import { PI, TAU, field, onField, oval, outside, rect, arc, sin, cos, ellipse, type Point } from './plan.ts'
import { attachIrradiance } from './irradiance.ts'
import { painted } from './materials.ts'
import { bleachers } from './stand.ts'
import { sportsCourts, meshFence } from './courts.ts'

const white=0xfafaf1,galvanised=0xbec5c3,navy=0x163c60,paint=0xfffaf1
const {yaw,radius,half,lane,lanes,width,length,scale}=field
const point=(u:number,y:number,v:number):V3=>{
  const [x,z]=onField(u,v)
  return [x,y,z]
}
const patch=(u:number,v:number,w:number,d:number)=>rect(...onField(u,v),w,d,yaw)

function markings(s:Site){
  // Field paint is a strip, so the lane edges do not cast little box shadows.
  const surface=s.batch(s.m.faces,field.x,field.z,false)
  for(let k=0;k<=lanes;k++){
    const r=radius+k*lane
    const a=oval(r-.024),b=oval(r+.024)
    for(let i=0;i<a.length;i++){
      const n=(i+1)%a.length
      const v=([x,z]:Point):V3=>[x,.055,z]
      surface.quad(v(a[i]),v(b[i]),v(b[n]),v(a[n]),paint)
    }
  }
  const digits=painted(1536,352,c=>{
    c.fillStyle='#fff9ec'
    c.font='bold 226px Arial'
    c.textBaseline='middle';c.textAlign='center'
    for(let i=0;i<lanes;i++){
      c.fillText(String(i+1),(i+.5)*192,179,122)
      c.fillRect(i*192+72,44,48,13)
    }
    c.fillRect(0,0,1536,16)
  })
  for(const side of [-1,1]){
    // Extended home straight, relay marks, and staggered starts into the turn.
    const z=side*(half-1.57)
    const label=s.label(digits,...point(side*(radius+outside)/2,.062,z),lanes*lane,1.31)
    label.rotation.set(-PI/2,yaw+(side<0?PI:0),0,'YXZ')
    attachIrradiance(label.material,s.m.uniforms,'actor')
    for(let i=0;i<lanes;i++){
      const r=radius+lane*(i+.5)
      const a=i*TAU*lane/r
      const local=(v:number):Point=>onField(side*v*cos(a),side*(half+v*sin(a)))
      s.segment(local(r-lane/2),local(r+lane/2),.057,.006,.067,paint,s.m.solid,false)
      for(let j=-1;j<=1;j++)s.box(...point(side*r,.058,j*half*.88+side*1.53),.221,.007,.068,0xffcb54,yaw,s.m.solid,false)
      if(side===-1){
        s.box(...point(-r,.057,-half-6.94),lane-.036,.005,.049,paint,yaw,s.m.solid,false)
        for(let j=0;j<2;j++)s.box(...point(-r+.093*(j?1:-1),.057,-half-6.52),.031,.005,.34,paint,yaw+(j?.48:-.48),s.m.solid,false)
      }
    }
  }
  for(let i=0;i<=lanes;i++){
    const u=-radius-i*lane
    s.box(...point(u,.055,-half-4.07),.042,.006,8.14,paint,yaw,s.m.solid,false)
  }
  // Jump runways and sand pits at the opposite end to the campus lettering.
  for(const row of [0,1]){
    const z=-41-row*1.89
    for(const side of [-1,1]){
      s.ground(patch(side*16.8,z,5.24,1.74),.056,0xe8d3ab,s.m.granite)
      s.box(...point(side*12.8,.058,z),.21,.009,1,white,yaw,s.m.solid,false)
      s.box(...point(side*12.48,.058,z),.115,.009,1,navy,yaw,s.m.solid,false)
      s.box(...point(0,.055,z+.51*side),28.4,.008,.046,paint,yaw,s.m.solid,false)
    }
  }
  for(const sign of [-1,1])s.box(...point(0,.055,-46+.51*sign),23.25,.006,.044,white,yaw,s.m.solid,false)
  const words=painted(1536,512,c=>{
    c.fillStyle='#faf9ec'
    c.textAlign='center'
    c.font='bold 145px "PingFang SC","Microsoft YaHei",sans-serif'
    c.fillText('香港科大（广州）',768,333,1210)
    c.font='bold 142px Arial'
    c.fillText('H K U S T  ( G Z )',768,475,1150)
    c.lineWidth=13;c.strokeStyle=c.fillStyle
    c.beginPath();c.arc(768,53,38,0,TAU);c.fill()
    c.fillRect(688,95,160,9)
    c.fillRect(761,101,14,71)
    for(const side of [-1,1])for(const r of [38,59]){
      c.beginPath();c.moveTo(768+side*r,103)
      c.lineTo(768+side*r,137);c.quadraticCurveTo(768+side*r,137+r*.68,768,137+r*.78);c.stroke()
    }
    c.beginPath();c.moveTo(768,139);c.lineTo(803,191);c.lineTo(733,191);c.closePath();c.fill()
  })
  const lettering=s.label(words,...point(0,.066,44.7),23.42,9.9)
  lettering.rotation.set(-PI/2,yaw+PI,0,'YXZ')
  attachIrradiance(lettering.material,s.m.uniforms,'actor')
}

function pitch(s:Site){
  const w=width/2,d=length/2
  const stripe=length/16
  // Adjacent swathes share their edges and elevation. Overlapping sheets
  // shimmer at grazing angles and introduce a small step on each stripe.
  for(let i=0;i<16;i++){
    const start=-d+stripe*i-(i===0?.615:0)
    const end=-d+stripe*(i+1)+(i===15?.615:0)
    s.ground(patch(0,(start+end)/2,width+.47,end-start),.061,i%2?0x379538:0x79c63e,s.m.lawn)
  }
  const line=(points:Point[],loop=false)=>s.line(points,.074,.008,.098,white,s.m.solid,loop,false)
  line(patch(0,0,width,length),true)
  line([onField(-w,0),onField(w,0)])
  line(ellipse(field.x,field.z,9.15*scale,9.15*scale,60),true)
  const dot=(z:number)=>s.cylinder(...point(0,.075,z),.118,.009,white,.118,0,s.m.solid,false)
  dot(0)
  for(const end of [-1,1]){
    const goalLine=end*d,penalty=goalLine-end*11*scale
    for(const [x,depth] of [[20.16,16.5],[9.16,5.5]]){
      const front=goalLine-end*depth*scale
      line([onField(-x*scale,goalLine),onField(-x*scale,front),onField(x*scale,front),onField(x*scale,goalLine)])
    }
    dot(penalty)
    const curve=arc(9.15*scale,-.926,.926).map(([x,z])=>onField(x,penalty+end*z))
    line(curve)
    for(const side of [-1,1]){
      const u=w*side
      line(arc(.71,0,PI/2).map(([a,b])=>onField(u-side*a,goalLine+end*b)))
      s.cylinder(...point(u,.86,goalLine),.019,1.58,0xffee9e)
      s.collision.circle(...onField(u,goalLine),.025,1.66)
      s.batch(s.m.faces,field.x,field.z).quad(point(u,1.37,goalLine),point(u+.33,1.27,goalLine+.08),
        point(u+.37,1.56,goalLine+.074),point(u,1.66,goalLine),0xf35229,0xff982d)
    }
  }
}

function goals(s:Site){
  const net=painted(256,256,c=>{
    c.strokeStyle='#edf7ed';c.lineWidth=2.13
    for(let i=0;i<=8;i++){
      c.beginPath();c.moveTo(i*32,0);c.lineTo(i*32,256);c.stroke()
      c.beginPath();c.moveTo(0,i*32);c.lineTo(256,i*32);c.stroke()
    }
  })
  net.wrapS=net.wrapT=T.RepeatWrapping
  const weave=new T.MeshLambertMaterial({name:'Goal net',map:net,side:T.DoubleSide,alphaTest:.156,alphaToCoverage:true})
  attachIrradiance(weave,s.m.uniforms,'actor')
  const surface=(a:V3,b:V3,c:V3,d:V3,span:number,height:number)=>{
    const g=s.batch(weave,field.x,field.z,false),i=g.vertex(...a,white,0,0)
    g.vertex(...b,white,span,0);g.vertex(...c,white,span,height);g.vertex(...d,white,0,height)
    g.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  for(const end of [-1,1]){
    const line=end*length/2,rear=line+end*1.878,eave=line+end*.867
    const a=-3.66,b=3.66
    surface(point(a,.066,rear),point(b,.066,rear),point(b,2.41,eave),point(a,2.41,eave),8,2.85)
    surface(point(a,2.427,line),point(b,2.427,line),point(b,2.41,eave),point(a,2.41,eave),8,1)
    s.rod(point(a,2.46,line),point(b,2.46,line),.063,white)
    s.collision.box(...onField(0,line),7.54,.14,2.52,yaw,2.38)
    for(const u of [a,b]){
      s.cylinder(...point(u,1.25,line),.063,2.424,white)
      s.rod(point(u,2.45,line),point(u,2.41,eave),.031,galvanised)
      s.rod(point(u,.094,rear),point(u,2.41,eave),.036,galvanised)
      s.rod(point(u,.094,line),point(u,.094,rear),.047,white)
      s.collision.box(...onField(u,(line+rear)*.5),.126,2,2.49,yaw)
      surface(point(u,.066,line),point(u,.066,rear),point(u,2.41,eave),point(u,2.43,line),1.41,2.74)
    }
    s.rod(point(a,.092,rear),point(b,.092,rear),.045,white)
    s.rod(point(a,2.41,eave),point(b,2.41,eave),.026,white)
    s.collision.box(...onField(0,(eave+rear)*.5),7.38,.46,2.42,yaw)
  }
}

function floodlights(s:Site){
  for(const side of [-1,1])for(const end of [-1,1]){
    const u=side*35.2,v=end*34.8
    const [x,z]=onField(u,v)
    const angle=yaw-side*PI/2+end*side*.39
    const at=(w:number,h:number,d:number):V3=>{
      const [a,b]=rotated(x,z,w,d,angle)
      return [a,h,b]
    }
    s.cylinder(x,7.1,z,.145,14.2,galvanised,.145,yaw,s.m.metal)
    s.cylinder(x,.54,z,.218,1.08,galvanised)
    s.collision.circle(x,z,.224,15.8)
    for(let j=-1;j<=1;j++){
      s.box(...at(0,14.1+j*.731,0),3.75,.101,.13,navy,angle,s.m.metal)
      for(let i=-2;i<=2;i++){
        s.box(...at(i*.725,14.1+j*.731,.18),.637,.592,.28,navy,angle,s.m.metal)
        const face=at(i*.725,14.1+j*.731,.354)
        s.box(...face,.545,.49,.084,white,angle,s.m.lamp,false)
      }
    }
    s.rod(at(-1.4,13.27,0),at(0,12.06,0),.049,galvanised)
    s.rod(at(1.4,13.27,0),at(0,12.06,0),.049,galvanised)
    // The ground and runners already receive the stadium light field.
    // Local spill from the mast falls on the apron, away from lane markings.
    s.lightPool(x,z,9,9,.092,0,0x527596)
    s.instance(new T.PlaneGeometry(),s.m.glow,0xbde5ff,...at(0,14.1,.51),9,8,1,angle,0,0,false)
  }
}

export function sportsGround(s:Site){
  const apron=oval(outside+3.01)
  s.ground(apron,.029,0x44b998,s.m.road)
  s.ground(patch(-outside+4.1,0,12.4,78),.036,0x44b998,s.m.road)
  s.ground(oval(outside),.047,0xe94744,s.m.road)
  s.ground(patch(-(radius+outside)/2,-half-4.08,lane*lanes,8.26),.049,0xe94744,s.m.road)
  s.map('track',oval(outside))
  markings(s)
  pitch(s)
  goals(s)
  floodlights(s)
  const perimeter=(a:number,b:number,v:number)=>arc(outside+2.78,a,b,0,v).map(([u,z])=>onField(u,z))
  // The gaps at the two ends of the stand and on the river side are open.
  const fence=meshFence(s)
  fence([...perimeter(-1.18,PI/2,-half),onField(outside+2.78,-2.25)],1.68)
  fence([onField(outside+2.78,2.25),...perimeter(PI/2,PI+1.20,half)],1.68)
  bleachers(s)
  sportsCourts(s,fence)
}
