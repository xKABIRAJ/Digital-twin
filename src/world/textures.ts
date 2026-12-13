import * as T from 'three'

// Local, tileable scans. The normal images are OpenGL (positive Y). ARM stores
// occlusion and roughness in red and green, and is always sampled as linear data.
const files=import.meta.glob<string>('../textures/*.webp',{query:'?url',import:'default',eager:true})
const library=new Map<string,T.Texture>()
export async function loadTextures(){
  const loader=new T.TextureLoader()
  await Promise.all(Object.entries(files).map(async([path,url])=>{
    const name=path.slice(path.lastIndexOf('/')+1,-5)
    const texture=await loader.loadAsync(url)
    texture.name=name
    texture.wrapS=texture.wrapT=T.RepeatWrapping
    texture.anisotropy=4
    if(name.endsWith('diff'))texture.colorSpace=T.SRGBColorSpace
    library.set(name,texture)
  }))
}
export function sample(name:string){
  const t=library.get(name)
  if(!t)throw Error('Missing material map: '+name)
  return t
}

type Style={
  file:string
  label:string
  scale:[number,number]
  // Neutral point of the photographed swatch before multiplication by the
  // architect's palette. Preserve luminance variation, wear and the joints.
  neutral:[number,number,number]
  normal:number
  roughness:number
  ao?:number
  tint?:number
  solid?:boolean
  mottling?:number
}
function scanned(style:Style) {
  const {file,normal,scale,neutral}=style
  const diffuse=sample(file+'_diff'),normals=sample(file+'_nor_gl')
  const arm=library.get(file+'_arm')||null
  for(const tex of [diffuse,normals,arm])tex?.repeat.set(...scale)
  const material=new T.MeshStandardMaterial({
    name:style.label,
    side:T.DoubleSide,vertexColors:!style.solid,
    map:diffuse,normalMap:normals,normalScale:new T.Vector2(normal,normal),
    roughness:style.roughness,roughnessMap:arm,
    aoMap:arm,aoMapIntensity:style.ao??.68,
  })
  const balance=new T.Color().setRGB(...neutral,T.SRGBColorSpace)
  material.onBeforeCompile=shader=>{
    shader.uniforms.balance={value:balance}
    shader.uniforms.textureWeight={value:style.tint??.84}
    shader.uniforms.variation={value:style.mottling??.08}
    shader.fragmentShader='uniform vec3 balance; uniform float variation; uniform float textureWeight;\n'+shader.fragmentShader.replace('#include <map_fragment>', `
      vec3 pigment=texture2D(map,vMapUv).rgb/balance;
      vec2 p=vMapUv;
      float patchwork=sin(p.x*2.+p.y*.61)*cos(p.y*2.61-p.x*.73)
                   +.61*cos(p.y*5.04+p.x*1.53)*sin(p.x*3.14);
      float luminance=dot(pigment,vec3(.37,.50,.13));
      pigment=mix(vec3(luminance),pigment,.38);
      diffuseColor.rgb*=mix(vec3(1.),clamp(pigment,.04,2.1),textureWeight)*(1.+variation*patchwork);
    `)
  }
  return material
}

export function campusMaterials(){
  const paving=scanned({
    file:'concrete_pavement',label:'Honed paving',scale:[1/3.22,1/3.22],
    neutral:[.586,.544,.486],normal:.93,roughness:.84,tint:.97,ao:.68,mottling:.053,
  })
  const granite=scanned({
    file:'granite_tile_04',label:'Granite',scale:[1/3.86,1/3.86],
    neutral:[.536,.48,.424],normal:1.44,roughness:.78,tint:.72,ao:.86,mottling:.04,
  })
  const lawn=scanned({
    file:'leafy_grass',label:'Lawn',scale:[1/2.74,1/2.74],
    neutral:[.956,.706,.637],normal:.81,roughness:1.28,tint:.98,ao:.78,mottling:.137,
  })
  const road=scanned({
    file:'clean_asphalt',label:'Asphalt',scale:[1/3.12,1/3.12],neutral:[.318,.322,.322],
    normal:1.51,roughness:1.28,ao:.86,tint:.94,mottling:.09,
  })
  const stone=scanned({
    file:'brushed_concrete_04',label:'Brushed concrete',scale:[1,1],
    neutral:[.441,.4,.353],normal:.65,roughness:.87,tint:.63,solid:true,mottling:.03,
  })
  const timber=scanned({
    file:'wood_table_001',label:'Oiled teak',scale:[1.3,.21],neutral:[.257,.123,.075],
    normal:2.2,roughness:1.72,tint:.65,solid:true,mottling:.057,
  })
  const bark=scanned({
    file:'japanese_camphor_bark',label:'Camphor bark',scale:[1.15,2.32],
    neutral:[.62,.515,.417],normal:1.22,roughness:.94,tint:1,solid:true,
  })
  const palmBark=scanned({
    file:'palm_bark',label:'Date palm',scale:[1,1],neutral:[.35,.305,.27],
    normal:1.46,roughness:1.19,ao:.77,tint:.87,mottling:.061,
  })
  return {paving,lawn,road,stone,granite,timber,bark,palmBark}
}
