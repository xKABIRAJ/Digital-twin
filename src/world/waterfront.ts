import * as T from 'three'
import { type Site, type V3, rotated, tint } from './geometry.ts'
import type { Plants } from './plants.ts'
import { PI, lerp, type Point, random, sin, cos, river } from './plan.ts'

const plank=new T.BoxGeometry()
const flag=new T.CylinderGeometry(.12,1,1,5,1,true)
const slate=0x505055
const deckAreas=[[-1,94,106],[1,72,82],[-1,149,162],[1,171,184]]
export function woodWalk(s:Site,side:number,u:Point,v:Point){
  if(!deckAreas.some(([k,start,end])=>k===side&&-u[1]>=start&&-u[1]<end))return false
  const span=1.31
  const corner=(p:Point,dx:number):Point=>[p[0]+dx*side,p[1]]
  s.ground([u,v,corner(v,span),corner(u,span)],.075,0x403329,s.m.granite)
  s.segment(corner(u,-.072),corner(v,-.072),.069,.108,.168,0x754b31,s.m.timber,false)
  s.segment(corner(u,span),corner(v,span),.047,.086,.052,0x826b50,s.m.metal,false)
  for(let i=0;i<7;i++){
    const t=(i+.5)/7,x=lerp(u[0],v[0],t),z=lerp(u[1],v[1],t)
    const color=tint(0xb57751,.872+.123*cos(z*13))
    s.instance(plank,s.m.timber,color,x+side*(span-.18)*.5,.108,z,span+.134,.064,.136,0,0,0,false)
    for(const off of [.104,1.195]){
      s.cylinder(x+side*off,.141,z,.009,.003,slate,.009,0,s.m.metal,false)
    }
  }
  s.collision.surface([u,v,corner(v,span),corner(u,span)],.14,'wood')
  return true
}

// Break the formal kerb with pockets of sedge, seed heads and weathered stone.
// The inner rail of the shoreline is kept clear for walkers and every bridge.
export function fringe(s:Site,p:Plants){
  const rng=random(4973)
  for(const [side,start,end,scale] of [
    [-1,54,58,.65],[1,65,71,.72],[-1,79.8,82,.64],[-1,89.6,93.6,.87],[1,90,96,.84],
    [1,104,109,.55],[-1,138,145,.49],[1,158.8,164,1.1],[-1,161.2,164,1.31],
    [-1,172,177,.65],[1,185,190,.87],[-1,222,228,.94],
  ]){
    const n=Math.round((end-start)*4.11)
    for(let j=0;j<n;j++){
      const t=(j+rng())/n
      const pos=lerp(start,end,t)
      const q=river(pos)
      const w=(.28+.72*sin(PI*t)**.69)*scale
      const edge=q.x+side*q.w
      const x=edge-side*(.24+.39*rng()*w)
      const z=-pos
      const height=(.55+.49*rng())*w
      s.sphere(x,.059,z,.16+.21*rng(),.096+.084*rng(),.22+.17*rng(),tint(0x756f60,.67+.57*rng()),rng()*4,s.m.stone,false)
      p.rushes(x,z,height,.097)
      if(w>.48){
        p.rushes(x-side*.21,z+.106,height*.71,.069)
        // Individually bent stems keep the silhouette irregular at grazing angles.
        for(let k=0;k<3;k++){
          const a=rng()*PI*2
          const tip:V3=[x+.184*cos(a),.11+height*(.78+.26*rng()),z+.214*sin(a)]
          const end:V3=[tip[0]+.036*cos(a),tip[1]+.109,tip[2]+.039*sin(a)]
          s.rod([x,.083,z],tip,.006,0x8b9b42,s.m.solid,false,flag)
          if(k===0||rng()<.45)s.rod(tip,end,.014,0xbf8646,s.m.solid,false,flag)
        }
      }
    }
  }
  shelter(s)
}

// A small timber shelter near the swans, like the one on the university's
// planted bank. The open front faces across the water.
function shelter(s:Site){
  const z=-160.45,x=river(-z).left+.845,angle=PI/2-.16
  const at=(a:number,b:number)=>rotated(x,z,a,b,angle)
  const pt=(a:number,y:number,b:number):V3=>{
    const [u,v]=at(a,b)
    return [u,y,v]
  }
  const boards=0xa96d43,beam=0x604531
  s.box(...pt(0,.169,0),1.84,.151,1.78,beam,angle,s.m.timber)
  for(const side of [-1,1]){
    for(const z of [-.629,.629]){
      s.box(...pt(side*.655,.571,z),.084,1.052,.086,beam,angle,s.m.timber)
    }
    for(let i=0;i<7;i++){
      const h=.289+i*.102
      if(side===1)s.box(...pt(0,h,-.625),1.31,.097,.052,boards,angle,s.m.timber,false)
      s.box(...pt(side*.66,h,0),.052,.097,1.25,boards,angle,s.m.timber,false)
      const u=side*(.077+.118*i)
      s.instance(plank,s.m.timber,0x894327,...pt(u,1.42-.464*Math.abs(u),.032),.143,.041,1.712,angle,0,-side*.435,false)
    }
    s.instance(plank,s.m.timber,0x835335,...pt(side*.414,1.16,.006),.939,.094,1.688,angle,0,-side*.435)
    s.rod(pt(0,1.39,.859),pt(side*.866,1.004,.859),.054,beam,s.m.timber)
  }
  s.box(...pt(0,1.365,0),.11,.083,1.78,beam,angle,s.m.timber)
  s.box(...pt(0,.292,.215),1.09,.063,.9,0xb49554,angle,s.m.timber)
}
