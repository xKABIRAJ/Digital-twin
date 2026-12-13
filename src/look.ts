import * as T from 'three'
import type { TimeUniforms } from './world/materials.ts'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'

const vs=/* glsl */`
  varying vec2 vUv;
  void main(){vUv=uv;gl_Position=vec4(position,1.);}
`
const blur=/* glsl */`
  varying vec2 vUv;
  uniform sampler2D source;
  uniform vec2 texel;
  uniform float threshold;
  vec3 bright(vec2 p){
    vec3 c=texture2D(source,p).rgb;
    if(any(isnan(c))||any(isinf(c)))return vec3(0.);
    c=clamp(c,0.,2.6);
    float l=max(max(c.r,c.g),c.b);
    return c*smoothstep(threshold,threshold+.3,l);
  }
  void main(){
    vec2 a=texel*vec2(1.,1.),b=texel*vec2(-1.,1.);
    vec3 c=bright(vUv)*.2+.2*(bright(vUv+a)+bright(vUv-a)+bright(vUv+b)+bright(vUv-b));
    gl_FragColor=vec4(c,1.);
  }
`

// Integrate the lit part of each ray in the directional shadow map. The
// scattering buffer is only a quarter of the surface size in each dimension.
const shafts=/* glsl */`
  varying vec2 vUv;
  uniform sampler2D sceneDepth;
  uniform highp sampler2DShadow visibility;
  uniform mat4 viewToLight;
  uniform vec2 scale;
  uniform vec2 range;
  uniform vec3 lightInView;
  uniform float dusk;
  uniform float night;
  float randomValue(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
  void main(){
    vec3 viewRay=vec3((vUv*2.-1.)*scale,-1.);
    float z=texture2D(sceneDepth,vUv).r;
    float d=range.x*range.y/(range.y-z*(range.y-range.x));
    float reach=min(d*length(viewRay),53.);
    vec3 dir=normalize(viewRay);
    vec3 origin=viewToLight[3].xyz;
    vec3 rate=mat3(viewToLight)*dir;
    float jitter=randomValue(gl_FragCoord.xy);
    float lit=0.;
    for(int i=0;i<24;i++){
      float f=(float(i)+jitter)/24.;
      vec3 q=origin+rate*(f*reach);
      q.z-=.000095;
      float weight=1.-smoothstep(.43,.5,max(abs(q.x-.5),abs(q.y-.5)));
      lit+=texture(visibility,q)*weight*exp(-f*reach*.022);
    }
    float align=max(0.,dot(dir,lightInView));
    float scatter=.0018+.012*pow(align,4.)+.108*pow(align,46.);
    float depth=reach*.000913;
    vec3 hue=mix(vec3(1.,.809,.482),vec3(1.,.461,.197),dusk);
    hue=mix(hue,vec3(.16,.24,.49),night);
    vec3 air=hue*lit*(scatter+depth*.16)*reach/480.;
    gl_FragColor=vec4(air*(.98+1.09*dusk),reach*.018);
  }`

const lens=/* glsl */`
  varying vec2 vUv;
  uniform sampler2D colorTex;
  uniform sampler2D depthTex;
  uniform vec2 range;
  uniform vec2 scale;
  uniform vec2 focusPoint;
  uniform float lensDistance;
  vec3 pointAt(vec2 uv){
    float z=texture2D(depthTex,uv).x;
    float dist=range.x*range.y/(range.y-z*(range.y-range.x));
    return vec3((uv*2.-1.)*scale,-1.)*dist;
  }
  // Signed circle of confusion. Objects on opposite sides of the focal
  // plane must not mix during reconstruction, even with the same blur size.
  float focusDistance(){
    return focusPoint.x>=0.?max(.16,-pointAt(focusPoint).z):lensDistance;
  }
  float defocus(float depth,float focus){
    float v=1./focus-1./depth;
    return sign(v)*clamp(abs(v)*.042-.00148,0.,.017);
  }
`

// The wide aperture is only enabled by the photographer. Gather in a separate
// half-resolution buffer so the blur has more samples at a lower total cost.
const aperture=lens+/* glsl */`
  float noise(vec2 p){
    vec3 h=fract(p.xyx*vec3(.1031,.103,.0973));
    h+=dot(h,h.yzx+33.33);
    return fract((h.x+h.y)*h.z);
  }
  void main(){
    float focus=focusDistance();
    float here=max(.16,-pointAt(vUv).z);
    float coc=defocus(here,focus);
    float radius=abs(coc);
    vec3 center=clamp(texture2D(colorTex,vUv).rgb,0.,5.);
    if(radius<.00053){
      gl_FragColor=vec4(center,coc);
      return;
    }
    vec2 axis=vec2(scale.y/scale.x,1.);
    float start=6.283*noise(gl_FragCoord.xy);
    float offset=noise(gl_FragCoord.yx+vec2(1.,17.));
    vec2 r=vec2(cos(start),sin(start));
    vec3 sum=center;
    float total=1.;
    for(int i=0;i<89;i++){
      float t=sqrt((float(i)+offset)/89.);
      vec2 uv=clamp(vUv+axis*r*t*radius,.0001,.9999);
      float depth=max(.16,-pointAt(uv).z);
      float tapRadius=abs(defocus(depth,focus));
      float gate=depth<here-.12?smoothstep(.34*radius*t,.94*radius*t,tapRadius):1.;
      vec3 tap=clamp(texture2D(colorTex,uv).rgb,0.,5.);
      float weight=gate*(1.+1.36*smoothstep(.6,1.71,max(tap.r,max(tap.g,tap.b))));
      sum+=tap*weight;
      total+=weight;
      r=mat2(-.73737,.67549,-.67549,-.73737)*r;
    }
    gl_FragColor=vec4(sum/total,coc);
  }
`

// Gather contact shading at half resolution. Derivatives across silhouettes
// would treat the bright sky as part of a student or a railing, so pick the
// smaller of the two depth steps on each axis to estimate the tangent plane.
const ambient=lens+/* glsl */`
  float phase(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
  vec3 tangentAt(vec2 uv,vec2 stepUV,vec3 p){
    vec3 a=pointAt(uv+stepUV)-p,b=p-pointAt(uv-stepUV);
    return abs(a.z)<abs(b.z)?a:b;
  }
  void main(){
    vec2 pixel=1./vec2(textureSize(depthTex,0));
    vec2 uv=(floor(vUv/pixel)+.5)*pixel;
    vec3 pos=pointAt(uv);
    if(pos.z< -104.){
      gl_FragColor=vec4(0.,1.,.5,.5);
      return;
    }
    vec3 n=cross(tangentAt(uv,vec2(pixel.x,0.),pos),tangentAt(uv,vec2(0.,pixel.y),pos));
    n*=inversesqrt(max(dot(n,n),1.e-26));
    float a=6.283185*phase(gl_FragCoord.xy);
    vec2 axis=vec2(cos(a),sin(a));
    float radius=min(2.4,.163-.073*pos.z);
    vec2 footprint=.5*radius/(-pos.z*scale);
    float total=0.;
    for(int i=0;i<24;i++){
      float k=(float(i)+.59)/24.;
      vec2 p=(floor((uv+axis*footprint*k*(.79*k+.21))/pixel)+.5)*pixel;
      vec3 delta=pointAt(p)-pos;
      float distanceToTap=length(delta);
      float edge=1.-smoothstep(.05*radius,1.67*radius,distanceToTap);
      total+=max(0.,dot(n,delta)/(distanceToTap+.0001)-.087)*edge;
      axis=mat2(-.73737,.67549,-.67549,-.73737)*axis;
    }
    float occ=min(.6,total*.096)*(1.-smoothstep(76.,104.,-pos.z));
    gl_FragColor=vec4(occ,sqrt(-pos.z/110.),n.xy*.5+.5);
  }
`

const composite=lens+/* glsl */`
  uniform sampler2D glowTex;
  uniform sampler2D wideGlow;
  uniform sampler2D airLight;
  uniform sampler2D bokehTex;
  uniform sampler2D ambientTex;
  uniform float night;
  uniform float amount;
  uniform float dusk;
  uniform float airAmount;
  float rand(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
  float contact(){
    vec3 pos=pointAt(vUv);
    vec3 n=cross(dFdx(pos),dFdy(pos));
    if(pos.z< -104.||amount<=0.)return 0.;
    n*=inversesqrt(max(dot(n,n),1.e-26));
    ivec2 size=textureSize(ambientTex,0);
    vec2 at=vUv*vec2(size);
    ivec2 cell=ivec2(floor(at));
    vec2 offset=fract(at)-.5;
    float distanceScale=1./(.04-.028*pos.z);
    float sum=0.,total=.01;
    // Cross-bilateral reconstruction. Only darken the radiance of the
    // receiving surface, never blur the colour or a neighbouring silhouette.
    for(int i=0;i<9;i++){
      ivec2 stepXY=ivec2(i%3,i/3)-1;
      vec4 tap=texelFetch(ambientTex,clamp(cell+stepXY,ivec2(0),size-1),0);
      vec2 ds=offset-vec2(stepXY);
      vec2 dn=n.xy-(tap.ba*2.-1.);
      float dz=(tap.g*tap.g*110.+pos.z)*distanceScale;
      float weight=exp2(-.95*dot(ds,ds)-2.3*dot(dn,dn)-dz*dz);
      total+=weight;
      sum+=tap.r*weight;
    }
    return sum/total*amount;
  }
  vec3 resolveLens(vec3 center,float coc){
    if(abs(coc)<.00069)return center;
    ivec2 extent=textureSize(bokehTex,0);
    vec2 grid=vUv*vec2(extent);
    ivec2 base=ivec2(floor(grid));
    vec2 fraction=fract(grid)-.5;
    float falloff=mix(2.12,.54,smoothstep(.001,.009,abs(coc)));
    vec3 sum=vec3(0.);
    float total=0.;
    for(int i=0;i<9;i++){
      ivec2 j=ivec2(i%3,i/3)-1;
      vec4 tap=texelFetch(bokehTex,clamp(base+j,ivec2(0),extent-1),0);
      vec2 delta=fraction-vec2(j);
      float samePlane=1.-smoothstep(.00067,.00148+.45*abs(coc),abs(tap.a-coc));
      float weight=exp(-dot(delta,delta)*falloff)*samePlane;
      sum+=weight*tap.rgb;
      total+=weight;
    }
    vec3 color=total>.001?sum/total:center;
    return mix(center,color,smoothstep(.00069,.00219,abs(coc)));
  }
  vec3 curve(vec3 v){
    // Smooth shoulder for HDR sky and specular highlights. The second term
    // keeps near-black values legible under the bridges and at night.
    vec3 base=v*(2.51*v+.03)/(v*(2.43*v+.59)+.14);
    return mix(base,1.-exp(-v*1.19),.164);
  }
  vec3 tone(vec3 c){
    float grey=dot(c,vec3(.2126,.7152,.0722));
    float mid=smoothstep(.13,.79,grey);
    vec3 shade=mix(vec3(.89,.98,1.038),vec3(1.066,1.017,.982),mid);
    shade=mix(shade,vec3(1.,1.,1.031),night*.76);
    c*=shade;
    c=mix(vec3(grey),c,.974-.061*dusk);
    vec3 v=max(c,vec3(0.))*(.923+night*.192-dusk*.055);
    vec3 mapped=curve(v);
    // Roll off towards white without flattening every bright cloud to gray.
    float peak=max(max(v.r,v.g),v.b);
    vec3 preserving=v*curve(vec3(peak)).r/max(peak,.0001);
    return mix(mapped,preserving,.092+.112*dusk)+vec3(.00192,.00266,.00359);
  }
  void main(){
    vec3 c=texture2D(colorTex,vUv).rgb;
    if(any(isnan(c))||any(isinf(c)))c=vec3(.012,.023,.038);
    float coc=0.;
    if(lensDistance>0.){
      coc=defocus(max(.16,-pointAt(vUv).z),focusDistance());
      c=resolveLens(c,coc);
    }
    c=clamp(c,0.,8.);
    vec3 bloom=texture2D(glowTex,vUv).rgb+texture2D(wideGlow,vUv).rgb*.85;
    float occlusion=contact();
    occlusion*=1.-smoothstep(.0005,.003,abs(coc));
    c*=1.-occlusion;
    if(airAmount>0.){
      vec2 stepUV=1./vec2(textureSize(airLight,0));
      float hit=min(53.,length(pointAt(vUv)))*.018;
      vec3 total=vec3(0.);
      float weights=.001;
      for(int k=0;k<5;k++){
        vec2 offset=k==0?vec2(0.):vec2(k<3?-1.:1.,k%2==0?-1.:1.)*.69;
        vec4 fog=texture2D(airLight,vUv+offset*stepUV);
        float factor=1./(.04+abs(hit-fog.a));
        total+=fog.rgb*factor;
        weights+=factor;
      }
      c+=airAmount*total/weights*smoothstep(.01,.124,hit);
    }
    c+=bloom*(.051+.19*night+.039*dusk);
    vec2 uv=vUv*2.-1.;
    c*=1.041-.125*dot(uv,uv);
    gl_FragColor=vec4(tone(c),1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb+=(rand(gl_FragCoord.xy+.7)-.5)/221.;
  }
`

export class View {
  private target:T.WebGLRenderTarget
  private bloom:T.WebGLRenderTarget[]
  private down:T.ShaderMaterial
  private scatter:T.ShaderMaterial
  private air:T.WebGLRenderTarget
  private ambient:T.WebGLRenderTarget
  private contacts:T.ShaderMaterial
  private compose:T.ShaderMaterial
  private aperture:T.ShaderMaterial
  private bokeh:T.WebGLRenderTarget
  private quad=new FullScreenQuad()
  readonly supported:boolean
  readonly focusPoint=new T.Vector2(-1,-1)
  private focused=false
  depthOfField(on:boolean){
    this.focused=on
    this.focusPoint.set(-1,-1)
  }
  private width=0
  private height=0
  constructor(private renderer:T.WebGLRenderer,private camera:T.PerspectiveCamera,clock:TimeUniforms,private light:T.DirectionalLight,small:boolean){
    const {night,dusk}=clock
    this.supported=renderer.extensions.has('EXT_color_buffer_float')
    // A WebGL 2 mobile GPU can lack renderable floating-point attachments.
    // Keep depth, AA and the display transform in a normal RGBA8 target.
    const type=this.supported?T.HalfFloatType:T.UnsignedByteType
    this.air=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
    const depth=new T.DepthTexture(1,1,T.UnsignedIntType)
    this.target=new T.WebGLRenderTarget(1,1,{
      samples:Math.min(renderer.capabilities.maxSamples,small?2:4),
      type,depthTexture:depth,depthBuffer:true,
    })
    this.bloom=[0,1,2].map(()=>new T.WebGLRenderTarget(1,1,{type,depthBuffer:false}))
    this.down=new T.ShaderMaterial({
      vertexShader:vs,fragmentShader:blur,depthTest:false,depthWrite:false,
      uniforms:{source:{value:null},texel:{value:new T.Vector2()},threshold:{value:0}},
    })
    const range={value:new T.Vector2(camera.near,camera.far)},scale={value:new T.Vector2()}
    this.scatter=new T.ShaderMaterial({
      vertexShader:vs,fragmentShader:shafts,depthTest:false,depthWrite:false,
      uniforms:{
        sceneDepth:{value:depth},visibility:{value:null},
        viewToLight:{value:new T.Matrix4()},lightInView:{value:new T.Vector3()},night,dusk,scale,range,
      }
    })
    const optics={
      focusPoint:{value:this.focusPoint},lensDistance:{value:0},
      colorTex:{value:this.target.texture},depthTex:{value:depth},range,scale,
    }
    this.ambient=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
    this.contacts=new T.ShaderMaterial({
      vertexShader:vs,fragmentShader:ambient,depthTest:false,depthWrite:false,
      uniforms:{depthTex:optics.depthTex,range,scale},
    })
    this.bokeh=new T.WebGLRenderTarget(1,1,{type,depthBuffer:false})
    this.aperture=new T.ShaderMaterial({
      vertexShader:vs,fragmentShader:aperture,depthTest:false,depthWrite:false,uniforms:optics,
    })
    this.compose=new T.ShaderMaterial({
      vertexShader:vs,fragmentShader:composite,depthTest:false,depthWrite:false,
      uniforms:{
        ...optics,ambientTex:{value:this.ambient.texture},bokehTex:{value:null},glowTex:{value:this.bloom[1].texture},
        wideGlow:{value:this.bloom[2].texture},night,dusk,amount:{value:small?.81:1},
        airLight:{value:this.air.texture},airAmount:{value:small||!this.supported?0:1},
      }
    })
  }
  async prepare(scene:T.Scene){
    // A sprint around the sundial exposes the whole east campus in a turn.
    // Compile even the off-screen materials with the same linear output and
    // multisampling as the walking pass. Some drivers still defer linking
    // until the first uniform lookup, even with parallel compilation.
    const {renderer,camera}=this
    const previous=renderer.getRenderTarget()
    renderer.setRenderTarget(this.target)
    try{
      await renderer.compileAsync(scene,camera)
      for(const program of renderer.info.programs??[])program.getUniforms()
    }finally{renderer.setRenderTarget(previous)}
  }
  render(scene:T.Scene,distance:number){
    const {renderer,camera,compose,quad,target,bloom,down}=this
    compose.uniforms.range.value.set(camera.near,camera.far)
    compose.uniforms.lensDistance.value=this.focused?distance:0
    const {width:w,height:h}=renderer.domElement
    if(w!==this.width||h!==this.height){
      this.width=w;this.height=h
      target.setSize(w,h)
      this.ambient.setSize(Math.max(1,w>>1),Math.max(1,h>>1))
      if(compose.uniforms.airAmount.value)this.air.setSize(Math.max(1,w>>2),Math.max(1,h>>2))
      for(let i=0;i<3;i++)bloom[i].setSize(Math.max(1,w>>(2+i)),Math.max(1,h>>(2+i)))
    }
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    quad.material=down
    for(let i=0;i<3;i++){
      const previous=i?bloom[i-1]:target
      down.uniforms.source.value=previous.texture
      const s=i===0?1.14:i===1?1.24:1.72
      down.uniforms.texel.value.set(s/previous.width,s/previous.height)
      down.uniforms.threshold.value=i===0?.77-.48*compose.uniforms.night.value:-1.
      renderer.setRenderTarget(bloom[i])
      quad.render(renderer)
    }
    compose.uniforms.scale.value.set(1/camera.projectionMatrix.elements[0],1/camera.projectionMatrix.elements[5])
    quad.material=this.contacts
    renderer.setRenderTarget(this.ambient)
    quad.render(renderer)
    if(compose.uniforms.airAmount.value){
      const uniforms=this.scatter.uniforms
      const shadow=this.light.shadow
      uniforms.visibility.value=shadow.map!.depthTexture
      uniforms.viewToLight.value.multiplyMatrices(shadow.matrix,camera.matrixWorld)
      uniforms.lightInView.value.copy(this.light.position).sub(this.light.target.position).transformDirection(camera.matrixWorldInverse)
      quad.material=this.scatter
      renderer.setRenderTarget(this.air)
      quad.render(renderer)
    }
    if(this.focused){
      this.bokeh.setSize(Math.max(1,w>>1),Math.max(1,h>>1))
      quad.material=this.aperture
      renderer.setRenderTarget(this.bokeh)
      quad.render(renderer)
      compose.uniforms.bokehTex.value=this.bokeh.texture
    }
    quad.material=compose
    renderer.setRenderTarget(null)
    quad.render(renderer)
  }
}
