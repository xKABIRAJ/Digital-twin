// Integrate sky visibility and light from nearby windows over the actual
// campus. Each pixel covers 17 cm. A cosine-weighted hemisphere of parallel
// rays is rasterised onto the paths, keeping overhangs and gaps in the foliage.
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
  const page=await browser.newPage({viewport:{width:900,height:640}})
  const check=diagnostics(page)
  await page.goto(server.resolvedUrls.local[0])
  await page.waitForSelector('#game[data-ready=true]')
  const encoded=await page.evaluate(async()=>{
    const {bakeRays}=await import('/tools/bake-rays.mjs')
    return bakeRays()
  })
  check()
  for(const [i,key] of ['ground_light','horizon_depth'].entries()){
    await writeFile('src/textures/'+key+'.webp',Buffer.from(encoded[i],'base64'))
  }
  console.log('Baked ground skylight, direct light and window illumination')
}finally{
  await browser?.close()
  await server.close()
}
