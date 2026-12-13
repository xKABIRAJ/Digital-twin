import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { TAU, clamp, lerp, sin, cos } from '../world/plan.ts'
import { type Look, hard, locks, jean, cotton, nylon } from './finish.ts'

export type XYZ=[number,number,number]
type Profile=[y:number,width:number,depth:number,offset?:number]
const smoothSphere=new T.SphereGeometry(1,22,16),smallSphere=new T.SphereGeometry(1,11,8)
const yAxis=new T.Vector3(0,1,0)

// Sew elliptical rings together. A duplicated column keeps the seam at the
// back of the garment, while matching its normals across the UV boundary.
function contour(profile:Profile[],n:number,finish:number,detailed:boolean){
  const curve=new T.CatmullRomCurve3(profile.map(([y,w,d])=>new T.Vector3(w,y,d)),false,'catmullrom',.4)
  const vs=[],index=[],uv=[],shade=[]
  const folds=finish===jean||finish===cotton
  const rows=(detailed?4:2)*(profile.length-1)
  const height=profile.at(-1)![0]-profile[0][0]
  const radius=Math.max(...profile.map(p=>p[1]))
  for(let j=0;j<=rows;j++){
    const t=j/rows,u=t*(profile.length-1),k=Math.floor(u),p=curve.getPoint(t)
    const z=lerp(profile[k][3]||0,profile[Math.min(k+1,profile.length-1)][3]||0,u-k)
    for(let i=0;i<=n;i++){
      const a=i*TAU/n
      let x=p.x*sin(a),y=p.y,d=p.z*cos(a)
      let occlusion=1
      if(folds&&height>.09){
        const detail=clamp(height/.25,0,1)*clamp(12*Math.min(t,1-t),0,1)
        const wrinkle=sin(a*5.+t*3.1)*.022+cos(a*8.-t*7.)*.014
        const crease=(1.-cos(y*99+sin(a*2+t)*2.8+cos(a*3.-1.9*t)))*.5
        const hem=radius>.16?Math.exp(-90*(y-.106)**2):.71
        const fold=(.016-.061*crease**3+sin(y*50+a*3)*.024)*hem
        const r=1.+(wrinkle+fold)*detail
        x*=r;d*=r
        y+=.006*detail*cos(a*3.+y*12.)
        occlusion=1+Math.min(0,(fold*4.9+wrinkle*3.1)*detail)
      }
      if(finish===nylon&&radius>.105){
        // A canvas compartment bows out at the centre and puckers where
        // the side gussets pull against the top and bottom seams.
        const round=(v:number)=>Math.sign(v)*Math.abs(v)**.59
        const edge=round(sin(a)),face=round(cos(a))
        const inward=.5+.5*sin(136*y-8*edge+1.4*cos(a*3+2*t))
        const tension=clamp((Math.abs(edge)-.38)*1.7,0,1)*sin(t*TAU*.5)
        const dent=tension*(inward**2+.58*sin(a*14+t*5.))
        x=p.x*edge*(1-.024*dent)
        d=p.z*face*(1-.11*dent)
        y+=.003*edge*cos(7*a+8*t)
        occlusion=clamp(.97-.36*dent-.15*edge**2,.56,1.)
      }
      shade.push(occlusion)
      vs.push(x,y,z+d)
      uv.push(...(finish===locks?[i/n,t]:[i/n*Math.max(1,Math.round(TAU*radius/.434)),y/.434]))
      if(j<rows&&i<n){
        const a=j*(n+1)+i,b=a+1
        index.push(a,b,a+n+1,b,b+n+1,a+n+1)
      }
    }
  }
  // Joint rotation can uncover an oblique end of a sleeve or trouser leg.
  // Duplicate the ring to keep its end normal out of the woven side walls.
  if(finish!==locks)for(const top of [false,true]){
    const [y,w,d,z=0]=top?profile.at(-1)!:profile[0]
    if(Math.min(w,d)<.009)continue
    const center=vs.length/3
    vs.push(0,y,z)
    uv.push(.5,.5)
    const start=top?rows*(n+1):0
    for(let j=0;j<n;j++){
      const k=(start+j)*3
      vs.push(vs[k],vs[k+1],vs[k+2])
      uv.push(vs[k]/.434+.5,(vs[k+2]-z)/.434+.5)
      const a=center+1+j,b=center+1+(j+1)%n
      index.push(center,top?a:b,top?b:a)
    }
  }
  const g=new T.BufferGeometry()
  g.userData.shade=shade
  g.setAttribute('position',new T.Float32BufferAttribute(vs,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals()
  const normal=g.getAttribute('normal')
  for(let i=0;i<=rows;i++){
    const a=i*(n+1),b=a+n
    const m=new T.Vector3().fromBufferAttribute(normal,a).add(new T.Vector3().fromBufferAttribute(normal,b)).normalize()
    for(const j of [a,b])normal.setXYZ(j,m.x,m.y,m.z)
  }
  return g
}

export function joint(parent:T.Object3D,x:number,y:number,z:number){
  const bone=new T.Bone()
  bone.position.set(x,y,z)
  parent.add(bone)
  return bone
}

// Parts sharing a joint are baked into one mesh, with per-vertex material IDs.
export class Part {
  private pieces:T.BufferGeometry[]=[]
  constructor(public look:Look){}
  private add(geometry:T.BufferGeometry,col:number,at:XYZ,rot:XYZ=[0,0,0],type?:number){
    const geom=geometry
    if(!geom.index)geom.setIndex(Array.from({length:geom.getAttribute('position').count},(_,i)=>i))
    const [shade,surface]=this.look.dye.get(col)??[col,hard]
    const finish=type??surface
    geom.rotateZ(rot[2]);geom.rotateX(rot[0]);geom.rotateY(rot[1])
    geom.translate(...at)
    const p=geom.getAttribute('position')
    const c=new T.Color(shade),rgb=new Float32Array(p.count*3)
    for(let j=0;j<p.count;j++){
      const value=geom.userData.shade?.[j]??1
      rgb[j*3]=c.r*value;rgb[j*3+1]=c.g*value;rgb[j*3+2]=c.b*value
    }
    delete geom.userData.shade
    geom.setAttribute('color',new T.BufferAttribute(rgb,3))
    geom.setAttribute('finishId',new T.BufferAttribute(new Float32Array(p.count).fill(finish),1))
    this.pieces.push(geom)
  }
  oval(c:number,at:XYZ,size:XYZ,rot?:XYZ,type?:number){
    this.add((this.look.hero&&Math.max(...size)>.044?smoothSphere:smallSphere).clone().scale(...size),c,at,rot,type)
  }
  cloth(c:number,profile:Profile[],at:XYZ=[0,0,0],rot?:XYZ,type?:number){
    const finish=type??this.look.dye.get(c)?.[1]??hard
    const n=finish===locks?(this.look.hero?13:7):finish===nylon&&profile.length>=5?(this.look.hero?52:20):(this.look.hero?40:profile.length>3?24:18)
    this.add(contour(profile,n,finish,this.look.hero),c,at,rot,finish)
  }
  // A curved cut of fabric, with the weave in the same units as the garment.
  panel(color:number,point:(u:number,v:number)=>XYZ,w:number,h:number,finish:number){
    const geometry=new T.BufferGeometry(),p=[],uv=[],index=[]
    for(let j=0;j<=h;j++)for(let i=0;i<=w;i++){
      const a=point(i/w,j/h)
      p.push(...a)
      uv.push(a[0]/.434,a[1]/.434)
      if(i===w||j===h)continue
      const k=i+j*(w+1)
      index.push(k,k+w+1,k+1,k+1,k+w+1,k+w+2)
    }
    geometry.setAttribute('position',new T.Float32BufferAttribute(p,3))
    geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    geometry.setIndex(index)
    geometry.computeVertexNormals()
    this.add(geometry,color,[0,0,0],undefined,finish)
  }
  box(c:number,at:XYZ,size:XYZ,r=.01,rot?:XYZ,type?:number){
    const max=Math.max(...size)
    const seg=this.look.hero&&max>.13?3:1
    const g=r<.0015?new T.BoxGeometry(...size):new RoundedBoxGeometry(...size,seg,r)
    if((type??this.look.dye.get(c)?.[1])===nylon){
      const uv=g.getAttribute('uv')
      for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*size[0]*2.4,uv.getY(i)*size[1]*2.4)
    }
    this.add(g,c,at,rot,type)
  }
  thread(c:number,path:XYZ[],r:number,type?:number){
    const curve=new T.CatmullRomCurve3(path.map(p=>new T.Vector3(...p)))
    this.add(new T.TubeGeometry(curve,Math.max(7,path.length*(this.look.hero?4:3)),r,this.look.hero?10:7),c,[0,0,0],undefined,type)
  }
  stroke(c:number,a:XYZ,b:XYZ,r:number,type?:number){
    const v=new T.Vector3(...b).sub(new T.Vector3(...a))
    const g=new T.CylinderGeometry(r,r,v.length(),this.look.hero?8:5)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(yAxis,v.normalize()))
    this.add(g,c,[(a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2],undefined,type)
  }
  // A single sleeve or bare limb spans the joint. Bias the inner crease so
  // the outside follows the elbow/knee smoothly even in a deep bend.
  flex(upper:T.Bone,lower:T.Bone,mat:T.Material,bend=1){
    const geom=mergeGeometries(this.pieces,false)
    const p=geom.getAttribute('position')
    const weights=new Float32Array(p.count*4),indices=new Uint16Array(p.count*4)
    for(let i=0;i<p.count;i++){
      const z=bend*p.getZ(i)
      const extent=.102+.42*z
      const w=T.MathUtils.smoothstep(lower.position.y-p.getY(i)+.055*z,-extent,extent)
      indices[i*4+1]=1
      weights[i*4]=1-w
      weights[i*4+1]=w
    }
    geom.setAttribute('skinIndex',new T.BufferAttribute(indices,4))
    geom.setAttribute('skinWeight',new T.BufferAttribute(weights,4))
    const mesh=new T.SkinnedMesh(geom,mat)
    mesh.castShadow=mesh.receiveShadow=true
    upper.add(mesh)
    upper.updateWorldMatrix(true,true)
    mesh.bind(new T.Skeleton([upper,lower]))
    this.pieces=[]
  }
  attach(bone:T.Object3D,mat:T.Material,scale?:XYZ){
    if(!this.pieces.length)return
    const geom=mergeGeometries(this.pieces,false)
    const mesh=new T.Mesh(geom,mat)
    if(scale)mesh.scale.set(...scale)
    mesh.castShadow=mesh.receiveShadow=true
    bone.add(mesh)
    this.pieces=[]
  }
}
