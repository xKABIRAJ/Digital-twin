import { type Site, tint } from './geometry.ts'
import type { Plants } from './plants.ts'
import { PI, arc, rect, ellipse, random, type Point } from './plan.ts'
import { gateSign } from './gate.ts'
import { painted } from './materials.ts'

type Lamp=(s:Site,x:number,z:number,h?:number,yaw?:number)=>void
type Bollard=(s:Site,x:number,z:number)=>void
const front=60,width=9.86,white=0xf5f5f1,silver=0xc8cfd0,trim=0x7e8888,rubber=0x354142

function stoneWall(s:Site){
  // The campus name is on a single, low stone plinth on the sundial axis.
  // The front hangs slightly proud of the recessed grey kick course.
  const seed=random(5798)
  s.box(0,1.07,front,width,2.14,.718,0xdadbd6,0,s.m.stone)
  s.box(0,.137,front,width+.044,.252,.831,0xb4b7b3,0,s.m.stone)
  s.box(0,.257,front,width-.135,.045,.852,trim,0,s.m.metal,false)
  s.box(0,2.171,front,width+.046,.069,.951,0xf6f6f1,0,s.m.stone)
  const pieces=33,pitch=width/pieces
  for(let j=0;j<pieces;j++){
    const x=-width/2+pitch*(j+.5)
    const stone=tint(0xf2f2ee,.951+seed()*.064)
    s.box(x,1.206,front,pitch-.003,1.894,.938,stone,0,s.m.stone)
    if(j%3!==2){
      const n=1+Math.floor(2*seed())
      for(let k=0;k<n;k++){
        const length=.18+seed()**2*1.4
        s.box(x+pitch*(k-.5)*.42,2.147-length*.5,front+.47,.018+seed()*.022,length,.003,0xdfdfda,0,s.m.solid,false)
      }
    }
  }
  const plaque=gateSign(s)
  plaque.position.set(0,1.191,front+.474)
  plaque.name='Main entrance · 香港科技大学（广州）'
  s.root.add(plaque)
  s.collision.box(0,front,width+.08,1.06,2.24)
  s.map('building',rect(0,front,width,1.18))
  for(let i=-2;i<=2;i++){
    s.box(i*1.936,2.124,front+.484,.935,.021,.046,0xe6e8df,0,s.m.metal,false)
    s.box(i*1.936,2.113,front+.487,.89,.009,.039,0xfff5d9,0,s.m.lamp,false)
  }
  s.lightPool(0,front+1.13,12.63,5.33,.097,0,0xffd4a6)
  s.shade(0,front,13.8,2.27,.061,0,0x1b1621)
}

const motorFace=()=>painted(196,460,c=>{
  c.fillStyle='#f7f8f3';c.fillRect(0,0,196,460)
  c.fillStyle='#28313f';c.fillRect(14,15,168,89)
  for(let j=0;j<3;j++){
    c.beginPath();c.moveTo(16,116+j*111);c.lineTo(98,192+j*111);c.lineTo(180,116+j*111)
    c.lineWidth=31;c.strokeStyle='#216bb6';c.stroke()
  }
  c.fillStyle='#df8b41'
  for(let i=0;i<18;i++)c.fillRect(24+i*8,42,4,14)
})

function slidingGates(s:Site){
  const face=motorFace()
  const brass=0xc28c3d
  const motor=(x:number)=>{
    s.box(x,.854,front,.506,1.526,.681,silver,0,s.m.metal)
    s.box(x,.123,front,.542,.148,.709,rubber)
    s.box(x,1.603,front,.517,.055,.694,trim,0,s.m.metal,false)
    s.label(face,x,.896,front+.343,.431,1.19,0,true)
    s.collision.box(x,front,.52,.704,1.63)
  }
  for(const side of [-1,1]){
    const start=side*(width/2+.093),pitch=side*.294
    const end=start+pitch*6
    for(let i=0;i<=6;i++){
      const x=start+pitch*i
      // Two parallel frames, scissor links, pins, casters and zinc caps.
      s.box(x,1.527,front,.09,.079,.573,silver,0,s.m.metal,false)
      s.box(x,1.569,front,.078,.021,.37,0x9ba768,0,s.m.metal,false)
      for(const sign of [-1,1]){
        const z=front+sign*.23
        s.box(x,.852,z,.068,1.427,.085,silver,0,s.m.metal)
        s.box(x-side*.034,.868,z,.019,1.361,.092,trim,0,s.m.metal,false)
        s.box(x,.216,z,.09,.231,.097,0x335671,0,s.m.metal,false)
        s.sphere(x,.104,z,.075,.087,.042,rubber,0,s.m.solid,false)
        s.sphere(x,.104,z+.024*sign,.046,.052,.037,brass,0,s.m.metal,false)
        if(i<6){
          for(const k of [-1,1]){
            const v=z+sign*(.051+.014*k)
            s.rod([x,.847-.534*k,v],[x+pitch,.847+.534*k,v],.023,0xeaebe6,s.m.metal,false)
          }
          s.sphere(x+pitch*.5,.847,z+sign*.085,.043,.044,.021,trim,0,s.m.metal,false)
        }
      }
    }
    s.collision.box((start+end)/2,front,6*Math.abs(pitch)+.06,.584,1.577)
    motor(end+.291*side)
    motor(10.99*side)
    s.map('building',rect(side*6.066,front,2.173,.686))
    for(const x of [7.89,9.99]){
      s.cylinder(x*side,.071,front,.112,.08,trim,.112,0,s.m.metal,false)
      s.cylinder(x*side,.119,front,.088,.022,0xe9e9df,.088,0,s.m.metal,false)
    }
  }
}

function street(s:Site,p:Plants){
  const blue=0x125bb5
  const wall=0xd4d4cb
  const road=rect(155.5,82.6,549,11.76)
  s.ground(road,.021,0x90969c,s.m.road)
  s.map('road',road)
  const sign=painted(1024,320,c=>{
    c.fillStyle='#fcfdf7';c.fillRect(0,0,1024,320)
    c.fillStyle='#0760b9';c.fillRect(0,0,1024,217)
    c.textAlign='center';c.font='bold 64px Arial';c.fillStyle='#fff';c.fillText('Du   xue   Rd',512,193)
    c.font='bold 120px "PingFang SC","Microsoft YaHei",sans-serif'
    c.fillText('笃  学  路',512,124)
    for(const side of [-1,1]){
      const x=512+side*283
      c.fillStyle='#0760b9';c.font='bold 45px "PingFang SC","Microsoft YaHei",sans-serif'
      c.fillText(side===1?'东涌大道':'盛学路',x,268)
      c.font='24px Arial'
      c.fillText(side===1?'Dongchong Ave':'Shengxue Rd',x,307)
      c.beginPath();c.arc(512+side*412,267,39,0,2*PI);c.fill()
      c.fillStyle='#fff';c.font='bold 55px sans-serif';c.fillText(side===1?'东':'西',512+side*412,287)
    }
  })
  const x=-14.3,z=74.38
  s.cylinder(x,1.441,z,.067,2.876,white)
  s.cylinder(x,.11,z,.143,.22,trim)
  s.box(x,2.817,z,2.59,.829,.086,blue,0,s.m.metal)
  s.label(sign,x,2.817,z+.045,2.58,.821,0,true)
  s.label(sign,x,2.817,z-.045,2.58,.821,PI,true)
  s.collision.circle(x,z,.1,3.23)
  s.collision.box(x,z,2.62,.143,3.245,0,2.388)
  // Interrupted centre line and a short zebra crossing at the front plaza.
  for(let k=-115;k<429;k+=5.83){
    if(Math.abs(k)<17||Math.abs(k-114)<7)continue
    for(const v of [-1,1])s.box(k,.032,82.6+v*2.93,2.42,.008,.112,white,0,s.m.solid,false)
  }
  for(const v of [-1,1]){
    for(const [a,b] of [[-119,-15.7],[15.7,109],[119,429]]){
      s.box((a+b)/2,.031,82.6+.102*v,b-a,.008,.091,0xffcc52,0,s.m.solid,false)
      s.box((a+b)/2,.108,82.6+v*5.88,b-a,.199,.261,curb,0,s.m.solid,false)
    }
    for(let i=0;i<17;i++)s.box(v*13.2,.034,77.22+i*.671,3.21,.013,.373,white,0,s.m.solid,false)
  }
  for(let j=-14;j<=14;j++)s.box(j*.684,.047,77.55,.37,.009,2.34,white,0,s.m.solid,false)
  // A low curved garden wall returns from the two pedestrian gates.
  for(const side of [-1,1]){
    const ring:Point[]=arc(27,0,1.09,0,86.52,35).filter(([x])=>x>11.14).map(([x,z])=>[side*x,z])
    ring.unshift([side*11.25,60],[side*11.33,62])
    ring.push([side*29,74],[side*68,74],[side*108,74])
    s.map('building',ring.slice(0,-2).concat([...ring.slice(0,-2)].reverse().map(([x,z])=>[x,z-.66])))
    s.collision.path(ring,2.29,.48,false)
    for(let i=1;i<ring.length;i++){
      const a=ring[i-1],b=ring[i]
      const h=Math.min(1.073,.733+i*.056)
      s.segment(a,b,h/2,h,.426,wall,s.m.stone,true,.031)
      s.segment(a,b,h,.075,.505,white,s.m.solid,false,.04)
      const len=Math.hypot(b[0]-a[0],b[1]-a[1]),n=Math.ceil(len/.198)
      for(let j=0;j<n;j++){
        const x=a[0]+(b[0]-a[0])*j/n,z=a[1]+(b[1]-a[1])*j/n
        s.box(x,h+.613,z,.052,1.261,.11,0xb7bdb8,0,s.m.metal,false)
      }
      s.segment(a,b,h+1.059,.06,.086,silver,s.m.metal,false)
    }
    for(let k=0;k<22;k++)p.bush(side*(15+.442*k),62.82+k*.396,1.69,.04,k%3?0x658944:0x8d9948)
    for(let k=0;k<62;k++)p.bush(side*(24+k*1.36),72.4,1.81,.033)
    for(let j=0;j<4;j++)p.flowerPath([[side*(27+j*.346),72.64],[side*(59+j*.346),72.91]],1.1,0xe8436e,1.27,.033)
    // South side of the residential perimeter, with a separate driveway.
    for(let i=0;i<9;i++){
      const u=side*(33+i*9.2)
      p.tree(u,68.64,6.6+i%4,i%4===1,true)
    }
  }
  s.collision.box(271,69,306,.28,1.73)
  s.box(271,.181,69,306,.362,.379,wall)
  for(const y of [.53,1.66])s.box(271,y,69,306,.061,.082,trim,0,s.m.metal,false)
  for(let k=0;k<=612;k++)s.box(118+k*.5,1.013,69,.047,1.38,.064,trim,0,s.m.metal,false)
}
const curb=0xc2c5be

export function mainEntrance(s:Site,p:Plants,lamp:Lamp,bollard:Bollard){
  const rng=random(314572)
  const lawn=(shape:Point[],y=.033)=>{
    s.ground(shape,y,0xafd071,s.m.lawn)
    s.map('lawn',shape)
  }
  // Alternating grey granite slabs fill the broad apron between Duxue
  // Road and the gates. The planting square is flush with the paving.
  const apron=rect(0,67.59,23.3,17.4)
  s.ground(apron,.043,0xc7cacf,s.m.granite)
  s.map('path',apron)
  for(let i=0;i<32;i++){
    for(let j=-12;j<=12;j++){
      const x=(j+(i%2)*.46)*.922,z=59.44+i*.526
      if(Math.abs(x)>11.03)continue
      const value=tint(i%6===3?0xc5c8c6:0xb6bfc0,.817+.431*rng())
      s.batch(s.m.granite,x,z,false).floor(rect(x,z,.919,.521),.045,value)
    }
  }
  const grass=rect(0,69.61,6.42,5.97)
  lawn(grass,.054)
  s.line(grass,.059,.052,.091,curb,s.m.solid,true,false)
  for(const side of [-1,1]){
    const lot=rect(side*59,43.67,94,36.9)
    lawn(lot)
    const bank=ellipse(side*43,66.83,16.9,5.47,32)
    lawn(bank)
    const path=rect(side*57.1,39.56,95,3.6,side*.17)
    s.ground(path,.069,0xf9f8f5,s.m.paving)
    s.map('path',path)
    for(let i=0;i<18;i++){
      const a=side*(15+rng()*88),b=26+rng()*31
      if(Math.abs(b-39.56+(Math.abs(a)-57)*.171)>2.78)p.tree(a,b,5.57+rng()*4.56,i%4===0,Math.abs(a)>52)
    }
    const island=rect(side*3.63,43.74,2.37,29.04)
    lawn(island,.049)
    s.line(island,.062,.123,.091,curb,s.m.solid,true,false)
    for(let i=0;i<5;i++){
      const z=31.54+6.16*i
      p.palm(side*3.66,z,6.94+rng()*1.06)
      for(let j=-2;j<=2;j++)p.rushes(side*(3.66+j*.283),z-.524,.36+rng()*.25,.062)
    }
    for(const z of [31.34,40.77,47.74,54.06,58.89]){
      const x=side*(12.74+rng()*.68)
      p.tree(x,z,6.33+rng()*2.72,z>46)
      p.bush(x,z-1.1,1.65,.048)
    }
    for(let k=0;k<4;k++)bollard(s,side*5.59,30+k*7.52)
    for(const z of [32.7,47.2])lamp(s,side*10.33,z,5.319)
    for(const z of [51.56,55.78,59.76]){
      p.tree(side*(18.53+rng()*8),z,7.9+rng()*2.69,true)
    }
    p.flowerPath([[side*12.11,52.17],[side*12.07,59.12],[side*18.12,62.09]],.96,0xda3869,.68,.036)
    for(let i=0;i<5;i++)lamp(s,side*(25+19*i),75.16,6.44,-side*PI/2)
  }
  stoneWall(s)
  slidingGates(s)
  street(s,p)
}
