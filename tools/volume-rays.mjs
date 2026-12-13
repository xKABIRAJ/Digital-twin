// Bake 32 horizontal slices with the same campus projection as the ground.
// Use the actual exterior and overhangs, including alpha-tested foliage.
// R = cosine-weighted sky visibility, G = sun, B = window/fixture density.
import * as T from 'three'
import { lightBounds, siteUV, slices } from '../src/world/daylight.ts'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

export async function bakeVolume(){
  const {renderer,campus}=await (await import(document.querySelector('script[src*="/src/main.ts"]').src)).ready
  renderer.setAnimationLoop(null)
  renderer.shadowMap.enabled=false
  const {site}=campus,m=site.m
  const {columns,rows,width,depth}=slices
  const layout=`vec2(${columns}.,${rows}.)`
  const x=columns*width,y=rows*depth,n=80
  renderer.setPixelRatio(1)
  renderer.setSize(x,y,false)
  const camera=new T.Camera()
  const half={type:T.HalfFloatType,depthBuffer:false}
  const shadow=new T.WebGLRenderTarget(3072,2304)
  const integrated=new T.WebGLRenderTarget(x,y,half)
  const emit=new T.WebGLRenderTarget(x,y,{depthBuffer:false})
  const slope={value:new T.Vector2()},slice={value:0}
  const models=[],byMaterial=new Map()
  const vertex=`
    vec4 positionInWorld(){
      vec4 p=vec4(position,1.);
      #ifdef USE_INSTANCING
        p=instanceMatrix*p;
      #endif
      return modelMatrix*p;
    }
  `
  function representation(material){
    if(byMaterial.has(material))return byMaterial.get(material)
    const alpha=material.map&&material.alphaTest>0
    const luminous=material===m.lamp||material===m.glass
    const properties={
      occluder:new T.ShaderMaterial({
        side:T.DoubleSide,
        uniforms:{slope,mask:{value:alpha?material.map:null}},
        vertexShader:vertex+`
          uniform vec2 slope;
          varying vec2 coord;
          varying float elevation;
          void main(){
            vec3 p=positionInWorld().xyz;
            coord=uv;
            elevation=(p.y+1.)/60.;
            // Add a 60m margin on all four sides to receive low sun.
            vec2 st=${siteUV('p.xz-slope*p.y',60)};
            gl_Position=vec4(st*2.-1.,1.-2.*elevation,1.);
          }`,
        fragmentShader:`
          varying float elevation;
          varying vec2 coord;
          uniform sampler2D mask;
          void main(){
            ${alpha?'if(texture2D(mask,coord).a<.42)discard;':''}
            gl_FragColor=vec4(elevation,0.,0.,1.);
          }`,
      }),
      emitter:luminous?new T.ShaderMaterial({
        side:T.DoubleSide,transparent:true,depthTest:false,depthWrite:false,forceSinglePass:true,
        blending:T.CustomBlending,blendEquation:T.MaxEquation,blendSrc:T.OneFactor,blendDst:T.OneFactor,
        uniforms:{slice},
        vertexShader:vertex+`
          uniform float slice;
          void main(){
            vec3 p=positionInWorld().xyz;
            float dz=p.y-slice;
            vec2 st=${siteUV('p.xz+vec2(.52,.63)*dz')};
            gl_Position=vec4(st*2.-1.,dz*.86,1.);
          }`,
        fragmentShader:`void main(){gl_FragColor=vec4(${material===m.lamp?'1.':'.63'},0.,0.,1.);}`,
      }):null,
    }
    byMaterial.set(material,properties)
    return properties
  }
  site.root.traverse(obj=>{
    if(!obj.isMesh)return
    const mat=obj.material
    if(mat.transparent||mat===m.paving||mat===m.road||mat===m.lawn){
      obj.visible=false
      return
    }
    const light=representation(mat)
    obj.material=light.occluder
    obj.frustumCulled=false
    models.push([obj,light])
  })
  const glsl=`
    varying vec2 vUv;
    vec2 uvwToAtlas(vec2 st,float level){
      float row=floor(level/${columns}.);
      return (clamp(st,vec2(.001),vec2(.999))+vec2(level-row*${columns}.,row))/${layout};
    }
    float altitude(){
      vec2 cell=floor(vUv*${layout});
      return cell.x+cell.y*${columns}.;
    }
  `
  const passOptions={
    depthWrite:false,depthTest:false,
    vertexShader:'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position,1.);}',
  }
  const sum=new T.ShaderMaterial({...passOptions,
    uniforms:{slope,mask:{value:shadow.texture},weight:{value:new T.Vector3()}},
    transparent:true,blending:T.AdditiveBlending,
    fragmentShader:glsl+`
      uniform vec2 slope;
      uniform vec3 weight;
      uniform sampler2D mask;
      void main(){
        float y=altitude()+.5;
        vec2 at=fract(vUv*${layout})*vec2(${lightBounds.width}.,${lightBounds.depth}.)+60.;
        vec2 uv=(at-slope*y)/vec2(${lightBounds.width+120}.,${lightBounds.depth+120}.);
        float e=texture2D(mask,uv).r*60.-1.;
        float clear=smoothstep(-.18,.15,y-e+.08);
        if(any(lessThan(uv,vec2(0.)))||any(greaterThan(uv,vec2(1.)))) clear=1.;
        gl_FragColor=vec4(weight*clear,1.);
      }`,
  })
  const quad=new FullScreenQuad(sum)
  renderer.autoClear=false
  renderer.setClearColor(0x000000,0)
  renderer.setRenderTarget(integrated)
  renderer.clear()
  for(let i=0;i<=n;i++){
    if(i===n){
      const sun=m.uniforms.toSun.value
      slope.value.set(sun.x/sun.y,sun.z/sun.y)
      sum.uniforms.weight.value.set(0,1,0)
    }else{
      const a=i*2.39996322973
      const r=Math.sqrt((i+.5)/(n-i-.5))
      slope.value.set(Math.cos(a)*r,Math.sin(a)*r)
      sum.uniforms.weight.value.set(1/n,0,0)
    }
    renderer.setRenderTarget(shadow)
    renderer.clear()
    renderer.render(site.root,camera)
    renderer.setRenderTarget(integrated)
    quad.render(renderer)
    if(i%16===0){
      console.log('Sky rays',i,'/',n)
      await new Promise(resolve=>setTimeout(resolve,8))
    }
  }
  for(const [obj,light] of models){
    obj.visible=!!light.emitter
    if(light.emitter)obj.material=light.emitter
  }
  renderer.setRenderTarget(emit)
  renderer.clear()
  for(let i=0;i<32;i++){
    emit.viewport.set((i%columns)*width,Math.floor(i/columns)*depth,width,depth)
    slice.value=i+.5
    renderer.setRenderTarget(emit)
    renderer.render(site.root,camera)
  }
  const temp=new T.WebGLRenderTarget(x,y,half)
  const filter=new T.ShaderMaterial({...passOptions,
    uniforms:{raw:{value:integrated.texture},glow:{value:emit.texture},axis:{value:0}},
    fragmentShader:glsl+`
      uniform int axis;
      uniform sampler2D raw,glow;
      void main(){
        vec2 local=fract(vUv*${layout});
        float y=altitude();
        vec3 total=vec3(0.);
        for(int i=-4;i<=4;i++){
          float t=float(i);
          vec2 uv=uvwToAtlas(local+vec2(axis==0?t:0.,axis==1?t:0.)/vec2(${width}.,${depth}.),clamp(y+(axis==2?t:0.),0.,31.));
          vec3 v=texture2D(raw,uv).rgb;
          if(axis==0)v.b=texture2D(glow,uv).r;
          total.rg+=v.rg*(.7221*exp(-1.65*t*t));
          total.b+=v.b*(.215*exp(-.14*t*t));
        }
        total.rg=min(total.rg,vec2(1.));
        if(axis==2)total.b=min(1.,total.b*2.27);
        gl_FragColor=vec4(total,1.);
      }`
  })
  quad.material=filter
  for(let i=0;i<3;i++){
    filter.uniforms.axis.value=i
    filter.uniforms.raw.value=(i===1?temp:integrated).texture
    renderer.setRenderTarget([temp,integrated,null][i])
    quad.render(renderer)
  }
  return renderer.domElement.toDataURL('image/webp',.96).split(',')[1]
}
