import { strict as assert } from 'node:assert'
import { existsSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer, preview } from 'vite'

const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0}})
let browser
const errors=[]
const launch=process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}

function observe(page){
  page.on('requestfailed',r=>errors.push((r.failure()?.errorText??'Request error')+' '+r.url().slice(0,120)))
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(m.type()==='error'||/INVALID_|framebuffer is incomplete|GL_INVALID|shader error/i.test(m.text()))errors.push(m.text())
  })
  page.setDefaultTimeout(15000)
}

async function snapshot(page){
  return page.evaluate(()=>{
    const {player:p}=window.game
    return {x:p.x,z:p.z,level:p.level,speed:p.speed,yaw:p.yaw,pitch:p.pitch,distance:p.distance,avatar:p.showAvatar}
  })
}

async function play(page,url){
  observe(page)
  await page.goto(url)
  await page.waitForSelector('canvas[data-ready="true"]')
  await page.evaluate(async()=>{window.game=await (await import(document.querySelector('script[src*="/src/main.ts"]').src)).ready})
  await page.locator('#loading').waitFor({state:'hidden'})
}
async function testDesktop(url){
  const page=await browser.newPage({viewport:{width:1280,height:760},acceptDownloads:true})
  await play(page,url)
  const key=k=>page.keyboard.press(k)
  const press=async(k,t)=>{
    await page.keyboard.down(k)
    await page.waitForTimeout(t)
    const active=await snapshot(page)
    await page.keyboard.up(k)
    return active
  }
  const first=await snapshot(page)
  assert.equal(await page.locator('#area').innerText(),'红鸟广场')
  await page.mouse.click(630,326)
  await page.waitForFunction(()=>document.pointerLockElement===document.querySelector('#game'))
  const walking=await press('w',430)
  assert.ok(walking.z<first.z-.35&&walking.speed>1.8,'W walks towards the sundial')
  await page.mouse.move(915,365,{steps:10})
  await page.waitForTimeout(360)
  const turned=await snapshot(page)
  assert.ok(turned.yaw>first.yaw+.25&&turned.pitch>first.pitch+.02,'Relative mouse look')
  await page.keyboard.down('Shift')
  const running=await press('w',470)
  await page.keyboard.up('Shift')
  assert.ok(running.speed>5&&running.x>turned.x+.2,'W follows camera while running')
  await key('m')
  await page.waitForFunction(()=>!document.pointerLockElement)
  await page.locator('#map').waitFor()
  const stopped=await snapshot(page)
  await press('a',200)
  const held=await snapshot(page)
  assert.ok(held.x===stopped.x&&held.z===stopped.z&&held.speed===0,'Map suspends movement')
  await key('Escape')
  await page.waitForSelector('#map',{state:'hidden'})
  for(const k of ['d','s','a','ArrowUp']){
    const move=await press(k,320)
    assert.ok(move.speed>1.5,k+' movement')
  }
  console.log('PASS  WASD, arrows, Shift, relative mouse look, map releases pointer')
  await key('g')
  await page.waitForFunction(()=>window.game.campus.lighting.sunset===1)
  assert.equal(new URL(page.url()).searchParams.get('time'),'sunset')
  assert.equal(await page.locator('#sunset').getAttribute('aria-pressed'),'true')
  await key('g')
  await page.waitForFunction(()=>window.game.campus.lighting.sunset===0)
  assert.equal(await page.locator('#day').getAttribute('aria-pressed'),'true')
  await page.click('#sunset')
  await page.waitForFunction(()=>window.game.campus.lighting.sunset===1)
  await key('t')
  await page.waitForFunction(()=>window.game.campus.lighting.night===1&&window.game.campus.lighting.sunset===0)
  assert.equal(await page.locator('#sunset').getAttribute('aria-pressed'),'false')
  assert.equal(new URL(page.url()).searchParams.get('time'),'night')
  assert.equal(await page.locator('#night').getAttribute('aria-pressed'),'true')
  await page.click('#day')
  await page.waitForFunction(()=>window.game.campus.lighting.night===0)
  assert.equal(new URL(page.url()).searchParams.has('time'),false)
  await page.mouse.click(490,280)
  await page.waitForFunction(()=>!!document.pointerLockElement)
  await key('Escape')
  await page.waitForFunction(()=>!document.pointerLockElement)
  if(await page.evaluate(()=>document.fullscreenEnabled)){
    await key('f')
    await page.waitForFunction(()=>!!document.fullscreenElement)
    await key('f')
    await page.waitForFunction(()=>!document.fullscreenElement)
  }
  await key('p')
  await page.waitForFunction(()=>window.game.campus.lighting.damp===1)
  assert.equal(new URL(page.url()).searchParams.get('weather'),'wet')
  await page.click('#sunset')
  await page.waitForFunction(()=>window.game.campus.lighting.sunset===1)
  assert.equal(new URL(page.url()).searchParams.get('weather'),'wet')
  await page.evaluate(()=>{
    const panner=AudioContext.prototype.createStereoPanner
    window.steps=[]
    AudioContext.prototype.createStereoPanner=function(){
      const pan=panner.call(this)
      window.steps.push(pan)
      return pan
    }
  })
  await page.click('#sound')
  await page.waitForSelector('#sound[aria-pressed=true]')
  await press('a',1090)
  const step=await page.evaluate(()=>{
    const clock=window.game.campus.site.m.uniforms
    return {channels:window.steps.map(p=>Math.sign(p.pan.value)),
      rings:clock.footfalls.value.filter(p=>p.z>0&&clock.elapsed.value-p.z<1.4).length}
  })
  assert.ok(step.channels.includes(-1)&&step.channels.includes(1),'Heel strikes are panned for each side')
  assert.ok(step.rings>=2,'Recent footfalls disturb puddles')
  await page.click('#sound')
  await page.waitForSelector('#sound[aria-pressed=false]')
  await page.click('#wet')
  await page.click('#day')
  await page.waitForFunction(()=>window.game.campus.lighting.damp===0)
  assert.equal(new URL(page.url()).searchParams.has('weather'),false)
  await page.click('#help')
  await page.waitForSelector('#guide[open]')
  await checkQuality(page)
  const sensitivity=page.locator('#sensitivity')
  await sensitivity.focus()
  await key('End')
  assert.equal(await page.locator('#sensitivity-value').innerText(),'200%')
  await key('Escape')
  await page.mouse.click(620,364)
  await page.waitForFunction(()=>!!document.pointerLockElement)
  const beforeTurn=await snapshot(page)
  const afterTurn=await page.evaluate(()=>{
    document.dispatchEvent(new MouseEvent('mousemove',{movementX:40,movementY:20}))
    const {yaw,pitch}=window.game.player
    return {yaw,pitch}
  })
  assert.ok(Math.abs(afterTurn.yaw-beforeTurn.yaw-.2)<1e-6,'Horizontal turn applies sensitivity immediately')
  assert.ok(Math.abs(afterTurn.pitch-beforeTurn.pitch-.09)<1e-6,'Vertical turn applies sensitivity immediately')
  await key('Escape')
  await page.waitForFunction(()=>!document.pointerLockElement)
  await key('h')
  assert.equal(await page.locator('#play').isVisible(),false)
  await key('h')
  console.log('PASS  Day/sunset/night, wet paving, footsteps, 200% mouse sensitivity, sound, help, HUD')
  const places=await page.evaluate(async()=> (await import('/src/world/plan.ts')).places)
  for(const p of places.slice(1).concat(places[0])){
    await key('m')
    await page.locator('#pins [aria-label="'+p.name+'"]').click()
    assert.equal(await page.locator('#place-heading').innerText(),p.name)
    await page.click('#travel')
    await page.waitForFunction(id=>location.hash==='#'+id,p.id)
    const v=await snapshot(page)
    assert.ok(Math.hypot(v.x-p.spawn[0],v.z-p.spawn[1])<.02&&!!v.level===!!p.upper,p.id+' travel')
    await page.waitForTimeout(160)
    if(p.id==='sports'||p.id==='gym'||p.id==='gate'){
      await key('c')
      await key('v')
      await page.waitForFunction(()=>game.player.aerial&&game.player.camera.near>1)
      assert.equal(await page.getAttribute('#aerial','aria-pressed'),'true')
      assert.equal(await page.isVisible('#portrait'),false)
      assert.equal(await page.isVisible('#bokeh'),false)
      const height=await page.evaluate(()=>game.player.camera.position.y)
      assert.ok(height>43)
      await page.mouse.move(441,278)
      await page.mouse.down()
      await page.mouse.move(551,228,{steps:5})
      await page.mouse.up()
      await page.waitForFunction(h=>game.player.camera.position.y>h+1,height)
      await page.click('#zoom-in')
      await page.waitForTimeout(170)
      await page.click('#aerial')
      await page.waitForFunction(()=>!game.player.aerial&&game.player.camera.near<.1&&game.player.camera.position.y<5)
      await key('Escape')
      const after=await snapshot(page)
      assert.equal(after.x,v.x)
      assert.equal(after.z,v.z)
      assert.equal(after.yaw,v.yaw)
      assert.equal(after.pitch,v.pitch)
    }
  }
  await key('m')
  assert.equal(await page.locator('#count').textContent(),places.length+' / '+places.length)
  await page.click('#close-map')
  await key('m')
  await page.click('#pins [aria-label="图书馆"]')
  await page.click('#navigate')
  await page.waitForSelector('#guidance:visible')
  for(const width of [1024,1280,1366]){
    await page.setViewportSize({width,height:760})
    const tools=await page.locator('#tools').boundingBox()
    const guide=await page.locator('#guidance').boundingBox()
    assert.ok(guide.x+guide.width<tools.x||guide.y>tools.y+tools.height,'Route clear of controls at '+width)
  }
  await page.setViewportSize({width:1280,height:760})
  const remaining=()=>page.locator('#remaining').innerText().then(s=>Number(s.match(/\d+/)[0]))
  const before=await remaining()
  await press('w',850)
  assert.ok(before>180&&await remaining()<before,'On-foot route responds to movement')
  await key('n')
  await page.waitForSelector('#guidance',{state:'hidden'})
  await key('c')
  const hasLens=await page.evaluate(()=>!!document.querySelector('#game').getContext('webgl2').getExtension('EXT_color_buffer_float'))
  assert.equal(await page.isVisible('#bokeh'),hasLens)
  if(hasLens){
    await key('b')
    await page.waitForSelector('#bokeh[aria-pressed="true"]')
    await page.mouse.click(425,296)
    const point=await page.locator('#focus-mark').boundingBox()
    assert.ok(point&&Math.abs(point.x+point.width/2-425)<2&&Math.abs(point.y+point.height/2-296)<2)
    assert.equal(await page.evaluate(()=>document.pointerLockElement),null)
    await page.click('#bokeh')
    await page.waitForSelector('#bokeh[aria-pressed="false"]')
    await page.waitForSelector('#focus-mark',{state:'hidden'})
    await page.click('#bokeh')
  }
  await page.click('#portrait')
  const photo=await snapshot(page)
  assert.ok(!photo.avatar)
  const frozen=await press('w',380)
  assert.equal(frozen.z,photo.z)
  await page.click('#zoom-in')
  await page.waitForTimeout(180)
  assert.ok((await snapshot(page)).distance<photo.distance)
  await page.mouse.move(632,356)
  await page.mouse.down()
  await page.mouse.move(725,356,{steps:5})
  await page.mouse.up()
  await page.waitForTimeout(230)
  assert.ok((await snapshot(page)).yaw<photo.yaw-.12)
  for(let i=0;i<7;i++)await page.mouse.wheel(0,-300)
  await page.waitForFunction(()=>window.game.player.camera.fov<19)
  assert.ok((await snapshot(page)).distance<1)
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('#shutter')])
  const png=await readFile(await download.path())
  assert.equal(png.toString('ascii',1,4),'PNG')
  const pixels=await page.evaluate(async encoded=>{
    const img=new Image()
    img.src='data:image/png;base64,'+encoded
    await img.decode()
    const c=document.createElement('canvas').getContext('2d')
    c.drawImage(img,0,0,40,32)
    const data=c.getImageData(0,0,40,32).data.filter((_,i)=>i%4===1)
    const el=document.querySelector('#game')
    return {width:el.width,height:el.height,range:Math.max(...data)-Math.min(...data)}
  },png.toString('base64'))
  assert.ok(pixels.width>=1920&&pixels.height>=1140,'Photo mode supersamples')
  assert.equal(png.readUInt32BE(16),pixels.width)
  assert.equal(png.readUInt32BE(20),pixels.height)
  assert.ok(pixels.range>90,'The saved picture contains a scene')
  await key('Escape')
  assert.ok((await snapshot(page)).avatar)
  await page.waitForFunction(()=>window.game.player.distance>=2.11&&window.game.player.camera.fov>59)
  if(hasLens)assert.equal(await page.locator('#bokeh').getAttribute('aria-pressed'),'false')
  console.log('PASS  All map destinations, visits, photo orbit, tap focus, PNG export',pixels)
  const audit=await page.evaluate(async()=> (await import('/tests/reachability.mjs')).auditCampus())
  assert.ok(audit.result.every(p=>p.reachable&&p.shift<.01&&p.clear),JSON.stringify(audit.result))
  assert.deepEqual(audit.leaks,[])
  assert.deepEqual(audit.blockedRoutes,[])
  assert.deepEqual(audit.failures,[])
  assert.equal(audit.walked,places.length*(places.length-1))
  assert.equal(audit.crossed.length,7)
  assert.equal(audit.laps,8)
  const {wide,zoom,full,restored}=audit.detailCheck
  assert.ok(wide>0&&wide<zoom&&zoom<=full&&restored,JSON.stringify(audit.detailCheck))
  assert.ok(audit.stairs.every(f=>f.foot&&f.top&&f.down))
  console.log('PASS ',audit.walked,'routes, both entrance gates, stairs, 7 bridges, water edges, 8 laps and sports hall')
  const animation=await page.evaluate(async()=>{
    const {player:p,campus:c,renderer:r,frame,audio}=window.game
    const {practiceSpots,field,onField}=await import('/src/world/plan.ts')
    r.setAnimationLoop(null)
    let time=performance.now()
    const still={forward:0,right:0,turn:0,tilt:0,run:false}
    p.visit({spawn:[0,22.6],yaw:0})
    p.photo=true
    p.dolly(-2)
    const gaze=[]
    for(const relative of [0,Math.PI-.47,Math.PI+.47,0]){
      p.mouseLook(relative-p.yaw,.09-p.pitch)
      for(let j=0;j<52;j++)p.update(1/60,still,0)
      const head=p.avatar.head
      gaze.push([p.avatar.expression[2],head.rotation.y,head.getObjectByName('EyeL').rotation.y])
    }
    p.photo=false
    const runs=[]
    // Measure the actual head joint, backpack and lens. A steady camera
    // alone cannot detect a sudden knee correction moving the whole torso.
    for(const rate of [30,60])for(const track of [false,true]){
      const lane=field.radius+2.5*field.lane
      p.visit({spawn:track?onField(-lane,-24):[0,52],yaw:track?Math.PI-field.yaw:0,pitch:.08})
      const y=[],bag=[],lens=[],hits=[]
      const point=p.camera.position.clone()
      for(let i=0;i<3*rate;i++){
        p.update(1/rate,{...still,run:true,forward:1},0)
        if(i<rate)continue
        y.push(p.avatar.head.getWorldPosition(point).y)
        bag.push(p.avatar.bag.getWorldPosition(point).y)
        lens.push(p.camera.position.y)
        if(p.footfall)hits.push(p.footfall)
      }
      const span=a=>Math.max(...a)-Math.min(...a)
      const jumps=y.slice(1).map((v,i)=>Math.abs(v-y[i]))
      runs.push({rate,track,y:span(y),bag:span(bag),camera:span(lens),peak:Math.max(...jumps),hits,speed:p.speed})
    }
    const climbs=[]
    for(const down of [false,true])for(const run of [false,true]){
      p.visit({spawn:down?[42.5,-121]:[-42.5,-104.4],yaw:0,upper:down})
      const goal=down?-135.6:-118.4
      let jumps=0,y=0,hits=0
      for(let i=0;i<690&&p.z>goal;i++){
        p.update(1/60,{right:0,forward:1,turn:0,tilt:0,run},0)
        const next=p.avatar.head.getWorldPosition(p.avatar.root.position.clone()).y
        if(i>0&&Math.abs(next-y)>.095)jumps++
        y=next
        if(p.footfall)hits++
      }
      climbs.push({down,run,hits,jumps,arrived:p.z<=goal&&(down?p.level===0:p.level===4.72)})
    }
    const contacts=[]
    const practice=c.site.root.parent.getObjectByName('Passing practice')
    p.visit({spawn:onField(-13,19),yaw:0})
    for(const [i,model] of practice.children.filter(o=>o.name==='Passer-by').entries()){
      for(const t of [-1.08,0]){
        const current=c.site.m.uniforms.elapsed.value
        c.tick((t+i*3.23-current%6.46+6.46*2-1/60)%6.46,p.x,p.z,0)
        frame(time+=1000/60)
        const ball=practice.getObjectByName('Stitched football')
        const shoe=model.getObjectByName('ankleR').children.find(o=>o.isMesh)
        const pos=shoe.geometry.getAttribute('position')
        let min=Infinity
        const point=ball.position.clone()
        shoe.updateWorldMatrix(true,false)
        for(let j=0;j<pos.count;j++){
          point.fromBufferAttribute(pos,j).applyMatrix4(shoe.matrixWorld)
          min=Math.min(min,point.distanceTo(ball.position))
        }
        contacts.push(min-ball.scale.x)
      }
    }
    const strikes=[]
    c.tick(.22,p.x,p.z,p.level)
    for(let j=0;j<388;j++){
      const impact=c.tick(1/60,p.x,p.z,p.level)
      if(impact)strikes.push(impact)
    }
    const ball=practice.getObjectByName('Stitched football')
    let kickError=0
    const clock=c.site.m.uniforms.elapsed
    const start=Math.ceil(clock.value/3.23)
    for(let i=start;i<start+64;i++){
      c.tick(i*3.23-clock.value,p.x,p.z,0)
      const [x,z]=practiceSpots[i%2]
      kickError=Math.max(kickError,Math.hypot(ball.position.x-x,ball.position.z-z))
    }
    const first=window.steps.length
    await audio.setEnabled(true)
    for(const yaw of [0,Math.PI])audio.ballHit(3.13,-2.125,yaw,true)
    audio.ballHit(80,1,0,true)
    const pans=window.steps.slice(first).map(node=>node.pan.value)
    await audio.setEnabled(false)
    return {climbs,contacts,strikes,pans,gaze,runs,practiceSpots,kickError}
  })
  for(const run of animation.runs){
    const info=JSON.stringify(run)
    assert.ok(run.speed>6.4&&run.camera<.0001,'Level sprint '+info)
    assert.ok(run.y<.04&&run.bag<.04&&run.peak<.007*60/run.rate,'Smooth stride '+info)
    assert.ok(run.hits.length>=7&&run.hits.every((v,i)=>i===0||v===-run.hits[i-1]),'Heel timing '+info)
  }
  console.log('PASS  Steady lens, head and pack at 30 and 60 Hz on the track and entrance walk')
  const [back,left,right,away]=animation.gaze
  // Idle expressions move between .03 and .204. The deliberate smile peaks
  // above .54 and should ease back to idle when the photographer moves away.
  const idle=value=>value>=.029&&value<=.205
  assert.ok(idle(back[0])&&left[0]>.54&&right[0]>.54&&idle(away[0]),'Portrait smile '+JSON.stringify(animation.gaze))
  assert.ok(left[1]>.25&&right[1]<-.25&&left[2]>0&&right[2]<0,'Eyes and head follow the lens')
  assert.equal(animation.strikes.length,4,JSON.stringify(animation.strikes))
  assert.ok(animation.kickError<.0001,'Ball is at the kicker on the exact pass boundary')
  for(const [x] of animation.practiceSpots){
    const kicks=animation.strikes.filter(s=>s.x===x).map(s=>s.kick)
    assert.deepEqual(kicks.sort(),[false,true])
  }
  assert.ok(animation.pans.length===2&&animation.pans[0]>.5&&animation.pans[1]<-.5,'Spatial kick follows camera, silent at distance')
  assert.ok(animation.climbs.every(c=>c.arrived&&!c.jumps&&c.hits>10),JSON.stringify(animation.climbs))
  assert.ok(animation.contacts.length===4&&animation.contacts.every(c=>Math.abs(c)<.006),JSON.stringify(animation.contacts))
  console.log('PASS  Portrait gaze, stair animation, kicks and catches on both sides, spatial sound')
  const sprints=await page.evaluate(async()=> (await import('/tests/sprints.mjs')).sprintRoutes(window.game))
  for(const sprint of sprints){
    assert.ok(sprint.arrived&&!sprint.hidden&&sprint.maxRetraction<.6,JSON.stringify(sprint))
    assert.ok(sprint.maxRise<.04&&sprint.maxDrop<.04,'No snapping on bridge landings '+JSON.stringify(sprint))
  }
  console.log('PASS  Unobstructed moving camera around palms, sundial, dormitories and courts')
  const crossings=await page.evaluate(async()=> (await import('/tests/sprints.mjs')).bridgeRuns(window.game))
  for(const run of crossings){
    assert.ok(run.arrived&&run.rises+run.drops>=1&&run.maxChange<.04,JSON.stringify(run))
  }
  console.log('PASS ',crossings.length,'sprints up and down the plaza walks and canal bridges')
  await checkHands(page)
  if(hasLens)await checkReflections(page)
  await page.close()
}

async function checkQuality(page){
  const state=async()=>page.evaluate(()=>{
    const {campus:c,renderer:r}=window.game
    return {
      frame:r.domElement.width,reflection:c.surface.getRenderTarget().width,
      shadow:c.lighting.key.shadow.map.width,
      selected:document.querySelector('#quality [aria-pressed=true]').id,
      saved:localStorage.getItem('hkustgz.quality'),
    }
  })
  assert.equal((await state()).selected,'auto')
  for(const [mode,map,shadow] of [['high',1536,3584],['fast',640,1536],['auto',1024,2560]]){
    await page.click('#'+mode)
    await page.waitForFunction(size=>window.game.campus.lighting.key.shadow.map.width===size,shadow)
    const q=await state()
    assert.equal(q.saved,mode)
    assert.equal(q.selected,mode)
    assert.equal(q.reflection,map)
    assert.equal(new URL(page.url()).searchParams.get('quality'),mode==='auto'?null:mode)
    assert.ok(mode==='high'?q.frame>1650:mode==='fast'?q.frame<1180:q.frame===1280,JSON.stringify(q))
  }
  console.log('PASS  Live resolution, shadow, water and paving reflection settings')
}

async function checkHands(page){
  const result=await page.evaluate(()=>{
    const {player:p}=window.game
    const actor=p.avatar
    const pose=(speed,greet)=>{
      for(let frame=0;frame<60;frame++)actor.animate(1/60,speed,0,0,greet)
      actor.root.updateMatrixWorld(true)
      return actor.fingers.map(hand=>{
        const q=hand.position.clone()
        const joints=hand.skeleton.bones
        let length=0,reach=0
        for(let i=0;i<hand.geometry.attributes.position.count;i++){
          hand.getVertexPosition(i,q)
          length=Math.max(length,q.length())
          reach=Math.max(reach,-q.y)
        }
        return {joints:joints.length,length,reach}
      })
    }
    return {idle:pose(0,0),wave:pose(1.3,1),sprint:pose(6.45,0)}
  })
  const {idle,wave,sprint}=result
  for(const hand of [...idle,...wave,...sprint]){
    assert.equal(hand.joints,16)
    assert.ok(hand.length>.12&&hand.length<.209,'Anatomical wrist to fingertip distance '+JSON.stringify(result))
  }
  assert.ok(wave[1].reach>wave[0].reach+.01,'The greeting opens one palm '+JSON.stringify(result))
  assert.ok(sprint.every((part,i)=>part.reach<idle[i].reach-.019),'Fingers curl on a sprint '+JSON.stringify(result))
  console.log('PASS  Both skinned hands retain their proportions when waving and running')
}

async function checkReflections(page){
  // Near-parallel views of the curved ground-floor windows at the west
  // stairs used to produce one invalid room depth. The mirror's coarser
  // mip levels turned this into a large, flickering square on the path.
  const peaks=await page.evaluate(()=>{
    const {player:p,campus:c,renderer:r,view}=window.game
    r.setPixelRatio(1)
    r.setSize(800,450,false)
    p.camera.aspect=16/9
    p.camera.updateProjectionMatrix()
    c.lighting.switchTo(false,true)
    const measure=target=>{
      const {width:w,height:h}=target
      const buffer=new Uint16Array(w*h*4)
      r.readRenderTargetPixels(target,0,0,w,h,buffer)
      let peak=0
      // Positive binary16 values preserve unsigned ordering. Ignore the
      // sign so infinities, NaNs and negative outliers all fail this test.
      for(let i=0;i<buffer.length;i++)if(i%4!==3)peak=Math.max(peak,buffer[i]&0x7fff)
      return peak
    }
    const result=[]
    for(const stairs of [true,false]){
      p.visit(stairs?{spawn:[-42.5,-104.71],yaw:0,pitch:-.148}:{spawn:[0,22.6],yaw:0,pitch:-.022})
      c.lighting.afterRain(!stairs)
      c.lighting.update(0,p.x,p.z,true)
      for(let i=0;i<7;i++){
        c.tick(1/60,p.x,p.z,0)
        p.update(1/60,{turn:0,tilt:0,run:stairs,right:0,forward:stairs?1:0},0,1)
      }
      c.surface.userData.refresh()
      r.shadowMap.needsUpdate=true
      view.render(c.site.root.parent,p.subjectDistance)
      result.push(measure(view.target),measure(c.surface.getRenderTarget()))
    }
    return result
  })
  // A visible sun disc peaks around 21. Allow the full interval [0.5,32).
  assert.ok(peaks.every(n=>n>=0x3800&&n<0x5000),'Unexpected HDR range '+JSON.stringify(peaks))
  console.log('PASS  Finite HDR scene and reflection buffers at west stairs and sunset plaza')
}

async function testTouch(url){
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2})
  await play(page,url+'?time=night#plaza')
  assert.equal(await page.evaluate(()=>window.game.campus.lighting.night),1)
  const cdp=await page.context().newCDPSession(page)
  const touch=(type,points)=>cdp.send('Input.dispatchTouchEvent',{type:'touch'+type,touchPoints:points})
  const center=async id=>{
    const box=await page.locator(id).boundingBox()
    assert.ok(box)
    return {x:box.x+box.width/2,y:box.y+box.height/2}
  }
  const stick={...await center('#joystick'),id:1},run={...await center('#run'),id:2}
  await touch('Start',[stick])
  stick.y-=40
  await touch('Move',[stick])
  await touch('Start',[stick,run])
  await page.waitForTimeout(420)
  const pos=await snapshot(page)
  assert.ok(pos.speed>4&&pos.z<22)
  await touch('End',[])
  await touch('Start',[{x:210,y:460,id:1}])
  await touch('Move',[{x:300,y:450,id:1}])
  await touch('End',[])
  await page.waitForTimeout(260)
  assert.ok((await snapshot(page)).yaw<pos.yaw-.2)
  assert.equal(await page.evaluate(()=>document.pointerLockElement),null)
  await page.setViewportSize({width:320,height:610})
  for(const id of ['#sunset','#wet','#help','#minimap','#photo','#joystick','#run']){
    const {x,y}=await center(id)
    assert.ok(await page.evaluate(({id,x,y})=>!!document.elementFromPoint(x,y)?.closest(id),{id,x,y}),id+' exposed at 320 px')
  }
  await page.tap('#sunset')
  await page.tap('#wet')
  await page.waitForSelector('#wet[aria-pressed=true]')
  await page.tap('#photo')
  await page.tap('#aerial')
  await page.waitForFunction(()=>game.player.aerial&&game.player.camera.position.y>41)
  await page.tap('#aerial')
  await page.waitForFunction(()=>!game.player.aerial&&game.player.camera.position.y<5)
  if(await page.isVisible('#bokeh')){
    await page.tap('#bokeh')
    await page.touchscreen.tap(125,315)
    await page.waitForSelector('#focus-mark')
  }
  await page.tap('#back')
  await page.setViewportSize({width:390,height:844})
  await page.tap('#day')
  for(const [id,name] of [['library','图书馆'],['gate','学校正门'],['sports','运动场'],['gym','体育馆']]){
    await page.tap('#minimap')
    await page.tap('#pins [aria-label="'+name+'"]')
    await page.tap('#travel')
    await page.waitForFunction(id=>location.hash==='#'+id,id)
    await page.waitForFunction(name=>document.querySelector('#area').innerText===name,name)
  }
  await page.setViewportSize({width:844,height:390})
  for(const id of ['#joystick','#run','#photo','#minimap','#day','#help']){
    const box=await page.locator(id).boundingBox()
    assert.ok(box&&box.x>=0&&box.y>=0&&box.x+box.width<=844&&box.y+box.height<=390,id)
  }
  await page.tap('#help')
  await page.tap('#high')
  await page.waitForFunction(()=>window.game.campus.lighting.key.shadow.map.width===2048)
  assert.equal(await page.evaluate(()=>window.game.campus.surface.getRenderTarget().width),832)
  await page.tap('#close-help')
  await page.close()
  console.log('PASS  Emulated touch controls, portrait and landscape HUD')
}

async function testLimitedWebgl(url){
  const page=await browser.newPage({viewport:{width:928,height:650}})
  await page.addInitScript(()=>{
    const get=WebGL2RenderingContext.prototype.getExtension
    WebGL2RenderingContext.prototype.getExtension=function(name){
      return name==='EXT_color_buffer_float'?null:get.call(this,name)
    }
    HTMLCanvasElement.prototype.requestPointerLock=undefined
  })
  await play(page,url+'?time=sunset&weather=wet&quality=high#canal')
  assert.equal(await page.getAttribute('#high','aria-pressed'),'true')
  assert.equal(await page.locator('#look-hint').innerText(),'拖动环视')
  const yaw=(await snapshot(page)).yaw
  await page.mouse.move(410,256)
  await page.mouse.down()
  await page.mouse.move(513,276,{steps:4})
  await page.mouse.up()
  await page.waitForFunction(y=>window.game.player.yaw<y-.1,yaw)
  await page.keyboard.press('c')
  assert.ok(!await page.isVisible('#bokeh'))
  const stats=await page.evaluate(()=>{
    const {renderer:r,frame,campus:c}=window.game
    r.setAnimationLoop(null)
    frame(performance.now()+16)
    const ctx=document.createElement('canvas').getContext('2d')
    ctx.drawImage(r.domElement,0,0,30,20)
    const data=ctx.getImageData(0,0,30,20).data.filter((_,i)=>i%4===1)
    return [c.lighting.damp,c.lighting.sunset,Math.max(...data)-Math.min(...data)]
  })
  assert.ok(stats[0]===1&&stats[1]===1&&stats[2]>70,'RGBA8 render contains a scene')
  await page.close()
  console.log('PASS  RGBA8 render and drag fallback without float attachments or pointer lock')
}

try{
  await server.listen()
  const url=server.resolvedUrls.local[0]
  browser=await chromium.launch({...launch,headless:true,args:['--enable-unsafe-swiftshader']})
  await testDesktop(url)
  await testTouch(url)
  await testLimitedWebgl(url)
  if(existsSync('dist/index.html')){
    const production=await preview({logLevel:'error',preview:{host:'127.0.0.1',port:0}})
    try{
      const page=await browser.newPage({viewport:{width:1440,height:900}})
      observe(page)
      await page.goto(production.resolvedUrls.local[0]+'?time=night#hub')
      await page.waitForSelector('#game[data-ready="true"]')
      assert.equal(await page.locator('#area').innerText(),'空中花园')
      await page.click('#day')
      await page.waitForSelector('#day[aria-pressed=true]')
      await page.click('#minimap')
      await page.click('#pins [aria-label="西区学术楼"]')
      await page.click('#navigate')
      await page.waitForSelector('#guidance:visible')
      await page.close()
    }finally{await production.close()}
    console.log('PASS  Production static site')
  }
  if(existsSync('dist/campus.html')){
    const page=await browser.newPage()
    observe(page)
    await page.context().setOffline(true)
    await page.goto(pathToFileURL(resolve('dist/campus.html')).href+'?time=night#library')
    await page.waitForSelector('#game[data-ready="true"]')
    await page.waitForFunction(()=>Array.from(document.images).every(img=>img.complete&&img.naturalWidth))
    assert.equal(await page.locator('#area').innerText(),'图书馆')
    await page.click('#day')
    await page.waitForSelector('#day[aria-pressed="true"]')
    for(const [id,name] of [['gym','体育馆'],['sports','运动场'],['gate','学校正门'],['plaza','红鸟广场']]){
      await page.click('#minimap')
      await page.waitForSelector('#map[open]')
      await page.click('#pins [aria-label="'+name+'"]')
      await page.click('#travel')
      await page.waitForFunction(id=>location.hash==='#'+id,id)
    }
    await page.mouse.click(620,422)
    await page.waitForFunction(()=>document.pointerLockElement===document.querySelector('#game'))
    const marker=()=>page.locator('#mini').evaluate(c=>c.toDataURL())
    const image=await marker()
    await page.keyboard.down('w')
    await page.waitForTimeout(750)
    await page.keyboard.up('w')
    assert.notEqual(await marker(),image)
    await page.keyboard.press('m')
    await page.waitForSelector('#map[open]')
    await page.close()
    console.log('PASS  Single-file offline build')
  }
  assert.deepEqual(errors,[])
}finally{
  if(errors.length)console.error(errors.join('\n'))
  await browser?.close()
  await server.close()
}
