import { type Site, rotated } from './geometry.ts'
import type { Plants } from './plants.ts'
import { PI, random, rect } from './plan.ts'

// The long view over the eastern waterway ends in a patchwork of tree belts,
// rectangular ponds and low roofs. Scenery beyond the boundary is kept out
// of the route graph, map and interactive ground-height mask.
function farBank(s:Site,p:Plants){
  const rng=random(46351)
  const land=s.batch(s.m.faces,503,-124,false)
  for(let i=0;i<4;i++){
    const x=473+53*i
    for(let j=0;j<13;j++){
      const z=-321+37*j
      land.floor(rect(x,z,52.78,36.85),.038,0x829e60)
      land.floor(rect(x,z,48.31,33.52),.071,0xa0ae81)
      if(i<2&&j%4!==1){
        land.floor(rect(x,z,46.78,32.18),.092,[0x63928b,0x729893,0x608399][(i+j)%3])
      }else if(i===2&&j%3!==0){
        const w=22+rng()*15,d=14+rng()*11,h=4+rng()*5
        s.box(x,h*.5,z,w,h,d,0xb0b1a2,0,s.m.skyline,false)
        s.box(x,h,z,w+1.5,.63,d+1.2,j%2?0x8c9caa:0xb2b7b8,0,s.m.skyline,false)
      }else{
        land.floor(rect(x,z,46.65,31.41),.095,j%3===0?0xb0b969:0x719953)
        for(let k=-4;k<=4;k++)land.floor(rect(x+5*k,z,1.45,30.51),.131,0x749855)
      }
      for(let k=-2;k<=2;k++)p.grove(x+25+rng()*2,z+k*7,4.21+rng()*4.69)
    }
  }
  for(let j=0;j<4;j++){
    const x=440.33+j*54
    land.floor(rect(x,-98,8.2,481),.154,0x687379)
    for(let k=0;k<85;k++)land.floor(rect(x,134-k*5.62,.21,2.7),.186,0xe5e2d1)
  }
  for(let j=0;j<26;j++){
    const x=445+j*6.82
    for(let k=0;k<3;k++)p.grove(x+2*rng(),-271-31*k+rng()*4.6,5.52+rng()*5.6)
  }
}

// Keep the far tree billboards behind a real verge at pedestrian height.
// The rails mark the limit of the playable site without hiding the skyline.
export function boundary(s:Site,p:Plants){
  farBank(s,p)
  const rng=random(93456)
  const iron=0x304550
  function rails(x:number,z:number,length:number,yaw=0){
    const bays=Math.ceil(length/2.83),span=length/bays
    const at=(u:number)=>rotated(x,z,u,0,yaw)
    s.collision.box(x,z,length,.15,1.76,yaw)
    for(let i=0;i<bays;i++){
      const [a,b]=at((i+.5)*span-length*.5)
      s.box(a,.119,b,span,.233,.267,0xa5a7a1,yaw,s.m.solid,false)
      for(const h of [.343,1.617])s.box(a,h,b,span,.05,.068,iron,yaw,s.m.metal,false)
      for(let j=0;j<7;j++){
        const [u,v]=at((i+j/7)*span-length*.5)
        const size=j===0?.087:.034
        s.box(u,.971,v,size,1.516,size,iron,yaw,s.m.metal,false)
      }
    }
  }
  rails(155.5,-276.86,548.9)
  rails(155.5,90.94,548.9)
  rails(-118.94,-93,367.85,PI/2)
  rails(429.96,-93,367.85,PI/2)
  const verge=(x:number,z:number,w:number,d:number,y=.027)=>{
    const shape=rect(x,z,w,d)
    s.ground(shape,y,0xb3d471,s.m.lawn)
    s.map('lawn',shape)
  }
  verge(-147,-93,58,368)
  verge(155,-296,620,43,.025)
  verge(155,115,620,47,.024)
  verge(452,-93,44,368,.033)
  for(let i=0;i<32;i++){
    const z=-267+i*11.21
    for(let j=0;j<3;j++)p.bush(-120.72,z+1.38*j,1.92+rng(),.033)
  }
  for(const side of [-1,1]){
    const z=side===1?92:-275.3
    for(let i=0;i<121;i++){
      const x=-116+i*4.5
      if(side!==1||Math.abs(x)>24)p.bush(x,z,1.44+rng(),.028)
    }
  }
  // Tree pits on the street facing the administration building.
  for(const side of [-1,1]){
    for(let k=0;k<9;k++){
      const x=side*(38+8.72*k)
      verge(x,12.28,2.632,2.62,.039)
      s.line(rect(x,12.28,2.68,2.69),.041,.081,.124,0xc2b8a9,s.m.solid,true,false)
      for(let i=0;i<15;i++){
        const a=i*PI*2/15
        p.rushes(x+Math.sin(a)*.81,12.28+Math.cos(a)*.81,.158+rng()*.14,.039)
      }
    }
  }
}
