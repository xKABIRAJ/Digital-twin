import { type Site, type V3 } from './geometry.ts'
import { PI, cos, sin, TAU, field, onField, rect, ellipse, type Point } from './plan.ts'
import { painted } from './materials.ts'

const cloud=0xf6f6ef,concrete=0xbcbebb,steel=0x84919a,slate=0x344652
const yaw=field.yaw
const at=(u:number,h:number,v:number):V3=>{
  const [x,z]=onField(u,v)
  return [x,h,z]
}

// A shallow lens in plan. The white upper skin and the ribbed soffit use
// the same perimeter, with a slim projecting fascia at the leading edge.
function canopy(s:Site){
  const [x,z]=onField(-38,0)
  const length=33.1,width=6.89
  const roof=s.batch(s.m.soffit,x,z)
  const rim=(angle:number,r:number,h:number)=>{
    const u=width*r*sin(angle),v=length*r*cos(angle)
    return at(-38+u,h+.76*(1-r*r)+.089*u,v)
  }
  const count=92
  for(let i=0;i<count;i++){
    const a=i*TAU/count,b=(i+1)*TAU/count
    for(let j=0;j<5;j++){
      const r=j/5,r2=(j+1)/5
      roof.quad(rim(b,r,7.61),rim(b,r2,7.61),rim(a,r2,7.61),rim(a,r,7.61),cloud)
      roof.quad(rim(a,r,7.24),rim(a,r2,7.24),rim(b,r2,7.24),rim(b,r,7.24),j%2?0xdfd9cf:0xe3ded6)
    }
    roof.quad(rim(b,1,7.24),rim(a,1,7.24),rim(a,1,7.61),rim(b,1,7.61),concrete,cloud)
    s.rod(rim(b,1,7.57),rim(a,1,7.57),.054,cloud,s.m.metal,false)
    if(sin(a)>0)s.rod(rim(b,1,7.26),rim(a,1,7.26),.035,0xfff7e1,s.m.lamp,false)
  }
  for(let j=-15;j<=15;j++){
    const v=j*2,t=Math.sqrt(1-(v/length)**2)
    const y=(u:number)=>7.202+.76*(t*t-(u/width)**2)+u*.089
    for(let i=-3;i<3;i++){
      const a=i*width*t/3,b=(i+1)*width*t/3
      s.rod(at(-38+a,y(a),v),at(-38+b,y(b),v),j%3?.035:.083,cloud,s.m.metal,false)
    }
    if(j%3===0){
      const p=-38-3.47*t
      s.cylinder(...at(p,3.61,v),.157,7.18,cloud,.157,yaw,s.m.metal)
      s.collision.circle(...onField(p,v),.167,7.5)
      for(const offset of [-1,1])s.rod(at(p,4.91,v),at(-38+1.61*t,y(1.61*t),v+offset*1.33),.081,cloud,s.m.metal)
    }
    if(Math.abs(j)<13&&j%2===0){
      s.box(...at(-35.3,y(2.7)-.14,v),.223,.118,2.1,steel,yaw,s.m.metal,false)
      s.box(...at(-35.3,y(2.7)-.205,v),.204,.028,1.95,cloud,yaw,s.m.lamp,false)
    }
  }
  s.map('building',ellipse(x,z,width,length,64,yaw))
  s.collision.box(x,z,10.81,54.5,8.32,yaw,6.8)
}

export function bleachers(s:Site){
  const ground=rect(...onField(-38.92,0),13.88,65.6,yaw)
  s.ground(ground,.039,0xe7e3dc,s.m.granite)
  s.map('path',ground)
  canopy(s)
  // Eight tiers of six banks, with a circulation stair between banks.
  for(let row=0;row<8;row++){
    const u=-34.43-row*.877,h=.438+row*.448
    s.box(...at(u,h*.5,0),.88,h,55.68,row%2?0xd8dbd8:0xd0cfcd,yaw)
    for(let bank=0;bank<6;bank++){
      const v=(bank-2.5)*9.43
      s.box(...at(u,h+.18,v),.137,.311,8.06,steel,yaw,s.m.metal,false)
      for(let j=0;j<16;j++){
        const k=v+.506*(j-7.5)
        const col=row%4===1?0xe8e9e3:(bank+j+row)%3?0x668798:0x4d6e83
        s.box(...at(u+.04,h+.377,k),.411,.09,.458,col,yaw,s.m.metal,false)
        s.box(...at(u-.145,h+.571,k),.074,.398,.458,col,yaw,s.m.metal,false)
      }
      if(bank===5)continue
      const aisle=v+4.715
      s.box(...at(u-.21,h+.116,aisle),.443,.231,1.32,concrete,yaw,s.m.solid,false)
      for(const hStep of [0,1])s.box(...at(u+.348-hStep*.431,h+.017+hStep*.231,aisle),.064,.027,1.3,0xf1d598,yaw,s.m.solid,false)
      if(row===0){
        const a=at(-34.3,1.46,aisle),b=at(-41.09,4.927,aisle)
        s.rod(a,b,.036,steel,s.m.metal)
        for(const [x,y,z] of [a,b])s.cylinder(x,y-.57,z,.031,1.16,steel)
      }
    }
  }
  s.collision.box(...onField(-37.61,0),7.37,55.88,4.47,yaw)
  s.box(...at(-41.55,1.9,0),.89,3.78,55.73,cloud,yaw)
  s.box(...at(-41.12,4.36,0),.099,1.27,55.7,slate,yaw)
  s.collision.box(...onField(-41.57,0),.94,55.76,4.99,yaw)
  for(let i=-4;i<=4;i++){
    const v=i*5.97
    s.box(...at(-42.07,2.027,v),.14,2.94,5.63,0x4e6e78,yaw,s.m.glass,false)
    for(const d of [-1,0,1])s.box(...at(-42.18,1.97,v+d*1.77),.21,3.07,.101,steel,yaw,s.m.metal,false)
    s.box(...at(-42.1,3.72,v),.83,.071,5.41,cloud,yaw,s.m.metal)
    s.box(...at(-42.47,3.68,v),.045,.052,5.1,0xfff1c2,yaw,s.m.lamp,false)
  }
  const name=painted(1536,112,c=>{
    c.textAlign='center';c.fillStyle='#faf8ed';c.font='bold 80px Arial'
    c.fillText('H K U S T   ( G Z )',768,81,1436)
  })
  s.label(name,...at(-41.035,4.55,0),14.31,.968,yaw+PI/2,true)
  for(const v of [-17.6,17.6]){
    const path:Point[]=[onField(-42.3,v),onField(-42.3,v+2.6)]
    s.line(path,1.42,2.84,.088,0x294454,s.m.glass,false,false)
  }
  for(const v of [-21,-11,0,11,21])s.lightPool(...onField(-37,v),11,14,.092,yaw,0xbccfe6)
}
