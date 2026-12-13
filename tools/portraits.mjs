// Build the visible head, eyes, blinking expression and hands of two base
// students from CC0 MakeHuman data. Fit hair cards and brows to each of the two base meshes.
import { faceLight } from './face-light.mjs'
import { Vector3 as Vec } from 'three'
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync, mkdtempSync, unlinkSync, rmdirSync } from 'node:fs'
import { resolve } from 'node:path'
import { tmpdir } from 'node:os'

const source=process.argv[2]
if(!source)throw Error('Pass the folder of MakeHuman system assets and target files.')
const temp=mkdtempSync(resolve(tmpdir(),'campus-face-'))
const lines=id=>readFileSync(resolve(source,id),'utf8').split(/\r?\n/).map(s=>s.trim().split(/\s+/))
function obj(id){
  const positions=[],uv=[],groups={}
  let group='default'
  for(const [key,...parts] of lines(id)){
    if(key==='v')positions.push(new Vec(...parts.map(Number)))
    if(key==='vt')uv.push(parts.map(Number))
    if(key==='g')group=parts[0]
    if(key==='f')(groups[group]??=[]).push(parts.map(q=>q.split('/').map(a=>Number(a)-1)))
  }
  return {positions,uv,groups}
}
const base=obj('base.obj')
const {weights}=JSON.parse(readFileSync(resolve(source,'default_weights.mhw'),'utf8'))
const eyes=obj('low-poly.obj')
const eyeMap=lines('low-poly.mhclo').filter(row=>row.length===1&&Number(row[0])>0).map(([v])=>+v)
function apply(vertices,name,factor){
  for(const [i,x,y,z] of lines(name+'.target')){
    if(z===undefined||!(Number(i)>=0))continue
    vertices[+i].addScaledVector(new Vec(+x,+y,+z),factor)
  }
}
const records=[],buffers=[]
let byteOffset=0
function addComponent(name,values,Type){
  const data=Type.from(values)
  records.push([name,byteOffset,data.length])
  buffers.push(Buffer.from(data.buffer))
  byteOffset+=data.byteLength
}
function geometry(id,source,faces,point,blink,speak,smile){
  const precision=id==='Trousers'?30000:100000
  const lookup=new Map(),vertices=[],normals=[],morph=[],tex=[],indices=[]
  const formed=new Map()
  const pointAt=i=>{
    if(!formed.has(i))formed.set(i,point(i))
    return formed.get(i)
  }
  const sums=new Map(),ids=[]
  const index=([i,j])=>{
    const k=i*65536+j
    if(!lookup.has(k)){
      const p=pointAt(i)
      vertices.push(...p.toArray().map(x=>Math.round(x*precision)))
      if(blink)morph.push(...blink(i).toArray().map(x=>Math.round(x*precision)))
      tex.push(...source.uv[j].slice(0,2).map(x=>Math.round(x*65535)))
      lookup.set(k,ids.length)
      if(!sums.has(i))sums.set(i,new Vec())
      ids.push(i)
    }
    return lookup.get(k)
  }
  for(const f of faces){
    const a=f.map(index)
    for(let k=1;k<f.length-1;k++){
      const triangle=[a[0],a[k],a[k+1]]
      const [p,q,r]=triangle.map(i=>pointAt(ids[i]))
      const n=q.clone().sub(p).cross(r.clone().sub(p))
      for(const i of triangle)sums.get(ids[i]).add(n)
      indices.push(...triangle)
    }
  }
  for(const i of ids)normals.push(...sums.get(i).normalize().toArray().map(x=>Math.round(x*32767)))
  if(!vertices.length||!vertices.every(n=>Number.isFinite(n)&&Math.abs(n)<32768)||ids.length>=65536)throw Error('Invalid geometry '+id)
  console.log(id,ids.length,'vertices',indices.length/3,'triangles')
  addComponent(id+'Pos',vertices,Int16Array)
  addComponent(id+'Normal',normals,Int16Array)
  addComponent(id+'Uv',tex,Uint16Array)
  addComponent(id+'Index',indices,Uint16Array)
  if(id.endsWith('Face'))addComponent(id+'AO',faceLight(vertices,normals,indices),Uint16Array)
  if(morph.length)addComponent(id+'Blink',morph,Int16Array)
  if(speak&&smile)for(const [name,apply] of [['Talk',speak],['Smile',smile]]){
    addComponent(id+name,ids.flatMap(i=>apply(i).toArray().map(x=>Math.round(x*precision))),Int16Array)
  }
  return ids
}

// Only pack UV islands used by the visible face and hands. Pad their edges
// before mipmapping so adjacent islands do not bleed into the cheeks.
function skinAtlas(sex,faces){
  const size=2048,mask=new Uint8Array(size*size)
  for(const f of faces){
    const xy=f.map(([,j])=>base.uv[j])
    const xx=xy.map(v=>v[0]*size),yy=xy.map(v=>(1-v[1])*size)
    const x0=Math.max(0,Math.floor(Math.min(...xx))-5),x1=Math.min(size,Math.ceil(Math.max(...xx))+5)
    const y0=Math.max(0,Math.floor(Math.min(...yy))-5),y1=Math.min(size,Math.ceil(Math.max(...yy))+5)
    for(let y=y0;y<y1;y++)mask.fill(1,y*size+x0,y*size+x1)
  }
  const input=resolve(source,'data/skins/young_asian_'+sex+'/young_lightskinned_'+sex+'_diffuse3.png')
  const bytes=execFileSync('ffmpeg',['-v','error','-i',input,'-f','rawvideo','-pix_fmt','rgb24','-'],{maxBuffer:size*size*4})
  if(bytes.length!==size*size*3)throw Error('Unexpected skin dimensions')
  for(let i=0;i<mask.length;i++)if(!mask[i]){
    bytes[3*i]=195;bytes[3*i+1]=139;bytes[3*i+2]=110
  }
  const raw=resolve(temp,sex+'.ppm')
  writeFileSync(raw,Buffer.concat([Buffer.from('P6\n2048 2048\n255\n'),bytes]))
  execFileSync('cwebp',['-quiet','-mt','-q','94','-sharp_yuv',raw,'-o','src/textures/'+sex+'_diff.webp'])
  unlinkSync(raw)
}
function fitted(category,id,pose,transform){
  const path='data/'+category+'/'+id+'/'+id
  const mesh=obj(path+'.obj'),links=lines(path+'.mhclo')
  const first=links.findIndex(l=>l[0]==='verts')+1
  const entries=links.slice(first).filter(l=>/^\d+$/.test(l[0]))
  const factor=['x','y','z'].map(axis=>{
    const [,a,b,n]=links.find(t=>t[0]===axis+'_scale')
    return Math.abs(pose[a][axis]-pose[b][axis])/+n
  })
  const sample=(i,v)=>{
    const [a,b,c,p,q,r,x,y,z]=entries[i].map(Number)
    if(b===undefined)return transform(v[a])
    const point=new Vec(x*factor[0],y*factor[1],z*factor[2])
    point.addScaledVector(v[a],p).addScaledVector(v[b],q).addScaledVector(v[c],r)
    return transform(point)
  }
  return {mesh,sample,path}
}
function fitAccessory(category,id,sex,pose,closed,transform,width){
  const {mesh,sample,path}=fitted(category,id,pose,transform)
  const move=id.startsWith('eyelash')?i=>sample(i,closed).sub(sample(i,pose)):undefined
  geometry(sex+id,mesh,Object.values(mesh.groups).flat(),i=>sample(i,pose),move)
  const input=resolve(source,path+(category==='hair'?'_diffuse':'')+'.png')
  execFileSync('cwebp',['-quiet','-mt','-m','5','-q','90','-resize',String(width),String(width),input,'-o','src/textures/'+id+'_diff.webp'])
}

for(const sex of ['male','female']){
  const v=base.positions.map(p=>p.clone())
  apply(v,'asian-'+sex+'-young',.91)
  apply(v,'caucasian-'+sex+'-young',.09)
  apply(v,'mouth-corner-puller',.21)
  const closed=v.map(p=>p.clone()),speech=v.map(p=>p.clone()),smile=v.map(p=>p.clone())
  apply(speech,'mouth-open',.41)
  apply(smile,'mouth-corner-puller',.43)
  for(const side of ['left','right'])apply(closed,'eye-'+side+'-closure',1)
  const joint=id=>{
    const group=base.groups['joint-'+id].flat()
    return group.reduce((p,[i])=>p.add(v[i]),new Vec()).divideScalar(group.length)
  }
  const eye=joint('l-eye')
  const scale=sex==='male'?.108:.117
  const head=base.groups.body.filter(f=>f.some(([i])=>v[i].y>eye.y-1.36)&&f.every(([i])=>Math.abs(v[i].x)<1.12))
  const transform=p=>new Vec(-p.x*scale,(p.y-eye.y)*scale+.036,-(p.z-eye.z)*scale-.078)
  const delta=pose=>i=>transform(pose[i]).sub(transform(v[i]))
  geometry(sex+'Face',base,head,i=>transform(v[i]),delta(closed),delta(speech),delta(smile))
  geometry(sex+'Eyes',eyes,Object.values(eyes.groups).flat(),i=>transform(v[eyeMap[i]]))
  fitAccessory('eyebrows',sex==='male'?'eyebrow001':'eyebrow005',sex,v,closed,transform,256)
  fitAccessory('eyelashes','eyelashes01',sex,v,closed,transform,256)
  const styles=sex==='male'?['short01','short02','short04']:['bob01','ponytail01']
  for(const id of styles)fitAccessory('hair',id,sex,v,closed,transform,id==='short01'?1024:512)
  if(sex==='male'){
    // Reorient the trouser legs to the skeleton's neutral stance. Only the
    // separate denim mesh is retained from the original casual outfit.
    const suit=fitted('clothes','male_casualsuit02',v,p=>p)
    const legs=Object.values(suit.mesh.groups).flat().filter(f=>f.every(([,j])=>{
      const [u,v]=suit.mesh.uv[j]
      return u<.78&&v<.589
    }))
    const trousers=legs.filter(f=>f.some(([i])=>suit.sample(i,v).y<1.08))
    geometry('Trousers',suit.mesh,trousers,i=>{
      const p=suit.sample(i,v)
      const t=Math.max(0,(.343-p.y)/7.866)
      const side=Math.max(-1,Math.min(1,p.x*1.3))
      const x=p.x*.105-side*(.009+.083*t)
      const z=(p.z-.067)*.107
      const y=(p.y-.343)*.107
      return new Vec(-x,y,-z)
    })
    const shoes=fitted('clothes','shoes05',v,p=>p)
    const shoeParts=Object.values(shoes.mesh.groups).flat().filter(f=>
      f.every(([i])=>shoes.sample(i,v).x>0)&&!f.every(([,j])=>shoes.mesh.uv[j][0]>.78&&shoes.mesh.uv[j][1]<.144)
    )
    geometry('Sneakers',shoes.mesh,shoeParts,i=>{
      const p=shoes.sample(i,v)
      return new Vec(-(p.x-1.803)*.106,(p.y+8.344)*.111-.096,-(p.z-.085)*.105)
    })
    for(const [path,key,file,width] of [
      [suit.path,'diffuse','jeans_diff',1024],[suit.path,'normal','jeans_nor',1024],
      [suit.path,'ao','jeans_ao',512],[shoes.path,'diffuse','sneakers_diff',512]
    ]){
      execFileSync('cwebp',['-quiet','-mt','-q','92','-resize',String(width),String(width),resolve(source,path+'_'+key+'.png'),'-o','src/textures/'+file+'.webp'])
    }
  }
  const wrist=joint('l-hand'),tip=joint('l-finger-3-1')
  const down=tip.sub(wrist).normalize()
  const lateral=joint('l-finger-5-1').sub(joint('l-finger-2-1'))
  const right=down.clone().cross(lateral).normalize().negate()
  const back=right.clone().cross(down).negate().normalize()
  const handSize=.102/wrist.distanceTo(joint('l-finger-3-1'))
  const fromWrist=point=>{
    const p=point.clone().sub(wrist).multiplyScalar(handSize)
    return new Vec(p.dot(right),-p.dot(down),p.dot(back))
  }
  const handPosition=i=>fromWrist(v[i])
  const hand=base.groups.body.filter(f=>f.every(([i])=>{
    const q=handPosition(i)
    return q.y<.046&&Math.abs(q.x)<.103&&Math.abs(q.z)<.145
  }))
  // Keep the original knuckle locations and per-vertex joint weights.
  // Index zero is the palm, also carrying any forearm and wrist influence.
  const id=sex+'Hand'
  const ids=geometry(id,base,hand,handPosition)
  const skin=new Map(),joints=[]
  for(let f=1;f<=5;f++)for(let k=1;k<=3;k++){
    joints.push(...fromWrist(joint('l-finger-'+f+'-'+k)).toArray())
    const index=(f-1)*3+k
    for(const [vertex,w] of weights['finger'+f+'-'+k+'.L']){
      if(!skin.has(vertex))skin.set(vertex,[])
      skin.get(vertex).push([index,w])
    }
  }
  const bone=[],influence=[]
  for(const i of ids){
    const links=skin.get(i)??[]
    const palm=Math.max(0,1-links.reduce((sum,[,w])=>sum+w,0))
    const best=[[0,palm],...links].sort((a,b)=>b[1]-a[1]).slice(0,4)
    const total=best.reduce((sum,[,w])=>sum+w,0)
    for(let k=0;k<4;k++){
      bone.push(best[k]?.[0]??0)
      influence.push(Math.round(65535*(best[k]?.[1]??0)/total))
    }
  }
  addComponent(id+'Joints',joints.map(x=>Math.round(x*100000)),Int16Array)
  addComponent(id+'Skin',bone,Uint16Array)
  addComponent(id+'Weight',influence,Uint16Array)
  skinAtlas(sex,head.concat(hand))
}
const atlas=resolve('src/character/students.bin')
writeFileSync(atlas,Buffer.concat(buffers))
writeFileSync('src/character/parts.json',JSON.stringify(Object.fromEntries(records.map(([name,start,length])=>[name,[start,length]])),null,2)+'\n')
execFileSync('cwebp',['-quiet','-q','92','-resize','256','256',resolve(source,'brown_eye.png'),'-o','src/textures/iris_diff.webp'])
rmdirSync(temp)
