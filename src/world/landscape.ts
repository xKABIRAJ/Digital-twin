import { boundary } from './boundary.ts'
import { court, residence } from './residences.ts'
import { setupTable } from './terrace.ts'
import { fringe, woodWalk } from './waterfront.ts'
import { bench } from './furniture.ts'
import { Site, rotated } from './geometry.ts'
import { Plants } from './plants.ts'
import { TAU, PI, polar, abs, sin, cos, arc, rect, sector, ellipse, type Point, min, max, river, bridges, random, lerp } from './plan.ts'
import { mainEntrance } from './entrance.ts'

const metal=0x354952, wood=0xae6237, kerb=0xdad6c9
let rand=random(585)
function grass(s:Site,pts:Point[],color=0xb2d575,height=.05) {
  s.ground(pts,height,color,s.m.lawn)
  s.map('lawn',pts)
}
function flowerbed(s:Site,pts:Point[],height=.22){
  s.slab(pts,.001,height,0x708645,0xd4cdbf,s.m.faces,false)
  s.line(pts,height,.045,.14,kerb,s.m.solid,true,false)
  grass(s,pts,0xa1c857,height+.006)
  s.collision.path(pts,height,.17)
}
function lamp(s:Site,x:number,z:number,h=4.6,yaw=0) {
  const [u,v]=rotated(x,z,.45,0,yaw)
  s.cylinder(x,h*.5,z,.071,h,metal)
  s.cylinder(x,.25,z,.115,.5,metal)
  s.box(u,h,v,1.24,.118,.205,metal,yaw)
  s.box(u,h-.069,v,1,.035,.174,0xfff2dc,yaw,s.m.lamp,false)
  s.lamps.push([u,h-.06,v])
  s.lightPool(u,v,h*2.6,h*2.6,.059)
  s.shade(x,z,.93,.93,.062)
  s.collision.circle(x,z,.11,h)
}

function bollard(s:Site,x:number,z:number){
  s.cylinder(x,.32,z,.105,.64,metal)
  s.cylinder(x,.594,z,.108,.112,0xffeba6,.108,0,s.m.lamp)
  s.cylinder(x,.68,z,.116,.04,metal)
  s.lightPool(x,z,3.75,3.75,.062)
  s.collision.circle(x,z,.118,.7)
}

// Café terraces beside the oval teaching buildings, facing the central waterway.
function terrace(s:Site,x:number,z:number,yaw:number){
  const iron=0x34424a
  const at=(dx:number,dz:number)=>rotated(x,z,dx,dz,yaw)
  const paving=ellipse(x,z,1.91,1.83,32,yaw)
  s.ground(paving,.063,0xcec3b4,s.m.granite)
  s.map('path',paving)
  s.line(paving,.064,.039,.069,0xaaa08f,s.m.solid,true,false)
  s.cylinder(x,.84,z,.531,.061,0xbc7950,.531,yaw,s.m.timber)
  s.cylinder(x,.782,z,.523,.049,iron)
  s.cylinder(x,.422,z,.052,.818,iron)
  s.cylinder(x,.061,z,.294,.06,iron)
  s.shade(x,z,2.68,2.68,.07)
  s.collision.circle(x,z,.47,.88)
  const guests=z===-94?[2,4]:z===-144?[6,5]:[]
  for(const [index,angle] of [0,PI*.83,PI*1.48].entries()){
    const [cx,cz]=at(sin(angle)*.865,cos(angle)*.865)
    const a=yaw+angle
    const off=(dx:number,dz:number)=>rotated(cx,cz,dx,dz,a)
    for(const i of [-1,1]){
      const [u,v]=off(.19*i,.187)
      s.cylinder(u,.472,v,.019,.917,iron)
      const [fx,fz]=off(.19*i,-.187)
      s.cylinder(fx,.261,fz,.019,.479,iron)
    }
    for(let j=-2;j<=2;j++){
      const [u,v]=off(0,j*.088)
      s.box(u,.492,v,.468,.045,.076,j%2?wood:0xb67752,a,s.m.timber)
      for(const side of [-1,1]){
        const [hx,hz]=off(.188*side,j*.088)
        s.cylinder(hx,.515,hz,.005,.003,iron,.005,0,s.m.metal,false)
      }
    }
    for(const side of [-1,1]){
      const [u,v]=off(.19*side,0)
      s.box(u,.455,v,.031,.041,.43,iron,a,s.m.metal,false)
      s.box(u,.226,v,.026,.026,.368,iron,a,s.m.metal,false)
    }
    for(let j=0;j<2;j++){
      const [u,v]=off(0,.194)
      s.box(u,.787+j*.102,v,.463,.092,.046,wood,a,s.m.timber)
    }
    s.shade(cx,cz,.875,.875,.076,a,0x1d1920)
    s.collision.circle(cx,cz,.266,index<guests.length?1.45:.94)
    if(index<guests.length){
      const partner=index===0?-1:1
      s.tables.push({x:cx,z:cz,yaw:a,variant:guests[index],partner})
      s.collision.circle(...off(.47*partner,.066),.176,.52)
      s.shade(...off(.47*partner,.066),.76,.53,.081,a,0x201918)
      s.shade(cx,cz,.672,.649,.52,a,0x291f13)
    }
  }
  if(guests.length)setupTable(s,x,z,yaw,z===-94)
}
function road(s:Site,x:number,z:number,w:number,d:number,markings=true) {
  const outline=rect(x,z,w,d)
  s.ground(outline,.012,0x939ca1,s.m.road)
  s.map('road',outline)
  const east=w>d
  if(markings){
    for(let k=-max(w,d)/2;k<max(w,d)/2-3;k+=6){
      s.box(x+(east?k:0),.024,z+(east?0:k),east?2.71:.102,.011,east?.102:2.71,0xfbf6dd,0,s.m.solid,false)
    }
  }
}
function crosswalk(s:Site,x:number,z:number,across:boolean) {
  for(let j=-5;j<=5;j++){
    s.box(x+(across?j*.69:0),.032,z+(across?0:j*.69),across?.41:4.5,.007,across?4.5:.41,0xf6f4ec,0,s.m.solid,false)
  }
}

// Landscaping in the sunken circular plaza and the palm-lined entrance.
export function forecourt(s:Site,p:Plants){
  rand=random(585)
  s.ground(rect(155,-90,588,374),-.004,0xfbfaf8,s.m.paving)
  for(const side of [-1,1]){
    road(s,side*70,19,86,8.2)
    road(s,side*41,19,36,8.2,false)
    crosswalk(s,side*31,19,false)
    lamp(s,side*25.7,14,5.6,side===1?PI:0)
    lamp(s,side*24,-14,5.6,side===1?PI:0)
    lamp(s,side*11,-22,5)
    for(const j of [0,1,2]){
      const [a,b]=[[.38,1.32],[1.78,2.27],[2.51,2.91]][j]
      const ri=j===0?21.7:17.5,ro=j===0?25.1:20.22
      const bed=sector(ri,ro,side*a,side*b)
      flowerbed(s,bed,.24)
      p.flowerPath(arc(j===0?ri+.58:ro-.64,side*(a+.028),side*(b-.028)),1.18,j===1?0xffaa16:0xff4034,.62,.24)
      p.flowerPath(arc(j===0?ri+1.11:ro-1.12,side*(a+.039),side*(b-.038)),1.09,j===1?0xff6f11:0xff6870,.51,.24)
      const n=Math.ceil((b-a)*ro/.89)
      for(let k=0;k<n;k++){
        const [x,z]=polar(j===0?ro-1:ri+.54,side*(a+(b-a)*(k+.5)/n))
        p.bush(x,z,1.04+rand()*.49,.26,k%5?0x538033:0x82ac36)
      }
      if(j===0){
        for(let j=0;j<4;j++){
          const [x,z]=polar(23.9,side*(a+.134+j*.215))
          p.tree(x,z,5.7+rand()*3.1,false)
        }
      }
    }
    for(const t of [.85,1.14,1.92]){
      const [x,z]=polar(t===1.92?16.75:20.65,side*t)
      bench(s,x,z,-side*t,t===.85&&side>0?4:t===1.14&&side<0?2:undefined)
    }
    for(const a of [.3,1.36,1.825,2.36,2.81]){
      const [x,z]=polar(15.41,side*a)
      bollard(s,x,z)
    }
    // Two low raised beds frame the entrance path without blocking the axis.
    const bed=sector(23.8,27.2,side*2.43,side*3.003)
    flowerbed(s,bed,.25)
    p.flowerPath(arc(24.55,side*2.48,side*2.953),1.45,0xff3e55,.77,.24)
    p.flowerPath(arc(25.46,side*2.47,side*2.951),1.4,0xffb71a,.62,.24)
    for(let k=0;k<10;k++){
      const [x,z]=polar(26.02,side*(2.45+k*.056));p.bush(x,z,1.37,.25)
    }
    p.palm(side*6.29,23.7,7.87)
    p.tree(side*12.07,21.78,8.94,side<0)
    p.tree(side*16,10,7.73,side>0)
    p.palm(side*15.58,5.6,7.93+rand()*.25)
    p.tree(side*25.87,7.59,6.83)
    for(const angle of [.28,1.43]) {
      const [x,z]=polar(29.5,side*angle,0,3.4)
      p.palm(x,z,7.73)
    }
    for(let k=0;k<9;k++){
      const [x,z]=polar(30.7,side*(.36+k*.143),0,3.4)
      p.bush(x,z,1.92)
    }
    for(let k=0;k<9;k++){
      const x=side*(38+8.72*k)
      p.tree(x,12.28,6+rand()*1.6,k%6===2,true)
      if(k%2===0)lamp(s,x,23.7,5.1)
    }
  }
  // Entry boulevard and western lawn.
  grass(s,rect(-78.4,-18.22,48.7,56.4))
  s.ground(rect(-76,-17,3.6,60,.22),.064,0xf3f1ef,s.m.paving)
  for(let j=0;j<21;j++)p.tree(-55-rand()*47,-46+rand()*54,5.5+rand()*4.8,j%5===1,true)
  mainEntrance(s,p,lamp,bollard)
}

export function waterway(s:Site,p:Plants){
  const bankLeft:Point[]=[],bankRight:Point[]=[]
  for(let i=49;i<=238;i++){
    const r=river(i)
    bankLeft.push([r.left,-i]);bankRight.push([r.right,-i])
  }
  const outline=[...bankLeft,...[...bankRight].reverse()]
  s.map('canal',outline)
  s.water.floor(outline,.067,0xffffff)
  for(let side of [-1,1]){
    const bank=side===1?bankRight:bankLeft
    for(let j=1;j<bank.length;j++){
      const v=bank[j],u=bank[j-1]
      const onBridge=bridges.some(b=>abs(b+v[1]+.5)<2.49)
      if(!onBridge){
        s.collision.edge(u,v,.29,.2)
        if(woodWalk(s,side,u,v))continue
        const offset=side*.91
        s.ground([u,v,[v[0]+offset,v[1]],[u[0]+offset,u[1]]],.031,0xc8c7bd,s.m.granite)
        s.segment([v[0]+offset,v[1]],[u[0]+offset,u[1]],.034,.014,.035,0x87897d,s.m.solid,false,.01)
        s.segment(u,v,.061,.157,.39,0x9b9e99,s.m.stone,false,.04)
        if(j%6===0) {
          s.box(v[0],.15,v[1],.19,.04,.21,0xffdf92,0,s.m.lamp,false)
          s.lightPool(v[0]+side*.36,v[1],5,5,.08)
        }
      }
    }
    for(const z of [-54,-72,-78,-90,-152,-158,-181,-189,-228]){
      const x=river(-z).x+side*(12+rand()*6)
      const outline=ellipse(x,z,3.2,5.4,32,side*.4)
      grass(s,outline)
      p.tree(x,z,5+rand()*2.77,z===-189||z===-78)
      if(z===-72||z===-158||z===-181){
        bench(s,x-side*(z===-72?2.37:3.8),z,-side*PI/2,z===-72&&side<0?1:z===-181&&side>0?6:undefined)
        lamp(s,x+side*3.6,z,4.27)
      }
    }
    for(let k=0;k<7;k++){
      // Keep full-height trees and their lights on the open side of each
      // stair landing, clear of both the deck and the opposite stair rail.
      const z=k===3?-120+side*9.7:-60-k*21
      const x=side*(k===2&&side<0?36:37+sin(k*.6)*3)
      grass(s,ellipse(x,z,4.8,7.55,32,-.7))
      p.tree(x,z,6.8,k%5===1)
      for(let i=-1;i<=1;i++)p.bush(x+side*2.55,z+i*1.51,1.57)
      if(k%2===1)p.flowerPath(arc(4,0,2.99,x,z),1.6,0xb279ff,.71,.08)
      bench(s,x-side*5.11,z+3,-side*PI/2,side<0&&k===5?0:side>0&&k===1?5:undefined)
      lamp(s,x+side*5.5,z+2,5.5)
    }
    for(const z of [-47,-66,-87,-163,-184,-195]){
      bollard(s,river(-max(-238,min(-49,z))).x+side*9,z)
    }
  }
  riverside(s,p)
  fringe(s,p)
  for(const v of [49,238]){
    const q=river(v)
    s.collision.edge([q.left,-v],[q.right,-v],.2)
  }
  for(const b of bridges){
    const r=river(b)
    const left=min(river(b-3).left,r.left,river(b+3).left)-.74
    const right=max(river(b-3).right,r.right,river(b+3).right)+.74
    const mid=(left+right)/2
    const path=rect(mid,-b,right-left+.55,5.1)
    s.slab(path,.07,.11,0xcec9bf,0xbac1c1,s.m.faces,false)
    s.ground(path,.183,0xe6e5e2,s.m.granite)
    s.map('bridge',path)
    for(let side of [-1,1]){
      const z=-b+side*2.46,w=right-left
      s.box(mid,.23,z,w,.18,.154,0xacb4b6)
      s.box(mid,.32,z,w,.04,.132,0xffdb90,0,s.m.lamp,false)
      s.collision.box(mid,z,w,.17,.28)
    }
  }
}

function riverside(s:Site,p:Plants){
  const rng=random(46651)
  for(const [side,a,b] of [[-1,65,81],[1,69,81],[-1,91,109],[1,89,107],[-1,136,164],[-1,173,190],[1,179,190],[1,222,230],[-1,222,230]]){
    const inner:Point[]=[],outer:Point[]=[]
    for(let j=0;j<=26;j++){
      const t=j/26,z=lerp(a,b,t),r=river(z)
      const w=Math.pow(sin(PI*t),.47)
      const x=r.x+side*(r.w+6.45+cos(t*TAU+.38)*.37)
      inner.push([x-side*(2.65+.55*sin(TAU*t))*w,-z])
      outer.push([x+side*3.58*w,-z])
      if(j>1&&j<25){
        if(j%3===2&&w>.36&&!(side>0&&z>90&&z<107)&&!(side<0&&z>140&&z<151)){
          p.bush(x+side*1.71*w,-z,.78+.63*rng(),.043,j%2?0x618e35:0x84ad47)
        }
      }
    }
    const patch=[...inner,...outer.slice(1,-1).reverse()]
    grass(s,patch,0xadd679,.041)
    // Keep the edge flush when a planting island meets an existing tree lawn.
    s.line(inner,.032,.023,.06,0xbab79e,s.m.solid,false,false)
  }
  for(const [x,z,angle] of [[11.6,-94,.3],[11.4,-99,.65],[12.5,-104,.1],[-13.1,-148,.4],[-14.7,-144,.75],[24.2,-171.6,1.9]]){
    terrace(s,x,z,angle)
  }
}

// The axis of the administration arch opens onto a pair of planted banks.
// Leave a stone walk by the water and a wider promenade outside the trees.
export function canalEntrance(s:Site,p:Plants){
  const rng=random(34201)
  const tip=river(49)
  s.box(0,.061,-49,tip.w*2+.39,.157,.39,0x9b9e99,0,s.m.stone,false)
  s.box(0,.148,-48.99,.74,.021,.067,0xffdc98,0,s.m.lamp,false)
  s.lightPool(0,-48.7,5,3,.043)
  for(const side of [-1,1]){
    const at=(t:number,u:number):Point=>{
      const z=47.3+11.8*t
      const bank=river(max(49,z))
      const centre=bank.x+side*(bank.w+3.63+.41*sin(1.21*PI*t))
      const span=sin(PI*t)**.5*(1.79+.33*sin(t*TAU))
      return [centre+side*u*span,-z]
    }
    const outer=Array.from({length:37},(_,i)=>at(i/36,1))
    const inner=Array.from({length:35},(_,i)=>at((35-i)/36,-1))
    const edge=[...outer,...inner]
    grass(s,edge,0xadce71,.057)
    s.line(edge,.049,.056,.097,0xb9b6a5,s.m.solid,true,false)
    const [x,z]=at(side===1?.63:.525,.04)
    p.tree(x,z,side===1?6.1:7.3)
    for(let i=0;i<21;i++){
      const t=(i+1)/22
      const [a,b]=at(t,-.52+.24*sin(t*TAU))
      if(Math.hypot(x-a,z-b)>.81)p.bush(a,b,.593+.22*sin(t*PI)+rng()*.22,.052,i%4?0x72903a:0x9abe3e)
      for(let j=0;j<3;j++){
        const [u,v]=at(t-.033+j*.014,-.78+.12*rng())
        p.rushes(u,v,.31+.137*rng(),.044)
      }
      if(i<8||i>16){
        const [u,v]=at(t,.265)
        p.flower(u,v,PI/2,.82,.376+.136*rng(),i%3?0xffac33:0xff6831,.054)
      }
    }
    // Low colour on the outer edge of the existing garden, away from
    // the through path and the directory on the first bridge.
    for(let j=0;j<11;j++){
      const [u,v]=polar(2.48,(j/10-.5)*1.4+PI,side*15,-54)
      p.bush(u,v,.9+rng()*.42,.04,0x69904a)
    }
  }
}

export function perimeter(s:Site,p:Plants){
  road(s,.07,-236,238.45,7.2)
  road(s,-114,-106.6,7,251.6)
  road(s,114,-76,6.15,312)
  for(let i=0;i<8;i++){
    const x=132+(i%4)*18.4,z=i<4?-23:15
    residence(s,p,x,z,9+Math.round(rand()*4),i)
  }
  court(s,p)
  for(let j=0;j<4;j++){
    const x=132+18.4*j
    for(const z of [31,62])bollard(s,x-1.39,z)
    lamp(s,x-2.28,43.65,5.42)
    lamp(s,x+3.83,-.94,4.514)
  }
  for(const z of [-4,19,-43.6])crosswalk(s,114,z,true)
  for(const side of [-1,1]){
    for(let i=0;i<53;i++){
      const x=-113+i*10.37
      const z=side===1?94:-279
      p.tree(x,z,6.2+rand()*5.33,false,true)
    }
  }
  for(let k=0;k<29;k++)p.tree(-121,-230+k*10,5+rand()*4.5,false,true)
  s.ground(rect(104,-72,1320,1100),-.18,0xa5bc89)
  boundary(s,p)
  for(let j=0;j<8;j++){
    const z=-220.5+32.4*j
    lamp(s,-111.37,z,6.43,PI)
    lamp(s,118.26,z+.26,6.43,PI)
  }
  for(let j=0;j<9;j++)lamp(s,-97+j*35.36,-240.37,6.41,-PI/2)
  // The perimeter trees break up distant rooflines. Beyond the walks only
  // the skyline is modelled. No live map tiles or external requests.
  for(let j=0;j<121;j++){
    const t=j*5.7-200
    for(const side of [-1,1]){
      p.grove(t,side===1?114+rand()*13:-294-rand()*24,4+rand()*10)
      if(j<84)p.grove(side===1?459+rand()*19:-138-rand()*14,t-97,4+rand()*9)
    }
  }
  for(let i=0;i<33;i++)p.tree(-144+i*10,125+rand()*11,9+rand()*8,false,true)
  const skyline=random(43509)
  for(let j=0;j<55;j++){
    const a=j/55*TAU
    const [x,z]=polar(370+rand()*91+max(0,sin(a))*190,a,0,-67)
    const color=[0xccd1d2,0xb3bfc5,0x98abb8,0xe4dccf,0x94adc4][j%5]
    const n=1+Math.floor(rand()*3)
    const high=7+Math.round((j%3?14:23)*rand()**1.45)
    for(let k=0;k<n;k++){
      const w=13+rand()*11,h=(high+k)*3.13,d=14+rand()*9
      const u=x+cos(a)*29*k,v=z+sin(a)*29*k
      const yaw=j%2?0:.33
      s.box(u,h*.5,v,w,h,d,color,yaw,s.m.skyline,false)
      s.box(u,h+.26,v,w+.73,.68,d+.65,color,yaw,s.m.skyline,false)
      s.box(u,h+1.29,v,w*.62,2.5,d*.63,0xaebcc6,yaw,s.m.skyline,false)
      // Stagger service cores and parapets so neighbouring towers break
      // the horizon at different heights, including in the glass probes.
      if(skyline()>.24){
        const sign=skyline()>.5?1:-1
        const [cx,cz]=rotated(u,v,w*.286*sign,d*(skyline()-.5)*.54,yaw)
        const lift=1.54+skyline()*5.71
        s.box(cx,h+lift*.5,cz,w*.323,lift,d*.42,color,yaw,s.m.skyline,false)
        s.box(cx,h+lift,cz,w*.348,.436,d*.45,0x708797,yaw,s.m.skyline,false)
      }
      if(skyline()>.36){
        for(const side of [-1,1]){
          const [ax,az]=rotated(u,v,w*.396*side,d*.476,yaw)
          s.box(ax,h*.508,az,w*.126,h*1.027,d*.134,0xecdfcb,yaw,s.m.skyline,false)
        }
      }
      if((j+k)%3!==1){
        const [a,b]=rotated(u,v,w*.33,-d*.28,yaw)
        s.box(a,h*.52,b,w*.29,h*1.061,d*.51,0x8296a7,yaw,s.m.skyline,false)
        for(let i=1;i<high/3;i++){
          s.box(u,9.39*i,v,w+.54,.44,d+.57,0xc5c6bf,yaw,s.m.skyline,false)
        }
      }
    }
  }
}
