import { type Collision } from './collision.ts'
import { aboveDeck, deck, levelAt } from './elevation.ts'
import { bounds, type Place, abs, hypot, lerp, clamp } from './plan.ts'

export type Waypoint={x:number,z:number,level:number}
const step=.65,clearance=.5
const at=(x:number,z:number,level=0):Waypoint=>({x,z,level})
const dist=(a:Waypoint,b:Waypoint)=>Math.hypot(a.x-b.x,a.z-b.z,a.level-b.level)

export function lengthOf(points:Waypoint[]) {
  let metres=0
  for(let i=1;i<points.length;i++)metres+=dist(points[i-1],points[i])
  return metres
}

// A cached occupancy grid per level. Only cells reached by A* are tested.
// Connected neighbours and the final shortcuts both respect the player's radius.
class WalkGrid {
  private w:number
  private h:number
  private cells:Uint8Array
  private g:Float32Array
  private parent:Int32Array
  private x0:number
  private z0:number
  private level:number
  private collision:Collision
  constructor(collision:Collision,upper:boolean){
    this.collision=collision
    this.level=upper?deck.y:0
    this.x0=upper?-46:bounds.x0
    this.z0=upper?deck.z-18*step:bounds.z0
    this.w=Math.floor(((upper?46:bounds.x1)-this.x0)/step)+1
    this.h=Math.floor(((upper?deck.z+12:bounds.z1)-this.z0)/step)+1
    this.cells=new Uint8Array(this.w*this.h)
    this.g=new Float32Array(this.cells.length)
    this.parent=new Int32Array(this.cells.length)
  }
  private point(i:number){return at(this.x0+i%this.w*step,this.z0+Math.floor(i/this.w)*step,this.level)}
  private clear(x:number,z:number,r=clearance){
    if(this.level===0?levelAt(x,z,0)>0:!aboveDeck(x,z))return false
    return !this.collision.blocked(x,z,this.level+.19,r)
  }
  private open(i:number){
    if(!this.cells[i]){
      const {x,z}=this.point(i)
      this.cells[i]=this.clear(x,z)?1:2
    }
    return this.cells[i]===1
  }
  private line(a:Waypoint,b:Waypoint,r=clearance){
    const n=Math.ceil(dist(a,b)/.2)
    for(let i=1;i<n;i++){
      if(!this.clear(lerp(a.x,b.x,i/n),lerp(a.z,b.z,i/n),r))return false
    }
    return true
  }
  private nearest(a:Waypoint){
    const x=Math.round((a.x-this.x0)/step),z=Math.round((a.z-this.z0)/step)
    let best=-1,d=Infinity
    for(let radius=0;radius<=5;radius++){
      for(let j=z-radius;j<=z+radius;j++){
        for(let i=x-radius;i<=x+radius;i++){
          if(i<0||i>=this.w||j<0||j>=this.h||Math.max(abs(i-x),abs(j-z))!==radius)continue
          const k=j*this.w+i
          if(!this.open(k))continue
          const b=this.point(k),m=dist(a,b)
          if(m<d&&this.line(a,b,.335)){d=m;best=k}
        }
      }
      if(best!==-1)break
    }
    return best
  }
  path(a:Waypoint,b:Waypoint):Waypoint[]|undefined{
    if(this.line(a,b))return [a,b]
    const start=this.nearest(a),goal=this.nearest(b)
    if(start<0||goal<0)return
    const {g,w,h,parent}=this
    g.fill(Infinity)
    const heap:{i:number,f:number,cost:number}[]=[]
    const goalX=goal%w,goalZ=Math.floor(goal/w)
    const push=(i:number,from:number,cost:number)=>{
      if(cost>=g[i]-.0001)return
      parent[i]=from;g[i]=cost
      const dx=abs(i%w-goalX),dz=abs(Math.floor(i/w)-goalZ)
      const f=cost+Math.max(dx,dz)+.41421356*Math.min(dx,dz)
      let j=heap.length
      while(j&&heap[(j-1)>>1].f>f){heap[j]=heap[(j-1)>>1];j=(j-1)>>1}
      heap[j]={i,f,cost}
    }
    push(start,-1,0)
    while(heap.length){
      const {i,cost}=heap[0],last=heap.pop()!
      if(heap.length){
        let j=0
        while(j*2+1<heap.length){
          let child=j*2+1
          if(child+1<heap.length&&heap[child+1].f<heap[child].f)child++
          if(heap[child].f>=last.f)break
          heap[j]=heap[child];j=child
        }
        heap[j]=last
      }
      if(i===goal)break
      if(g[i]<cost-.0001)continue
      const x=i%w,z=Math.floor(i/w)
      for(let dz=-1;dz<=1;dz++)for(let dx=-1;dx<=1;dx++){
        if((!dx&&!dz)||x+dx<0||x+dx>=w||z+dz<0||z+dz>=h)continue
        const j=i+dx+dz*w
        const m=cost+(dx&&dz?Math.SQRT2:1)
        if(m>=g[j]-.0001||!this.open(j))continue
        if(dx&&dz&&(!this.open(i+dx)||!this.open(i+dz*w)))continue
        push(j,i,m)
      }
    }
    if(!Number.isFinite(g[goal]))return
    const points=[b]
    for(let i=goal;i!==-1;i=parent[i])points.push(this.point(i))
    points.push(a)
    points.reverse()
    // Collapse straight sections, then shorten across corners with visibility tests.
    const bends=points.filter((p,i)=>{
      if(i<=1||i>=points.length-2)return true
      const u=points[i-1],v=points[i+1]
      return abs(v.x+u.x-2*p.x)+abs(v.z+u.z-2*p.z)>.001
    })
    const result=[a]
    for(let i=0;i<bends.length-1;){
      let j=bends.length-1
      while(j>i+1&&!this.line(bends[i],bends[j]))j--
      result.push(bends[j])
      i=j
    }
    return result
  }
}

function stair(side:number,upper:boolean){
  return at(side*deck.stairAt,deck.z-side*(deck.half+(upper?-.67:deck.length+.75)),upper?deck.y:0)
}
export class Pathfinder{
  private ground:WalkGrid
  private sky:WalkGrid
  constructor(collision:Collision){
    this.ground=new WalkGrid(collision,false)
    this.sky=new WalkGrid(collision,true)
  }
  path(position:Waypoint,dest:Place){
    const start=at(position.x,position.z,position.level)
    const goal=at(...dest.spawn,dest.upper?deck.y:0)
    const target=dest.upper?this.sky:this.ground
    if(start.level>0&&!aboveDeck(start.x,start.z)){
      const landing=stair(Math.sign(start.x),!!dest.upper)
      const path=target.path(landing,goal)
      return path?[start,...path]:undefined
    }
    if(start.level===goal.level)return target.path(start,goal)
    let shortest:Waypoint[]|undefined
    const from=start.level?this.sky:this.ground
    for(const side of [-1,1]){
      const approach=from.path(start,stair(side,!dest.upper))
      const exit=target.path(stair(side,!!dest.upper),goal)
      if(!approach||!exit)continue
      const path=[...approach,...exit]
      if(!shortest||lengthOf(path)<lengthOf(shortest))shortest=path
    }
    return shortest
  }
}

export function closestLeg(points:Waypoint[],p:Waypoint){
  let nearest=Infinity,leg=0
  for(let j=0;j<points.length-1;j++){
    const a=points[j],b=points[j+1]
    const dx=b.x-a.x,dz=b.z-a.z
    const t=clamp(((p.x-a.x)*dx+(p.z-a.z)*dz)/(dx*dx+dz*dz||1),0,1)
    const d=dist(p,at(a.x+t*dx,a.z+t*dz,lerp(a.level,b.level,t)))
    if(d<=nearest){nearest=d;leg=j}
  }
  return {nearest,leg}
}

export function along(points:Waypoint[],m:number){
  for(let j=0;j<points.length-1;j++){
    const a=points[j],b=points[j+1],length=dist(a,b)
    if(m>length||length<.01){m-=length;continue}
    const t=m/length
    const x=lerp(a.x,b.x,t),z=lerp(a.z,b.z,t)
    const slope=Math.atan2(b.level-a.level,hypot(b.x-a.x,b.z-a.z))
    const level=slope===0?a.level:levelAt(x,z,aboveDeck(x,z)?deck.y:0)
    return {x,z,level,slope,yaw:Math.atan2(a.x-b.x,a.z-b.z)}
  }
}
