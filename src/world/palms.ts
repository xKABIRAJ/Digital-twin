import * as T from 'three'
import { Faces } from './geometry.ts'
import { PI,TAU,sin,cos,random } from './plan.ts'

// The entrance has date palms with overlapping cut leaf bases. Recessed
// sockets, raised rims and slanted tops all share one instanced trunk.
export function datePalm(distant=false){
  const g=new Faces(),rng=random(93071)
  const rows=51,count=6
  const vertex=(angle:number,t:number,r:number,col:number,u=0,v=0)=>{
    const radius=(.893+.177*Math.exp(-t*22)+.217*t**7)*r
    const x=radius*sin(angle)+.27*sin(t*PI)-.24*t
    return g.vertex(x,t-.5,radius*cos(angle)+.124*t,col,angle/TAU+u,t*4.24+v)
  }
  const quad=(a:number,b:number,c:number,d:number)=>g.indices.push(a,b,c,a,c,d)
  for(let i=0;i<=17;i++)for(let j=0;j<=18;j++){
    const k=vertex(j*TAU/18,i/17,distant?1.04:.84,distant?0x805e42:0x53402f)
    if(j<18&&i<17)quad(k,k+1,k+20,k+19)
  }
  if(distant)return g.geometry()
  const tone=new T.Color()
  for(let i=0;i<rows;i++)for(let j=0;j<count;j++){
    const crown=(i/rows)**8
    const a=(j+i*.469+.045*rng())*TAU/count
    const rise=.12*rng()-.06
    const u=rng(),v=rng(),light=.73+.5*rng()
    const tint=(col:number,brightness=1)=>tone.setHex(col).multiplyScalar(brightness*light).getHex()
    const width=.455+.041*rng(),h=.93+.131*rng()
    const ridge=.944+.124*rng()+.219*crown,tip=.21+.13*rng()+.281*crown
    const outline=[
      [.03,-.969,.89],[.86,-.372,.96],[1.037,.166,1.02],[.69,.77,1.087],
      [.05,.86,1.103],[-.727,.75,1.084],[-1.03,.146,1.01],[-.82,-.37,.944],
    ]
    const center=vertex(a,(i+.21+rise)/rows,ridge+.039,tint(0xa18062),u,v)
    const n=outline.length
    for(let k=0;k<n;k++){
      const [x,y,r]=outline[k]
      const az=a+width*(x+.095*rng())
      const t=(i+rise+y*h+.086*rng())/rows
      const extra=k>=3&&k<=5?tip:0
      vertex(az,t-.007,.741,tint(0x483324),u,v)
      vertex(az,t,ridge*r,tint(k>=3&&k<=5?0x765339:0x604732),u,v)
      vertex(az-width*x*.117,t+.001+extra/rows,ridge*(r+.016),tint(k>=3&&k<=5?0xc9ad88:0x886846,.9+.24*rng()),u,v)
      const left=center+1+3*k,right=center+1+3*((k+1)%n)
      quad(left,right,right+1,left+1)
      quad(left+1,right+1,right+2,left+2)
      g.indices.push(center,left+2,right+2)
    }
  }
  return g.geometry()
}
