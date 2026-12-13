// Pack the upper hemispheres of three unclipped CC0 panoramas into small,
// logarithmic GPU textures. The directional key represents the sun separately.
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
import { FloatType } from 'three'
import { readFileSync, mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { resolve } from 'node:path'

const source=process.argv[2]
if(!source)throw Error('Supply the folder containing the three 4K HDR files.')
const folder=mkdtempSync(resolve(tmpdir(),'campus-skies-'))
for(const [id,name] of [['kloofendal_48d_partly_cloudy_puresky','day'],['belfast_sunset_puresky','sunset'],['kloppenheim_07_puresky','night']]){
  const bytes=readFileSync(resolve(source,id+'_4k.hdr'))
  const {width,height,data}=new HDRLoader().setDataType(FloatType).parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length))
  const pixels=width*height/2
  const out=Buffer.alloc(pixels*3)
  for(let i=0;i<pixels;i++)for(let j=0;j<3;j++){
    const radiance=data[i*4+j]
    out[i*3+j]=Math.min(255,Math.round(255*Math.log2(1+8*radiance)/6))
  }
  const raw=resolve(folder,name+'.ppm')
  writeFileSync(raw,Buffer.concat([Buffer.from('P6\n'+width+' '+height/2+'\n255\n'),out]))
  execFileSync('cwebp',['-quiet','-mt','-m','6','-q','96','-sharp_yuv',raw,'-o',resolve('src/textures/sky_'+name+'.webp')])
  unlinkSync(raw)
}
rmdirSync(folder)
