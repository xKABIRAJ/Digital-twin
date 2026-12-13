// Optional, offline build helper. Input is Poly Haven's 1K JPEG set per asset.
// Repack once for the web. The browser only ever requests local files.
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'

const source=process.argv[2]
if(!source)throw Error('Supply the folder with the downloaded 1K material maps.')
const output=fileURLToPath(new URL('../src/textures/',import.meta.url))
const textures={
  concrete_pavement:[1024,1024,512],
  granite_tile_04:[1024,768,512],
  brushed_concrete_04:[768,512,384],
  clean_asphalt:[768,768,384],
  leafy_grass:[1024,768,512],
  japanese_camphor_bark:[768,512],
  palm_bark:[640,512,384],
  wood_table_001:[768,512,384],
  denim_fabric_05:[384,384],
  knitted_fleece:[384,384],
  cotton_jersey:[384,384],
}
for(const [id,widths] of Object.entries(textures)){
  widths.forEach((size,i)=>{
    const key=id+'_'+['diff','nor_gl','arm'][i]
    const file=resolve(source,key+'_1k.jpg')
    execFileSync('cwebp',['-quiet','-mt','-m','5','-q',String([87,91,80][i]),'-resize',String(size),String(size),file,'-o',resolve(output,key+'.webp')])
  })
}
