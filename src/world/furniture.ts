import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { type Site, type V3, rotated } from './geometry.ts'
import { PI } from './plan.ts'

const seat=new RoundedBoxGeometry(2.31,.053,.091,1,.009)
const back=new RoundedBoxGeometry(2.31,.093,.044,1,.009)
const bolt=0xcbc9bc,iron=0x35454c
const oak=[0xa66340,0xa56642,0xb67350,0x985a3a,0xac6b46]

export function bench(s:Site,x:number,z:number,yaw:number,variant?:number) {
  const at=(a:number,b:number)=>rotated(x,z,a,b,yaw)
  const p=(a:number,h:number,b:number):V3=>{
    const [x,z]=at(a,b)
    return [x,h,z]
  }
  for(let i=-2;i<=2;i++){
    s.instance(seat,s.m.timber,oak[i+2],...p(0,.454,i*.103),1,1,1,yaw)
  }
  for(const side of [-1,1]){
    const u=side*.852
    s.box(...p(u,.411,0),.078,.056,.475,iron,yaw,s.m.metal)
    s.box(...p(u,.055,-.022),.084,.07,.453,iron,yaw,s.m.metal)
    for(const k of [-1,1]){
      s.rod(p(u,.065,.187*k-.02),p(u,.41,.12*k),.036,iron,s.m.metal)
      s.cylinder(...p(u,.094,k*.16-.022),.014,.017,bolt,.014,0,s.m.metal,false)
      for(const a of [-1,1])s.cylinder(...p(u,.482,.103*(k+a*.75)),.008,.003,bolt,.008,0,s.m.metal,false)
    }
    s.rod(p(u,.393,-.212),p(u,.965,-.313),.029,iron,s.m.metal)
    for(let j=0;j<3;j++){
      const v=-.224-j*.019,h=.674+j*.11
      s.rod(p(u,h,v+.017),p(u,h,v+.026),.009,bolt,s.m.metal,false)
    }
  }
  for(let i=0;i<3;i++){
    s.instance(back,s.m.timber,oak[3-i],...p(0,.674+.11*i,-.224-.019*i),1,1,1,yaw,-.17)
  }
  s.shade(x,z,3.55,1.9,.072,yaw,0x433936)
  s.collision.box(...at(0,-.017),2.36,.62,1,yaw)
  const freeShift=variant===undefined?0:-(variant%2?.425:-.38)
  const [sx,sz]=at(freeShift,.054)
  const [standX,standZ]=at(freeShift,.78)
  s.seats.push({x:sx,z:sz,y:.48,heading:PI-yaw,standX,standZ,kind:'bench'})
  if(variant===undefined)return
  const shift=variant%2?.425:-.38
  const [u,v]=at(shift,.054)
  s.readers.push({x:u,z:v,yaw:yaw+PI,variant})
  s.collision.box(...at(shift,.355),.553,.643,1.01,yaw)
  s.shade(...at(shift,.053),.935,.59,.491,yaw,0x291f13)
  s.shade(...at(shift,.487),.93,.59,.071,yaw,0x241f18)
}
