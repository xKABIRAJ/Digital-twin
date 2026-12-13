// Run in the browser against a fully constructed scene (including trees, benches,
// walls and the water). Verify that every viewpoint is reachable on foot.
export async function auditCampus(){
  const {createCampus}=await import('/src/world/campus.ts')
  const {campusDetail}=await import('/src/world/detail.ts')
  const {places,bounds,bridges,river,field,oval,behindStand,hall}=await import('/src/world/plan.ts')
  const {cameraMargin,defaultRange,frame,pivot}=await import('/src/lens.ts')
  const {deck,levelAt,edgeAt}=await import('/src/world/elevation.ts')
  const {Pathfinder,lengthOf}=await import('/src/world/navigation.ts')
  const {Scene,Texture,PerspectiveCamera}=await import('three')
  const {site}=createCampus(new Scene(),new Texture(),true)
  // Check an actual mix of large walls, rails, palms and signage. When a
  // tile is reordered for distance culling, tints must follow the matrices.
  const tiles=site.root.children.filter(m=>m.isInstancedMesh&&m.boundingSphere)
  const saved=tiles.map(mesh=>[mesh.geometry,mesh.count,mesh.visible])
  const signatures=()=>tiles.map(mesh=>{
    const matrices=mesh.instanceMatrix.array,colors=mesh.instanceColor?.array
    let sum=0
    for(let i=0;i<mesh.count;i++){
      const position=matrices[16*i+12]+11*matrices[16*i+14]+matrices[16*i+13]*.31
      const tint=colors?colors[3*i]+3*colors[3*i+1]+5*colors[3*i+2]:1
      sum+=position*tint
    }
    return sum
  })
  const initial=signatures()
  const detail=campusDetail(site)
  const camera=new PerspectiveCamera(65,1.6)
  camera.position.set(0,2.4,69)
  const count=()=>tiles.reduce((sum,m)=>sum+m.count,0)
  const full=count()
  detail(camera)
  const wide=count()
  camera.fov=21
  detail(camera)
  const zoom=count()
  detail()
  const restored=signatures().every((sum,i)=>{
    const [geo,size,visible]=saved[i],mesh=tiles[i]
    return mesh.geometry===geo&&mesh.count===size&&mesh.visible===visible&&Math.abs(initial[i]-sum)<.0001
  })
  const detailCheck={wide,zoom,full,restored}
  const {collision}=site
  const step=.5
  const w=(bounds.x1-bounds.x0)/step+1,h=(bounds.z1-bounds.z0)/step+1
  const px=i=>bounds.x0+step*(i%w)
  const pz=i=>bounds.z0+step*Math.floor(i/w)
  const cell=(x,z)=>Math.round((z-bounds.z0)/step)*w+Math.round((x-bounds.x0)/step)
  const cells=new Uint8Array(w*h)
  const queue=new Uint32Array(w*h)
  let start=0,end=0
  const enter=i=>{
    if(cells[i])return
    cells[i]=1
    if(collision.blocked(px(i),pz(i),.12,.333))return
    queue[end++]=i;cells[i]=2
  }
  enter(cell(...places[0].spawn))
  while(start<end){
    const i=queue[start++]
    if(i%w>0)enter(i-1)
    if(i%w<w-1)enter(i+1)
    if(i>=w)enter(i-w)
    if(i<cells.length-w)enter(i+w)
  }
  const result=places.map(p=>{
    const [x,z]=p.spawn
    const pos={x,z}
    collision.move(pos,0,0,p.upper?deck.y:0)
    const {dx,dy,dz,full}=frame(1.6,p.yaw,p.pitch??.054,defaultRange,1)
    const visible=collision.cameraRange(x,(p.upper?deck.y:0)+pivot,z,dx/full,dy/full,dz/full,full,cameraMargin)
    return {id:p.id,shift:Math.hypot(x-pos.x,z-pos.z),reachable:cells[cell(x,z)]===2,view:Math.round(visible*10)/10,clear:visible>=full-.005}
  })
  const crossed=[],leaks=[]
  // Walk through both pedestrian openings. The name wall between them must
  // stop the same move even if submitted as one long, low-frame-rate step.
  for(const x of [-8.8,0,8.8]){
    const p={x,z:67}
    collision.move(p,0,-22)
    if(Math.abs(p.x-x)>.02||(x===0?p.z<60.8||p.z>61:Math.abs(p.z-45)>.02))
      leaks.push(['gate',x,p])
  }
  if(cells[cell(...hall)]===2)leaks.push('sports hall')
  const q={x:238.8,z:-92}
  collision.move(q,20,0)
  if(q.x>242.1||q.x<240.5)leaks.push(['sports hall entrance',q])
  for(const i of [-1,0,1]){
    for(const side of [-1,1]){
      const target=behindStand(5*side,13.381*i)
      if(cells[cell(...target)]!==2)leaks.push(['tennis court',i,side])
    }
  }
  for(const {kind,outline} of site.features){
    if(kind!=='canal'||outline[0][0]<100)continue
    for(let i=0;i<outline.length/2;i++){
      const [x,z]=outline[i],[a,b]=outline[outline.length-i-1]
      for(const t of [.1,.5,.9]){
        const u=x+(a-x)*t,v=z+(b-z)*t
        if(u<=bounds.x1&&v>=bounds.z0&&cells[cell(u,v)]===2)leaks.push(['outer canal',u,v])
      }
    }
  }
  let laps=0
  for(let k=0;k<field.lanes;k++){
    const points=oval(field.radius+field.lane*(k+.5),true)
    const p={x:points[0][0],z:points[0][1]}
    const height=collision.floorHeight(p.x,p.z)
    let clear=true
    for(const [x,z] of [...points.slice(1),points[0]]){
      collision.move(p,x-p.x,z-p.z)
      if(Math.hypot(p.x-x,p.z-z)>.001||Math.abs(height-collision.floorHeight(x,z))>.003||
          collision.footing(x,z)!=='asphalt'||cells[cell(x,z)]!==2){
        leaks.push(['lane',k+1,x,z])
        clear=false
        break
      }
    }
    if(clear)laps++
  }
  const underGarden=(x,z,margin)=>Math.abs(x)<53+margin&&Math.abs(z-deck.z)<edgeAt(x)+margin
  for(const [x,y,z] of site.lamps){
    if(y>deck.y-.83&&underGarden(x,z,.65))leaks.push(['lamp through sky garden',x,z])
  }
  for(const {kind,outline} of site.features){
    if(kind!=='tree')continue
    const x=outline.reduce((sum,p)=>sum+p[0],0)/outline.length
    const z=outline.reduce((sum,p)=>sum+p[1],0)/outline.length
    if(underGarden(x,z,3.5))leaks.push(['canopy through sky garden',x,z])
  }
  for(const b of bridges){
    const p={x:river(b).left-1.8,z:-b}
    collision.move(p,river(b).w*2+3.6,0)
    if(p.x>river(b).right+1)crossed.push(b)
  }
  for(let s=51;s<=236;s+=.5){
    if(bridges.some(b=>Math.abs(b-s)<3.5))continue
    const q=river(s)
    if(cells[cell(q.x,-s)]===2)leaks.push(s)
  }
  for(let i=0;i<360;i++){
    const a=i*Math.PI/180
    const x=11*Math.sin(a),z=11*Math.cos(a)
    if(Math.abs(x)>2.6&&Math.abs(z)>1.9&&cells[cell(x,z)]===2)leaks.push('plaza '+i)
  }
  const stairs=[]
  for(const side of [-1,1]){
    const p={x:deck.stairAt*side,z:deck.z-(deck.half+deck.length+1)*side}
    let y=0
    const foot=cells[cell(p.x,p.z)]===2
    const walk=(x,z)=>{
      const length=Math.hypot(x-p.x,z-p.z),n=Math.ceil(length/.09)
      const dx=(x-p.x)/n,dz=(z-p.z)/n
      for(let i=0;i<n;i++){
        const pt={...p}
        collision.move(pt,dx,dz,y)
        const level=levelAt(pt.x,pt.z,y)
        if(Math.abs(y-level)>.27)break
        p.x=pt.x;p.z=pt.z;y=level
      }
    }
    walk(p.x,deck.z)
    const top=y===deck.y
    walk(side*9,deck.z)
    walk(side*8,deck.z-6)
    walk(-3.4,-127.2)
    const landing=[Number(p.x.toFixed(2)),Number(p.z.toFixed(2)),Number(y.toFixed(2))]
    walk(-side*8,deck.z-6)
    walk(-side*9,deck.z)
    walk(-side*deck.stairAt,deck.z)
    walk(-side*deck.stairAt,deck.z+side*16)
    stairs.push({side,foot,top,landing,down:y===0,exit:[p.x,p.z]})
  }
  const hub=result.find(p=>p.id==='hub')
  const dest=places.find(p=>p.id==='hub')
  hub.reachable=stairs.every(r=>r.foot&&r.top&&r.down&&r.landing[2]===deck.y&&
    Math.hypot(r.landing[0]-dest.spawn[0],r.landing[1]-dest.spawn[1])<.22)
  const blockedRoutes=[]
  for(const [number,curve] of site.routes.entries()){
    const steps=Math.ceil(curve.getLength()/.12)
    for(let i=0;i<=steps;i++){
      const {x,y,z}=curve.getPointAt(i/steps)
      if(collision.blocked(x,z,y+.12,.19)||y>0&&levelAt(x,z,y)!==y){
        blockedRoutes.push({number,x,z})
        break
      }
    }
  }
  const navigator=new Pathfinder(collision)
  let walked=0,longest=0
  const failures=[]
  for(const from of places)for(const to of places){
    if(from===to)continue
    const p={x:from.spawn[0],z:from.spawn[1],level:from.upper?deck.y:0}
    const path=navigator.path(p,to)
    const id=from.id+' > '+to.id
    if(!path){failures.push(id+' missing');continue}
    longest=Math.max(longest,lengthOf(path))
    let fail=false
    for(let i=1;i<path.length&&!fail;i++){
      const dx=path[i].x-p.x,dz=path[i].z-p.z
      const steps=Math.ceil(Math.hypot(dx,dz)/.11)
      for(let j=0;j<steps;j++){
        collision.move(p,dx/steps,dz/steps,p.level)
        const y=levelAt(p.x,p.z,p.level)
        if(Math.abs(y-p.level)>.26){fail=true;break}
        p.level=y
      }
      if(fail||Math.hypot(p.x-path[i].x,p.z-path[i].z)>.01||p.level!==path[i].level){
        fail=true
        failures.push(id+' stopped near '+JSON.stringify(p))
      }
    }
    if(!fail)walked++
  }
  return {failures,walked,longest,result,crossed,leaks,laps,stairs,blockedRoutes,detailCheck,reachableSqM:end*step*step}
}
