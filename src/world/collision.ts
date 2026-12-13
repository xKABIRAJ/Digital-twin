import { abs, clamp, cos, floor, hypot, max, min, sin, type Point, bounds } from './plan.ts'

type Obstacle = {
  x: number, z: number, w: number, d: number, c: number, s: number,
  radius: number, height: number, bottom: number
}
export type Footing='stone'|'grass'|'wood'|'asphalt'
type Surface={outline:Point[],y:number,footing:Footing}
const cellSize = 12
const key = (i: number, j: number) => i + j * 1024
const radius = .34

// Ground-plane capsules, circles and oriented boxes share the same narrow phase.
// Registering a raised volume lets the camera collide with an overhang independently.
export class Collision {
  private cells = new Map<number, Obstacle[]>()
  private surfaces = new Map<number, Surface[]>()

  // Use the actual path, lawn and bridge outlines for shoe placement.
  surface(outline:Point[],y:number,footing:Footing='stone'){
    if(y<.01||y>.2)return
    const xx=outline.map(p=>p[0]),zz=outline.map(p=>p[1])
    const a=floor(min(...xx)/cellSize),b=floor(max(...xx)/cellSize)
    const c=floor(min(...zz)/cellSize),d=floor(max(...zz)/cellSize)
    const patch={outline,y,footing}
    for(let i=a;i<=b;i++) for(let j=c;j<=d;j++){
      const k=key(i,j)
      if(!this.surfaces.has(k))this.surfaces.set(k,[])
      this.surfaces.get(k)!.push(patch)
    }
  }
  private support(x:number,z:number){
    const surfaces=this.surfaces.get(key(floor(x/cellSize),floor(z/cellSize)))
    let ground:Surface|undefined
    if(surfaces)for(const surface of surfaces){
      const {outline,y}=surface
      if(ground&&y<=ground.y)continue
      let inside=false
      for(let i=0,j=outline.length-1;i<outline.length;j=i++){
        const [x0,z0]=outline[i],[x1,z1]=outline[j]
        if((z0>z)!==(z1>z)&&x<(x1-x0)*(z-z0)/(z1-z0)+x0)inside=!inside
      }
      if(inside)ground=surface
    }
    return ground
  }
  footing(x:number,z:number){return this.support(x,z)?.footing??'stone'}
  floorHeight(x:number,z:number){
    return (this.support(x,z)?.y??.008)+.006
  }
  private add(o: Obstacle) {
    const dx = abs(o.c)*o.w + abs(o.s)*o.d + o.radius + 2
    const dz = abs(o.s)*o.w + abs(o.c)*o.d + o.radius + 2
    for(let i = floor((o.x-dx)/cellSize); i <= floor((o.x+dx)/cellSize); i++) {
      for(let j = floor((o.z-dz)/cellSize); j <= floor((o.z+dz)/cellSize); j++) {
        const k = key(i,j)
        if(!this.cells.has(k)) this.cells.set(k, [])
        this.cells.get(k)!.push(o)
      }
    }
  }
  box(x:number, z:number, width:number, depth:number, height:number, yaw=0, bottom=0) {
    this.add({x,z,w:width/2,d:depth/2,c:cos(yaw),s:sin(yaw),radius:0,height,bottom})
  }
  circle(x:number,z:number,r:number,height:number) {
    this.add({x,z,w:0,d:0,c:1,s:0,radius:r,height,bottom:0})
  }
  edge([x,z]:Point, [u,v]:Point, height:number, thickness=.06, bottom=0) {
    const len = hypot(u-x,v-z)
    if(len < .0001) return
    this.add({x:(x+u)/2,z:(z+v)/2,w:len/2,d:0,c:(u-x)/len,s:(z-v)/len,radius:thickness/2,height,bottom})
  }
  path(pts:Point[],height:number,thickness=.06,loop=true,bottom=0) {
    for(let i=loop?0:1; i<pts.length; i++) this.edge(pts[(i+pts.length-1)%pts.length],pts[i],height,thickness,bottom)
  }
  private at(x:number,z:number) {
    return this.cells.get(key(floor(x/cellSize),floor(z/cellSize)))
  }
  blocked(x:number,z:number,y=1.25,r=radius) {
    const list = this.at(x,z)
    if(!list) return false
    for(const o of list) {
      if(o.height < y-r || o.bottom > y+r) continue
      const x1=x-o.x,z1=z-o.z
      const dx=max(0,abs(x1*o.c-z1*o.s)-o.w), dz=max(0,abs(x1*o.s+z1*o.c)-o.d)
      if(dx*dx+dz*dz < (o.radius+r)**2) return true
    }
    return false
  }
  // Travel in steps shorter than a player's radius to prevent tunnelling at low FPS.
  move(pos:{x:number,z:number},dx:number,dz:number,base=0) {
    const steps=max(1,Math.ceil(hypot(dx,dz)/.16))
    for(let step=0;step<steps;step++){
      let x=pos.x+dx/steps,z=pos.z+dz/steps
      for(let pass=0;pass<4;pass++){
        let contact=false
        const list=this.at(x,z)
        if(!list) break
        for(const o of list){
          if(o.bottom>base+1.92 || (base>.4 && o.height<base+.21)) continue
          const ox=x-o.x,oz=z-o.z
          const px=ox*o.c-oz*o.s,pz=ox*o.s+oz*o.c
          let u=px-clamp(px,-o.w,o.w), v=pz-clamp(pz,-o.d,o.d)
          const rr=radius+o.radius
          const l2=u*u+v*v
          if(l2>=rr*rr-1e-8) continue
          if(l2<1e-10) {
            // Initial overlap, e.g. after a reposition next to a building.
            if(o.w-abs(px)<o.d-abs(pz)) u=(px>=0?1:-1)*(o.w+rr)-px
            else v=(pz>=0?1:-1)*(o.d+rr)-pz
          }else{
            const f=rr/Math.sqrt(l2)-1
            u*=f
            v*=f
          }
          x+=u*o.c+v*o.s
          z+=v*o.c-u*o.s
          contact=true
        }
        if(!contact) break
      }
      pos.x=clamp(x,bounds.x0,bounds.x1)
      pos.z=clamp(z,bounds.z0,bounds.z1)
    }
  }
  cameraRange(x:number,y:number,z:number,dx:number,dy:number,dz:number,range:number,softness=0) {
    let clear=range
    for(let t=.13;t<clear+.15;t+=.12) {
      const a=x+dx*t,b=z+dz*t,h=y+dy*t
      const shapes=this.at(a,b)
      if(!shapes)continue
      const stop=max(.12,t-.15)
      // As a tree passes beside the sight line, ease the boom in *before*
      // hitting it. Keep a narrow cone by the subject, so a wall beside
      // the player's shoulder doesn't push the camera inside the avatar.
      const edge=softness*clamp((t-1.18)*.43,0,1)
      for(const o of shapes){
        const gap=max(0,h-o.height-.19,o.bottom-.19-h)
        if(gap>=.38||(gap>0&&!edge))continue
        const u=a-o.x,v=b-o.z
        const i=max(0,abs(u*o.c-v*o.s)-o.w),j=max(0,abs(u*o.s+v*o.c)-o.d)
        const d2=i*i+j*j,r=o.radius+.19
        if(!gap&&d2<r*r)return min(clear,stop)
        if(d2<(r+edge)**2){
          const k=max((Math.sqrt(d2)-r)/edge,gap/.38)
          clear=min(clear,stop+(range-stop)*k*k*(3-2*k))
        }
      }
    }
    return clear
  }
}
