import type { Site } from './geometry.ts'
import type { Plants } from './plants.ts'
import { rect, PI, random, type Point } from './plan.ts'
import { lobby } from './lobbies.ts'
import { bench } from './furniture.ts'

const plaster=0xe8e5dc,zinc=0x536170,champagne=0xc4aa86,cream=0xffebbe
const ceramics=[0xcab9a3,0xd8cebe,0xb98970,0xc9b9a8]

// Two banks of residential blocks face a common pedestrian street. Keep the
// building envelope, canopy clearances and usable courtyard on the same grid.
export function residence(s:Site,p:Plants,x:number,z:number,floors:number,id:number){
  const rng=random(6620+id)
  const h=3.87+(floors-1)*3.1
  const tone=ceramics[id%4]
  s.map('building',rect(x,z,15,22))
  s.collision.box(x,z,15.22,22.34,h)
  s.box(x,h*.5,z,14.91,h,21.95,plaster)
  s.box(x,h,z,15.48,.32,22.82,plaster,0,s.m.metal)
  s.box(x+.51,h+1.26,z-1,8.82,2.49,10.3,tone)
  for(const side of [-1,1]){
    const front=z+side*11
    const court=id<4?side===1:side===-1
    const entrance=court||id>=4
    const yaw=side>0?0:PI
    s.box(x+side*5.75,h*.51,z,3.14,h*1.02,22.46,tone)
    s.box(x+side*5.78,.25,z,.35,.5,22.65,zinc)
    s.box(x+side*7.49,1.87,z,.14,3.46,19.24,0x416579,0,s.m.glass,false)
    for(let j=-4;j<=4;j++)s.box(x+side*7.59,1.92,z+2.315*j,.22,3.8,.13,zinc,0,s.m.metal,false)
    if(entrance)lobby(s,x,front+.27*side,yaw,{title:'学生宿舍',description:'STUDENT RESIDENCE'})
    else s.box(x,1.79,front,8.43,3.21,.18,0x426e82,0,s.m.glass,false)
    for(const a of [-1,1]){
      const u=x+a*5.226
      s.box(u,1.918,front+.25*side,3.95,3.11,.171,0x618396,0,s.m.glass,false)
      s.box(u,.244,front+.31*side,4.21,.472,.277,zinc)
      for(let k=-2;k<=2;k++)s.box(u+k*.967,1.877,front+.383*side,.064,3.037,.121,zinc,0,s.m.metal,false)
      s.box(x+a*3.103,1.872,front+.322*side,.34,3.74,.546,plaster)
    }
    s.box(x,3.73,front+.395*side,15.35,.319,1.548,plaster,0,s.m.metal)
    s.box(x,3.55,front+.973*side,14.92,.05,.1,cream,0,s.m.lamp,false)
    for(let k=0;k<floors-1;k++){
      const y=3.87+k*3.1
      const pane=0x42667a
      s.box(x,y+1.54,front,8.58,2.54,.16,pane,0,s.m.glass,false)
      s.box(x+side*7.511,y+1.57,z,.165,2.056,18.68,pane,0,s.m.glass,false)
      for(let j=-3;j<=3;j++){
        s.box(x+side*7.61,y+1.53,z+j*2.88,.42,2.47,.247,plaster,0,s.m.solid,false)
      }
      s.box(x+side*7.59,y+.405,z,.42,.12,19.35,champagne,0,s.m.metal,false)
      // Piers, edge beams and offset bronze screens give the balconies depth.
      s.box(x,y+.087,front+.439*side,9.43,.174,1.49,plaster)
      s.box(x,y+.518,front+1.081*side,9.18,.72,.136,tone,0,s.m.solid,false)
      s.box(x,y+.983,front+1.119*side,9.19,.06,.077,zinc,0,s.m.metal,false)
      for(const a of [-1,0,1])s.box(x+4.48*a,y+1.54,front+.569*side,.273,3.08,1.26,plaster)
      for(const a of [-1,1]){
        s.box(x+5.89*a,y+1.63,front+.238*side,1.264,2.011,.103,pane,0,s.m.glass,false)
        s.box(x+5.89*a,y+.626,front+.314*side,1.409,.081,.287,plaster,0,s.m.metal,false)
        s.box(x+2.24*a,y+1.58,front+.121*side,.082,2.53,.117,zinc,0,s.m.metal,false)
        const screen=x+a*((k+id)%3===0?.817:3.613)
        for(let j=-2;j<=2;j++)s.box(screen+j*.245,y+1.938,front+side*1.136,.098,2.317,.178,champagne,0,s.m.metal,false)
        if(rng()<.375){
          const pot=x+a*2.22
          s.box(pot,y+.902,front+.904*side,1.561,.27,.376,0x9e7f65,0,s.m.solid,false)
          p.balcony(pot,y+1.017,front+.903*side,yaw,1.32,rng()<.28)
        }
      }
    }
  }
}

const path=(s:Site,outline:Point[])=>{
  s.ground(outline,.043,0xded7ca,s.m.granite)
  s.map('path',outline)
}
function lawn(s:Site,outline:Point[]){
  s.ground(outline,.028,0xb2d578,s.m.lawn)
  s.map('lawn',outline)
  s.line(outline,.035,.066,.103,0xafa99c,s.m.solid,true,false)
}

export function court(s:Site,p:Plants){
  const rng=random(88531)
  path(s,rect(158.67,-4,80.36,3.9))
  for(const sign of [-1,1]){
    s.box(158.67,.044,-4+sign*1.897,80.36,.009,.112,zinc,0,s.m.metal,false)
    for(let i=0;i<16;i++){
      s.box(121+i*4.96,.047,-4+sign*1.897,.59,.009,.113,cream,0,s.m.lamp,false)
    }
  }
  for(let i=0;i<5;i++){
    const x=122.8+i*18.4
    for(const side of [-1,1]){
      const z=-4+side*3.932
      const area=rect(x,z,8.19,2.23)
      s.slab(area,0,.192,0x7c9156,0xb3a18a,s.m.faces,false)
      s.line(area,.188,.081,.12,plaster,s.m.solid,true,false)
      s.map('lawn',area)
      s.collision.box(x,z,8.29,2.32,.31)
      const u=x-1.515*side
      p.tree(u,z,5.34+rng()*1.87,(i+side)%3===0,true)
      for(let k=-4;k<=4;k++)p.bush(x+k*.841,z+.32*side,.871+rng()*.48,.197)
      p.flowerPath([[x-3.4,z-.571*side],[x+3.4,z-.571*side]],1.06,i%2?0xffbc27:0xec5e6f,.391,.196)
      if(i>0&&i<4&&side===(i%2?1:-1))bench(s,x+1.59*side,z-side*1.615,side===1?PI:0,i===2?4:undefined)
    }
  }
  // Garden between the residences and the palm-lined entrance road.
  for(let j=0;j<4;j++){
    const x=132+18.4*j
    path(s,rect(x,46.74,3.24,35.14))
    for(let k=0;k<2;k++){
      const z=k?55.5:37.73
      lawn(s,rect(x+9.02,z,13.73,13.57))
      for(let i=-1;i<=1;i++){
        const a=x+9+i*4.42+rng()-.5,b=z+(i===0?3:-3)+rng()-.5
        p.tree(a,b,6.015+3.18*rng(),i===0&&j%2===0,true)
        for(let l=0;l<3;l++)p.bush(a+.83*(l-1),b+1.081,1.36,.028)
      }
      bench(s,x+1.32,z,PI/2)
    }
  }
  path(s,rect(159,46.52,81.62,2.73))
  lawn(s,rect(123.87,37.73,9.41,13.57))
  lawn(s,rect(123.87,55.5,9.41,13.57))
  for(let k=0;k<4;k++)p.palm(123.85,34+8.256*k,6.61+rng())
}

// The eastern courts provide the stepped white-and-bronze skyline behind
// the sports hall. Reuse one facade grid at several different storey counts.
function courtTower(s:Site,x:number,z:number,floors:number,id:number){
  const h=4+floors*3.07
  const tone=[0x9c6844,0x815846,0xa37d63][id%3]
  const chalk=0xf6f5ed,shadow=0x563c34
  s.map('building',rect(x,z,28.54,14))
  s.collision.box(x,z,28.9,14.86,h+.5)
  s.box(x,h/2,z,28.34,h,13.87,0xd8d4c8)
  s.box(x,h+.11,z,28.8,.55,14.41,chalk)
  s.box(x-5.72,h+1.11,z,9.63,2.52,9.4,0xc6bab0)
  for(const side of [-1,1]){
    const u=x+14.19*side,v=z+6.99*side
    const facing=side>0?0:PI
    s.box(u,h*.5,z,.183,h,9.24,tone)
    for(let j=-1;j<=1;j++)s.box(u+.088*side,h*.52,z+j*3.32,.12,h*.95,1.71,0x475b67,0,s.m.glass,false)
    for(let j=-4;j<=4;j++){
      const a=x+j*3.056
      const copper=(j+id)%3===0
      if(j!==0){
        s.box(a,1.84,v,3.02,3.47,.227,0x3d5967,0,s.m.glass,false)
        s.box(a+1.46,1.876,v+side*.23,.14,3.76,.54,zinc,0,s.m.metal,false)
      }
      s.box(a,h*.5+2,v,2.982,h-4,.175,copper?tone:shadow)
      s.box(a-.204,h*.5+2,v+side*.147,copper?1.59:2.18,h-4.25,.146,0x40607a,0,s.m.glass,false)
      s.box(a+1.318,h*.5+2,v+side*.243,.496,h-4,.378,copper?tone:0x67544b,0,s.m.metal,false)
      for(const k of [-1,1])s.box(a+.176*k,h*.5+2,v+side*.277,.063,h-4,.073,zinc,0,s.m.metal,false)
    }
    for(let j=0;j<floors;j++){
      const y=4.07+3.07*j
      s.box(x,y,v+side*.326,28.44,.521,.358,j%4===0?chalk:0x6e675e)
      s.box(u+.23*side,y,z,.254,.521,10.54,j%4===0?chalk:tone)
      if(j%4===0)s.box(x,y-.08,v+side*.521,28.48,.137,.199,plaster,0,s.m.metal,false)
    }
    for(const j of [-4.55,-2,2,4.55]){
      s.box(x+3.06*j,h/2,v+.24*side,.684,h+.144,.91,chalk)
    }
    s.box(x,3.73,v+.73*side,28.64,.334,2.19,chalk)
    s.box(x,3.552,v+1.76*side,27.73,.051,.059,cream,0,s.m.lamp,false)
    if((z<0)===(side===1))lobby(s,x,v+side*.159,facing,{title:'学生宿舍',description:'STUDENT RESIDENCE'})
    else s.box(x,1.834,v,3.13,3.49,.257,0x466679,0,s.m.glass,false)
  }
}
export function eastResidences(s:Site,p:Plants){
  const rng=random(75063)
  path(s,rect(306,-4,214,4.24))
  path(s,rect(305,62,213,4))
  for(let i=0;i<3;i++){
    const x=253+i*62
    for(const side of [-1,1]){
      const z=side>0?41:-32.5
      const a=x-10*side
      courtTower(s,a,z,8+(i*2+(side>0?0:1))%4,i+(side>0?1:0))
      courtTower(s,x+15*side,z-16*side,5+(i===2?2:0),i+1)
      // Low glazed academic street wings return around the pocket gardens.
      const u=x+22*side
      s.map('building',rect(u,z,11.77,12.33))
      s.box(u,7.1,z,11.69,14.2,12.25,plaster)
      s.collision.box(u,z,11.96,12.78,14.43)
      for(let j=0;j<4;j++){
        s.box(u,1.89+j*3.41,z+side*6.21,10.73,2.53,.241,0x42596b,0,s.m.glass,false)
        s.box(u,3.4+j*3.41,z+side*6.37,11.85,.255,.869,plaster)
      }
      const v=side>0?16:-16
      const courtX=x-15.53*side
      lawn(s,rect(courtX,v,18.31,11.23))
      for(let j=-1;j<=1;j++){
        const q=courtX+j*6
        p.tree(q,v+(j===0?3:-2),6+rng()*2.71,i===1,true)
        for(let k=0;k<3;k++)p.bush(q-1.53+k,v+1.26,1.33,.036)
      }
      bench(s,courtX-4,v-6.96*side,side===1?PI:0)
      path(s,rect(x-29.614,v,2.7,31.23))
    }
    for(const side of [-1,1]){
      for(let j=-1;j<=1;j++){
        const a=x+19.4*j,v=-4+side*4.056
        const shape=rect(a,v,9.44,2.15)
        s.slab(shape,0,.198,0x80a356,0xc4bfaf,s.m.faces,false)
        s.map('lawn',shape)
        s.collision.box(a,v,9.56,2.228,.29)
        p.tree(a-2.18,v,5.97+rng(),i%2===0,true)
        for(let k=-4;k<=4;k++)p.bush(a+k*1.016,v,.928,.203)
        s.lightPool(a,v,10,9,.086)
        s.box(a,.15,v-side*1.076,8.74,.027,.037,cream,0,s.m.lamp,false)
      }
    }
    lawn(s,rect(x,53.47,54,9.73))
    for(let j=0;j<6;j++){
      const u=x-23+j*8.83
      p.tree(u,52.71+1.3*rng(),6.4+rng()*2.7,j%2===0,true)
      p.bush(u-1.27,52.55,1.523,.031)
    }
  }
  // This part of the dormitory street opens to the school perimeter.
  for(let i=0;i<6;i++){
    const z=-39+i*17.87
    lawn(s,rect(z<0?211.04:212.18,z,z<0?15.7:18.43,12.51))
    p.tree(209,z,6.41+rng()*3.21,false,true)
    p.tree(217,z+1.03,7.29+rng(),i===3,true)
  }
}
