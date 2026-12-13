import * as T from 'three'
import type { Player } from '../player.ts'
import { type Place, hypot } from '../world/plan.ts'
import { type Site } from '../world/geometry.ts'
import { along, closestLeg, lengthOf, Pathfinder, type Waypoint } from '../world/navigation.ts'
import { painted } from '../world/materials.ts'
import { deck } from '../world/elevation.ts'

function arrows(){
  const texture=painted(128,128,c=>{
    c.lineCap=c.lineJoin='round'
    c.beginPath();c.moveTo(21,85);c.lineTo(64,42);c.lineTo(107,85)
    for(const [color,width] of [['#0d3862',35],['white',29],['#137bfd',17]] as const){
      c.strokeStyle=color;c.lineWidth=width;c.stroke()
    }
  })
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1.02,1.34),new T.MeshBasicMaterial({
    map:texture,transparent:true,opacity:.96,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1,
  }),11)
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.frustumCulled=false
  mesh.visible=false
  mesh.name='Walking directions'
  return mesh
}

export class WalkingGuide {
  private navigator?:Pathfinder
  private dest?:Place
  private path:Waypoint[]=[]
  private marker=arrows()
  private stamp=new T.Object3D()
  private past={x:Infinity,z:Infinity}
  private badge=document.getElementById('guidance')!
  private text=document.getElementById('remaining')!
  private heading=document.getElementById('bearing')!
  private nextSearch=0
  points:Waypoint[]=[]
  constructor(private site:Site,private player:Player,private notify:(text:string)=>void){
    site.root.add(this.marker)
    this.badge.onclick=()=>this.stop()
  }
  get active(){return !!this.dest}
  stop(){
    this.dest=undefined
    this.points=this.path=[]
    this.badge.hidden=true
    this.marker.visible=false
    this.past={x:Infinity,z:Infinity}
  }
  start(place:Place){
    if(this.player.seated)this.player.toggleSit()
    this.stop()
    this.dest=place
    this.navigator??=new Pathfinder(this.site.collision)
    this.nextSearch=0
    this.update(false)
    const first=along(this.points,1.08)
    if(first)this.player.facePath(-first.yaw)
  }
  update(photo:boolean){
    const {player:p,dest,marker,stamp}=this
    if(!dest)return
    marker.visible=!photo
    if(photo)return
    const [x,z]=dest.spawn
    if(hypot(x-p.x,z-p.z)<1.75&&p.level===(dest.upper?deck.y:0)){
      this.stop()
      this.notify('已到达'+dest.name)
      return
    }
    if(hypot(p.x-this.past.x,p.z-this.past.z)>.06){
      const {nearest,leg}=closestLeg(this.path,p)
      if(nearest>1.15&&performance.now()>=this.nextSearch){
        const route=this.navigator!.path(p,dest)
        if(!route){
          this.stop()
          this.notify('请先走到开阔处，再开启引导')
          return
        }
        this.path=route
        this.nextSearch=performance.now()+320
      }else if(leg>0)this.path=this.path.slice(leg)
      this.past={x:p.x,z:p.z}
      this.points=[{x:p.x,z:p.z,level:p.level},...this.path.slice(1)]
      this.badge.hidden=false
      const distance=lengthOf(this.points)
      this.text.textContent=dest.name+' · 约 '+Math.ceil(distance)+' 米'
      marker.count=0
      // Keep the chevrons fixed on the ground while the avatar advances.
      for(let n=1.32+(distance%2.45);n<26;n+=2.45){
        const step=along(this.points,Math.min(n,distance-.1))
        if(!step)break
        const {x,z,yaw,level,slope}=step
        const y=level||this.site.collision.floorHeight(x,z)
        stamp.position.set(x,y+(slope?.144:.043),z)
        stamp.rotation.set(-Math.PI/2+slope,yaw,0,'YXZ')
        stamp.updateMatrix()
        marker.setMatrixAt(marker.count++,stamp.matrix)
        if(n>=distance-.1)break
      }
      marker.instanceMatrix.needsUpdate=true
    }
    const aim=along(this.points,1.08)
    if(aim)this.heading.style.transform='rotate('+(-aim.yaw-p.yaw)+'rad)'
  }
}
