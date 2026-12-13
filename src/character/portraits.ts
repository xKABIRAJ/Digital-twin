import * as T from 'three'
import parts from './parts.json'
import url from './students.bin?url'
import { sample } from '../world/textures.ts'
import { type Look, studentLight } from './finish.ts'
import { attachIrradiance } from '../world/irradiance.ts'
import { features } from './features.ts'

const sections:Record<string,number[]>=parts
let buffer:ArrayBuffer
const shapes=new Map<string,T.BufferGeometry>()
const complexions=new Map<number,T.MeshStandardMaterial>()
let iris:T.MeshPhongMaterial
export async function loadPortraits(){
  const response=await fetch(url)
  if(!response.ok)throw Error('Failed to load student geometry')
  buffer=await response.arrayBuffer()
}

export function shape(id:string){
  const cached=shapes.get(id)
  if(cached)return cached
  const result=new T.BufferGeometry()
  const attribute=(label:string,components:number,signed=true)=>{
    const [start,count]=sections[id+label]
    const raw=new (signed?Int16Array:Uint16Array)(buffer,start,count)
    if(['Pos','Blink','Talk','Smile'].includes(label)){
      return new T.BufferAttribute(Float32Array.from(raw,n=>n/(id==='Trousers'?30000:100000)),components)
    }
    return new T.BufferAttribute(raw,components,label!=='Index')
  }
  result.setAttribute('position',attribute('Pos',3))
  result.setAttribute('normal',attribute('Normal',3))
  result.setAttribute('uv',attribute('Uv',2,false))
  if(sections[id+'AO'])result.setAttribute('visibility',attribute('AO',1,false))
  result.setIndex(attribute('Index',1,false))
  if(sections[id+'Skin']){
    const indices=attribute('Skin',4,false)
    indices.normalized=false
    result.setAttribute('skinIndex',indices)
    result.setAttribute('skinWeight',attribute('Weight',4,false))
  }
  if(sections[id+'Blink']){
    const expressions=sections[id+'Talk']?['Blink','Talk','Smile']:['Blink']
    result.morphAttributes.position=expressions.map(key=>attribute(key,3))
    result.morphTargetsRelative=true
  }
  shapes.set(id,result)
  return result
}

// Apply exactly the same deformation to rest vertices, closed lids and
// expressions. Transform normals via two tangent directions, preserving
// continuity across the UV seams of the original mesh.
function fitted(id:string,variant:number){
  const key=id+':'+variant
  const cached=shapes.get(key)
  if(cached)return cached
  const g=shape(id).clone()
  const fit=features(variant)
  const p=new T.Vector3(),n=new T.Vector3(),q=new T.Vector3(),u=new T.Vector3(),v=new T.Vector3()
  const pos=g.getAttribute('position'),normal=g.getAttribute('normal')
  for(let i=0;i<pos.count;i++){
    p.fromBufferAttribute(pos,i)
    q.copy(p)
    fit(q)
    pos.setXYZ(i,q.x,q.y,q.z)
    n.fromBufferAttribute(normal,i)
    if(Math.abs(n.x)<.9)u.set(1,0,0)
    else u.set(0,1,0)
    u.cross(n).normalize().multiplyScalar(.00025)
    v.crossVectors(n,u)
    fit(u.add(p)).sub(q)
    fit(v.add(p)).sub(q)
    n.crossVectors(u,v).normalize()
    normal.setXYZ(i,n.x,n.y,n.z)
    for(const target of g.morphAttributes.position??[]){
      u.fromBufferAttribute(target,i)
      if(u.lengthSq()===0)continue
      fit(u.add(p)).sub(q)
      target.setXYZ(i,u.x,u.y,u.z)
    }
  }
  shapes.set(key,g)
  return g
}

function complexion(look:Look,head=false){
  const key=look.variant+(head?12:0)
  const cached=complexions.get(key)
  if(cached)return cached
  const tint=new T.Color(look.face).multiplyScalar(.896)
  tint.g=Math.pow(tint.g,.38)*1.073
  tint.b=Math.pow(tint.b,.38)*1.41
  const surface=new T.MeshStandardMaterial({
    name:'Skin',map:sample((look.female?'female':'male')+'_diff'),
    roughness:.614,color:tint,vertexColors:head,
    bumpMap:sample((look.female?'female':'male')+'_diff'),bumpScale:.0011,
  })
  surface.onBeforeCompile=shader=>{
    if(head){
      shader.vertexShader='varying vec3 facePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        facePoint=position;
      `)
      shader.fragmentShader='varying vec3 facePoint;\n'+shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
        #include <roughnessmap_fragment>
        vec3 p=facePoint*1000.;
        float front=smoothstep(65.,90.,-p.z);
        vec2 nose=p.xy/vec2(17.,25.);
        vec2 lips=(p.xy+vec2(0.,40.))/vec2(25.,9.);
        float moist=front*(.104*exp(-dot(nose,nose))+.125*exp(-dot(lips,lips)));
        roughnessFactor-=moist;
      `)
    }
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 viewDir=normalize(vViewPosition);
      float rim=1.-max(0.,dot(normal,viewDir));
      float inShadow=1.-smoothstep(.07,.37,dot(outgoingLight,vec3(.21,.72,.07)));
      float skyBounce=smoothstep(-.67,.85,dot(normal,vec3(-.39,.52,.76)));
      vec3 edge=vec3(.265,.118,.078)*rim*rim;
      // Broad, cool reflected light in shadow. Keep the sunlit side
      // unchanged and retain a warm transmission tint at grazing angles.
      vec3 fill=inShadow*skyBounce*vec3(.129,.155,.172);
      outgoingLight+=diffuseColor.rgb*(edge+vec3(.072,.043,.035)+fill);
      #include <opaque_fragment>
    `)
  }
  attachIrradiance(surface,studentLight,'actor')
  complexions.set(key,surface)
  return surface
}

function cornea(){
  const material=new T.MeshPhongMaterial({map:sample('iris_diff'),specular:0x080808,shininess:54})
  material.onBeforeCompile=shader=>{
    // The iris pigments lie behind the transparent cornea. Limit the area
    // of the specular catchlight, especially with the setting sun straight on.
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 glance=reflect(-normalize(vViewPosition),normal);
      float upper=clamp(.77-.43*normal.y,.45,1.);
      outgoingLight=(outgoingLight+diffuseColor.rgb*.117)*upper;
      float glint=length(glance-vec3(-.238,.304,.922));
      float lower=length(glance-vec3(.464,.124,.877));
      float rim=smoothstep(-.07,.01,glance.y)*(1.-smoothstep(.017,.207,glance.y));
      outgoingLight+=vec3(.9,.973,1.)*(1.24*exp(-69.*glint*glint)+.26*exp(-128.*lower*lower)+.041*rim);
      #include <opaque_fragment>
    `)
  }
  return material
}

function attach(parent:T.Bone,geometry:T.BufferGeometry,mat:T.Material){
  const mesh=new T.Mesh(geometry,mat)
  mesh.castShadow=mesh.receiveShadow=true
  parent.add(mesh)
  return mesh
}

function addEyes(bone:T.Bone,sex:string,variant:number){
  iris??=cornea()
  const pair=fitted(sex+'Eyes',variant)
  for(const side of [-1,1]){
    const name=side<0?'EyeL':'EyeR'
    const key=sex+name+variant
    const pivot=features(variant)(new T.Vector3(side*(sex==='male'?.032:.0325),.036,-.078))
    if(!shapes.has(key)){
      const pos=pair.getAttribute('position')
      const indices=Array.from(pair.index!.array).filter(i=>pos.getX(i)*side>0)
      const globe=pair.clone().translate(-pivot.x,-pivot.y,-pivot.z)
      globe.setIndex(indices)
      shapes.set(key,globe)
    }
    const eye=attach(bone,shapes.get(key)!,iris)
    eye.name=name
    eye.position.copy(pivot)
  }
}

function neck(bone:T.Bone,look:Look,sex:string){
  const surface=fitted(sex+'Face',look.variant).clone()
  const pos=surface.getAttribute('position')
  const sky=surface.getAttribute('visibility')
  const weights=[],indices=[],color=[]
  for(let i=0;i<pos.count;i++){
    // Keep the jaw rigid as the student nods. The short strip between the
    // nape and the neckline progressively follows the shirt's collar.
    const y=pos.getY(i),z=pos.getZ(i)
    const neck=y+Math.max(0,-z-.03)*1.61
    const w=T.MathUtils.smoothstep(neck,-.12,-.039)
    const hem=T.MathUtils.smoothstep(-neck,.088,.121)
    pos.setXYZ(i,pos.getX(i)*(1-hem*.18),y-.036*hem,z-.012*hem)
    // A warmer falloff in the creases of the ears and lips. This light is
    // baked on the bare head, so it follows the expression in every pose.
    const x=Math.abs(pos.getX(i)),front=T.MathUtils.smoothstep(-z,.058,.089)
    const cheek=Math.exp(-(((x-.045)/.026)**2+((y-.002)/.021)**2))*front
    const ear=T.MathUtils.smoothstep(x,.069,.083)
    const nose=Math.exp(-((x/.021)**2+((y+.009)/.013)**2))*front
    const warmth=.165*cheek+.163*ear+.116*nose
    const cavity=1-sky.getX(i)
    const lid=front*Math.exp(-(((x-.032)/.025)**2+((y-.032)/.009)**2))
    const k=1-.184*lid-.115*hem
    color.push(k*(1+.18*warmth-.68*cavity),k*(1-warmth-.78*cavity),k*(1-.71*warmth-.77*cavity))
    indices.push(0,1,0,0)
    weights.push(1-w,w,0,0)
  }
  surface.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
  surface.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  surface.setAttribute('color',new T.Float32BufferAttribute(color,3))
  surface.deleteAttribute('visibility')
  const mesh=new T.SkinnedMesh(surface,complexion(look,true))
  mesh.castShadow=mesh.receiveShadow=true
  bone.add(mesh)
  bone.updateWorldMatrix(true,true)
  mesh.bind(new T.Skeleton([bone.parent as T.Bone,bone]))
  return mesh
}

export function portrait(bone:T.Bone,look:Look){
  const sex=look.female?'female':'male'
  const head=neck(bone,look,sex)
  head.name='Expression'
  addEyes(bone,sex,look.variant)
  const hair=look.female?(look.bob?'bob01':'ponytail01'):look.hero?'short01':look.variant===2||look.variant===7?'short02':'short04'
  const brows=look.female?'eyebrow005':'eyebrow001'
  for(const style of [hair,brows,'eyelashes01']){
    const type=style===hair?'hair':style===brows?'brow':'lash'
    const tint=type==='brow'?0xac8b77:type==='lash'?0x572f24:style==='short01'?0xb3a5a0:look.bun?0x915c46:0x583f34
    const mat=new T.MeshPhongMaterial({
      name:style,map:sample(style+'_diff'),color:tint,side:T.DoubleSide,
      alphaTest:type==='hair'?.26:.014,alphaToCoverage:type==='hair',
      transparent:type!=='hair',depthWrite:type==='hair',forceSinglePass:true,
      opacity:type==='lash'?.77:1,
      specular:type==='hair'?0x201b17:0x040202,shininess:21,
    })
    if(type==='brow')mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        diffuseColor.a=.97*pow(max(0.,diffuseColor.a),.56);
      `)
    }
    if(type==='hair')mat.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        float edge=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),3.);
        float band=.5+.5*sin(7.8*normal.y-2.93);
        outgoingLight+=vec3(.014,.011,.01)*band*band+vec3(.049,.044,.036)*edge;
        #include <opaque_fragment>
      `)
    }
    const mesh=attach(bone,type==='hair'?shape(sex+style):fitted(sex+style,look.variant),mat)
    if(type==='lash')mesh.name='Blink'
    if(type==='brow')mesh.position.z=-.0004
    if(type==='hair'){
      mesh.name='Hairstyle'
      if(look.cap)mesh.scale.set(.965,.873,.945)
      else if(style==='short04'){
        // The central strip on this swept-back cut originally spanned the
        // entire atlas. Keep it on the crown instead of the sparse nape.
        mesh.geometry=mesh.geometry.clone()
        const p=mesh.geometry.getAttribute('position'),uv=mesh.geometry.getAttribute('uv')
        for(let i=0;i<p.count;i++){
          if(p.getZ(i)<-.078&&Math.abs(p.getX(i))<.024&&uv.getY(i)<.03){
            uv.setY(i,.68)
            p.setY(i,p.getY(i)+.0017)
          }
        }
      }
    }
  }
  return head
}

export function hand(elbow:T.Bone,look:Look,side:number){
  const id=(look.female?'female':'male')+'Hand'
  const part=new T.SkinnedMesh(shape(id),complexion(look))
  part.castShadow=part.receiveShadow=true
  part.position.set(0,-.263,-.005)
  part.name=side===-1?'FingersL':'FingersR'
  part.scale.x=-side
  part.rotation.set(.086,-.15*side,-side*.133)
  elbow.add(part)
  const [offset,count]=sections[id+'Joints']
  const rest=new Int16Array(buffer,offset,count)
  const palm=new T.Bone()
  part.add(palm)
  const bones=[palm]
  for(let f=0;f<5;f++){
    const anchor=new T.Vector3()
    for(let k=0;k<3;k++){
      const phalanx=new T.Bone()
      const point=new T.Vector3().fromArray(rest,(3*f+k)*3).multiplyScalar(.00001)
      phalanx.position.subVectors(point,anchor)
      anchor.copy(point)
      const parent=k===0?palm:bones[bones.length-1]
      parent.add(phalanx)
      bones.push(phalanx)
    }
  }
  part.updateWorldMatrix(true,true)
  part.bind(new T.Skeleton(bones))
  return part
}

// The source hand is already gently flexed. Open the fingers for a wave,
// then curl each joint in sequence, closing the small finger a little more.
// Thumb opposition takes place across the palm, on a different axis.
const spread=[-.016,.124,.192,.241],closed=[-.173,.165,.312,.473]
const hinge=new T.Vector3()
export function grip(hand:T.SkinnedMesh,amount:number,point=0){
  const b=hand.skeleton.bones
  b[1].rotation.set(-.21*amount,-.18*amount,.089*amount)
  b[2].rotation.set(-.43*amount,-.21*amount,-.075*amount)
  b[3].rotation.set(-.621*amount,-.217*amount,-.1*amount)
  for(let f=0;f<4;f++){
    const i=4+3*f
    const bend=(f===0?1-point:1)*amount
    // Adduct in the palm's plane before applying flexion, otherwise a
    // curled fingertip can swing sideways away from its neighbour.
    const fan=spread[f]+(closed[f]-spread[f])*bend
    b[i].rotation.set(fan,0,-.279-.041*f+(.932+.077*f)*bend,'ZXY')
    hinge.set(0,Math.sin(fan),Math.cos(fan))
    b[i+1].quaternion.setFromAxisAngle(hinge,-.086+(1.076+.038*f)*bend)
    b[i+2].quaternion.setFromAxisAngle(hinge,-.096+.81*bend)
  }
}
