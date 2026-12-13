import type { Material } from 'three'
import { type Site, rotated, type V3 } from './geometry.ts'
import { painted } from './materials.ts'
import { rect } from './plan.ts'

const coal=0x263239,bronze=0x836d50,lip=0xd2c3a3,light=0xffe6ad
type Sign={title:string,description:string,id?:string}

// All entries face local +z. The doors are part of the closed exterior.
// The two collision volumes allow walking underneath the projecting canopy.
export function lobby(s:Site,x:number,z:number,yaw:number,sign:Sign,wide=false){
  const at=(u:number,v:number)=>rotated(x,z,u,v,yaw)
  const point=(u:number,y:number,v:number):V3=>{
    const [a,b]=at(u,v)
    return [a,y,b]
  }
  const box=(u:number,y:number,v:number,w:number,h:number,d:number,col:number,mat:Material=s.m.metal,cast=false)=>
    s.box(...point(u,y,v),w,h,d,col,yaw,mat,cast)
  const post=(u:number,y:number,v:number,r:number,h:number,col:number)=>
    s.cylinder(...point(u,y,v),r,h,col,r,yaw,s.m.metal,false)
  const span=wide?7.16:5.82,depth=wide?2.25:1.69
  const shell=span-.44
  const shield=shell*.5-2.01
  box(0,1.4,.086,shell,2.8,.34,coal,s.m.metal,true)
  box(0,3.139,.24,shell,.77,.48,0x685942,s.m.metal,true)
  box(0,3.487,depth*.421,span,.187,depth*1.17,0xe0d9c9,s.m.metal,true)
  box(0,3.376,depth*.595,span-.236,.048,depth*.815,bronze,s.m.metal,true)
  box(0,3.384,depth,span,.053,.052,lip)
  box(0,3.341,depth-.076,span-.41,.027,.03,light,s.m.lamp)
  for(const side of [-1,1]){
    const col=side*(shell*.5-.058)
    box(col,1.548,.288,.146,3.06,.362,lip,s.m.metal,true)
    box(col,1.56,.478,.043,3.115,.012,bronze)
    box(side*(shell*.5+.031),1.57,.108,.058,3.14,.46,coal)
    box(col,.145,.28,.176,.286,.396,coal)
    box(side*(1.94+shield*.5),1.36,.283,shield,2.612,.035,0x426573,s.m.glass)
    for(const u of [side*.948,side*1.898,side*1.913]){
      box(u,1.395,.341,.063,2.718,.126,coal)
      box(u,1.395,.407,.017,2.666,.009,lip)
    }
    // A pair of double doors, each with a recessed bottom rail, a strike
    // plate and cylindrical stainless steel pull bars on stand-offs.
    for(const j of [0,1]){
      const u=side*(.475+.949*j),handle=side*(.948+(j?1:-1)*.126)
      box(u,1.408,.307,.9,2.506,.05,0x153349,s.m.glass)
      box(u,.112,.352,.895,.175,.052,0x846c4c)
      for(const h of [.219,2.658])box(u,h,.353,.895,.043,.051,lip)
      box(handle,1.019,.345,.061,.142,.017,bronze)
      post(handle,1.157,.444,.017,.962,0xe7e2d6)
      for(const y of [.754,1.56]){
        s.rod(point(handle,y,.326),point(handle,y,.442),.015,lip,s.m.metal,false)
      }
    }
    for(let j=0;j<2;j++)post(side*(.8+j*1.35),3.339,depth*.651,.084,.033,light)
    const reader=side*2.16
    box(reader,1.266,.38,.128,.236,.063,coal)
    box(reader,1.34,.414,.068,.014,.009,0x4eb5a0,s.m.lamp)
  }
  box(0,1.395,.386,.092,2.743,.123,bronze)
  box(0,2.722,.329,shell,.099,.179,coal)
  box(0,3.043,.464,shell-.264,.555,.081,0x1a323d)
  box(0,2.781,.496,shell-.263,.038,.044,lip)
  box(0,.04,.416,shell,.042,.263,0xc8ccca)
  // Fine linear entry grating, with a flush granite surround.
  const apron=at(0,1.06)
  s.ground(rect(...apron,span+.42,1.99,yaw),.017,0xc9c4bd,s.m.granite)
  box(0,.028,1.03,4.08,.015,.88,coal)
  for(let i=0;i<18;i++)box(0,.039,.615+i*.049,4.02,.009,.018,0x8b8b7f)
  for(let i=-3;i<=3;i++)box(i*.62,.041,1.03,.022,.009,.854,lip)
  const texture=painted(1024,128,c=>{
    c.fillStyle='#fffcef'
    c.textAlign='left';c.textBaseline='middle'
    if(sign.id){
      c.fillStyle='#d2a454';c.fillRect(20,9,151,110)
      c.fillStyle='#163143';c.font='bold 85px Arial';c.fillText(sign.id,43,70,110)
      c.fillStyle='#fffcef'
    }
    const origin=sign.id?210:50
    c.font='600 68px "PingFang SC","Microsoft YaHei",sans-serif'
    c.fillText(sign.title,origin,64,457)
    const start=origin+Math.min(457,c.measureText(sign.title).width)+32
    c.fillRect(start,32,2,64)
    c.font='bold 35px Arial'
    c.fillText(sign.description,start+26,67,964-start)
  })
  s.label(texture,...point(0,3.054,.516),shell-.67,.51,yaw,true)
  s.shade(...at(0,.57),span+1.82,3.83,.06,yaw)
  s.lightPool(...at(0,depth*.65),span+1.57,5.66,.069,yaw,0xf6b664)
  s.collision.box(...at(0,.22),shell+.18,.62,3.36,yaw)
  s.collision.box(...at(0,depth/2),span,depth,3.56,yaw,3.31)
}
