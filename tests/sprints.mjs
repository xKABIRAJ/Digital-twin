import { Pathfinder } from '../src/world/navigation.ts'
import { bridges, places, river } from '../src/world/plan.ts'

// Exercise the moving camera as well as the route planner. Turning around
// a wall or a row of trees can be a problem even if the walker fits.
export function sprintRoutes(game){
  const {player,campus}=game
  const finder=new Pathfinder(campus.site.collision)
  const dt=1/60
  const stand={right:0,forward:0,turn:0,tilt:0,run:false}
  const run={...stand,forward:1,run:true}
  const place=id=>places.find(p=>p.id===id)
  return [['gate','plaza'],['plaza','hub'],['residence','gym'],['gym','sports']].map(([from,to])=>{
    player.visit(place(from))
    const path=finder.path(player,place(to))
    player.facePath(Math.atan2(path[1].x-player.x,player.z-path[1].z))
    for(let i=0;i<80;i++)player.update(dt,stand,0)
    const head=player.avatar.head,point=player.camera.position.clone()
    let y=head.getWorldPosition(point).y
    let next=1,maxRetraction=0,maxRise=0,maxDrop=0,hidden=0
    for(let i=0;i<60*45;i++){
      const waypoint=path[next],dx=waypoint.x-player.x,dz=waypoint.z-player.z
      if(Math.hypot(dx,dz)<.5&&++next===path.length)break
      const turn=Math.atan2(dx,-dz)-player.aim
      player.orbit(-Math.atan2(Math.sin(turn),Math.cos(turn)),0)
      const before=player.boom
      player.update(dt,run,0)
      if(!player.avatar.root.visible)hidden++
      maxRetraction=Math.max(maxRetraction,before-player.boom)
      const h=head.getWorldPosition(point).y
      maxRise=Math.max(maxRise,h-y)
      maxDrop=Math.max(maxDrop,y-h)
      y=h
    }
    return {from,to,maxRetraction,maxRise,maxDrop,hidden,arrived:next===path.length}
  })
}

// Traverse the real bridge meshes rather than a single step fixture.
// The radial walks meet the round plaza, the canal spans two riverbanks.
export function bridgeRuns({player}){
  const crossings=[]
  const run={right:0,forward:1,turn:0,tilt:0,run:true}
  const point=player.camera.position.clone()
  const traverse=(from,to)=>{
    const dx=to[0]-from[0],dz=to[1]-from[1]
    player.visit({spawn:from,yaw:Math.atan2(dx,-dz)})
    let maxChange=0,rises=0,drops=0
    let previous=player.avatar.head.getWorldPosition(point).y
    const remaining=()=>Math.hypot(player.x-to[0],player.z-to[1])
    for(let i=0;i<360&&remaining()>.13;i++){
      const floor=player.y
      player.update(1/60,run,0)
      if(player.y-floor>.09)rises++
      if(floor-player.y>.09)drops++
      const current=player.avatar.head.getWorldPosition(point).y
      maxChange=Math.max(maxChange,Math.abs(current-previous))
      previous=current
    }
    crossings.push({from,to,maxChange,rises,drops,arrived:remaining()<=.13})
  }
  const both=(a,b)=>{traverse(a,b);traverse(b,a)}
  for(const side of [-1,1]){
    both([side*18,0],[side*5,0])
    both([0,side*18],[0,side*5])
  }
  for(const b of bridges){
    const r=river(b)
    both([r.left-3,-b],[r.right+3,-b])
  }
  return crossings
}
