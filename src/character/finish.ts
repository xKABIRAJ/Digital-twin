import * as T from 'three'
import { attachIrradiance } from '../world/irradiance.ts'
import { sample } from '../world/textures.ts'

// Fabric and hair follow the mesh through each joint. Every vertex carries its
// own material identifier so a sleeve and a hand still use one draw call.
export const hard=0, complexion=1, locks=2, cotton=3, jean=4, nylon=5, chrome=6, eye=7
export const skin=0xffc798, rose=0xf18c74, hair=0x28222d, navy=0x273750, pants=0x344866
export const fleece=0xfff9ec, stitch=0xdcd9ca, pack=0xffa525, seam=0xb55a19
export const rubber=0xe4d9c8, white=0xfffcf0

// Shirt, trousers, bag, accent, hair, complexion. Uniforms on the track have
// short sleeves, shorts and their own trim, while the campus outfits vary.
const clothes=[
  [0xd9d6cc,0x344a67,0xcb7829,0x203652,0x302731,0xffc69b],
  [0xf9efe2,0x40476b,0xc15747,0xca4e40,0x412d28,0xffc69b],
  [0x7fb6d9,0x30344a,0xffcb6e,0x193459,0x342430,0xf9bd96],
  [0x253d63,0xc6ac88,0x718f8e,0xefdfc1,0x221d26,0xd99a77],
  [0xe99b43,0x273549,0x455c71,0x305974,0x221d27,0xffcfa1],
  [0x4e9d92,0x39446b,0xffedcf,0xffd98c,0x583933,0xffc6a1],
  [0xf9f9f7,0x50728e,0x3d5271,0x36529d,0x2d242c,0xf2b68e],
  [0xe68888,0xf5d8ba,0x64526a,0x803542,0x3e252b,0xfac99e],
  [0x52619a,0x262941,0xe9e1cf,0xe9ecef,0x201d26,0xc48963],
]
export function wardrobe(variant=-1,sport=false){
  const hero=variant<0
  const [top,jeans,bag,accent,head,face]=clothes[hero?0:variant%8+1]
  const dye=new Map<number,[number,number]>([
    [skin,[face,complexion]], [rose,[rose,complexion]], [hair,[head,locks]],
    [fleece,[top,cotton]],[pants,[jeans,jean]],[navy,[accent,nylon]],[pack,[bag,nylon]],
    [stitch,[new T.Color(top).multiplyScalar(.706).getHex(),cotton]],
    [seam,[new T.Color(bag).multiplyScalar(.405).getHex(),nylon]],
  ])
  return {
    hero,sport,dye,head,top,face,jeans,bag,variant,
    female:[1,4,6].includes(variant),
    pony:variant===1||sport&&variant===4,
    bob:variant===6,
    bun:!sport&&variant===4,
    jacket:!sport&&[0,2].includes(variant),
    idCard:!sport&&[1,7].includes(variant),
    cap:sport||variant===3,
    glasses:!sport&&[0,2,6].includes(variant),
    tee:sport||[1,3,5,6].includes(variant),
  }
}
export type Look=ReturnType<typeof wardrobe>

const vary=/* glsl */`
  varying vec2 pattern;
  varying vec3 localSpot;
  varying float finish;
`
// All clothing variants and shared face, hand and shoe materials are lit
// by the same campus clock, even when a new student comes into view.
export const studentLight={night:{value:0},dusk:{value:0}}
export function studentMaterial(){
  const mat=new T.MeshPhongMaterial({vertexColors:true,shininess:14,specular:0x121317})
  const {night:nightTint,dusk:duskTint}=studentLight
  mat.name='Brushed cotton, denim and ripstop'
  mat.onBeforeCompile=shader=>{
    shader.uniforms.nightTint=nightTint
    for(const [key,id] of [['soft','knitted_fleece'],['denim','denim_fabric_05'],['woven','cotton_jersey']]){
      shader.uniforms[key+'Tone']={value:sample(id+'_diff')}
      shader.uniforms[key+'Normal']={value:sample(id+'_nor_gl')}
    }
    shader.vertexShader='attribute float finishId;\n'+vary+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      pattern=uv; localSpot=position; finish=finishId;
    `)
    shader.fragmentShader=vary+`
      uniform float nightTint;
      uniform sampler2D softTone,softNormal,denimTone,denimNormal,wovenTone,wovenNormal;
    `+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      vec3 weave=vec3(.5,.5,1.);
      float lustre=0.;
      float gloss=12.;
      float fibre=0.;
      if(finish>.5&&finish<1.5){
        float blush=length(vec2((abs(localSpot.x)-.112)*17.,(localSpot.y+.086)*28.));
        diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.07,.59,.58),.60*exp(-blush*blush));
        lustre=.011;gloss=14.;
      }else if(finish>1.5&&finish<2.5){
        float strand=pattern.x*36.+sin(pattern.y*3.9+pattern.x*12.)*.26;
        float lines=sin(strand*6.283)*.11+sin(strand*13.49)*.058;
        fibre=lines*(1.-smoothstep(.18,1.,fwidth(strand)));
        float shade=.87+.18*cos(pattern.x*21.+pattern.y*2.);
        diffuseColor.rgb*=shade+fibre;
        lustre=.026;gloss=26.;
      }else if(finish>2.5&&finish<5.5){
        float value;
        if(finish<3.5){
          value=texture2D(softTone,pattern).r/.091;
          weave=texture2D(softNormal,pattern).rgb;
          lustre=.004;gloss=8.;
        }else if(finish<4.5){
          value=texture2D(denimTone,pattern).r/.136;
          weave=texture2D(denimNormal,pattern).rgb;
          value+=.095*cos(pattern.x*5.+pattern.y*.93);
          lustre=.009;gloss=11.;
        }else{
          value=texture2D(wovenTone,pattern).r/.539;
          weave=texture2D(wovenNormal,pattern).rgb;
          value+=.014*cos(pattern.y*280.)+.02*cos(pattern.x*240.);
          lustre=.021;gloss=18.;
        }
        diffuseColor.rgb*=mix(1.,clamp(value,.59,1.57),finish<3.5?.72:.84);
      }else if(finish>5.5){
        lustre=finish>6.5?.12:.44;
        gloss=finish>6.5?48.:72.;
      }
    `).replace('#include <normal_fragment_maps>',`
      #include <normal_fragment_maps>
      if(finish>2.5&&finish<5.5){
        vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);
        vec2 st0=dFdx(pattern),st1=dFdy(pattern);
        vec3 t=cross(q1,normal)*st0.x+cross(normal,q0)*st1.x;
        vec3 b=cross(q1,normal)*st0.y+cross(normal,q0)*st1.y;
        float ratio=inversesqrt(max(1.e-16,max(dot(t,t),dot(b,b))));
        normal=normalize(normal+((weave.r-.5)*t+(weave.g-.5)*b)*ratio*(finish<3.5?1.8:2.8));
      }
    `).replace('#include <lights_phong_fragment>',`
      #include <lights_phong_fragment>
      material.specularShininess=gloss;
      material.specularColor=vec3(lustre+.004);
    `).replace('#include <opaque_fragment>',`
      float rim=pow(1.-clamp(dot(normal,normalize(vViewPosition)),0.,1.),2.8);
      float backlight=smoothstep(-.2,.85,normal.y+.34*normal.x);
      if(finish>1.5&&finish<2.5){
        float halo=.5+.5*cos(6.6*normal.y-3.9+localSpot.y*12.);
        outgoingLight+=vec3(.027,.019,.023)*halo*halo*backlight*(.88+fibre);
        outgoingLight+=vec3(.13,.115,.115)*rim*backlight;
      }
      if(finish>.5&&finish<1.5){
        outgoingLight+=diffuseColor.rgb*vec3(.13,.051,.038)*(1.-backlight*.75);
      }
      if(finish>2.5&&finish<5.5)outgoingLight+=rim*vec3(.041,.049,.064)*(.57+.6*backlight);
      outgoingLight+=diffuseColor.rgb*nightTint*(.15+.18*rim)+vec3(.066,.071,.10)*rim*nightTint;
      #include <opaque_fragment>
    `)
  }
  attachIrradiance(mat,{night:nightTint,dusk:duskTint},'actor')
  return {mat,nightTint,duskTint}
}
