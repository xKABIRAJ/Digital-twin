// A repeatable, HUD-free fly-on-the-wall recording. Walks, NPCs, lighting and
// sound all use the game's fixed-step loop. Close-ups use directed cameras.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { spawn,execFileSync } from 'node:child_process'
import { once } from 'node:events'
import { mkdir,mkdtemp,writeFile,rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { diagnostics } from './diagnostics.mjs'

const draft=process.argv.includes('--draft')
const width=draft?800:1920,height=width*9/16
const fps=30,rate=48000
const shots=[
  {name:'entrance',place:'gate',seconds:3.5,still:2.04},
  {name:'plaza',place:'plaza',seconds:3.6,walk:true},
  {name:'sundial',place:'plaza',spawn:[1.1,4.65],seconds:3.1,still:.67},
  {name:'portrait',place:'plaza',spawn:[1.15,31.5],seconds:2.5,walk:true},
  {name:'water',place:'canal',seconds:3.5,wet:true,walk:true},
  {name:'study',place:'canal',spawn:[10.2,-92.8],seconds:2.5,still:1.77},
  {name:'sports-aerial',place:'sports',seconds:4.3,still:1.93},
  {name:'track',place:'sports',seconds:5.8,run:true,walk:true},
  {name:'practice',place:'sports',seconds:4.1},
  {name:'hall',place:'gym',seconds:3.9,walk:true},
  {name:'residence',place:'residence',spawn:[132.64,-4.52],seconds:3.3,walk:true,sunset:true,wet:true},
  {name:'stairs',place:'hub',spawn:[-42.5,-104.6],yaw:0,upper:false,seconds:4.7,run:true,walk:true,sunset:true},
  {name:'garden',place:'hub',yaw:.38,seconds:2.6,sunset:true},
  {name:'blue-hour',place:'plaza',seconds:4.7,sunset:true,wet:true},
  {name:'hall-roof',place:'gym',seconds:3.8,still:1.8,night:true},
  {name:'library',place:'library',seconds:3.4,wet:true,night:true,walk:true,run:true},
]
const frames=shots.reduce((n,s)=>n+Math.round(s.seconds*fps),0)
const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0,hmr:false}})
const launch=process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}
const scratch=await mkdtemp(join(tmpdir(),'campus-film-'))
const silent=join(scratch,'scene.mp4'),audio=join(scratch,'sound.raw')
const output=draft?'test-results/tour.mp4':'docs/gameplay.mp4'
let browser,encode

async function start({frames,rate,fps,shots}){
  const {places,practiceSpots}=await import('/src/world/plan.ts')
  const [[a,b],[u,v]]=practiceSpots
  const dx=u-a,dz=v-b,span=Math.hypot(dx,dz)
  const {player:p,campus:c,renderer:r,frame,audio,view}=await (await import(document.querySelector('script[src*="/src/main.ts"]').src)).ready
  const {lighting,site}=c
  r.setAnimationLoop(null)
  document.querySelector('#hud').hidden=true
  let count=0
  frame(0)
  const ac=new OfflineAudioContext(2,Math.round(rate*frames/fps),rate)
  await audio.setEnabled(true,{context:ac,time:()=>count/(fps*2)})
  const advance=p.update.bind(p)
  const blend=t=>t*t*(3-2*t)
  const {sin,cos,PI}=Math
  const look=(x,y,z,a,b,d,fov)=>{
    p.camera.position.set(x,y,z)
    p.camera.lookAt(a,b,d)
    p.camera.fov=fov
    p.camera.updateProjectionMatrix()
    p.camera.updateMatrixWorld()
  }
  let step=0
  const move=(dt,input,night,dusk,peer)=>{
    const shot=shots[step]
    const seconds=shot.seconds
    const t=window.local
    const progress=blend(t/seconds)
    const {name}=shot
    const aim=(yaw,pitch)=>p.mouseLook(yaw-p.yaw,pitch-p.pitch)
    if(name==='plaza')aim(-.027+.037*progress,-.028-.058*progress)
    if(name==='hall')aim(1.316+.168*progress,-.07-.1*progress)
    if(name==='water')aim(.32-.43*progress,.074+.038*sin(progress*PI))
    if(name==='residence')aim(1.566+.025*progress,.115-.162*progress)
    if(name==='stairs')aim(0,-.148+.216*progress)
    if(name==='garden')aim(-.235+.558*progress,.109-.14*progress)
    if(name==='blue-hour'){
      aim(-.101+.186*progress,-.031+.029*progress)
      if(t>=1.87)lighting.switchTo(true)
    }
    if(name==='library')aim(.148+.029*progress,-.112-.059*progress)
    advance(dt,input,night,dusk,peer)
    if(name==='entrance'){
      const x=-1.86+2.32*progress,z=73.74-2.11*progress
      look(x,1.99+.81*progress,z,0,2.27+.28*progress,60,34+4*progress)
    }
    if(name==='sports-aerial'){
      look(215+18*progress,59-8*progress,-272-2*progress,313,0,-183,48+6*progress)
    }
    if(name==='hall-roof'){
      look(269-23*progress,57-5*progress,-182+12*progress,298,5,-101,47+4*progress)
    }
    if(name==='sundial'){
      // Track the curved stone from the carved side towards the red enamel.
      const a=.553-.784*(.3*t/seconds+.7*progress)
      const radius=4.56+1.84*progress
      const h=1.068+.546*progress
      p.x=sin(a)*radius;p.z=cos(a)*radius
      look(p.x,h,p.z,2.52*sin(a),.78+1.41*progress,2.52*cos(a),37+14*progress)
    }
    if(name==='portrait'){
      const a=-.76+.994*progress
      const range=1.89-.432*progress
      look(p.x+sin(a)*range,1.561,p.z-cos(a)*range,p.x,1.38,p.z,33)
    }
    if(name==='study'){
      look(9.738+.316*progress,1.426-.134*progress,-93.236-.96*progress,11.69,1.056,-94.019,42.5)
    }
    if(name==='practice'){
      // Dolly along the pass, dipping to the grass between the two players.
      // A softly clamped follow distance eases into the kick and the stop.
      const leg=t-.806,flight=2.15
      const ease=x=>.5*(x+Math.hypot(x,.216))
      const fraction=(ease(leg)-ease(leg-flight))/flight
      const d=fraction*(1.44-.44*fraction)
      const cross=sin(PI*fraction)
      const x=a+dx*d,z=b+dz*d
      const offset=2.89-.919*cross
      const lead=1.07*progress-.59
      const camX=x+(dz*offset+dx*lead)/span
      const camZ=z+(-dx*offset+dz*lead)/span
      p.x=camX;p.z=camZ
      look(camX,1.014-.623*cross,camZ,x,.884-.571*cross,z,49)
    }
  }
  p.update=move
  window.begin=i=>{
    step=i
    const shot=shots[i]
    const place=places.find(x=>x.id===shot.place)
    p.showAvatar=!['entrance','sundial','study','practice','sports-aerial','hall-roof'].includes(shot.name)
    p.camera.near=['sports-aerial','hall-roof'].includes(shot.name)?2:.063
    p.camera.updateProjectionMatrix()
    p.visit({...place,...shot,spawn:shot.name==='practice'?[a-1,b]:shot.spawn??place.spawn})
    c.surface.userData.refresh()
    for(const foot of site.m.uniforms.footfalls.value)foot.z=-20
    lighting.switchTo(!!shot.night,!!shot.sunset)
    lighting.afterRain(!!shot.wet)
    lighting.update(0,p.x,p.z,true)
    if(shot.name==='practice'){
      // Start just before the same pass independent of GPU start-up time.
      // Keep the other walking routes on the same simulation timeline.
      const skip=((-.71-site.m.uniforms.elapsed.value)%6.46+6.46)%6.46
      c.tick(skip,p.x,p.z,p.level)
    }
    r.shadowMap.needsUpdate=true
    if(shot.name==='blue-hour')p.dolly(.119)
    const portrait=shot.name==='portrait',cafe=shot.name==='study'
    view.depthOfField(portrait||cafe)
    if(portrait||cafe)view.focusPoint.set(.5,portrait?.71:.40)
  }
  const canvas=r.domElement
  const expectedWidth=canvas.width,expectedHeight=canvas.height
  console.log('Render resolution',expectedWidth,expectedHeight)
  window.capture=i=>{
    for(let k=0;k<2;k++){
      window.local=(i+k*.5)/fps
      frame(++count*500/fps)
    }
    if(canvas.width!==expectedWidth||canvas.height!==expectedHeight)throw Error('The render resolution changed')
    return canvas.toDataURL('image/jpeg',.968).split(',')[1]
  }
  window.finishAudio=async()=>{
    await audio.setEnabled(false)
    const rendered=await ac.startRendering()
    const left=rendered.getChannelData(0),right=rendered.getChannelData(1)
    const pcm=new Int16Array(left.length*2)
    // Leave headroom for stereo transients on grass, gravel and the track.
    const gain=6.38
    let energy=0
    for(let i=0;i<left.length;i++){
      energy+=left[i]**2+right[i]**2
      pcm[2*i]=Math.round(Math.tanh(left[i]*gain)*32767)
      pcm[2*i+1]=Math.round(Math.tanh(right[i]*gain)*32767)
    }
    if(!(energy>.1))throw Error('The audio track was silent')
    const bytes=new Uint8Array(pcm.buffer)
    let binary=''
    for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768))
    return btoa(binary)
  }
}
try{
  await mkdir(draft?'test-results':'docs',{recursive:true})
  await server.listen()
  browser=await chromium.launch({...launch,headless:true,args:['--disable-background-timer-throttling']})
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
  const check=diagnostics(page)
  await page.goto(server.resolvedUrls.local[0]+(draft?'':'?quality=high'))
  await page.waitForSelector('canvas[data-ready=true]')
  await page.evaluate(start,{frames,rate,fps,shots})
  check()
  encode=spawn('ffmpeg',['-y','-loglevel','error','-f','image2pipe','-framerate',String(fps),'-vcodec','mjpeg','-i','pipe:0',
    '-an','-c:v','libx264','-preset',draft?'veryfast':'slow','-crf',draft?'19':'20',
    ...draft?[]:['-maxrate','12900k','-bufsize','19100k'],
    '-pix_fmt','yuv420p','-vf',`scale=${width}:${height}:flags=lanczos:out_color_matrix=bt709:out_range=tv`,'-colorspace','bt709','-color_trc','bt709','-color_primaries','bt709',silent],
    {stdio:['pipe','ignore','inherit']})
  const done=once(encode,'close')
  for(const [index,shot] of shots.entries()){
    console.log('Recording',shot.name)
    if(shot.walk)await page.keyboard.down('w')
    if(shot.run)await page.keyboard.down('Shift')
    await page.evaluate(i=>window.begin(i),index)
    for(let i=0;i<Math.round(shot.seconds*fps);i++){
      const picture=Buffer.from(await page.evaluate(i=>window.capture(i),i),'base64')
      if(!draft&&i===Math.round(shot.still*fps))await writeFile('docs/'+shot.name+'.jpg',picture)
      if(!encode.stdin.write(picture))await once(encode.stdin,'drain')
      check()
    }
    if(shot.run)await page.keyboard.up('Shift')
    if(shot.walk)await page.keyboard.up('w')
  }
  encode.stdin.end()
  const pcm=Buffer.from(await page.evaluate(()=>window.finishAudio()),'base64')
  check()
  await writeFile(audio,pcm)
  if((await done)[0]!==0)throw Error('Video encoder failed')
  execFileSync('ffmpeg',['-y','-loglevel','error','-i',silent,'-f','s16le','-ar',String(rate),'-ac','2','-i',audio,
    '-c:v','copy','-c:a','aac','-b:a','160k','-af','afade=t=out:st='+(frames/fps-.49)+':d=0.47',
    '-movflags','+faststart',output])
  console.log(output,frames,'frames at',width+'×'+height)
}finally{
  if(encode&&encode.exitCode===null)encode.kill()
  await browser?.close()
  await server.close()
  await rm(scratch,{force:true,recursive:true})
}
