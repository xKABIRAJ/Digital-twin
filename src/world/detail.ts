import * as T from 'three'
import type { Site } from './geometry.ts'
import { datePalm } from './palms.ts'

type Tile={
  mesh:T.InstancedMesh
  full:T.BufferGeometry
  proxy?:T.BufferGeometry
  reach:Float32Array
  center:T.Vector3
  radius:number
}

// Sort immutable instance arrays once. A draw can then submit just the
// visible prefix, without uploading matrices or allocating a new mesh as
// the camera moves. Always keep the skyline and the large building shells.
function sortBySize(mesh:T.InstancedMesh){
  const geo=mesh.geometry
  if(!geo.boundingBox)geo.computeBoundingBox()
  const extent=geo.boundingBox!.getSize(new T.Vector3())
  const scale=new T.Vector3(),matrix=new T.Matrix4()
  const reach=new Float32Array(mesh.count)
  const order=Array.from({length:mesh.count},(_,i)=>{
    mesh.getMatrixAt(i,matrix)
    const {x,y,z}=scale.setFromMatrixScale(matrix).multiply(extent)
    const longest=Math.max(x,y,z),middle=x+y+z-longest-Math.min(x,y,z)
    // A narrow rail can span many pixels. Give it more reach than a single
    // bolt, but less than a wall of the same length.
    const size=.22*longest+.78*middle
    reach[i]=size>3.6?Infinity:46+134*size
    return i
  })
  order.sort((a,b)=>reach[b]-reach[a])
  const reorder=(attr:T.InstancedBufferAttribute)=>{
    const stride=attr.itemSize,source=attr.array.slice()
    for(let i=0;i<order.length;i++){
      const j=order[i]*stride
      for(let k=0;k<stride;k++)attr.array[i*stride+k]=source[j+k]
    }
    attr.needsUpdate=true
  }
  reorder(mesh.instanceMatrix)
  if(mesh.instanceColor)reorder(mesh.instanceColor)
  return Float32Array.from(order,i=>reach[i])
}

export function campusDetail(site:Site){
  const tiles:Tile[]=[]
  const palm=datePalm(true)
  for(const mesh of site.root.children){
    if(!(mesh instanceof T.InstancedMesh)||mesh.material===site.m.skyline||!mesh.boundingSphere)continue
    const {center,radius}=mesh.boundingSphere
    const proxy=mesh.material===site.m.palmBark?palm:undefined
    const reach=sortBySize(mesh)
    if(!proxy&&reach[reach.length-1]===Infinity)continue
    tiles.push({mesh,reach,full:mesh.geometry,proxy,center,radius})
  }
  // Distances are measured to the closest edge of each tile, including
  // its height. A telephoto view retains the same detail per screen pixel.
  return (camera?:T.PerspectiveCamera)=>{
    const factor=camera?Math.min(1.1,1.715*Math.tan(camera.fov*Math.PI/360)):0
    for(const tile of tiles){
      const {mesh,center,radius,reach,full,proxy}=tile
      const distance=camera?Math.max(0,camera.position.distanceTo(center)-radius)*factor:0
      if(proxy)mesh.geometry=distance>28?proxy:full
      let first=0,last=reach.length
      if(distance<=reach[last-1])first=last
      while(first<last){
        const mid=(first+last)>>1
        if(reach[mid]>=distance)first=mid+1
        else last=mid
      }
      mesh.count=first
      mesh.visible=first>0
    }
  }
}
