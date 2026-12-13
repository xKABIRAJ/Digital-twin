import { type Feature, type MapKind, mapLayers } from '../world/geometry.ts'
import { type Place, TAU, places, areaName, bounds, hypot, min, PI, field, outside, northUp, campusBearing, atlas } from '../world/plan.ts'
import type { Player } from '../player.ts'
import { icon } from './icons.ts'
import { deck } from '../world/elevation.ts'
import type { WalkingGuide } from './walking.ts'

const palette:Record<MapKind,string>={
  lawn:'#a9d68b',canal:'#77cde6',building:'#fbfcf9',path:'#f9f5e8',
  road:'#d4d9d7',tree:'#77ba78',bridge:'#f1eadc',court:'#459cc7',track:'#ed7962',deck:'#e9cb95',
}
const {width:mapWidth,x:mapX,z:mapZ}=atlas
const baseScale=4
function plan(features:Feature[]){
  const map=document.createElement('canvas')
  map.width=map.height=baseScale*mapWidth
  const c=map.getContext('2d')!
  c.fillStyle='#c4dfb0'
  c.fillRect(0,0,map.width,map.height)
  c.setTransform(baseScale,0,0,baseScale,(mapWidth/2-mapX)*baseScale,(mapWidth/2-mapZ)*baseScale)
  c.rotate(campusBearing)
  c.fillStyle='#f2efdf'
  c.fillRect(bounds.x0,bounds.z0,bounds.x1-bounds.x0,bounds.z1-bounds.z0)
  c.lineCap='round';c.lineJoin='round'
  for(const kind of mapLayers){
    for(const feature of features){
      if(feature.kind!==kind)continue
      c.beginPath()
      feature.outline.forEach(([x,z],i)=>i===0?c.moveTo(x,z):c.lineTo(x,z))
      c.closePath()
      c.save()
      if(kind==='building'){
        c.shadowColor='#53687280';c.shadowOffsetX=baseScale*.5;c.shadowOffsetY=baseScale*1.6;c.shadowBlur=baseScale*1.8
      }
      c.fillStyle=palette[kind]
      c.fill()
      c.restore()
      if(kind==='building'||kind==='lawn'||kind==='bridge'||kind==='tree'||kind==='canal'){
        c.strokeStyle=kind==='building'?'#abb9bd':kind==='lawn'?'#95c678':kind==='tree'?'#68ab62':kind==='canal'?'#52b0d4':'#d4c9b6'
        c.lineWidth=kind==='tree'?.31:.49
        c.stroke()
      }
      if(kind==='deck'){
        c.beginPath()
        c.ellipse(0,-120,7.1,4.6,0,0,TAU)
        c.fillStyle='#78c6e4';c.fill()
      }
      if(kind==='track'){
        const {x,z,yaw,half,width,length,radius}=field
        c.save()
        c.translate(x,z);c.rotate(-yaw)
        c.strokeStyle='#fbf7e9';c.lineWidth=.77;c.stroke()
        const lane=(r:number)=>{
          c.beginPath();c.arc(0,-half,r,PI,TAU);c.arc(0,half,r,0,PI);c.closePath()
          c.stroke()
        }
        lane((radius+outside)/2);lane(radius)
        c.fillStyle='#87c379'
        c.fillRect(-width/2,-length/2,width,length)
        c.strokeRect(-width/2,-length/2,width,length)
        for(const side of [-1,1])c.strokeRect(-14,side*length/2,28,-side*11)
        c.beginPath();c.moveTo(-width/2,0);c.lineTo(width/2,0);c.stroke()
        c.beginPath();c.arc(0,0,6.31,0,TAU);c.stroke()
        c.restore()
      }
      if(kind==='court'){
        c.strokeStyle='#ffffff';c.lineWidth=.44;c.stroke()
      }
      if(kind==='tree'){
        const [x,z]=feature.outline[0]
        c.beginPath()
        c.arc(x-.43,z+.91,.76,0,TAU)
        c.fillStyle='#a0d382';c.fill()
      }
    }
  }
  c.strokeStyle='#ddceb7'
  for(const r of [7,15.63,21.5]){
    c.beginPath();c.arc(0,0,r,0,TAU);c.lineWidth=.76;c.stroke()
  }
  c.fillStyle='#e14d3f'
  c.beginPath();c.arc(0,0,3.2,0,TAU);c.fill()
  c.strokeStyle='#fffef2';c.lineWidth=.74;c.stroke()
  c.strokeStyle='#d7d8cc';c.lineWidth=.82
  c.beginPath();c.moveTo(-2,31);c.lineTo(-2,58);c.moveTo(2,31);c.lineTo(2,58);c.stroke()
  return map
}

const coord=(v:number,origin:number)=>(.5+(v-origin)/mapWidth)
function cursor(c:CanvasRenderingContext2D,a:number,scale:number){
  c.save()
  c.rotate(a)
  c.scale(scale,scale)
  const cone=c.createRadialGradient(0,0,5,0,0,59)
  cone.addColorStop(0,'rgba(49,140,246,.57)')
  cone.addColorStop(1,'rgba(78,155,255,0)')
  c.fillStyle=cone
  c.beginPath();c.moveTo(0,0);c.arc(0,0,59,-PI*.69,-PI*.31);c.fill()
  c.shadowColor='#0c568595';c.shadowBlur=6;c.shadowOffsetY=2
  c.beginPath();c.moveTo(0,-12.9);c.lineTo(9.1,8.6);c.lineTo(0,5.52);c.lineTo(-9.1,8.6);c.closePath()
  c.fillStyle='#1879eb';c.lineJoin='round';c.strokeStyle='#fff';c.lineWidth=3.9;c.stroke()
  c.shadowColor='transparent';c.fill()
  c.restore()
}

const storageKey='gz-walk-visits-v1'
export class CampusMap {
  private map:HTMLCanvasElement
  private visited=new Set<string>()
  private current=0
  private mini=document.querySelector<HTMLCanvasElement>('#mini')!
  private full=document.querySelector<HTMLCanvasElement>('#plan')!
  private caption=document.querySelector('#area')!
  private previous=[Infinity,Infinity,Infinity]
  constructor(features:Feature[],private player:Player,private guide:WalkingGuide,travel:(spot:Place,walk:boolean)=>void){
    this.map=plan(features)
    try{
      for(const id of JSON.parse(localStorage.getItem(storageKey)||'[]')){
        if(places.some(p=>p.id===id))this.visited.add(id)
      }
    }catch{ /* Browsing privately should not prevent playing. */ }
    const pins=document.getElementById('pins')!
    const list=document.getElementById('places')!
    for(let i=0;i<places.length;i++){
      const p=places[i]
      const marker=document.createElement('button')
      marker.className='marker'
      marker.title=marker.ariaLabel=p.name
      marker.innerHTML=icon(p.icon,17)
      marker.onclick=()=>this.choose(i,true)
      pins.append(marker)
      const link=document.createElement('button')
      link.innerHTML=icon(p.icon,18)+'<span>'+p.name+'</span><i>'+icon('check',14)+'</i>'
      link.onclick=()=>this.choose(i,false)
      list.append(link)
    }
    new ResizeObserver(()=>this.layoutPins()).observe(this.full)
    document.getElementById('travel')!.onclick=()=>travel(places[this.current],false)
    document.getElementById('navigate')!.onclick=()=>travel(places[this.current],true)
    this.update()
  }
  // Spread closely spaced icons on smaller maps while preserving the
  // geographic position of the player and every vertex of the walking route.
  private layoutPins(){
    const pins=document.querySelectorAll<HTMLButtonElement>('#pins button')
    const w=this.full.clientWidth
    if(!w)return
    const gap=pins[0].offsetWidth+4
    const points=places.map(p=>{
      const [u,v]=northUp(...p.center)
      const x=coord(u,mapX)*w,z=coord(v,mapZ)*w
      return {x,z,cx:x,cz:z}
    })
    for(let i=0;i<24;i++)for(const [j,a] of points.entries()){
      for(let k=j+1;k<points.length;k++){
        const b=points[k],dx=a.x-b.x,dz=a.z-b.z,d=hypot(dx,dz)
        if(d>=gap)continue
        const f=(gap-d)*.5/d
        a.x+=dx*f;a.z+=dz*f
        b.x-=dx*f;b.z-=dz*f
      }
    }
    points.forEach(({x,z,cx,cz},i)=>{
      const style=pins[i].style
      style.left=x+'px';style.top=z+'px'
      style.setProperty('--tail',hypot(x-cx,z-cz)+'px')
      style.setProperty('--turn',Math.atan2(cz-z,cx-x)+'rad')
    })
  }
  private trace(c:CanvasRenderingContext2D,x:number,z:number,scale:number,width:number){
    if(!this.guide.active)return
    c.save()
    c.lineCap=c.lineJoin='round'
    c.beginPath()
    for(const p of this.guide.points){
      const [a,b]=northUp(p.x,p.z)
      c.lineTo((a-x)*scale,(b-z)*scale)
    }
    c.strokeStyle='#ffffff'
    c.lineWidth=width+5
    c.stroke()
    c.strokeStyle='#1876ef'
    c.lineWidth=width
    c.stroke()
    c.restore()
  }
  open(){
    const {x,z,yaw}=this.player
    const [u,v]=northUp(x,z)
    const c=this.full.getContext('2d')!
    const w=this.full.width
    c.drawImage(this.map,0,0,w,w)
    this.trace(c,mapX-mapWidth/2,mapZ-mapWidth/2,w/mapWidth,9)
    c.save();c.translate(coord(u,mapX)*w,coord(v,mapZ)*w);cursor(c,yaw+campusBearing,w/480);c.restore()
    this.layoutPins()
    let nearest=0,distance=Infinity
    places.forEach((p,i)=>{
      const d=min(hypot(p.spawn[0]-x,p.spawn[1]-z),hypot(p.center[0]-x,p.center[1]-z))
      if(d<distance){distance=d;nearest=i}
    })
    this.choose(nearest,true)
    document.querySelector('#count')!.textContent=this.visited.size+' / '+places.length
  }
  private choose(index:number,reveal:boolean){
    this.current=index
    const p=places[index]
    document.querySelectorAll<HTMLButtonElement>('#places button, #pins button').forEach((el,i)=>{
      const n=i%places.length
      el.setAttribute('aria-pressed',String(n===index))
      el.classList.toggle('visited',this.visited.has(places[n].id))
    })
    if(reveal)document.querySelector('#places')!.children[index].scrollIntoView({block:'nearest',inline:'nearest'})
    document.querySelector('#place-heading')!.textContent=p.name
    document.querySelector('#place-en')!.textContent=p.en
    document.querySelector('#place-copy')!.textContent=p.detail
  }
  update(){
    const {x,z,yaw,level}=this.player
    if(hypot(x-this.previous[0],z-this.previous[1])<.055&&Math.abs(yaw-this.previous[2])<.006&&level===this.previous[3]&&this.previous[4]===+this.guide.active)return
    this.previous=[x,z,yaw,level,+this.guide.active]
    const area=level===deck.y?'空中花园':level>0?'连廊楼梯':areaName(x,z)
    if(this.caption.textContent!==area)this.caption.textContent=area
    let changed=false
    for(const p of places){
      if(p.upper?level!==deck.y:level!==0)continue
      if(!this.visited.has(p.id)&&(hypot(x-p.spawn[0],z-p.spawn[1])<4 || hypot(x-p.center[0],z-p.center[1])<15)){
        this.visited.add(p.id);changed=true
      }
    }
    if(changed){
      try{localStorage.setItem(storageKey,JSON.stringify(Array.from(this.visited)))}catch{/* In-memory progress stays available. */}
    }
    const c=this.mini.getContext('2d')!,d=this.mini.width,size=120
    c.fillStyle='#c6dfb8';c.fillRect(0,0,d,d)
    const [u,v]=northUp(x,z)
    c.drawImage(this.map,(mapWidth/2-mapX+u-size/2)*baseScale,(mapWidth/2-mapZ+v-size/2)*baseScale,size*baseScale,size*baseScale,0,0,d,d)
    this.trace(c,u-size/2,v-size/2,d/size,10)
    c.save();c.translate(d/2,d/2);cursor(c,yaw+campusBearing,d/160);c.restore()
  }
}
