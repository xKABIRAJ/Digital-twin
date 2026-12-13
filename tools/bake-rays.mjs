import * as T from 'three'
import { siteUV, sunProjection } from '../src/world/daylight.ts'

export async function bakeRays(){
  const {renderer,campus}=await (await import(document.querySelector('script[src*="/src/main.ts"]').src)).ready
  const {site}=campus
  renderer.setAnimationLoop(null)
  renderer.shadowMap.enabled=false
  const size=3312,height=2300,n=128
  renderer.setPixelRatio(1)
  renderer.setSize(size,height,false)
  const ray={value:new T.Vector2(0,0)},camera=new T.Camera()
  const shadowMode={value:false},extent={value:new T.Vector4()}
  const samples=new T.WebGLRenderTarget(size,height)
  const sum=new T.WebGLRenderTarget(size,height,{depthBuffer:false,type:T.HalfFloatType})
  const materials=new Map()
  site.root.traverse(obj=>{
    if(!obj.isMesh)return
    const m=obj.material
    if(m.transparent||m===site.m.paving||m===site.m.road||m===site.m.lawn){obj.visible=false;return}
    if(!materials.has(m)){
      const pane=m===site.m.glass,led=m===site.m.lamp
      const value=pane?.68:led?1:0
      const alpha=m.map&&m.alphaTest>0
      const matte=new T.ShaderMaterial({
        side:T.DoubleSide,
        uniforms:{ray,shadowMode,extent,opacityMap:{value:alpha?m.map:null}},
        vertexShader:`
          varying vec2 grid;
          varying float altitude;
          uniform bool shadowMode;
          uniform vec4 extent;
          uniform vec2 ray;
          void main(){
            grid=uv;
            vec4 p=vec4(position,1.);
            #ifdef USE_INSTANCING
              p=instanceMatrix*p;
            #endif
            p=modelMatrix*p;
            altitude=p.y/52.;
            if(shadowMode){
              vec2 projection=(p.xz-ray*p.y-extent.xy)/extent.zw;
              gl_Position=vec4(projection*2.-1.,1.-2.*altitude,1.);
              return;
            }
            vec2 footprint=p.xz-ray*(p.y-.145);
            vec2 area=${siteUV('footprint')};
            gl_Position=vec4(area*2.-1.,(p.y-.196)/52.-1.,1.);
          }
        `,
        fragmentShader:`
          varying vec2 grid;
          uniform sampler2D opacityMap;
          uniform bool shadowMode;
          varying float altitude;
          void main(){
            ${alpha?'if(texture2D(opacityMap,grid).a<.41)discard;':''}
            gl_FragColor=shadowMode?vec4(vec3(altitude),1.):vec4(0.,0.,${value.toFixed(3)},1.);
          }
        `
      })
      materials.set(m,matte)
    }
    obj.material=materials.get(m)
    obj.frustumCulled=false
  })
  const ortho=new T.OrthographicCamera(-1,1,1,-1,0,2)
  const stage=new T.Scene()
  const pass=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    vertexShader:'varying vec2 st;void main(){st=uv;gl_Position=vec4(position,1.);}',
    fragmentShader:'varying vec2 st;uniform vec3 integrand;uniform sampler2D source;void main(){vec3 s=texture2D(source,st).rgb;gl_FragColor=vec4(s*integrand,1.);}',
    uniforms:{source:{value:samples.texture},integrand:{value:new T.Vector3()}},
    depthTest:false,depthWrite:false,transparent:true,blending:T.AdditiveBlending,
  }))
  stage.add(pass)
  renderer.autoClear=false
  renderer.setRenderTarget(sum)
  renderer.setClearColor(0,0)
  renderer.clear()
  const sun=site.m.uniforms.toSun.value
  const bake=async(i)=>{
    const azimuth=i*2.39996322973
    const r=Math.sqrt((i+.5)/(n-i-.5))
    const weight=pass.material.uniforms.integrand.value
    if(i<n){
      ray.value.set(r*Math.cos(azimuth),r*Math.sin(azimuth))
      weight.set(1/n,0,1/n)
    }else{
      ray.value.set(sun.x/sun.y,sun.z/sun.y)
      weight.set(0,1,0)
    }
    renderer.setRenderTarget(samples)
    renderer.setClearColor(new T.Color(1,1,0),1)
    renderer.clear()
    renderer.render(site.root,camera)
    renderer.setRenderTarget(sum)
    renderer.render(stage,ortho)
  }
  for(let i=0;i<=n;i++){
    await bake(i)
    if(i%16===0){
      console.log('Light samples',i,'/',n)
      await new Promise(resolve=>setTimeout(resolve,5))
    }
  }
  renderer.setRenderTarget(null)
  pass.material.blending=T.NoBlending
  pass.material.uniforms.source.value=sum.texture
  pass.material.fragmentShader=`
    varying vec2 st;
    uniform sampler2D source;
    void main(){
      vec3 first=texture2D(source,st).rgb;
      vec3 total=vec3(0.);
      float scale=0.;
      for(int y=-4;y<=4;y++) for(int x=-4;x<=4;x++){
        vec2 d=vec2(x,y);
        float w=exp(-.25*dot(d,d));
        vec3 s=texture2D(source,st+d/vec2(textureSize(source,0))).rgb;
        total+=s*w;scale+=w;
      }
      vec3 soft=total/scale;
      gl_FragColor=vec4(mix(first.r,soft.r,.72),mix(first.g,soft.g,.78),soft.b*2.9,1.);
    }
  `
  pass.material.needsUpdate=true
  renderer.render(stage,ortho)
  const encode=q=>renderer.domElement.toDataURL('image/webp',q).split(',')[1]
  const ground=encode(.97)
  // A greyscale depth atlas for two low-angle lights avoids the chroma
  // filtering artifacts of packing high-contrast silhouettes into RGB.
  shadowMode.value=true
  renderer.setSize(size,3072,false)
  renderer.setClearColor(0,1)
  renderer.clear()
  for(const [i,mode] of ['sunset','night'].entries()){
    const frame=sunProjection(mode)
    ray.value.fromArray(frame.slope)
    extent.value.fromArray(frame.extent)
    renderer.setViewport(0,i*1536,size,1536)
    renderer.render(site.root,camera)
  }
  return [ground,encode(.99)]
}
