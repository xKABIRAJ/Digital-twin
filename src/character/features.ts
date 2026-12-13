import type { Vector3 } from 'three'
import { clamp } from '../world/plan.ts'

// Measurements in mm. Treat the cranium, eyes and neck as anchors. Most of
// the variation comes from the lower face and the profile of the nose.
// Jaw, cheek, chin length, chin depth, eye spacing, nose width and projection,
// mouth width, lip volume, eyebrow height and arch.
const faces=[
  [ 3.1, 1.4, 1.9, 3.1, .5,-1.9, 2.8,-1.3,-1.7, 1.7, .4],
  [ 6.1, 4.1,-6.6,-2.5,-1.6, 1.8,-3.4, 3.3,-.4,-.7,-1.3],
  [-1.9, 1.2, 2.8, .4, 1.1,-1.9, 1.2,-1.6, 1.1, 1.2, 1.6],
  [-5.5,-1.4, 6.6, 2.2, 2.2,-2.3, 3.9,-3.1,-1.7, 2.8, .6],
  [ 5.6, 3.3, 4.3, 3.8,-.8, 2.3, 1.2, 2.6, .2, -.3, 1.6],
  [ 4.5, 4.8,-4.8, 1.4,-1.7, 1.2,-2.8, 2.8,-1.2, 1.7,-1.3],
  [-2.1,-2.7, 2.9, .8, .6, .5, 4.7,-1.9,-1.1, 3.2, 1.6],
  [ .1,-1.6, 5.4, 2.1, 1.6,-.6, 2.9, .4,-1.4, .1,  .8],
  [ 2.9, 3.4,-4.3,-1.8, 2.5, 2.6,-4.3, 4.2, 1.1, 2.1,-.7],
]

function ease(t:number){
  t=clamp(t,0,1)
  return t*t*(3-2*t)
}
const bell=(p:number)=>Math.exp(-p*p)

export function features(variant:number){
  const [jaw,cheek,length,chin,spacing,ala,tip,mouth,lip,brow,arch]=faces[variant+1]
  return (point:Vector3)=>{
    const x=point.x*1000,y=point.y*1000,z=point.z*1000
    // Leave a continuous boundary under the hairline and inside the collar.
    if(y>90||y< -114||z>12)return point
    const across=Math.abs(x),side=Math.sign(x)
    const weight=(variant===-1?.87:.63)*ease((90-y)/29)*ease((y+114)/23)*ease((12-z)/45)
    const front=ease((-z-48)/31)
    const jawline=bell((y+51)/35)
    const cheekbone=bell((y+4)/31)
    const nose=bell(across/19)*bell((y+6)/22)*front
    const lips=bell(across/33)*bell((y+41)/15)*front
    const eye=ease((y-11)/14)*ease((72-y)/19)*ease((69-across)/18)*ease(across/14)*front
    const round=bell((y+78)/21)*front
    const width=jaw*jawline+cheek*cheekbone
    const raising=brow+arch*clamp((across-31)/18,-1,1)
    const dx=width*ease(across/54)+spacing*eye+ala*across/10*nose+mouth*across/21*lips
    const dy=eye*raising*ease((y-40)/6)-length*ease((-y-19)/55)*front
      +(y+41)*.079*lip*lips+.21*tip*nose
    const dz=tip*nose+lip*lips+chin*round+.65*cheek*cheekbone*bell((across-46)/25)*front
    return point.set((x+side*dx*weight)*.001,(y+dy*weight)*.001,(z-dz*weight)*.001)
  }
}
