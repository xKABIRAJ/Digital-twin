// Rebuild day, sunset and night reflection maps after changes to the
// campus. The browser renders four faces at each outdoor viewpoint.
import { diagnostics } from './diagnostics.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { writeFile } from 'node:fs/promises'

const server=await createServer({logLevel:'error',server:{host:'127.0.0.1',port:0}})
const launch=process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}
let browser
try{
  await server.listen()
  browser=await chromium.launch({...launch,headless:true})
  const page=await browser.newPage({viewport:{width:880,height:800}})
  const check=diagnostics(page)
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#game[data-ready=true]')
  const fields=await page.evaluate(async()=>{
    const {renderer,campus,player}=await (await import(document.querySelector('script[src*="/src/main.ts"]').src)).ready
    renderer.setAnimationLoop(null)
    const {site,surface,lighting}=campus,scene=site.root.parent
    for(const obj of scene.children){
      if(obj===site.root||obj===surface||obj.isLight||obj.isSprite||obj.material?.type==='ShaderMaterial')continue
      obj.visible=false
    }
    if(site.m.glass.uniforms.probeWeight)site.m.glass.uniforms.probeWeight.value=0
    site.m.uniforms.elapsed.value=0
    const camera=player.camera.clone()
    camera.aspect=1
    camera.fov=90
    camera.updateProjectionMatrix()
    const {probes:positions}=await import('/src/world/probes.ts')
    const size=512
    renderer.setPixelRatio(1)
    renderer.setSize(size,size,false)
    const fields=[]
    for(const mode of [0,1,2]){
      const atlas=document.createElement('canvas')
      atlas.width=size*4;atlas.height=size*positions.length
      const ctx=atlas.getContext('2d')
      lighting.switchTo(mode===2,mode===1)
      for(const [i,p] of positions.entries()){
        camera.position.set(...p)
        lighting.update(0,p[0],p[2],true)
        renderer.shadowMap.needsUpdate=true
        for(let j=0;j<4;j++){
          camera.rotation.set(0,-j*Math.PI/2,0,'YXZ')
          surface.userData.refresh()
          renderer.render(scene,camera)
          ctx.drawImage(renderer.domElement,j*size,i*size)
        }
      }
      fields.push(atlas.toDataURL('image/webp',.91).split(',')[1])
    }
    return fields
  })
  check()
  for(const [i,key] of ['day','sunset','night'].entries()){
    const location='src/textures/reflection_'+key+'.webp'
    await writeFile(location,Buffer.from(fields[i],'base64'))
    console.log('Generated',location)
  }
}finally{
  await browser?.close()
  await server.close()
}
