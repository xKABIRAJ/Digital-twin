// Grow small sprays from individual cut-out leaves and flowers. Each tile is
// mapped to a curved, wind-animated shoot on a procedural branch in plants.ts.
import { chromium } from 'playwright-core'
import { readFile,writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'

const root=process.argv[2]
if(!root)throw Error('Pass the directory containing the Poly Haven 1k texture atlases.')
const sources={}
for(const name of ['island_tree_01','shrub_04','flower_gazania','jacaranda_tree']){
  const tree=name.includes('tree')
  const file=async key=>'data:image/'+(key.endsWith('.png')?'png':'jpeg')+';base64,'+
    (await readFile(resolve(root,name+'_'+key))).toString('base64')
  sources[name]=await Promise.all([file((tree?'leaves_diff':'Diffuse')+'_1k.jpg'),file((tree?'leaves_alpha':'Alpha')+'_1k.png')])
}

async function grow(files){
  let seed=478127
  const rng=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  const {sin,cos,PI}=Math, TAU=2*PI
  function surface(w,h=w){
    const canvas=document.createElement('canvas')
    canvas.width=w;canvas.height=h
    return canvas.getContext('2d',{willReadFrequently:true})
  }
  const load=async src=>{
    const image=new Image()
    image.src=src
    await image.decode()
    const c=surface(image.width,image.height)
    c.drawImage(image,0,0)
    return c
  }
  const size=768,out=surface(size*3)
  const scans={}
  for(const [name,pair] of Object.entries(files)){
    const [color,mask]=await Promise.all(pair.map(load))
    const raw=color.getImageData(0,0,1024,1024),alpha=mask.getImageData(0,0,1024,1024)
    for(let i=0;i<raw.data.length;i+=4)raw.data[i+3]=alpha.data[i]
    color.putImageData(raw,0,0)
    scans[name]=color.canvas
  }
  function swatch(source,rect,options={}){
    const [x,y,w,h]=rect
    const c=surface(w,h)
    c.drawImage(scans[source],x,y,w,h,0,0,w,h)
    const raw=c.getImageData(0,0,w,h),d=raw.data
    // Replace the base hue while preserving vein detail, light fall-off,
    // edge wear and the centre of the scanned flower.
    let avg=0,n=0
    for(let i=0;i<d.length;i+=4)if(d[i+3]>160){avg+=d[i+1];n++}
    avg/=n
    for(let i=0;i<d.length;i+=4){
      const u=i/4%w/w-.5,v=Math.floor(i/(4*w))/h
      if(options.flower){
        if(Math.hypot(u,v-.5)>.493)d[i+3]=0
        const weight=d[i]/255
        if(options.flower==='pink'){
          d[i]=d[i]*.61+94*weight
          d[i+1]=d[i+1]*.52+32*weight
          d[i+2]=d[i+2]*.6+135*weight
        }else{
          const a=Math.min(1,Math.max(0,3*(weight-.41)))
          d[i+1]=d[i+1]*(1-a)+d[i]*a*.91
          d[i+2]=d[i+2]*(1-a)+d[i]*a*.81
        }
      }else{
        const base=(d[i+1]+.27*(d[i]-d[i+1]))/avg
        const gain=(options.gain||1)*(.93+.14*(1-v))
        d[i]=(.22*d[i]+base*85)*gain
        d[i+1]=(.12*d[i+1]+base*128)*gain
        d[i+2]=(.19*d[i+2]+base*58)*gain
      }
    }
    c.putImageData(raw,0,0)
    return c.canvas
  }
  const leaves=[[9,16,144,511],[159,13,205,412],[366,24,148,348],[526,32,146,359],[691,27,162,403],[10,620,188,403],[205,580,174,414],[422,610,168,404]]
    .map(r=>swatch('island_tree_01',r))
  const shrubs=[[113,65,127,267],[532,52,99,303],[237,654,117,289],[372,708,123,249],[551,679,107,239]]
    .map(r=>swatch('shrub_04',r))
  const frond=swatch('jacaranda_tree',[165,18,856,465],{gain:1.14})
  const turn=surface(465,856)
  turn.translate(0,856);turn.rotate(-PI/2);turn.drawImage(frond,0,0)
  const fern=turn.canvas
  const flower=swatch('flower_gazania',[14,668,342,342],{flower:'white'})
  const pink=swatch('flower_gazania',[391,734,256,266],{flower:'pink'})
  const choose=arr=>arr[Math.floor(rng()*arr.length)]
  const variations=new Map()
  function variation(source,gain){
    const key=Math.round(gain*10)
    let map=variations.get(source)
    if(!map)variations.set(source,map=new Map())
    if(!map.has(key)){
      const c=surface(source.width,source.height)
      c.filter='brightness('+key*10+'%)'
      c.drawImage(source,0,0)
      map.set(key,c.canvas)
    }
    return map.get(key)
  }
  function stamp(source,x,y,a,w,h,gain=1,center=false){
    out.save()
    out.translate(x,y)
    out.rotate(a)
    out.drawImage(variation(source,gain),-w/2,center?-h*.5:-h,w,h)
    out.restore()
  }
  function stroke(x,y,u,v,w,color){
    out.strokeStyle=color
    out.lineWidth=w
    out.lineCap='round'
    out.beginPath()
    out.moveTo(x,y);out.lineTo(u,v);out.stroke()
  }
  function begin(cell){
    out.save()
    out.translate(cell%3*size,Math.floor(cell/3)*size)
    out.beginPath();out.rect(10,10,size-20,size-20);out.clip()
  }
  const bloom=(x,y,r)=>stamp(pink,x,y,rng()*TAU,r,(.6+.4*rng())*r,.94+.27*rng(),true)
  function sprig(x,y,a,h,cell,light){
    const shrub=cell===4
    const count=shrub?7:6
    const len=(shrub?59:cell===1?42:48)*(.72+.49*rng())
    const curl=rng()-.5
    for(let j=0;j<count;j++){
      a+=curl*.096
      const u=x+h/count*sin(a),v=y-h/count*cos(a)
      stroke(x,y,u,v,1.3+(count-j)*.38,shrub?'#594732':'#635430')
      if(j)for(const sign of [-1,1]){
        const gain=(.59+.53*rng()+.29*j/count)*light
        const l=(.68+rng()*.69)*len
        const spread=a+sign*(.83+.77*rng()-.5*j/count)
        stamp(choose(shrub?shrubs:leaves),u,v,spread,l*(.33+.34*rng()),l,gain)
      }
      x=u;y=v
    }
    if(cell===3&&rng()<.74){
      for(let k=0;k<7;k++)bloom(x+rng()*43-22,y+rng()*44-31,14+23*rng())
    }else stamp(choose(leaves),x,y,a,len*.45,len,1.23*light)
  }
  function crown(cell){
    begin(cell)
    out.translate(384,658)
    out.scale(.81,.944)
    out.translate(-384,-658)
    const n=cell===1?5:8
    for(let i=0;i<n;i++){
      const t=(i/(n-1)-.5)
      let x=372+rng()*26,y=658,a=t*2.27+.24*(rng()-.5)
      const length=(.83+.28*rng())*(413-265*Math.abs(t))
      for(let j=0;j<6;j++){
        const next=a+.32*(rng()-.52)
        const u=x+length/6*sin(next),v=y-length/6*cos(next)
        stroke(x,y,u,v,6.8-j*.99,'#5a472f')
        if(j>0)for(const sign of [-1,1]){
          if(j<3&&rng()<.26)continue
          if(cell===2){
            const h=120+88*rng()
            stamp(fern,u,v,next+sign*(.32+rng()*.82),h*.58,h,.69+rng()*.55)
          }else sprig(u,v,next+sign*(.36+.89*rng())-.065*j*t,(.57+.53*rng())*(149-Math.abs(t)*117),cell,.76+.037*j+.12*rng())
        }
        x=u;y=v;a=next
      }
      if(cell===2)stamp(fern,x,y,a,105,203,1.12)
      else sprig(x,y,a,134,cell,1.12)
    }
    out.restore()
  }
  for(let i=0;i<4;i++)crown(i)
  begin(4)
  out.translate(57,62);out.scale(.85,.92)
  for(let i=0;i<95;i++){
    const x=136+rng()*487
    const y=130+Math.abs(x-380)*.49+rng()*354
    stroke(380,724,x,y,5,'#494127')
    sprig(x,y,(x-380)*.0027+rng()*.76-.38,83+rng()*85,4,.77+.32*(1-y/700))
  }
  out.restore()
  begin(5)
  for(let i=0;i<131;i++){
    const x=121+rng()*526,y=700-rng()*439
    const z=52+81*rng()
    stroke(x,763,x,y,6,'#435a2a')
    for(const side of [-1,1])stamp(choose(shrubs),x,y,.26+side*(.6+rng()*.72),z*.43,z,.61+(1-y/768)*.59+rng()*.25)
  }
  for(let i=0;i<49;i++){
    const x=102+rng()*568,y=76+Math.abs(x-380)*.23+rng()*287
    const l=56+rng()*61
    stroke(x+4,595,x,y,4,'#618137')
    stamp(flower,x,y,rng()*.95-.47,l,l*(.32+.56*rng()),.82+rng()*.31,true)
  }
  for(let j=0;j<35;j++)sprig(100+rng()*560,690-rng()*110,(rng()-.5)*1.46,88+rng()*99,4,.86)
  out.restore()
  begin(6)
  stamp(flower,384,384,0,752,752,1,true)
  out.restore()
  begin(7)
  for(let i=0;i<129;i++){
    const x=305+rng()*157,t=(rng()-.5)*1.97
    const u=x+t*280,v=52+220*Math.abs(t)+350*rng()
    const w=4+rng()*19,light=.4+.57*rng()+.19*(1-v/750)
    const gradient=out.createLinearGradient(x,761,u,v)
    for(const [point,k] of [[0,.35],[.66,1],[1,1.43]]){
      const l=light*k
      gradient.addColorStop(point,'rgb('+98*l+','+141*l+','+63*l+')')
    }
    out.fillStyle=gradient
    out.beginPath();out.moveTo(x-w,763)
    out.quadraticCurveTo(x+t*74-w,v-143,u,v)
    out.quadraticCurveTo(x+t*74+w,v-125,x+w,763)
    out.fill()
  }
  out.restore()
  begin(8)
  stamp(leaves[1],384,381,0,570,722,1,true)
  out.restore()
  return out.canvas.toDataURL('image/webp',.91).split(',')[1]
}
const options=process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}
const browser=await chromium.launch({...options,headless:true})
try{
  const page=await browser.newPage()
  const payload=await page.evaluate(grow,sources)
  await writeFile('src/textures/forest_diff.webp',Buffer.from(payload,'base64'))
  console.log('Foliage atlas',Math.floor(payload.length*.75/1024),'KiB')
}finally{await browser.close()}
