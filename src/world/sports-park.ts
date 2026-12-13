import * as T from 'three'
import { type Point, rect, ellipse, sin, cos, PI, TAU, random, hypot, abs, fieldCoords, field, outside, onField } from './plan.ts'
import { type Site, rotated } from './geometry.ts'
import type { Plants } from './plants.ts'
import { bench } from './furniture.ts'
import { eastResidences } from './residences.ts'

const curb=0xc5c6bb,iron=0x344554
function ribbon(knots:Point[],steps:number,width:number){
  const curve=new T.CatmullRomCurve3(knots.map(([x,z])=>new T.Vector3(x,0,z)))
  const points=curve.getSpacedPoints(steps)
  const left:Point[]=[],right:Point[]=[]
  for(const [i,{x,z}] of points.entries()){
    const d=curve.getTangentAt(i/steps)
    left.push([x-d.z*width/2,z+d.x*width/2])
    right.push([x+d.z*width/2,z-d.x*width/2])
  }
  const mid=points.map(({x,z}):Point=>[x,z])
  return {mid,left,right,edge:left.concat([...right].reverse())}
}

function lamp(s:Site,x:number,z:number,yaw:number){
  const [a,b]=rotated(x,z,0,.431,yaw)
  s.cylinder(x,2.51,z,.061,5.036,iron)
  s.cylinder(x,.27,z,.123,.54,iron)
  s.box(a,5.041,b,.214,.121,1.17,iron,yaw,s.m.metal,false)
  s.box(a,4.965,b,.166,.041,.94,0xffefd8,yaw,s.m.lamp,false)
  s.collision.circle(x,z,.116,5.13)
  s.lamps.push([a,4.93,b])
  s.lightPool(a,b,14,14,.078,yaw,0xeab873)
}

function riverside(s:Site,p:Plants){
  const rng=random(8843)
  // The outer canal bends around the diagonal track, parallel to the
  // tree-lined perimeter road, then passes east of the dormitories.
  const bank:Point[]=[[132,-269],[212,-268],[280,-268],[320,-265],[353,-258],
    [369,-250],[383,-221],[400,-168],[420,-100],[428,-51],[430,3]]
  const shore=ribbon(bank,74,14)
  const {left,right,mid}=shore
  const floodplain:Point[]=[...right.slice(25),[449,4],[449,-278],[right[25][0],-278]]
  s.ground(floodplain,.018,0x95bc7c,s.m.lawn)
  s.map('lawn',floodplain)
  // The player can also approach the canal from the ends of the perimeter road.
  s.water.floor(shore.edge,.067,0xffffff)
  s.map('canal',shore.edge)
  s.collision.path(shore.edge,1.32,.154)
  s.line(left,.179,.347,.58,curb,s.m.solid,false,false)
  s.line(right,.217,.429,.52,0x9ca39c,s.m.solid,false,false)
  for(const i of [0,left.length-1]){
    s.segment(left[i],right[i],.226,.448,.58,curb)
    s.segment(left[i],right[i],.473,.064,.664,0xe2e1d7)
  }
  for(const y of [.461,.796,1.268])s.line(left,y,.053,.063,iron,s.m.metal,false,false)
  for(let i=0;i<left.length-1;i++){
    const [x,z]=left[i],[a,b]=left[i+1]
    const d=hypot(a-x,b-z)
    const yaw=Math.atan2(z-b,a-x)
    for(let j=0;j<3;j++){
      const u=x+(a-x)*j/3,v=z+(b-z)*j/3
      s.box(u,.82,v,.082,1.019,.092,iron,yaw,s.m.metal,false)
    }
    const [c,e]=right[i]
    if(i%3===1)p.grove(...rotated(c,e,0,-3.25,yaw),4+rng()*6)
    if(i>26&&i<57){
      const [u,v]=rotated(c,e,1.13,-7.02,yaw)
      p.tree(u,v,5.77+2.9*rng(),i%7===0,true)
    }
    if(i%2===0){
      const [u,v]=rotated(x,z,d*.37,1.81,yaw)
      p.tree(u,v,6.41+rng()*3.01,i%5===0,true)
      for(let j=0;j<3;j++)p.bush(...rotated(x,z,d*.37+j*.81,1.53,yaw),1.563,.032)
    }
    if(i%5===1)lamp(s,...rotated(x,z,d*.117,3.54,yaw),yaw)
    if(i%3===0){
      const [u,v]=mid[i]
      p.rushes(x+(u-x)*.12,z+(v-z)*.12,.55+rng()*.37,.058)
    }
  }
}

function riversideGardens(s:Site,p:Plants){
  // Planting between the long curves of the path and the wire boundary.
  const rng=random(3329)
  for(const [u,v] of [[-49,-29],[-45,-35],[-53,-27],[-38,-41],[-35,-45],[-30,-51],
    [-14,-66],[-10,-68],[8,-68],[22,-61],[28,-55],[32,-49],[36,-42],
    [38,-37],[37,-29],[24,60],[20,64],[15,67],[10,69],[4,71],[-1,70],
    [-11,68],[-18,67],[-33,48],[-38,43],[-42,38]]){
    const [x,z]=onField(u,v)
    if(s.collision.footing(x,z)!=='grass'||s.collision.blocked(x,z,.12,1.32))continue
    p.tree(x,z,4.46+2.28*rng(),u%4===0,true)
    for(let j=0;j<4;j++){
      const a=x+sin(j*2.41)*1.16,b=z+cos(j*2.41)*1.16
      if(s.collision.footing(a,b)==='grass')p.bush(a,b,.82+rng()*.84,.021)
    }
  }
  // Colour bands in the curved planting beds outside the main doors.
  const bed=(x:number,z:number,a:number)=>{
    const edge=ellipse(x,z,4.293,1.662,40,a)
    s.ground(edge,.046,0x799845,s.m.lawn)
    s.line(edge,.067,.084,.088,0xafa88b,s.m.solid,true,false)
    for(let j=-3;j<=3;j++)p.bush(...rotated(x,z,j*1.036,-.36,a),.96+cos(j*.41)*.32,.047,j%2?0x6c922e:0x8d6631)
    for(const [k,col] of [0xffab24,0xf77546,0xffddc4].entries()){
      const path=Array.from({length:9},(_,i)=>rotated(x,z,(i-4)*.922,(.444+.427*k)*cos((i-4)*.237),a))
      p.flowerPath(path,.691,col,.465-k*.09,.047)
    }
  }
  bed(236.38,-115.86,1.13)
  bed(237.21,-90.69,-1.136)
  bed(246.19,-80.52,-.686)
  bed(258.58,-69.86,-.178)
  bed(281.14,-68.64,.26)
  bench(s,239.92,-86.31,-1.08)
  bench(s,254.13,-68.92,-.141)
  bench(s,285.55,-69.03,.28)
}

export function sportsPark(s:Site,p:Plants){
  const rng=random(5634)
  const lawn=(pts:Point[],h=.015)=>{
    s.ground(pts,h,0xadce78,s.m.lawn)
    s.map('lawn',pts)
  }
  const path=(knots:Point[],width:number,kind:'road'|'path'='path',steps=26)=>{
    const band=ribbon(knots,steps,width)
    const road=kind==='road'
    s.ground(band.edge,road?.027:.024,road?0x949fa2:0xe6e1d7,road?s.m.road:s.m.paving)
    s.map(kind,band.edge)
    for(const edge of [band.left,band.right])s.line(edge,.041,.069,.132,curb,s.m.solid,false,false)
    if(road)for(let j=1;j<band.mid.length;j+=2){
      s.segment(band.mid[j-1],band.mid[j],.034,.009,.094,0xfdf6d0,s.m.solid,false)
    }
    return band
  }
  lawn([[120,-268],[357,-268],[388,-229],[427,-100],[426,-42],[120,-42]])
  lawn(rect(-.1,-258.4,237.4,32.1))
  for(let i=0;i<23;i++)p.tree(-115+i*10,-258+rng()*7,6.1+4.21*rng(),i%3===0,true)
  riverside(s,p)
  const drive=path([[118,-236],[148,-238],[187,-247],[229,-253],[288,-252],
    [333,-247],[354,-239],[368,-218],[380,-182],[396,-131],[409,-83],[415,-36],[415,56]],7.2,'road',158)
  for(let i=2;i<drive.left.length-3;i+=6){
    const [x,z]=drive.left[i]
    const [u,v]=drive.left[i+1]
    const yaw=Math.atan2(z-v,u-x)
    const a=rotated(x,z,1.88,2.011,yaw)
    const [u0,v0]=fieldCoords(...a)
    if(hypot(u0,Math.max(0,abs(v0)-field.half))<outside+5.73)continue
    p.tree(...a,5.76+rng()*3.1,i%5===0,true)
    for(let j=0;j<4;j++)p.bush(...rotated(x,z,j*1.3,1.89,yaw),1.49,.028)
  }
  const ring=ellipse(353.6,-238.74,8.1,8.1,40)
  s.ground(ring,.03,0x98a0a0,s.m.road)
  s.map('road',ring)
  const island=ellipse(353.6,-238.74,3.34,3.34,32)
  lawn(island,.066)
  s.line(island,.091,.179,.16,curb,s.m.solid,true,false)
  for(let j=0;j<14;j++){
    const a=j*TAU/14
    p.bush(353.6+sin(a)*2.57,-238.74+cos(a)*2.57,1.1,.081)
  }
  p.tree(353.6,-238.74,6.003,true)
  path([[115,-105],[159,-105],[196,-105],[215,-104],[231,-103],[244,-105]],5.43)
  const spine=path([[222,-4],[222,-25],[223,-38],[228,-49],[231,-107],[234,-162],[242,-201],[258,-222],[282,-252]],5.6)
  // Pedestrian approaches from the dorms, the stand and the activity fields.
  path([[120,-160],[146,-159],[172,-159]],5.17)
  path([[217,-159],[230,-159],[247,-163],[258,-169]],4.83)
  path([[124,-45],[184,-45],[222,-45],[257,-49],[294,-61],[331,-73],[356,-68],[394,-47],[417,-36]],5.25)
  path([[270,-52],[270,-64],[272,-73]],4.9)
  path([[233,-120],[248,-129],[263,-130],[282,-130],[308,-131],[343,-129],[374,-121],[400,-108]],3.23)
  path([[229,-181],[242,-179],[252,-176],[261,-181],[269,-192]],4.06)
  path([[126,-213],[156,-213],[193,-214],[222,-215],[246,-217],[261,-221]],3.9)
  path([[123,-70],[151,-78],[173,-87],[196,-86],[219,-69],[231,-63]],2.346)
  path([[150,-46],[158,-63],[161,-83],[165,-102],[164,-125],[163,-161],[162,-211]],2.968)
  // A low planting strip between the court fences and the through path.
  for(const z of [-194,-181,-164,-151,-136,-122,-83,-67,-51]){
    const [a,b]=[222.26+rng(),z+rng()]
    p.tree(a,b,5.4+rng()*2.1,z%2===0,true)
    for(let j=0;j<4;j++)p.bush(a+.243,b+j*.81,1.28,.016)
    if(z< -110)bench(s,a+3.13,b,PI/2)
  }
  for(const k of [5,7,14,17,20,23])lamp(s,...spine.right[k],-.68)
  for(let k=0;k<6;k++){
    const x=127+k*5.62
    for(const z of [-185,-136,-68]){
      p.tree(x,z+sin(k*.749)*6,5.3+rng()*4,k===1,true)
      p.bush(x+1.04,z+sin(k*.749)*6.16,1.53,.017)
    }
  }
  for(const z of [-224,-202,-187,-169,-134,-115,-96,-61])lamp(s,167,z,PI/2)
  for(let i=0;i<13;i++){
    const x=131+i*9.42,z=-224-8*abs(sin(i*.23))
    p.tree(x,z,6.13+3.1*rng(),false,true)
  }
  for(let j=0;j<11;j++){
    const a=j*.54,x=178+cos(a)*11,z=-67+sin(a)*8.3
    p.tree(x,z,6.15+rng()*2.61,j%4===0,true)
  }
  // Slender trees, not a solid hedge, frame the copper street frontage.
  for(const [x,z] of [[239,-120],[246,-123],[236,-115],[236,-92],[242,-84],[250,-76],
    [259,-69],[281,-68],[291,-71],[315,-81],[341,-81],[356,-77],[393,-59],
    [249,-142],[246,-149],[240,-154],[309,-136],[353,-133],[373,-126],[389,-121]]){
    p.tree(x,z,4.55+2.31*rng(),x%3===0,x>262||z< -128)
    for(let k=-2;k<=2;k++)p.bush(x+k*.79,z+.74,1.04+.26*rng(),.024)
  }
  riversideGardens(s,p)
  for(const x of [188,214,250,283,318,354,396]){
    lamp(s,x,-51,PI)
  }
  eastResidences(s,p)
}
