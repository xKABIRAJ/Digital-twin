import * as T from 'three'
import type { Collision } from '../world/collision.ts'
import { levelAt } from '../world/elevation.ts'
import { clamp } from '../world/plan.ts'
import { sole } from './gait.ts'

type Walker={root:T.Object3D,limbs:{ankle:T.Object3D}[]}

// A single camera-independent pass for all nearby soles. The heel and the
// forefoot can lift independently or land on two different stair treads.
export class Contacts {
  readonly mesh:T.InstancedMesh
  private walkers:Walker[]=[]
  private point=new T.Vector3()
  private stamp=new T.Object3D()
  private weight=new T.Color()
  constructor(private ground:Collision){
    const material=new T.ShaderMaterial({
      transparent:true,depthWrite:false,
      vertexShader:`
        varying vec2 xy;
        varying float opacity;
        void main(){
          xy=2.*uv-1.;
          opacity=instanceColor.r;
          gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
        }`,
      fragmentShader:`
        varying vec2 xy;
        varying float opacity;
        void main(){
          float r2=dot(xy,xy);
          float contact=(1.-smoothstep(.03,1.,r2))*(.24+.76*exp(-3.59*r2));
          gl_FragColor=vec4(.008,.006,.012,opacity*contact);
        }`,
    })
    const mesh=this.mesh=new T.InstancedMesh(new T.PlaneGeometry().rotateX(-Math.PI/2),material,192)
    mesh.name='Sole contact shadows'
    mesh.frustumCulled=false
    mesh.count=0
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.setColorAt(0,this.weight)
    mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
  }
  add(walker:Walker){this.walkers.push(walker)}
  update(px:number,pz:number){
    const {point,stamp,weight,mesh}=this
    mesh.count=0
    for(const {root,limbs} of this.walkers){
      if(!root.visible||!root.parent?.visible)continue
      const d2=(root.position.x-px)**2+(root.position.z-pz)**2
      if(d2>=22**2)continue
      const fade=clamp((22**2-d2)/(22**2-12**2),0,1)
      for(const {ankle} of limbs){
        ankle.updateWorldMatrix(true,false)
        const m=ankle.matrixWorld.elements
        stamp.rotation.y=Math.atan2(m[8],m[10])
        for(const offset of [.019,-.117]){
          point.set(0,-sole,offset).applyMatrix4(ankle.matrixWorld)
          const {x,y,z}=point
          const level=levelAt(x,z,root.position.y)
          const floor=level||this.ground.floorHeight(x,z)
          const h=Math.max(0,y-floor)
          if(h>.265||y<floor-.058||mesh.count>=mesh.instanceMatrix.count)continue
          const width=(offset>0?.277:.309)*root.scale.x
          const spread=h*.93
          stamp.scale.set(width+spread,1,width*1.26+spread)
          stamp.position.set(x,floor+(level?.009:.005),z)
          stamp.updateMatrix()
          mesh.setMatrixAt(mesh.count,stamp.matrix)
          mesh.setColorAt(mesh.count++,weight.setScalar(fade*.68*Math.exp(-13.6*h)))
        }
      }
    }
    mesh.visible=mesh.count>0
    mesh.instanceMatrix.needsUpdate=mesh.instanceColor!.needsUpdate=true
  }
}
