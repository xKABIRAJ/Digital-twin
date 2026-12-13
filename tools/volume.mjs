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
    const {bakeVolume}=await import('/tools/volume-rays.mjs')
    return bakeVolume()
  })
  check()
  await writeFile('src/textures/volume_light.webp',Buffer.from(encoded,'base64'))
  console.log('Baked 32 layers of skylight, sunlight and emissive spill')
}finally{
  await browser?.close()
  await server.close()
}
