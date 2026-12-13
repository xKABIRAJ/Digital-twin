import * as T from 'three'
import { shape } from './portraits.ts'
import { sample } from '../world/textures.ts'
import { thigh, shin } from './gait.ts'
import { type Look, studentLight } from './finish.ts'
import { attachIrradiance } from '../world/irradiance.ts'

type Leg={hip:T.Bone,knee:T.Bone,ankle:T.Bone}
const smooth=T.MathUtils.smoothstep

function tailored(){
  const geometry=shape('Trousers').clone()
  const pos=geometry.getAttribute('position')
  const indices=[],weights=[]
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i)
    const hip=x<0?1:2
    const free=smooth(-y+.56*Math.abs(x),-.002,.188)
    const calf=smooth(-y-.18*z,thigh-.132,thigh+.115)
    const foot=.42*smooth(-y,thigh+shin-.099,thigh+shin+.009)
    indices.push(0,hip,hip+2,hip+4)
    weights.push(1-free,free*(1-calf),calf-foot,foot)
    // The width of the trouser cuff eases above the sock.
    const taper=1-.05*smooth(-y,.53,.829)
    const mid=Math.sign(x)*.097
    pos.setXYZ(i,mid+(x-mid)*taper,y-.012*smooth(-y,.62,.709),z*taper)
  }
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4))
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4))
  return geometry
}
let jeans:T.BufferGeometry
let shoe:T.MeshStandardMaterial

export function trousers(body:T.Bone,legs:Leg[],look:Look){
  const dye=new T.Color(look.jeans)
  if(look.hero)dye.setRGB(.52,.56,.642)
  else if(look.variant===2||look.variant===6)dye.setRGB(1.75,1.42,1.03)
  else dye.setRGB(.26+dye.r*1.56,.27+dye.g*1.57,.369+dye.b*1.45)
  const mat=new T.MeshStandardMaterial({
    name:'Washed denim',color:dye,map:sample('jeans_diff'),
    roughness:.83,normalMap:sample('jeans_nor'),normalScale:new T.Vector2(.79,.79),
    aoMap:sample('jeans_ao'),aoMapIntensity:.56,side:T.DoubleSide,
  })
  mat.onBeforeCompile=shader=>{
    shader.uniforms.faded={value:look.variant===2||look.variant===6?1:0}
    shader.uniforms.denimWeave={value:sample('denim_fabric_05_diff')}
    shader.fragmentShader='uniform sampler2D denimWeave; uniform float faded;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec3 tint=diffuseColor.rgb;
      vec3 tan=vec3(1.,.87,.73)*dot(tint,vec3(.3,.55,.15));
      diffuseColor.rgb=mix(tint,vec3(.154,.132,.107)+tan*.58,faded);
      float grain=texture2D(denimWeave,vMapUv*vec2(4.,6.)).r;
      diffuseColor.rgb*=mix(1.,clamp(grain*7.35,.67,1.61),.44);
    `)
  }
  attachIrradiance(mat,studentLight,'actor')
  jeans??=tailored()
  const mesh=new T.SkinnedMesh(jeans,mat)
  mesh.castShadow=mesh.receiveShadow=true
  body.add(mesh)
  body.updateWorldMatrix(true,true)
  const skeleton=new T.Skeleton([body,...legs.map(l=>l.hip),...legs.map(l=>l.knee),...legs.map(l=>l.ankle)])
  mesh.bind(skeleton)
}

export function sneakers(ankle:T.Bone,side:number){
  if(!shoe){
    shoe=new T.MeshStandardMaterial({
      name:'Leather, mesh and rubber',map:sample('sneakers_diff'),color:new T.Color(1.37,1.42,1.47),
      roughness:.68,side:T.DoubleSide,
    })
    shoe.onBeforeCompile=shader=>{
      shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
        #include <map_fragment>
        vec3 c=diffuseColor.rgb;
        float trim=smoothstep(.012,.08,c.g-max(c.r,c.b));
        diffuseColor.rgb=mix(c,c.g*vec3(1.52,.72,.16),trim);
      `)
    }
    attachIrradiance(shoe,studentLight,'actor')
  }
  const mesh=new T.Mesh(shape('Sneakers'),shoe)
  mesh.scale.x=-side
  mesh.castShadow=mesh.receiveShadow=true
  ankle.add(mesh)
}
