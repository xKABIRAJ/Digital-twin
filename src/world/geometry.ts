import * as T from 'three'
import { Collision } from './collision.ts'
import type { Greeting } from '../character/greeting.ts'
import { Contacts } from '../character/contacts.ts'
import { abs, cos, floor, hypot, sin, type Point } from './plan.ts'
import { type Surfaces } from './materials.ts'
import type { RoboDogDirectory } from './robodogs.ts'

export type V3 = [number,number,number]
export type SeatSpot = {
  x: number, z: number, y: number, heading: number,
  standX: number, standZ: number, kind: 'bench' | 'chair'
}
export type MapKind = 'lawn'|'canal'|'building'|'path'|'road'|'track'|'tree'|'bridge'|'deck'|'court'
export type Feature = { kind: MapKind, outline: Point[] }
export const mapLayers:MapKind[]=['lawn','road','canal','path','court','track','bridge','deck','building','tree']
type InstanceGroup = { geo: T.BufferGeometry, mat: T.Material, matrices:number[], colors:number[], shadows:boolean }

const box = new T.BoxGeometry()
const prism = new T.CylinderGeometry(1,1,1,12)
const disk = new T.CylinderGeometry(1,1,1,64)
const ball = new T.SphereGeometry(1,10,7)
const plane = new T.PlaneGeometry()
const dummy = new T.Object3D(), up = new T.Vector3(0,1,0), direction = new T.Vector3()
const tempColor = new T.Color()

// Small unindexed pieces are written into indexed meshes once per spatial tile.
export class Faces {
  xyz:number[]=[]
  rgb:number[]=[]
  uv:number[]=[]
  indices:number[]=[]
  vertex(x:number,y:number,z:number,col:number,u=x,v=z) {
    this.xyz.push(x,y,z)
    this.uv.push(u,v)
    tempColor.setHex(col)
    this.rgb.push(tempColor.r,tempColor.g,tempColor.b)
    return this.xyz.length/3-1
  }
  quad(a:V3,b:V3,c:V3,d:V3, color:number,top=color) {
    const i=this.vertex(...a,color,0,0)
    this.vertex(...b,color,1,0)
    this.vertex(...c,top,1,1)
    this.vertex(...d,top,0,1)
    this.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  floor(pts:Point[],y:number,color:number,flip=false,holes:Point[][]=[]) {
    const poly=pts.map(p=>new T.Vector2(...p))
    const cutouts=holes.map(hole=>hole.map(p=>new T.Vector2(...p)))
    const tris=T.ShapeUtils.triangulateShape(poly,cutouts)
    const start=this.xyz.length/3
    for(const {x,y:z} of poly.concat(...cutouts)) this.vertex(x,y,z,color)
    for(const [a,b,c] of tris) this.indices.push(start+a,start+(flip?b:c),start+(flip?c:b))
  }
  geometry() {
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(this.xyz,3))
    g.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    g.setIndex(this.indices)
    g.computeVertexNormals()
    g.computeBoundingSphere()
    return g
  }
}

export class Site {
  readonly root = new T.Group()
  readonly collision = new Collision()
  readonly contacts = new Contacts(this.collision)
  readonly features:Feature[]=[]
  readonly routes:T.CatmullRomCurve3[]=[]
  greeting?:Greeting
  robodogs?:RoboDogDirectory
  readonly seats:SeatSpot[]=[]
  readonly readers:{x:number,z:number,yaw:number,variant:number}[]=[]
  readonly tables:{x:number,z:number,yaw:number,variant:number,partner:number}[]=[]
  readonly turf:{pts:Point[],y:number,lawn:boolean}[]=[]
  readonly lamps:V3[]=[]
  readonly water = new Faces()
  readonly swans=Array.from({length:3},()=>new T.Vector3(500,500,0))
  private batches = new Map<string,InstanceGroup>()
  private sheets = new Map<string,{mat:T.Material, data:Faces, shadows:boolean}>()
  constructor(public m:Surfaces) {}
  map(kind:MapKind,outline:Point[]) { this.features.push({kind,outline}) }

  private append(geo:T.BufferGeometry, mat:T.Material, col:number, shadows=true) {
    const {x,z}=dummy.position
    const key=[geo.id,mat.id,shadows,floor((x+32)/64),floor((z+32)/64)].join('.')
    let g=this.batches.get(key)
    if(!g) {
      g={geo,mat,matrices:[],colors:[],shadows}
      this.batches.set(key,g)
    }
    dummy.updateMatrix()
    g.matrices.push(...dummy.matrix.elements)
    tempColor.setHex(col)
    g.colors.push(tempColor.r,tempColor.g,tempColor.b)
  }
  instance(geo:T.BufferGeometry,mat:T.Material,c:number,x:number,y:number,z:number,w:number,h:number,d:number,yaw=0,pitch=0,roll=0,shadow=true) {
    dummy.position.set(x,y,z)
    dummy.rotation.set(pitch,yaw,roll,'YXZ')
    dummy.scale.set(w,h,d)
    this.append(geo,mat,c,shadow)
  }
  box(x:number,y:number,z:number,w:number,h:number,d:number,col:number,yaw=0,mat:T.Material=this.m.solid,shadows=true) {
    this.instance(box,mat,col,x,y,z,w,h,d,yaw,0,0,shadows)
  }
  cylinder(x:number,y:number,z:number,rx:number,h:number,col:number,rz=rx,yaw=0,mat:T.Material=this.m.solid,shadows=true) {
    this.instance(rx>.52?disk:prism,mat,col,x,y,z,rx,h,rz,yaw,0,0,shadows)
  }
  sphere(x:number,y:number,z:number,rx:number,ry:number,rz:number,col:number,yaw=0,mat:T.Material=this.m.solid,shadows=true) {
    this.instance(ball,mat,col,x,y,z,rx,ry,rz,yaw,0,0,shadows)
  }
  rod(a:V3,b:V3,r:number,col:number,mat:T.Material=this.m.solid,shadows=true,geo:T.BufferGeometry=prism) {
    direction.set(b[0]-a[0],b[1]-a[1],b[2]-a[2])
    const h=direction.length()
    if(h<.00001)return
    dummy.position.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2)
    dummy.scale.set(r,h,r)
    dummy.quaternion.setFromUnitVectors(up,direction.normalize())
    this.append(geo,mat,col,shadows)
  }
  segment(a:Point,b:Point,y:number,h:number,d:number,col:number,mat:T.Material=this.m.solid,shadow=true,overlap=.008) {
    const dx=b[0]-a[0],dz=b[1]-a[1]
    const width=hypot(dx,dz)
    if(width<.0001)return
    this.box((a[0]+b[0])/2,y,(a[1]+b[1])/2,width+overlap,h,d,col,Math.atan2(-dz,dx),mat,shadow)
  }
  line(pts:Point[],y:number,h:number,d:number,col:number,mat:T.Material=this.m.solid,loop=false,shadow=true) {
    for(let i=loop?0:1;i<pts.length;i++)this.segment(pts[(i+pts.length-1)%pts.length],pts[i],y,h,d,col,mat,shadow)
  }
  batch(mat:T.Material,x:number,z:number,shadows=true) {
    const key=[mat.id,shadows,floor((x+42)/84),floor((z+42)/84)].join('.')
    if(!this.sheets.has(key)) this.sheets.set(key,{mat,data:new Faces(),shadows})
    return this.sheets.get(key)!.data
  }
  ground(pts:Point[],y:number,col:number,mat:T.Material=this.m.faces,shadows=false) {
    this.batch(mat,...pts[0],shadows).floor(pts,y,col)
    this.collision.surface(pts,y,mat===this.m.lawn?'grass':mat===this.m.road?'asphalt':'stone')
    if(y>.01&&y<.09)this.turf.push({pts,y,lawn:mat===this.m.lawn})
  }
  slab(pts:Point[],y:number,h:number,col:number,side=col,mat:T.Material=this.m.faces,shadow=true) {
    const faces=this.batch(mat,...pts[0],shadow)
    faces.floor(pts,y+h,col)
    faces.floor(pts,y,col,true)
    for(let i=0;i<pts.length;i++){
      const [x,z]=pts[i], [u,v]=pts[(i+1)%pts.length]
      faces.quad([x,y,z],[u,y,v],[u,y+h,v],[x,y+h,z],side)
    }
  }
  shade(x:number,z:number,w:number,d:number,y=.033,yaw=0,tint=0x757069) {
    this.instance(plane,this.m.shade,tint,x,y,z,w,d,1,yaw,-Math.PI/2,0,false)
  }
  lightPool(x:number,z:number,w:number,d=w,y=.048,yaw=0,tint=0xffb563) {
    this.instance(plane,this.m.pool,tint,x,y,z,w,d,1,yaw,-Math.PI/2,0,false)
  }
  // Used for both hand-painted signs and detail panels on the architecture.
  label(texture:T.Texture,x:number,y:number,z:number,width:number,height:number,yaw=0,lit=false) {
    const mat = new T.MeshLambertMaterial({
      map:texture,transparent:true,alphaTest:.18,emissiveMap:texture,
      emissive:lit?0x99958c:0x2b2c2f,depthWrite:true,
    })
    const mesh = new T.Mesh(plane,mat)
    mesh.scale.set(width,height,1)
    mesh.position.set(x,y,z)
    mesh.rotation.y=yaw
    mesh.receiveShadow=true
    this.root.add(mesh)
    return mesh
  }
  finish(){
    for(const {geo,mat,matrices,colors,shadows} of this.batches.values()){
      const mesh = new T.InstancedMesh(geo,mat,colors.length/3)
      mesh.instanceMatrix.array.set(matrices)
      mesh.instanceColor=new T.InstancedBufferAttribute(new Float32Array(colors),3)
      mesh.receiveShadow=mat!==this.m.shade && mat!==this.m.pool
      mesh.castShadow=shadows
      mesh.computeBoundingSphere()
      mesh.name=mat.name || 'Campus'
      this.root.add(mesh)
    }
    for(const {data,mat,shadows} of this.sheets.values()){
      const mesh=new T.Mesh(data.geometry(),mat)
      mesh.receiveShadow=true
      mesh.castShadow=shadows
      mesh.name=mat.name || 'Surface'
      this.root.add(mesh)
    }
    this.sheets.clear()
    this.batches.clear()
    this.root.traverse(obj=>{ obj.updateMatrix(); obj.matrixAutoUpdate=false })
    this.root.updateMatrixWorld(true)
  }
}

export function rotated(x:number,z:number,dx:number,dz:number,yaw:number):Point {
  return [x+dx*cos(yaw)+dz*sin(yaw),z+dz*cos(yaw)-dx*sin(yaw)]
}

export function tint(col:number,gain:number) {
  return tempColor.setHex(col).multiplyScalar(abs(gain)).getHex()
}
