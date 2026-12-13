import { CatmullRomCurve3, Vector3 } from 'three'
import { TAU, cos, sin, clamp } from '../world/plan.ts'
import type { Part, XYZ } from './mesh.ts'
import { chrome, nylon, cotton, navy } from './finish.ts'

// Sweep the whole padded strap around the shoulder in one piece. Its outer
// surface follows the seam from the adjuster to the top of the backpack.
export function shoulderStrap(b:Part,side:number){
  const {hero,tee,jacket}=b.look
  const hood=!tee&&!jacket
  const width=hero?.034:.032
  const path=new CatmullRomCurve3([
    new Vector3(.215*side,.236,-.109),
    new Vector3(.20*side,.283,-.124),
    new Vector3(.18*side,.36,-.139),
    new Vector3(.174*side,.439,-.139),
    new Vector3(.173*side,.482,hood?-.121:-.108),
    new Vector3(.17*side,.511,-.076),
    new Vector3(.176*side,.52,-.027),
    new Vector3(.175*side,.518,.045),
    new Vector3(.164*side,.498,.106),
    new Vector3(.151*side,.451,.196),
    new Vector3(.14*side,.379,.214),
  ])
  const steps=hero?40:22
  const stations=Array.from({length:steps+1},(_,i)=>{
    const v=i/steps,center=path.getPoint(v),along=path.getTangent(v)
    const cross=new Vector3(1,0,side*(.54-.83*v))
    const normal=along.clone().cross(cross).normalize()
    cross.crossVectors(normal,along).normalize()
    const w=width*(.8+.2*clamp(v*5,0,1))
    return (x:number,z:number):XYZ=>{
      const p=center.clone().addScaledVector(cross,x*w).addScaledVector(normal,z*.011)
      return [p.x,p.y,p.z]
    }
  })
  const round=(n:number)=>Math.sign(n)*Math.abs(n)**.54
  b.panel(0x273547,(u,v)=>{
    const a=(u-.5)*TAU
    return stations[Math.round(v*steps)](round(sin(a)),round(cos(a)))
  },hero?20:12,steps,nylon)
  for(const k of [-1,1]){
    b.thread(0x4b5967,stations.map(at=>at(k*.88,.81)),hero?.0016:.0014,nylon)
    if(hero)b.thread(0x131e2a,stations.map(at=>at(k*.986,.15)),.0026,nylon)
  }
  // Webbing below the buckle wraps under the arm to the back panel.
  const strap=new CatmullRomCurve3([
    new Vector3(.156*side,.079,.163),new Vector3(.224*side,.134,.067),
    new Vector3(.242*side,.21,-.058),new Vector3(.207*side,.264,-.123)
  ])
  b.panel(0x293342,(u,v)=>{
    const p=strap.getPoint(v)
    const across=strap.getTangent(v).cross(new Vector3(side,0,0)).normalize()
    return p.addScaledVector(across,(u-.5)*side*.039).toArray()
  },3,17,nylon)
  const angle:XYZ=[.245,-side*.419,side*.147]
  b.box(0x495769,[side*.207,.265,-.134],[.068,.038,.018],.007,angle,chrome)
  b.box(0x141d28,[side*.203,.265,-.144],[.045,.02,.01],.003,angle,nylon)
  if(hero)b.box(0x71797b,[side*.201,.265,-.15],[.046,.005,.004],.001,angle,chrome)
}

export function neckline(b:Part){
  // A ribbed double binding follows the shoulder line, cut lower at the
  // throat. The inside edge tucks back under the collar.
  const band=(u:number,v:number):XYZ=>{
    const a=(u-.5)*TAU
    const r=Math.min(1,(1-v)*1.24)
    const tuck=clamp((.194-v)/.194,0,1)
    const radius=.087+.067*r-.041*tuck
    const z=.088+.035*r-.029*tuck
    const y=.545-.027*r-.003*cos(a)+.0028*sin(v*Math.PI)-.008*tuck
    return [radius*sin(a),y,-z*cos(a)]
  }
  b.panel(navy,band,42,8,cotton)
  for(const k of [.22,.38,.97]){
    const points=Array.from({length:43},(_,i)=>band(i/42,k))
    b.thread(k===.38?0x536072:navy,points,k===.38?.00096:.0027,cotton)
  }
}
