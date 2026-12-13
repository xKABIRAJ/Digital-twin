import * as T from 'three'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { renderBudget } from '../quality.ts'
import { type Site } from './geometry.ts'
import { TAU, PI, cos, sin, random, lerp } from './plan.ts'
import { horizon } from './horizon.ts'
import { sample } from './textures.ts'
import { advanceLight, directions, lightingWeights, siteUV } from './daylight.ts'
import { pathLighting } from './bounce.ts'
import { painted } from './materials.ts'

const waterShader={
  name:'Rippled water',
  uniforms:{tDiffuse:{value:null},textureMatrix:{value:null},color:{value:null},daytime:{value:0},time:{value:0},ripples:{value:null},swans:{value:null}},
  vertexShader:`
    uniform mat4 textureMatrix;
    varying vec4 projected;
    varying vec3 world;
    void main(){
      projected=textureMatrix*vec4(position,1.);
      world=(modelMatrix*vec4(position,1.)).xyz;
      gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
    }`,
  fragmentShader:horizon+`
    varying vec4 projected;
    varying vec3 world;
    uniform sampler2D tDiffuse;
    uniform sampler2D ripples;
    uniform float time;
    uniform float daytime;
    uniform float dusk;
    uniform vec3 toSun;
    uniform vec3 swans[3];
    uniform sampler2D groundLight;
    // The river and the two concentric plaza banks have constant shorelines.
    float bankDistance(vec2 p){
      if(p.x>100.)return 6.;
      if(p.y> -40.)return min(abs(length(p)-13.37),abs(length(p)-8.54));
      float s=-p.y;
      float f=min(1.,min((s-49.)/14.,(238.-s)/14.));
      float w=max(.6,4.9+1.5*sin(s*.095)+1.1*cos(s*.16))*max(.45,f);
      float centre=(sin((s-49.)*.08)*2.25+sin((s-49.)*.146)*.95)*f;
      return max(0.,w-abs(p.x-centre));
    }
    void main(){
      vec2 p=world.xz;
      vec3 light=texture2D(groundLight,${siteUV('p')}).rgb;
      vec3 ray=normalize(cameraPosition-world);
      float d=distance(cameraPosition,world);
      float channel=step(40.,-p.y);
      float depth=bankDistance(p);
      float margin=exp(-depth*2.46);
      float sunlit=directVisibility(world,smoothstep(.05,.91,light.g),dusk,daytime);
      // Three independent wavelengths and a train of capillary ripples.
      vec3 wave=texture2D(ripples,p*vec2(.119,.182)+vec2(.022,.017)*time).rgb-.5;
      vec3 crosswave=texture2D(ripples,p.yx*vec2(.183,.103)+vec2(-.019,.009)*time).grb-.5;
      vec3 tiny=texture2D(ripples,p*vec2(.473,.562)-vec2(.049,.043)*time).rgb-.5;
      vec3 swell=texture2D(ripples,p*vec2(.038,.027)+vec2(.003,-.006)*time).rgb-.5;
      vec2 n=wave.xy*.87+crosswave.xy*.78+.57*tiny.xy+.34*swell.xy;
      float sparkle=0.,shadow=0.;
      if(p.y< -60.)for(int i=0;i<3;i++){
        vec2 offset=p-swans[i].xy;
        if(dot(offset,offset)>13.)continue;
        vec2 tail=vec2(sin(swans[i].z),cos(swans[i].z));
        vec2 axis=vec2(dot(offset,tail),dot(offset,vec2(tail.y,-tail.x)));
        float aft=axis.x;
        float radius=length(axis*vec2(.58,1.));
        float boat=length(vec2(axis.x*.736,axis.y));
        shadow+=.81*exp(-boat*boat*7.8);
        float wake=radius-.50*aft;
        float outward=sin(wake*33.-time*6.+wave.z*1.03+axis.y*.33);
        float falloff=smoothstep(.18,.296,radius)*(1.-smoothstep(.27,1.08,wake))*(1.-smoothstep(.4,2.7,aft));
        float v=abs(axis.y)-.369*aft-.16;
        float kelvin=exp(-v*v*8.)*smoothstep(-.13,.53,aft)*(1.-smoothstep(.75,3.33,aft));
        float crest=outward*falloff+.58*sin(v*45.+time*3.9+wave.z)*kelvin;
        n+=.172*crest*normalize(offset+vec2(.0001));
        sparkle+=pow(max(0.,crest),4.)*.031;
      }
      vec3 N=normalize(vec3(n.x*.178,1.,n.y*.188));
      vec2 distortion=n*vec2(.012,.024)*(.59+ray.y)*(1.-.55*margin);
      vec2 st=projected.xy/projected.w+distortion;
      vec3 reflection=textureLod(tDiffuse,st,clamp(.22+.023*d,0.,2.)).rgb;
      float facing=clamp(dot(ray,N),0.,1.);
      float fresnel=.052+.91*pow(1.-facing,3.82);
      float sun=clamp(dot(reflect(-ray,N),toSun),0.,1.);
      float sparkleSun=(pow(sun,1077.)*4.22+pow(sun,126.)*.28)*sunlit;
      float turbidity=.91+.31*swell.z+.096*wave.z;
      vec3 deep=mix(vec3(.012,.079,.089),vec3(.026,.064,.052),channel)*turbidity;
      vec3 gravel=mix(vec3(.176,.177,.137),vec3(.079,.092,.047),channel);
      vec3 pigment=mix(deep,gravel,margin*.66);
      pigment*=mix(.4,1.,light.r)*(.68+.51*sunlit);
      pigment=mix(pigment,vec3(.004,.012,.021)+light.b*vec3(.053,.028,.009),daytime);
      vec3 reflected=max(vec3(.001),reflection*vec3(.749,.808,.816));
      pigment*=mix(vec3(1.),vec3(.95,.66,.74),dusk);
      float weight=clamp(.087+.837*fresnel+.139*daytime+.081*dusk,0.,.961);
      vec3 c=mix(pigment,reflected,weight);
      c+=vec3(1.,.786,.522)*sparkleSun*(1.-daytime);
      float glint=pow(max(0.,.41+wave.z+crosswave.z+tiny.z*.42),7.);
      c+=vec3(.094,.128,.136)*min(1.,glint)*sunlit*(1.-daytime);
      c+=vec3(.63,.71,.68)*sparkle*(1.-daytime*.7);
      c*=1.-.47*exp(-depth*3.51)-.51*shadow;
      gl_FragColor=vec4(c,1.);
      #include <colorspace_fragment>
    }`
}
export function water(s:Site,small:boolean) {
  let budget=renderBudget('auto',small)
  const aspect=small?352/512:640/1024
  const geometry=s.water.geometry()
  geometry.translate(0,-.067,0)
  geometry.rotateX(PI/2)
  const water=new Reflector(geometry,{
    textureWidth:budget.reflection,textureHeight:budget.reflection*aspect,clipBias:.002,shader:waterShader,multisample:0,
  })
  water.rotation.x=-PI*.5
  water.position.y=.067
  const uniforms=(water.material as T.ShaderMaterial).uniforms
  water.renderOrder=-8
  water.frustumCulled=false
  const mirrorPass=pathLighting(s.m,water.getRenderTarget().texture,uniforms.textureMatrix.value)
  uniforms.time=s.m.uniforms.elapsed
  uniforms.daytime=s.m.uniforms.night
  uniforms.dusk=s.m.uniforms.dusk
  uniforms.toSun=s.m.uniforms.toSun
  uniforms.swans.value=s.swans
  // Periodic directional waves give continuous highlights as the viewer moves.
  const tex=painted(256,256,c=>{
    const rand=random(7751),bytes=c.createImageData(256,256)
    const lut=Float32Array.from({length:256},(_,i)=>sin(i*TAU/256))
    const frequencies=Array.from({length:24},(_,i)=>{
      const angle=rand()*TAU,frequency=6+Math.floor(21*rand()+i*.8)
      return {a:Math.round(frequency*cos(angle)),b:Math.round(frequency*sin(angle)),phase:Math.floor(rand()*256),u:cos(angle),v:sin(angle)}
    })
    for(let i=0;i<65536;i++){
      const x=i%256,y=i>>8
      let u=0,v=0,h=0
      for(const wave of frequencies){
        const k=x*wave.a+y*wave.b+wave.phase
        const a=lut[k&255]
        u+=a*wave.u;v+=a*wave.v;h+=lut[(k+64)&255]
      }
      bytes.data.set([128+14*u,128+14*v,123+15*h,255],4*i)
    }
    c.putImageData(bytes,0,0)
  },false)
  tex.wrapS=tex.wrapT=T.RepeatWrapping
  uniforms.ripples.value=tex
  uniforms.groundLight={value:sample('ground_light')}
  uniforms.horizonDepth={value:sample('horizon_depth')}
  const before=water.onBeforeRender
  const banks=s.features.filter(f=>f.kind==='canal').flatMap(f=>f.outline)
  let last=-1,lastNight=-1,lastDusk=-1
  water.userData.refresh=()=>{last=-1}
  water.userData.setBudget=(next:typeof budget)=>{
    budget=next
    water.getRenderTarget().setSize(budget.reflection,budget.reflection*aspect)
    last=-1
  }
  const prev=new T.Vector3(),dir=new T.Quaternion()
  water.onBeforeRender=function(renderer,scene,cam,geometry,material,group) {
    const t=uniforms.time.value
    // Wet paving can put a passing student right at the foot of the camera,
    // even while the observer is still. Keep those reflections in motion.
    const wet=s.m.uniforms.damp.value>.01
    const still=wet&&!small?Math.min(.072,budget.still):budget.still
    const precise=budget.reflection>1024
    if(t-last<still && Math.abs(lastDusk-uniforms.dusk.value)<.038 && Math.abs(lastNight-uniforms.daytime.value)<.038 && prev.distanceToSquared(cam.position)<(precise?.001:.012) && dir.angleTo(cam.quaternion)<(precise?.003:.018))return
    // On dry stretches far from water, only the diffuse paving reflection
    // uses this full extra scene pass. Keep the original rate by the water,
    // during rapid turns, on wet ground and for overhead photography.
    if(t-last<still&&prev.distanceToSquared(cam.position)<36&&dir.angleTo(cam.quaternion)<.14){
      let moving=wet&&!small?Math.min(.032,budget.motion):budget.motion
      if(!wet&&cam.position.y<12){
        const near=banks.some(([x,z])=>(x-cam.position.x)**2+(z-cam.position.z)**2<26**2)
        if(!near)moving=Math.max(moving,precise?.035:.072)
      }
      if(t-last<moving)return
    }
    last=t;lastNight=uniforms.daytime.value;lastDusk=uniforms.dusk.value
    prev.copy(cam.position);dir.copy(cam.quaternion)
    mirrorPass(true)
    try{before.call(this,renderer,scene,cam,geometry,material,group)}
    finally{mirrorPass(false)}
  }
  return water
}

const blueSky=new T.Color(0xbcd7ff),indigo=new T.Color(0x7f99db)
const bounce=new T.Color(0xf1d6ba),city=new T.Color(0x99868e)
const sun=new T.Color(0xffe2bc),moon=new T.Color(0xa1beff)
const air=new T.Color(0xf1f3f4),blueHour=new T.Color(0x1f345e)
const bulb=new T.Color(0x330308), bright=new T.Color(0x9c181b)
const lampCol=new T.Color(0xffbf7a)
const twilight=new T.Color(0xb8c4fc),warmGround=new T.Color(0xdf9b70)
const haze=new T.Color(0xf6a478),gold=new T.Color(0xffac63)
const noon=new T.Vector3(...directions.day).normalize()
const sundown=new T.Vector3(...directions.sunset).normalize()
const moonlight=new T.Vector3(...directions.night).normalize()
export class Lighting {
  private hemi=new T.HemisphereLight()
  readonly key=new T.DirectionalLight()
  private fill=new T.DirectionalLight()
  private lights:T.PointLight[]=[]
  private lampSprites:T.Sprite[]=[]
  private lightRight=new T.Vector3()
  private lightUp=new T.Vector3()
  private targetNight=0
  private targetDusk=0
  private targetDamp=0
  private groundHaze=0
  damp=0
  night=0
  sunset=0
  constructor(
    scene:T.Scene,private s:Site,private bird:{red:T.MeshPhongMaterial,scarlet:T.MeshPhongMaterial},small:boolean,
    private fog=new T.FogExp2(air, .00355)
  ) {
    scene.fog=fog
    const key=this.key
    key.castShadow=true
    key.shadow.mapSize.setScalar(renderBudget('auto',small).shadow)
    const size=small?41:54
    Object.assign(key.shadow.camera,{left:-size,right:size,top:size,bottom:-size,near:1,far:235})
    key.shadow.camera.updateProjectionMatrix()
    key.shadow.bias=-.00013
    key.shadow.normalBias=.026
    key.shadow.radius=1.65
    this.fill.position.set(50,35,-53)
    scene.add(this.hemi,key,key.target,this.fill)
    for(const [x,y,z] of s.lamps){
      const sprite=new T.Sprite(new T.SpriteMaterial({map:s.m.glow.map,color:lampCol,depthWrite:false,transparent:true,blending:T.AdditiveBlending}))
      sprite.scale.setScalar(4.45)
      sprite.position.set(x,y-.12,z)
      this.lampSprites.push(sprite)
      scene.add(sprite)
    }
    for(let i=0;i<3;i++){
      const light=new T.PointLight(0xffc884,0,i===0?21:12,2)
      this.lights.push(light)
      scene.add(light)
    }
    this.lights[0].position.set(0,4,3.93)
    this.setDaytime(0)
    this.update(0,0,22,true)
  }
  switchTo(night:boolean,sunset=false){
    this.targetNight=Number(night)
    this.targetDusk=Number(sunset&&!night)
  }
  afterRain(on:boolean){
    this.targetDamp=Number(on)
  }
  private setDaytime(n:number,dusk=0) {
    const {key,hemi,fill,s}=this
    s.m.setNight(n,dusk)
    const wet=s.m.uniforms.damp.value=this.damp*this.damp*(3-2*this.damp)
    s.m.uniforms.toSun.value.copy(noon).multiplyScalar(1.-n-dusk).addScaledVector(sundown,dusk).addScaledVector(moonlight,n).normalize()
    hemi.color.copy(blueSky).lerp(indigo,n).lerp(twilight,dusk)
    hemi.groundColor.copy(bounce).lerp(city,n).lerp(warmGround,dusk)
    hemi.intensity=lerp(1.16,.78,n)-.104*dusk+.062*wet
    key.color.copy(sun).lerp(moon,n).lerp(gold,dusk)
    key.intensity=(lerp(5.86,.71,n)-.99*dusk)*(1-.145*wet)
    key.shadow.intensity=lerp(1.,.78,n)
    fill.intensity=lerp(.33,.18,n)-.059*dusk
    fill.color.setHex(0xe3f5ff)
    this.fog.color.copy(air).lerp(blueHour,n).lerp(haze,dusk)
    this.groundHaze=lerp(.00262,.0041,n)+.00183*dusk+.00127*wet
    this.eyeHeight(0)
    n+=.51*dusk
    this.bird.red.emissive.copy(bulb).lerp(bright,n)
    this.bird.scarlet.emissive.copy(this.bird.red.emissive)
    for(const sprite of this.lampSprites){
      sprite.visible=n>.02
      sprite.material.opacity=n*.47
    }
    for(let i=0;i<3;i++)this.lights[i].intensity=n*(i===0?23:19)
  }
  eyeHeight(metres:number){
    // An oblique view from above the tree line crosses less dense haze.
    const altitude=Math.max(0,metres-12)
    this.fog.density=this.groundHaze/(1+altitude*.0094)
    this.s.m.glass.uniforms.airDensity.value=this.fog.density
  }
  update(dt:number,x:number,z:number,instant=false){
    if(this.night!==this.targetNight||this.sunset!==this.targetDusk||this.damp!==this.targetDamp){
      this.night=instant?this.targetNight:advanceLight(this.night,!!this.targetNight,dt)
      this.sunset=instant?this.targetDusk:advanceLight(this.sunset,!!this.targetDusk,dt)
      this.damp=instant?this.targetDamp:advanceLight(this.damp,!!this.targetDamp,dt)
      const {dark,dusk}=lightingWeights(this.night,this.sunset)
      this.setDaytime(dark,dusk)
    }
    // Snap in light space, not world space. The shadow of a stationary
    // window frame then covers the same texels as the student walks past.
    const {camera,mapSize}=this.key.shadow
    const unit=(camera.right-camera.left)/mapSize.x
    const dir=this.s.m.uniforms.toSun.value
    const right=this.lightRight.set(dir.z,0,-dir.x).normalize()
    const up=this.lightUp.crossVectors(dir,right)
    const target=this.key.target.position.set(x,0,z-5)
    const u=target.dot(right),v=target.dot(up)
    target.addScaledVector(right,Math.round(u/unit)*unit-u)
    target.addScaledVector(up,Math.round(v/unit)*unit-v)
    this.key.position.copy(target).addScaledVector(dir,103)
    if(this.night+this.sunset>0) {
      let d1=Infinity,d2=Infinity,c1=0,c2=0
      this.s.lamps.forEach(([px,,pz],j)=>{
        const d=(px-x)**2+(pz-z)**2
        if(d<d1){d2=d1;c2=c1;d1=d;c1=j}
        else if(d<d2){d2=d;c2=j}
      })
      for(const [i,k] of [[1,c1],[2,c2]]){
        const [px,h,pz]=this.s.lamps[k]
        this.lights[i].position.set(px,h-.48,pz)
      }
    }
  }
}

export function flight(scene:T.Scene) {
  const rand=random(810)
  const mat=new T.MeshBasicMaterial({color:0x526a78,side:T.DoubleSide})
  const wing=new T.BufferGeometry()
  wing.setAttribute('position',new T.Float32BufferAttribute([0,0,.18,0,0,-.2,.32,.131,-.16,.85,.07,.12,.39,.11,.08],3))
  wing.setIndex([0,1,2,2,3,4,0,2,4])
  const birds=Array.from({length:13},(_,i)=>{
    const body=new T.Group(),left=new T.Mesh(wing,mat),right=new T.Mesh(wing,mat)
    right.scale.x=-1
    body.add(left,right)
    scene.add(body)
    const r=22+rand()*31, a=rand()*TAU, height=24+rand()*10
    return (t:number)=>{
      const b=a+t*.084
      body.position.set(r*cos(b),height+sin(2*b)*2,r*sin(b)-(i<7?17:125))
      body.rotation.y=-b+PI
      left.rotation.z=.2*sin(t*5+i)+.08
      right.rotation.z=-left.rotation.z
    }
  })
  return (time:number)=>birds.forEach(update=>update(time))
}
