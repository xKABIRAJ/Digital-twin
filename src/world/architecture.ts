import * as T from 'three'
import { deck, edgeAt } from './elevation.ts'
import { Plants } from './plants.ts'
import { Site, rotated } from './geometry.ts'
import { arc, rect, sector, ellipse, polar, type Point, TAU, PI, sin, cos, abs, max, min, hypot, lerp } from './plan.ts'
import { lobby } from './lobbies.ts'
import { painted } from './materials.ts'

const ivory = 0xf7f3e9, rail = 0xbbc4c4, trim = 0x816349, frame = 0x202e38
const shadow = 0x736b5d, white = 0xf4f6f4, warm = 0xffe1a9

export function lettering(top:string,bottom='',color='#ffffff',bg=''){
  return painted(1024,256,c=>{
    if(bg) {c.fillStyle=bg;c.fillRect(0,0,1024,256)}
    c.fillStyle=color
    c.textAlign='center'
    c.textBaseline='middle'
    c.font='bold '+(bottom?116:152)+'px "PingFang SC","Microsoft YaHei",sans-serif'
    c.fillText(top,512,bottom?88:134,976)
    if(bottom){
      c.font='600 52px Arial,sans-serif'
      c.fillText(bottom,512,199,976)
    }
  })
}

// Rectangular glazing and metallic dividers. Local +z faces out of the building.
function curtain(s:Site,a:Point,b:Point,base:number,height:number,spacing:number,style:'academic'|'lobby'|'office'|'light'='academic',seed=0) {
  const dx=b[0]-a[0],dz=b[1]-a[1], len=hypot(dx,dz)
  const n=max(1,Math.round(len/spacing)),w=len/n, yaw=Math.atan2(-dz,dx)
  for(let i=0;i<n;i++){
    const f=(i+.5)/n, x=a[0]+dx*f,z=a[1]+dz*f
    const stone=style==='office' && ((i+seed)%6===0 || (i+seed)%12===4)
    const glass=style==='lobby'?0x427282:0x5a88a7
    s.box(x,base+height/2,z,w+.01,height,stone?.26:.14,stone?ivory:glass,yaw,stone?s.m.stone:s.m.glass)
    if(style!=='light')s.box(x-.5*dx/n,base+height/2,z-.5*dz/n,.054,height,style==='academic'?.41:.18,style==='academic'?white:frame,yaw,s.m.solid,false)
  }
  s.segment(a,b,base+.11,.22,.24,style==='lobby'?frame:rail,s.m.solid,false)
  s.segment(a,b,base+height*.84,.055,.22,style==='office'?frame:rail,s.m.solid,false)
}

function railing(s:Site,path:Point[],y:number,h=1,loop=false){
  s.line(path,y+h,.05,.075,rail,s.m.solid,loop,false)
  s.line(path,y+.1,.055,.065,rail,s.m.solid,loop,false)
  for(let i=loop?0:1;i<path.length;i++){
    const [x,z]=path[(i+path.length-1)%path.length],[u,v]=path[i]
    const n=Math.ceil(hypot(x-u,z-v)/.30)
    for(let j=0;j<n;j++) s.box(lerp(x,u,j/n),y+h*.5,lerp(z,v,j/n),.029,h,.032,rail,0,s.m.solid,false)
  }
}

const newPanel=new T.BoxGeometry()
const adminZ=3.4, inner=35, outer=49
function facade(s:Site,r:number,a:number,b:number,y:number,h:number,floor:number,front:boolean,panorama=false){
  const count=Math.max(1, Math.round((b-a)*r/1.13))
  const step=(b-a)/count
  const sign=front?-1:1
  for(let i=0;i<count;i++){
    const t=a+step*(i+.5), yaw=-t
    const solid=!panorama && ((i+floor%2)%7===0 || (i+floor%2)%7===4 || (i+floor%2)%13===8 || (floor===0 && i%6===2))
    const w=2*r*Math.tan(step/2)
    const [x,z]=polar(r,t,0,adminZ)
    const mid=y+h/2
    if(solid){
      s.box(x,mid,z,w+.044,h,.39,i%2===0?0xeee9df:0xfaf6ed,yaw,s.m.stone)
      for(const j of [-.3,0,.3]){
        const [u,v]=polar(r+sign*.2,t+step*j,0,adminZ)
        s.box(u,mid,v,.021,h,.041,0xc6c4bf,yaw,s.m.metal,false)
      }
    }else{
      s.box(x,mid,z,w+.03,h,.12,panorama?0x829cb0:0x648aa2,yaw,s.m.glass)
      const [u,v]=polar(r+sign*.07,t-step*.5,0,adminZ)
      s.box(u,mid,v,.063,h,.19,frame,yaw,s.m.metal,false)
      if(!panorama){
        s.box(x,y+h*.866,z,w+.02,.076,.22,frame,yaw,s.m.metal,false)
        s.box(x,y+h*.20,z,w+.02,.047,.205,frame,yaw,s.m.metal,false)
        if(i%4===1)s.box(x,y+.104,z,w+.02,.208,.156,0x52616a,yaw,s.m.metal,false)
        if(floor===5)for(const dy of [.69,.753])s.box(x,y+h*dy,z,w+.026,.067,.224,frame,yaw,s.m.solid,false)
        if(front&&floor>0&&i%7===3){
          // A handful of awning windows are propped open from a top hinge.
          const [px,pz]=polar(r+sign*.215,t,0,adminZ)
          s.box(px,y+h*.456,pz,w*.862,h*.49,.073,0x293643,yaw,s.m.metal,false)
          const [gx,gz]=polar(r+sign*.262,t,0,adminZ)
          s.instance(newPanel,s.m.glass,0x354754,gx,y+h*.456,gz,w*.797,h*.448,.026,yaw,-.143,0,false)
        }
      }
    }
  }
}

// The front crescent is made out of separate annular storeys. Both ground-level
// wings stop before the centre, leaving a real passage under the glass bridge.
export function administration(s:Site,p:Plants) {
  const ys=[0,4.15,7.7,11.25,14.8,18.35,22.95]
  const ends=[[1.625,1.561,1.333,1.188,1.032,1.032],[1.61,1.56,1.159,1.159,1.317,1.317]]
  for(const side of [-1,1]){
    const end=ends[side===1?1:0]
    const footprint=sector(inner,outer,side*.273,side*end[0],0,adminZ)
    s.collision.path(footprint,15,.34)
    s.map('building',footprint)
    for(let k=0;k<6;k++){
      const y=ys[k],h=ys[k+1]-y
      const start=k<4?.273:.305
      const a=side===1?start:-end[k],b=side===1?end[k]:-start
      const ri=inner+(k===0?.8:0)-(k===5?.55:0), ro=outer-(k===0?.82:0)
      const eave=k===5?1.54:1.31
      const lip=side*(end[k]+.023)
      const edge=side*(k<4?start-.026:start)
      const pts=sector(ri-eave,ro+1,Math.min(edge,lip),Math.max(edge,lip),0,adminZ)
      const deckAt=ys[k+1]-.438
      s.slab(pts,deckAt,.468,0xd9d4c9,ivory)
      s.line(pts,deckAt+.456,.067,.128,0xffffff,s.m.metal,true,false)
      s.line(pts,deckAt-.017,.086,.139,trim,s.m.metal,true,false)
      const ceiling=sector(ri-eave+.08,ro+.9,min(edge,lip)+.002,max(edge,lip)-.002,0,adminZ)
      s.slab(ceiling,deckAt-.099,.103,0xa86739,0xb88052,s.m.soffit,false)
      s.line(ceiling,deckAt-.099,.048,.082,warm,s.m.lamp,true,false)
      const lower=arc(ri-.36,min(edge,lip),max(edge,lip),0,adminZ)
      s.line(lower,deckAt-.134,.068,.59,0x463525,s.m.metal,false,false)
      s.line(lower,deckAt-.175,.04,.32,0xc7884f,s.m.solid,false,false)
      for(const [u,v] of arc(ri-eave-.036,min(edge,lip),max(edge,lip),0,adminZ)){
        s.cylinder(u,deckAt+.219,v,.014,.433,0x867e6d,.014,0,s.m.solid,false)
      }
      facade(s,ri,a,b,y,h-.34,k,true)
      facade(s,ro,a,b,y,h-.34,k,false)
      for(const t of k<4?[a,b]:[side*end[k]]) {
        curtain(s,polar(ri,t,0,adminZ),polar(ro,t,0,adminZ),y,h-.34,1.38,k===0?'lobby':'light')
        if(k>0) s.segment(polar(ri-.1,t,0,adminZ),polar(ro+.1,t,0,adminZ),y+.21,.43,.32,ivory)
      }
      if(k===0){
        for(let i=0; i<8; i++) {
          const a=side*lerp(start,end[k],i/7)
          const [x,z]=polar(inner-.33,a,0,adminZ)
          s.cylinder(x,2,z,.29,4.1,ivory,.29,0,s.m.stone)
          s.shade(x,z,3.4,3.4)
          s.collision.circle(x,z,.32,4.1)
        }
      }
      if(k===5 || end[k+1]<end[k]){
        const t0=k===5?.305:end[k+1]+.008, t1=end[k]
        railing(s,sector(ri-.6,ro+.4,side*t0,side*t1,0,adminZ),ys[k+1],.84,true)
        if(k<5) {
          s.slab(sector(ri+.1,ro-.5,side*(t0+.025),side*(t1-.016),0,adminZ),ys[k+1],.14,0x72915b,rail)
          const n=Math.ceil((t1-t0)*ri/.89)
          for(let i=0;i<n;i++){
            const angle=side*lerp(t0+.021,t1-.012,(i+.5)/n)
            const [x,z]=polar(ri+.55,angle,0,adminZ)
            p.balcony(x,ys[k+1]+.146,z,-angle,.91,(i+k)%4===2)
          }
        }
      }
      if(k===5){
        s.slab(sector(inner+5,outer-3,a+.048,b-.048,0,adminZ),ys[6],1.36,0xbcc1c2,0xd3d2cc)
        s.line(arc(inner+4.93,a+.05,b-.05,0,adminZ),ys[6]+1.26,.11,.18,rail)
      }
    }
  }
  // The east gallery projects past the recessed offices below. Columns rise
  // from the second-floor terrace to a beam behind the copper soffit.
  for(const r of [36.1,42,47.9]){
    const [x,z]=polar(r,1.272,0,adminZ)
    s.cylinder(x,11.02,z,.307,6.54,ivory,.307,0,s.m.stone)
    for(const y of [7.92,14.15]){
      s.cylinder(x,y,z,.356,.202,trim,.356,0,s.m.metal)
      s.cylinder(x,y+.107,z,.369,.038,rail,.369,0,s.m.metal,false)
    }
  }
  s.segment(polar(35,1.272,0,adminZ),polar(49,1.272,0,adminZ),14.23,.242,.79,ivory,s.m.stone)
  for(const side of [-1,1]){
    const a=side*.369
    lobby(s,...polar(inner+.65,a,0,adminZ),-a,{title:'行政楼',description:'ADMINISTRATION'})
  }
  s.map('bridge',sector(inner,outer,-.275,.275,0,adminZ))
  s.collision.path(sector(inner-2,outer+1,-.305,.305,0,adminZ),23,.23,true,14.3)
  for(const k of [4,5]){
    const y=ys[k],h=ys[k+1]-y
    const r=k===4?inner:inner-1.88
    facade(s,r,-.306,.306,y,h-.34,k,true,k===5)
    facade(s,outer,-.306,.306,y,h-.34,k,false,k===5)
    for(const yy of k===5?[y,y+h]:[y]){
      const outline=sector((yy>16?inner-2.95:inner-1.35),outer+1.09,-.307,.307,0,adminZ)
      s.slab(outline,yy-.4,.44,0xe3d4bb,ivory)
      s.line(outline,yy-.39,.09,.11,shadow,s.m.solid,true,false)
      s.line(outline,yy-.46,.072,.125,warm,s.m.lamp,true,false)
      s.ground(sector(yy>16?inner-2.88:inner-1.29,outer+1,-.305,.305,0,adminZ),yy-.447,0xb57a4b,s.m.soffit)
    }
    if(k===5) {
      for(const side of [-1,1])s.segment(polar(inner-2,side*.306,0,adminZ),polar(inner,side*.306,0,adminZ),y+h/2,h,.15,ivory)
      railing(s,arc(inner-2.46,-.306,.306,0,adminZ),y+h,.84)
    }
  }
  for(let i=-8;i<=8;i++){
    const a=i*.03
    s.segment(polar(inner-.96,a,0,adminZ),polar(outer+.85,a,0,adminZ),14.33,.035,.033,0x987142,s.m.solid,false)
    if(i%2===0)for(const r of [36,41,46]){
      const [x,z]=polar(r,a,0,adminZ)
      s.cylinder(x,14.31,z,.105,.045,warm,.105,0,s.m.lamp,false)
    }
  }
  for(const i of [-1,1]){
    s.lightPool(i*5,-38,18,35)
    s.lightPool(i*13,-26,10,10)
    s.shade(i*16,-28,12,9)
  }
  s.label(lettering('香港科技大学（广州）','HKUST (GZ)'),0,20.37,adminZ-inner+2.53,10.28,2.54,0,true)
}

function academicBlock(s:Site,x:number,z:number,side:number,index:number) {
  const w=57,d=31,yaw=(index-1.5)*side*.071
  const pt=(a:number,b:number)=>rotated(x,z,a,b,yaw)
  const base=rect(x,z,w,d,yaw)
  s.map('building',base)
  s.collision.box(x,z,w,d,28,yaw)
  const floors=index===0?6:7
  for(let k=0;k<floors;k++){
    const h=k===0?4.55:3.82, y=k===0?0:4.55+(k-1)*h
    const out=k===0?0:k%2?2.64:1.4
    const [u,v]=pt(-side*out/2,0)
    const pts=rect(u,v,w+out,d,yaw)
    s.box(u,y+h-.21,v,w+out+.88,.42,d+.9,white,yaw,s.m.metal)
    if(k===1||k===floors-1||k===0) s.box(u,y+h-.51,v,w+out+.69,.16,d+.72,warm,yaw,s.m.lamp,false)
    s.box(u,y+h*.46,v,w+out-.45,h*.92,d-.44,0x849094,yaw,s.m.solid,false)
    for(const i of [0,1,2,3]){
      const front=side===1?i===3:i===1
      const a=pts[i],b=pts[(i+1)%4]
      curtain(s,a,b,y,h-.4,k<2?1.8:front?1.39:1.71,k===0?'lobby':front?'academic':'office',index%2)
      if(front && k>0){
        const deep=k===1?.474:k%2?.74:.607
        for(let j=-11;j<=11;j++){
          const [a,b]=pt(-side*(w*.5+out+deep*.5),j*1.39)
          s.box(a,y+h*.482,b,deep,h-.115,.117,white,yaw,s.m.metal)
          const [fx,fz]=pt(-side*(w*.5+out+deep+.012),j*1.39)
          s.box(fx,y+h*.495,fz,.043,h-.044,.047,0xd6dcd8,yaw,s.m.metal,false)
        }
        // A projecting screen wraps the glazed corner, alternating at
        // adjacent levels like the upper teaching wings of the campus.
        for(const end of [-1,1]){
          const bays=end===side?9:5
          const reach=(k%2===0?.68:.43)+(k===floors-1?.21:0)
          for(let q=0;q<bays;q++){
            const [u,v]=pt(-side*(w*.5+out-q*1.31-.199),end*(d*.5+reach*.5))
            s.box(u,y+h*.475,v,.117,h-.089,reach,white,yaw,s.m.metal)
          }
          const [u,v]=pt(-side*(w*.5+out-5.54),end*(d*.5+.204))
          s.box(u,y+h-.22,v,12.218,.477,.83,ivory,yaw,s.m.metal)
        }
        const [p,q]=pt(-side*(w*.5+out+.49),0)
        for(let j=0;j<3;j++)s.box(p,y+h-.67-.135*j,q,.52,.052,d,rail,yaw,s.m.solid,false)
      }
    }
    for(const j of [-1,1]){
      const [a,b]=pt(side*(w/2-3),j*d/2)
      s.box(a,y+h*.5,b,4.4,h,.84,white,yaw)
      const [u,v]=pt(9*side,j*d/2)
      s.box(u,y+h*.5,v,1.28,h,.62,white,yaw)
    }
    if(k===floors-1){
      const [u,v]=pt(6*side,1)
      s.box(u,y+h+1.12,v,29,2.25,13,0xd7ddde,yaw)
      for(let j=-2;j<=2;j++){
        const [a,b]=pt(j*6,-9)
        s.box(a,y+h+.54,b,5.5,1.1,3,0x687681,yaw)
      }
    }
  }
  const id=(side===1?'E':'W')+(index+1)
  lobby(s,...pt(-side*w/2,-6.5),yaw-side*PI/2,{id,title:side===1?'东区学术楼':'西区学术楼',description:'ACADEMIC BUILDING'},true)
  const [lx,lz]=pt(-side*(w/2+.62),0)
  s.lightPool(lx,lz,9,d*1.38,.054,yaw)
  s.shade(lx,lz,7,d*1.42,.038,yaw)
}

export function walkway(s:Site,a:Point,b:Point,y=4.55,w=4.4,cover=true) {
  const yaw=Math.atan2(a[1]-b[1],b[0]-a[0]),len=hypot(a[0]-b[0],a[1]-b[1])
  const x=(a[0]+b[0])/2,z=(a[1]+b[1])/2
  const pt=(u:number,v:number)=>rotated(x,z,u,v,yaw)
  s.map('bridge',rect(x,z,len,w,yaw))
  s.collision.box(x,z,len,w,y+4,yaw,y-.33)
  s.segment(a,b,y,.49,w,ivory)
  s.segment(a,b,y-.28,.085,w-.1,warm,s.m.lamp,false)
  if(cover)s.segment(a,b,y+3.65,.22,w+.12,white)
  for(let i of [-1,1]){
    railing(s,[pt(-len/2,i*(w/2-.16)),pt(len/2,i*(w/2-.16))],y+.2,1.03)
    if(cover) {
      const n=Math.ceil(len/5.4)
      for(let j=0;j<n;j++){
        const [px,pz]=pt(lerp(-len/2,len/2,(j+.5)/n),i*(w/2-.32))
        s.box(px,y+1.86,pz,.14,3.58,.14,white,yaw)
      }
    }
  }
}

export function academics(s:Site){
  for(let side of [-1,1]){
    for(let i=0;i<4;i++) {
      academicBlock(s,side*(80.8+(i===0?-2:i===3?-4:1)),-70-i*40,side,i)
      if(i>0)walkway(s,[side*76,-70-i*40+14],[side*76,-70-i*40+27])
    }
  }
  walkway(s,[-28,-34],[-57,-58])
  walkway(s,[30,-34],[58,-58])
}

export function hub(s:Site,p:Plants){
  // Oval seminar rooms and a planted deck over the waterway.
  for(const [x,z,rx,rz,angle,floors] of [[-22,-101.7,11.3,14,.45,2],[26.8,-144,14.2,20.4,-.45,3],[-24,-135,9.2,10,.33,1],[24,-98,9,10,.5,1]]){
    const outline=ellipse(x,z,rx,rz,60,angle)
    s.map('building',outline)
    s.collision.path(outline,4.65*floors,.25)
    for(let k=0;k<floors;k++){
      const y=k*4.65
      for(let j=0;j<outline.length;j++){
        const a=outline[j],b=outline[(j+1)%outline.length]
        s.segment(a,b,y+2.1,4.3,.14,0x6aa9af,s.m.glass)
        s.cylinder(a[0],y+2.13,a[1],.055,4.31,white)
      }
      const deck=ellipse(x,z,rx+1.08,rz+1.08,72,angle)
      s.slab(deck,y+4,.66,white,white,s.m.soffit)
      s.line(deck,y+4.02,.065,.08,warm,s.m.lamp,true,false)
      const gasket=ellipse(x,z,rx+.115,rz+.115,60,angle)
      s.line(gasket,y+.12,.214,.11,frame,s.m.metal,true,false)
      s.line(gasket,y+3.84,.153,.12,rail,s.m.metal,true,false)
      if(floors===1||k===floors-1){
        // Narrow blades screen the upper ribbon of glass over the café.
        const fins=ellipse(x,z,rx+.39,rz+.39,Math.round(PI*(rx+rz)/.636),angle)
        s.line(fins,y+2.416,.083,.195,ivory,s.m.metal,true,false)
        for(let i=0;i<fins.length;i++){
          const [u,v]=fins[i]
          const [a,b]=fins[(i+1)%fins.length]
          s.box(u,y+3.193,v,.098,1.61,.318,ivory,Math.atan2(v-b,a-u),s.m.metal,false)
        }
      }
      if(k===floors-1) {
        s.ground(ellipse(x,z,rx-.4,rz-.4,70,angle),y+4.685,0xc3dc7b,s.m.lawn)
        railing(s,deck,y+4.65,.92,true)
      }
      if(floors>1){
        // Planted gallery and a slim open pergola, visible across the river.
        const lip=ellipse(x,z,rx+.711,rz+.711,96,angle)
        const base=y+4.66
        s.line(lip,base+.152,.312,.59,0xc4bcae,s.m.stone,true)
        s.line(lip,base+.315,.038,.624,rail,s.m.metal,true,false)
        for(let i=0;i<lip.length;i++){
          const [u,v]=lip[i]
          const [a,b]=lip[(i+1)%lip.length]
          if(i%14<10)p.balcony(u,base+.325,v,Math.atan2(v-b,a-u),.916,(i+k*7)%16<5)
        }
        if(k===floors-1){
          const inner=ellipse(x,z,rx-1.641,rz-1.641,96,angle)
          const outer=ellipse(x,z,rx+.46,rz+.46,96,angle)
          for(const line of [inner,outer])s.line(line,base+2.42,.109,.109,white,s.m.metal,true,false)
          for(let i=0;i<outer.length;i++){
            s.segment(inner[i],outer[i],base+2.46,.083,.076,ivory,s.m.metal,false)
            if(i%6===0){
              const [u,v]=outer[i]
              s.cylinder(u,base+1.21,v,.061,2.42,ivory,.061,0,s.m.metal,false)
            }
          }
        }
      }
    }
    // The teaching pavilions open onto paved paths, clear of the terraces.
    const i=x<0?(floors===2?29:22):(floors===3?56:39)
    const [ax,az]=outline[i-1],[bx,bz]=outline[i+1]
    const yaw=Math.atan2(bz-az,ax-bx)
    lobby(s,...outline[i],yaw,{title:'中央枢纽',description:'CENTRAL HUB'})
    s.shade(x,z,rx*2.75,rz*2.75,.04,angle)
    s.lightPool(x,z,rx*3.2,rz*3.2,.05,angle)
  }
  s.cylinder(26.8,15.94,-144,7.6,4.05,ivory,10.1,-.45)
  s.cylinder(26.8,18,-144,7.57,.1,0x727f87,10.07,-.45)
  skyGarden(s,p)
}

export function library(s:Site) {
  const face=(x:number)=>-203.5+3.75*(x/52)**2
  const arch=(x:number)=>abs(x)<15.8?8.7*(1-(x/15.8)**2):0
  const h=26.3
  for(const side of [-1,1]){
    s.map('building',rect(side*33.88,-211.8,36.6,19))
    s.collision.box(side*33.4,-211,37.8,19,26)
  }
  s.map('bridge',rect(0,-211.8,31.2,19))
  for(let side of [0,1]){
    const plane=(x:number)=>side===0?face(x):-221.5
    const off=side===0?1:-1
    for(let i=0;i<84;i++){
      const x=lerp(-52,52,i/84), u=x+104/84
      const mid=(x+u)*.5,z=plane(x)
      const y=arch(mid)
      for(let k=0;k<6;k++){
        const a=max(k*h/6,y)
        const b=(k+1)*h/6
        if(a>=b)continue
        const span=b-a
        s.segment([x,z],[u,plane(u)],a+span/2,span,.21,0x3e7587,s.m.glass)
        if(span>.9)s.segment([x,z],[u,plane(u)],b-.36,.74,.26,rail)
      }
      const q=(x+18)/11.8
      const r=(x-24)/13
      const sections:[number,number][]=[]
      if(abs(q)<1){
        const v=6.7*Math.sqrt(1-q*q)
        sections.push([arch(x),16.76-v],[16.76+v,h])
        s.box(x,16.76,z+off*.04,.13,v*2,.46,white)
      }else if(abs(r)<1){
        sections.push([arch(x),h-6.27*(1-r*r)])
      }else sections.push([arch(x),h])
      for(const [a,b] of sections){
        s.box(x,(a+b)/2,z+off*.48,.15,b-a,.96,white)
        for(let j=0;j<6;j++){
          const t=max(a,j*h/6+.15),v=min(b,(j+1)*h/6-.85)
          if(t<v) s.box(x-.27,(t+v)/2,z+off*.37,.52,v-t,.15,0x426070,-.42,s.m.solid,false)
        }
      }
      if(side===0 && abs(mid)<16.3) {
        const y0=arch(x),y1=arch(u)
        const f=s.batch(s.m.soffit,0,-211)
        f.quad([x,y0,z+.8],[u,y1,plane(u)+.8],[u,y1,-222.2],[x,y0,-222.2],0xc4cacf)
        if(abs(mid)<14.86){
          for(let j=0;j<3;j++){
            const f=(j+.5)/3,a=lerp(x,u,f),height=lerp(y0,y1,f)
            s.box(a,height-.081,(plane(a)-221.34)/2,.124,.25,plane(a)+222.54,0xc8bfb2,0,s.m.metal,false)
            if(i%3===0&&j===1)s.box(a,height-.21,(plane(a)-221.34)/2,.044,.018,plane(a)+221.49,warm,0,s.m.lamp,false)
          }
        }
        s.collision.box(mid,-211,u-x,21,26,0,max(0,y-.5))
      }
    }
    for(let j=0;j<3;j++){
      const at=(t:number):[number,number,number]=>{
        const x=j===0?lerp(-15.8,15.8,t):j===1?-18+11.86*cos(t*TAU):24-13*cos(t*PI)
        const y=j===0?arch(x)+.25:j===1?16.76+6.7*sin(t*TAU):h-6.27*sin(t*PI)**2
        return [x,y,plane(x)+off*1.01]
      }
      for(let i=1;i<=56;i++){
        const a=at((i-1)/56),b=at(i/56)
        s.rod(a,b,j===0?.62:.24,ivory)
        a[2]+=off*(j===0?.625:.234)
        b[2]+=off*(j===0?.625:.234)
        s.rod(a,b,.054,warm,s.m.lamp,false)
      }
    }
    for(let k=-9;k<=9;k++){
      const y=k*.65,v=11.8*Math.sqrt(1-(y/6.7)**2)
      s.box(-18,16.76+y,plane(-18)+off*.43,v*2,.125,.36,white,.05*off,s.m.solid,false)
    }
  }
  for(const i of [-1,1]){
    for(let k=0;k<6;k++)curtain(s,[52*i,-221.5],[52*i,face(52)],k*h/6,h/6,1.42)
    s.box(i*32,h+1.4,-211.6,26,2.81,12,white)
    s.lightPool(i*18,-199,15,11)
  }
  s.slab([...Array.from({length:31},(_,i):Point=>{const x=52-i*104/30;return [x,face(x)+.26]}),[-52,-221.6],[52,-221.6]],h,.22,ivory)
  for(const side of [-1,1]){
    const x=side*25
    lobby(s,x,face(x)+.821,-Math.atan(7.5*x/(52*52)),{title:'图书馆',description:'LIBRARY'},true)
  }
}

export function activityCenter(s:Site){
  // The two narrow ends and the raised eastern eave form the sloping leaf roof.
  const section=(t:number)=>{
    const x=45+59*t,z=-40+41*t
    const half=14.8*sin(PI*t)**.68
    const top=9.4+8.8*t**3+.75*cos(t*PI*2)
    return { x,z,half,top }
  }
  const north:Point[]=[],south:Point[]=[]
  const f=s.batch(s.m.faces,76,-20)
  for(let i=0;i<=60;i++){
    const {x,z,half,top}=section(i/60)
    north.push([x,z-half]);south.push([x,z+half])
    if(!i) continue
    const a=section((i-1)/60)
    for(let sign of [-1,1]){
      const u=a.z+sign*a.half,v=z+sign*half
      const y=top-1+(sign===1?-Math.sin(i/60*PI)*5:0)
      const yy=a.top-1+(sign===1?-Math.sin((i-1)/60*PI)*5:0)
      s.segment([a.x,u],[x,v],(y+yy)*.25,(y+yy)*.5,.26,i%4===0?0x647e81:0x6b8993,s.m.glass)
      s.box(x,y*.5,v,.16,y,.58,i%3===0?0xb6b8ad:0xdee0d6)
      const edgeA=a.top-(sign===1?Math.sin((i-1)/60*PI)*5:0), edge=top-(sign===1?Math.sin(i/60*PI)*5:0)
      f.quad([a.x,edgeA,u+sign*.67],[x,edge,v+sign*.67],[x,edge-1,v+sign*.67],[a.x,edgeA-1,u+sign*.67],white)
      f.quad([a.x,a.top,a.z],[x,top,z],[x,edge,v+sign*.67],[a.x,edgeA,u+sign*.67],sign===1?0x8dac5f:ivory)
      s.rod([a.x,edgeA-.95,u+sign*.69],[x,edge-.95,v+sign*.69],.071,warm,s.m.lamp,false)
    }
  }
  const outline=north.concat(south.reverse())
  s.map('building',outline)
  s.collision.path(outline,18,.46)
  s.cylinder(76,10.84,-19,3.2,1.72,white)
  const a=section(.69),b=section(.76),c=section(.725)
  const angle=Math.atan2(a.z+a.half-b.z-b.half,b.x-a.x)
  lobby(s,c.x,c.z+c.half+.13,angle,{title:'大学活动中心',description:'UNIVERSITY ACTIVITY CENTER'},true)
}

function skyGarden(s:Site,p:Plants) {
  const {y,z,stairAt,width,length,steps}=deck
  const boundary=(side:number):Point[]=>Array.from({length:109},(_,i)=>[i-54,z-side*edgeAt(i-54)])
  const ring=ellipse(0,z,deck.eyeX,deck.eyeZ,84)
  const outline=[...boundary(-1),...boundary(1).reverse()]
  s.map('deck',outline)
  s.map('canal',ring)
  s.batch(s.m.granite,0,z,true).floor(outline,y,0xfff6e6,false,[ring])
  const structure=s.batch(s.m.soffit,0,z)
  structure.floor(outline,y-.71,0xc4b5a4,true,[ring])
  for(const path of [outline,ring]){
    for(let i=0;i<path.length;i++){
      const [x,z]=path[i],[u,v]=path[(i+1)%path.length]
      structure.quad([x,y-.71,z],[u,y-.71,v],[u,y,v],[x,y,v],0xe8e3d8,white)
    }
    s.line(path,y-.62,.079,.091,warm,s.m.lamp,true,false)
    s.line(path,y-.68,.044,.096,rail,s.m.solid,true,false)
  }
  function fence(pts:Point[],loop=false){
    railing(s,pts,y,1.075,loop)
    s.collision.path(pts,y+1.1,.12,loop,y-.65)
    s.line(pts,y+.073,.148,.22,ivory,s.m.solid,loop,false)
  }
  fence(ring,true)
  for(const side of [-1,1]){
    const x=stairAt*side, endZ=z-side*deck.half
    const edge=boundary(side)
    fence([...edge.filter(pt=>pt[0]<x-width/2),[x-width/2,endZ]])
    fence([[x+width/2,endZ],...edge.filter(pt=>pt[0]>x+width/2)])
    s.collision.box(46*side,z,.14,6.2,y+1.1,0,y-.4)
    railing(s,[[46*side,z-3],[46*side,z+3]],y,1.08)
    for(const dx of [-1,1]){
      const sx=x+width/2*dx
      const a:Point=[sx,endZ],b:Point=[sx,endZ-length*side]
      s.collision.edge(a,b,y+1.05,.134)
      for(const h of [.13,1]){
        s.rod([sx,y+h,endZ],[sx,h,endZ-length*side],h===1?.05:.072,rail)
      }
      for(let j=0;j<=steps;j+=2){
        const height=(1-j/steps)*y
        s.cylinder(sx,height+.55,endZ-side*length*j/steps,.035,1,rail,.035,0,s.m.solid,false)
      }
    }
    s.collision.box(x,endZ,width,.1,y-.62)
    for(let j=0;j<steps;j++){
      const h=y*(steps-j)/steps
      const v=endZ-side*(j+.5)*length/steps
      s.box(x,h*.5,v,width,h,length/steps+.005,j%2?0xc1bcb3:0xcdc9bf)
      s.box(x,h-.01,v,width+.02,.036,length/steps,white,0,s.m.solid,false)
      if(j%3===1)s.box(x,h-.07,v-side*length/steps*.5,width-.16,.035,.021,warm,0,s.m.lamp,false)
    }
    s.map('bridge',rect(x,endZ-side*length/2,width,length))
    for(const k of [-1,1]){
      s.cylinder(9*side,(y-.71)*.5,z+k*4,.34,y-.71,ivory)
      s.collision.circle(9*side,z+k*4,.36,y-.7)
      s.lightPool(9*side,z+k*4,7,7,.079)
      const a=side*12.1,b=z+k*1.85
      const bed=ellipse(a,b,2.22,1.04,32,k*side*.18)
      s.slab(bed,y,.31,0x658632,ivory)
      s.collision.path(bed,y+.74,.21,true,y)
      for(let i=0;i<5;i++){
        p.bush(a-1.56+.78*i,b,.97,y+.34)
        p.flower(a-1.56+.78*i,b+.42*k,0,1.1,.68,side===1?0xf6869a:0xffb53c,y+.3)
      }
    }
    for(const dx of [0,1]){
      const cx=(dx?35.4:19.8)*side
      s.cylinder(cx,(y-.69)/2,z,.43,y-.69,white)
      s.collision.circle(cx,z,.43,y-.69)
      s.shade(cx,z,4,4,.08)
      s.lightPool(cx,z,9,9,.091)
    }
    const garden=rect(28*side,z+side*2.02,15.2,1.1)
    s.slab(garden,y,.39,0x75a34e,ivory)
    s.collision.box(28*side,z+side*2.02,15.2,1.1,y+.75,0,y)
    for(let i=0;i<17;i++)p.bush((20.9+i*.88)*side,z+side*2.02,1.01,y+.4)
    p.flowerPath([[20.8*side,z+side*1.71],[35.2*side,z+side*1.71]],1.22,0xef556a,.44,y+.38)
  }
}
