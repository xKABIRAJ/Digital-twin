import { loadPortraits } from './character/portraits.ts'
import skyUrl from './art/clouds.jpg'
import * as T from 'three'
import { loadTextures } from './world/textures.ts'
import { createCampus } from './world/campus.ts'
import { campusDetail } from './world/detail.ts'
import { timeFrom } from './world/daylight.ts'
import { areaName, places, clamp, river, hypot } from './world/plan.ts'
import { View } from './look.ts'
import { restingFov } from './lens.ts'
import { Player } from './player.ts'
import { Controls } from './controls.ts'
import { Soundscape } from './sound.ts'
import { type Quality, pixelRatio, qualityFrom, renderBudget } from './quality.ts'
import { Hud } from './ui/hud.ts'
import './ui/style.css'

const canvas=document.querySelector<HTMLCanvasElement>('#game')!
const loading=document.getElementById('loading')!

async function start(){
  const small=matchMedia('(pointer:coarse)').matches||innerWidth<760
  const query=new URL(location.href).searchParams
  const qualityKey='hkustgz.quality'
  let preference=query.get('quality')
  if(!preference){
    try{preference=localStorage.getItem(qualityKey)}catch{ /* Use automatic resolution. */ }
  }
  let quality=qualityFrom(preference)
  // MSAA takes place inside View. The final canvas just receives a fullscreen pass.
  const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,powerPreference:'high-performance'})
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  const scene=new T.Scene()
  const camera=new T.PerspectiveCamera(restingFov(1),1,.063,575)
  let scale=1,photographing=false
  const resize=()=>{
    const {width,height}=canvas.getBoundingClientRect()
    if(!width||!height)return
    const ratio=pixelRatio(quality,small,photographing,width*height,devicePixelRatio,scale)
    renderer.setPixelRatio(ratio)
    renderer.setSize(width,height,false)
    camera.aspect=width/height
    camera.fov=restingFov(camera.aspect)
    camera.updateProjectionMatrix()
  }
  window.addEventListener('resize',resize)
  resize()
  const [cloudMap]=await Promise.all([new T.TextureLoader().loadAsync(skyUrl),loadTextures(),loadPortraits()])
  const campus=createCampus(scene,cloudMap,small)
  const view=new View(renderer,camera,campus.site.m.uniforms,campus.lighting.key,small)
  if(!view.supported)campus.surface.getRenderTarget().texture.type=T.UnsignedByteType
  const spawn=places.find(p=>p.id===location.hash.slice(1))??places[0]
  const player=new Player(scene,camera,campus.site.collision,spawn,campus.site.contacts,campus.cycles,campus.site.m,campus.site.seats)
  const detail=campusDetail(campus.site)
  const render=()=>{
    // Offline light and reflection baking traverses the same root between
    // frames. Keep its full geometry independent of the last walking view.
    campus.lighting.eyeHeight(camera.position.y)
    detail(camera)
    try{view.render(scene,player.subjectDistance)}
    finally{detail()}
  }
  const audio=new Soundscape()
  let nextShadow=0,nextPrint=0
  let measured=0,frames=0,fastWindows=0
  const refreshQuality=()=>{
    const budget=renderBudget(quality,small)
    campus.lighting.key.shadow.mapSize.setScalar(Math.min(budget.shadow,renderer.capabilities.maxTextureSize))
    campus.surface.userData.setBudget(budget)
    renderer.shadowMap.needsUpdate=true
    nextShadow=measured=frames=fastWindows=0
    scale=1
  }
  refreshQuality()
  const setQuality=(mode:Quality)=>{
    if(quality===mode)return
    quality=mode
    refreshQuality()
    resize()
    try{localStorage.setItem(qualityKey,quality)}catch{ /* Keep the selection for this session. */ }
    if(location.protocol!=='file:'){
      const url=new URL(location.href)
      if(mode==='auto')url.searchParams.delete('quality')
      else url.searchParams.set('quality',mode)
      history.replaceState(history.state,'',url)
    }
  }
  const capture=()=>{
    try{
      campus.surface.userData.refresh()
      player.update(0,controls.value(),campus.site.m.uniforms.night.value,campus.site.m.uniforms.dusk.value,undefined,campus.site.m.uniforms.damp.value)
      campus.site.contacts.update(player.x,player.z)
      renderer.shadowMap.needsUpdate=true
      render()
      canvas.toBlob(blob=>{
        if(!blob){hud.notify('照片保存失败');return}
        const link=document.createElement('a')
        link.href=URL.createObjectURL(blob)
        link.download='HKUST-GZ-'+areaName(player.x,player.z)+'-'+(campus.lighting.night>.5?'夜景':campus.lighting.sunset>.5?'黄昏':'日景')+'-'+Date.now()+'.png'
        link.click()
        setTimeout(()=>URL.revokeObjectURL(link.href),30000)
      },'image/png')
    }catch{hud.notify('照片保存失败')}
  }
  const visit=(id:string)=>{
    const spot=places.find(p=>p.id===id)
    if(spot){
      player.visit(spot)
      controls.clear()
      for(const foot of campus.site.m.uniforms.footfalls.value)foot.z=-20
      nextShadow=0
      campus.surface.userData.refresh()
    }
  }
  const hud:Hud=new Hud(campus.site,player,{
    quality,setQuality,
    afterRain:on=>{
      campus.lighting.afterRain(on)
      if(location.protocol==='file:')return
      const url=new URL(location.href)
      if((url.searchParams.get('weather')==='wet')===on)return
      if(on)url.searchParams.set('weather','wet')
      else url.searchParams.delete('weather')
      history.replaceState(history.state,'',url)
    },
    daylight:time=>{
      campus.lighting.switchTo(time==='night',time==='sunset')
      // File URLs can restrict history updates to a fragment change.
      if(location.protocol!=='file:'){
        const url=new URL(location.href)
        if(timeFrom(url.searchParams.get('time'))!==time){
          if(time!=='day')url.searchParams.set('time',time)
          else url.searchParams.delete('time')
          history.replaceState(history.state,'',url)
        }
      }
    },
    sound:on=>audio.setEnabled(on),
    travel:spot=>{
      visit(spot.id)
      history.replaceState(null,'','#'+spot.id)
    },
    mode:value=>{
      controls.setMode(value)
      player.stop()
      if(photographing!==(value==='photo')){
        player.photo=photographing=value==='photo'
        resize()
      }
    },
    depthOfField:view.supported?(on=>view.depthOfField(on)):undefined,
    ride:mounted=>{if(mounted)audio.ringBell()},
    dogChirp:()=>audio.dogChirp(),
    nearestBike:()=>campus.cycles.nearest(player.x,player.z,120),
    capture,
  },timeFrom(query.get('time')),query.get('weather')==='wet')
  const controls=new Controls(canvas,player,key=>hud.action(key),text=>hud.notify(text),(x,y)=>{
    if(hud.focusAt(x,y))view.focusPoint.set(x/innerWidth,1-y/innerHeight)
  })
  window.addEventListener('hashchange',()=>visit(location.hash.slice(1)||'plaza'))
  campus.lighting.update(0,player.x,player.z,true)
  await view.prepare(scene)
  let last=performance.now()
  const frame=(now:number)=>{
    const dt=clamp((now-last)/1000,0,.1)
    last=now
    if(document.hidden)return
    if(!photographing&&quality!=='high'&&dt>0){
      measured+=dt
      frames++
      // Sample over multiple seconds. A costly first frame or a single
      // teleport should never force a low resolution for the entire walk.
      if(measured>=2.6){
        const rate=frames/measured
        fastWindows=rate>56?fastWindows+1:0
        const desired=clamp(rate<(quality==='fast'?48:36)?scale*.84:fastWindows>=3?scale+.075:scale,.62,1)
        if(desired!==scale){scale=desired;resize();fastWindows=0}
        measured=frames=0
      }
    }
    const climate=campus.site.m.uniforms
    player.update(dt,controls.value(),climate.night.value,climate.dusk.value,campus.site.greeting,climate.damp.value)
    const {x,z}=player
    const impact=campus.tick(dt,x,z,player.level)
    if(impact)audio.ballHit(impact.x-camera.position.x,impact.z-camera.position.z,-camera.rotation.y,impact.kick)
    const bank=river(clamp(-z,49,238))
    const fromWater=z>-48?Math.abs(hypot(x,z)-11):Math.abs(x-bank.x)-bank.w
    const surfaceFloor=player.level===0?campus.site.collision.footing(x,z):'stone'
    const floor=player.footfall&&player.level===0?surfaceFloor:'stone'
    if(player.footfall&&climate.damp.value>0&&!player.level&&floor!=='grass'){
      const point=player.strikePosition(climate.footfalls.value[nextPrint])
      point.set(point.x,point.z,climate.elapsed.value)
      nextPrint=(nextPrint+1)%climate.footfalls.value.length
    }
    audio.update(dt,player.speed,campus.lighting.night,clamp(1-fromWater/7,0,1),player.footfall,floor,climate.damp.value)
    audio.updateCycling(dt,player.riding?Math.abs(player.bikePhysics.speed):0,player.riding&&player.bikePhysics.coasting,player.riding&&player.cycleClick,player.riding&&player.bikePhysics.braking,surfaceFloor,climate.damp.value)
    hud.update()
    if(now>=nextShadow||player.speed>.1){
      renderer.shadowMap.needsUpdate=true
      nextShadow=now+(quality==='high'?24:60)
    }
    render()
  }
  document.addEventListener('visibilitychange',()=>{
    audio.silence(document.hidden)
    last=performance.now()
    player.stop()
  })
  frame(performance.now())
  canvas.dataset.ready='true'
  renderer.setAnimationLoop(frame)
  requestAnimationFrame(()=>{
    loading.classList.add('ready')
    setTimeout(()=>loading.hidden=true,400)
  })
  // Offline QA and the preview recorder can step this same loop in fixed increments.
  return {player,campus,renderer,controls,...import.meta.env.DEV?{frame,audio,view}:{}}
}
export const ready=start().catch(error=>{
  console.error(error)
  loading.classList.add('failed')
  loading.innerHTML='<b>未能打开校园</b><span>请检查浏览器是否支持 WebGL 2，并开启硬件加速。</span><button>重新加载</button>'
  loading.querySelector('button')!.onclick=()=>location.reload()
})
