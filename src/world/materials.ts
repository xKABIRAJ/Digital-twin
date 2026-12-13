import * as T from 'three'
import { attachIrradiance, fieldSampling } from './irradiance.ts'
import { horizon } from './horizon.ts'
import { directions } from './daylight.ts'
import { projection } from './probes.ts'
import { clamp } from './plan.ts'
import { campusMaterials, sample } from './textures.ts'

export function painted(w:number,h:number,draw:(c:CanvasRenderingContext2D)=>void,srgb=true){
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  draw(canvas.getContext('2d')!)
  const tex=new T.CanvasTexture(canvas)
  if(srgb)tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=8
  return tex
}

function radial(){
  return painted(128,128,c=>{
    const gradient=c.createRadialGradient(64,64,0,64,64,64)
    gradient.addColorStop(0,'rgba(255,255,255,1)')
    gradient.addColorStop(.37,'rgba(255,255,255,.64)')
    gradient.addColorStop(.77,'rgba(255,255,255,.13)')
    gradient.addColorStop(1,'rgba(255,255,255,0)')
    c.fillStyle=gradient
    c.fillRect(0,0,128,128)
  })
}

export const skyFunctions=/* glsl */`
  uniform float night;
  uniform float dusk;
  uniform float elapsed;
  uniform sampler2D eveningSky;
  uniform sampler2D sunSky;
  uniform sampler2D moonSky;
  uniform vec3 toSun;
  const float PI = 3.14159265;
  float hash(vec2 p){
    vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.0991,.1299));
    p3+=dot(p3,p3.yzx+33.33);
    return fract((p3.x+p3.y)*p3.z);
  }
  // Inverse log encoding from tools/skies. Tilt the light into an afternoon
  // position without a seam along the horizon or a pole at the zenith.
  vec2 skyUV(vec3 d,float heading,float elevation){
    float u=atan(d.x,-d.z)/(PI*2.)+.5+heading;
    float h=atan(max(.00001,d.y)*elevation,max(length(d.xz),.00001));
    return vec2(u,h*(2./PI));
  }
  const vec3 lunar=vec3(${directions.night.join(',')});
  vec3 atmosphericLight(vec3 dir){
    float up=max(0.,dir.y);
    float haze=exp(-up*8.);
    float drift=.004*sin(elapsed*.037)+.002*sin(.068*elapsed);
    vec3 sky=vec3(0.);
    if(night+dusk<.9999){
      float proximity=dot(dir,toSun);
      vec2 st=skyUV(dir,.437,1.89);
      st.x+=drift*(1.-smoothstep(.82,.995,proximity));
      vec3 hdr=.125*(exp2(6.*texture2D(sunSky,st).rgb)-1.);
      float lum=dot(hdr,vec3(.2126,.7152,.0722));
      hdr=mix(vec3(lum),hdr,1.29);
      hdr.g+=max(0.,hdr.b-hdr.r)*.079;
      hdr=max(hdr,vec3(.009))*vec3(1.54,2.17,1.89);
      vec3 air=vec3(.91,1.037,1.07)+max(0.,proximity)*vec3(.48,.29,.11);
      hdr=mix(hdr,air,.76*haze);
      float sunDist=length(dir-toSun);
      hdr+=vec3(1.,.832,.55)*(.14*exp(-sunDist*3.)+.76*exp(-sunDist*17.)+11.*(1.-smoothstep(.0046,.0068,sunDist)));
      sky=hdr*max(0.,1.-night-dusk);
    }
    if(dusk>.0001){
      vec2 st=skyUV(dir,.1167,.492);
      st.x+=drift*.59;
      vec3 hdr=.125*(exp2(6.*texture2D(eveningSky,st).rgb)-1.);
      float angular=length(dir-toSun);
      float amber=exp(-up*4.)*(.74+.48*exp(-angular*2.));
      vec3 balance=mix(vec3(.31,.343,.48),vec3(1.08,.282,.074),min(1.,amber));
      vec3 clouds=hdr*balance;
      clouds+=vec3(.39,.101,.035)*exp(-up*9.);
      clouds=mix(clouds,vec3(.86,.32,.119),.23*haze);
      float glare=.42*exp(-angular*3.1)+1.83*exp(-angular*21.);
      float disc=1.-smoothstep(.007,.0097,angular);
      clouds+=vec3(1.,.563,.19)*(glare+18.*disc);
      sky+=clouds*dusk;
    }
    if(night>.0001){
      float r=length(dir-normalize(lunar));
      vec2 st=skyUV(dir,.048,1.55);
      st.x-=drift*1.77;
      vec3 density=.125*(exp2(6.*texture2D(moonSky,st).rgb)-1.);
      vec3 blue=density*vec3(.027,.068,.172)*mix(.64,1.,haze);
      blue+=mix(vec3(.002,.004,.019),vec3(.052,.074,.128),haze);
      blue+=vec3(.194,.34,.56)*(.071*exp(-r*7.)+.32*exp(-r*28.));
      blue+=vec3(1.76,1.77,1.65)*(1.-smoothstep(.0143,.0158,r));
      sky+=blue*night;
    }
    return sky;
  }
`

export type TimeUniforms = {
  night:{value:number}, dusk:{value:number}, eveningSky:{value:T.Texture}, elapsed:{value:number}, clouds:{value:T.Texture}
  damp:{value:number}, footfalls:{value:T.Vector3[]}
  sunSky:{value:T.Texture}, moonSky:{value:T.Texture}, toSun:{value:T.Vector3}
}

export function createSky(uniforms:TimeUniforms){
  const sky = new T.Mesh(new T.SphereGeometry(540,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms,
    vertexShader:`
      varying vec3 ray;
      void main(){
        ray=position;
        vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position=p.xyww;
      }`,
    fragmentShader:skyFunctions+`
      varying vec3 ray;
      void main(){
        vec3 d=normalize(ray);
        vec3 color=atmosphericLight(d);
        if(night>.001){
          vec2 st=vec2(atan(d.x,-d.z),asin(clamp(d.y,0.,1.)))*161.;
          vec2 cell=floor(st);
          float h=hash(cell);
          float size=.046+.049*pow(h,12.);
          float stars=(1.-smoothstep(size,size+.107,length(fract(st)-.2-.6*vec2(hash(cell+15.),hash(cell-1.)))));
          color+=vec3(.42,.46,.56)*stars*step(.957,h)*smoothstep(.08,.6,d.y)*(.8+.2*sin(elapsed*1.4+h*180.))*night;
        }
        gl_FragColor=vec4(color,1.);
        #include <colorspace_fragment>
      }`,
  }))
  sky.frustumCulled=false
  sky.renderOrder=4
  return sky
}

// A pane reflects the same sky as the dome. Room depth, blinds and lighting are
// evaluated in the pane's local coordinates so they stay anchored during travel.
function createGlass(uniforms:TimeUniforms){
  return new T.ShaderMaterial({
    name:'Curtain wall',uniforms:{
      ...uniforms,
      lightField:{value:sample('volume_light')},horizonDepth:{value:sample('horizon_depth')},
      daylight:{value:sample('reflection_day')},evening:{value:sample('reflection_sunset')},blueHour:{value:sample('reflection_night')},
      probeWeight:{value:1},airDensity:{value:.00262},
    },
    vertexShader:`
      varying vec2 pane;
      varying vec2 dimensions;
      varying vec3 point;
      varying vec3 n;
      varying vec3 tint;
      varying vec3 center;
      void main(){
        mat4 world=modelMatrix*instanceMatrix;
        vec4 p=world*vec4(position,1.);
        n=normalize(mat3(world)*normal);
        point=p.xyz;
        center=world[3].xyz;
        pane=uv;
        dimensions=vec2(length(abs(normal.x)>.5?world[2].xyz:world[0].xyz),length(world[1].xyz));
        tint=instanceColor;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:skyFunctions+fieldSampling+horizon+projection+`
      uniform sampler2D daylight;
      uniform sampler2D evening;
      uniform sampler2D blueHour;
      uniform float probeWeight;
      uniform float airDensity;
      varying vec2 pane;
      varying vec2 dimensions;
      varying vec3 point;
      varying vec3 n;
      varying vec3 tint;
      varying vec3 center;
      // Each row contains north, east, south and west, looking out from one
      // local reflection probe. Correct for parallax on the closest façades.
      vec3 environment(vec3 ray,vec3 sky,float pixelWidth){
        if(probeWeight<.01)return sky;
        float row=rowAt(point);
        vec3 source=probeAt(row);
        vec3 offset=point-source;
        vec3 d=normalize(ray+min(1.,48./max(1.,length(offset)))*offset*vec3(.004,.016,.004));
        vec3 side;
        if(abs(d.x)>abs(d.z)){
          side=d.x>0.?vec3(d.z,d.x,1.):vec3(-d.z,-d.x,3.);
        }else{
          side=d.z>0.?vec3(-d.x,d.z,2.):vec3(d.x,-d.z,0.);
        }
        vec2 coord=vec2(side.x,d.y)/max(.01,side.y);
        float lod=clamp(log2(max(1.,pixelWidth*255.))+.58,.64,4.5);
        float margin=exp2(lod)*.002;
        vec2 uv=(clamp(coord*.5+.5,margin,1.-margin)+vec2(side.z,rows-1.-row))/vec2(4.,rows);
        vec3 sceneColor=textureLod(daylight,uv,lod).rgb;
        if(night>.001||dusk>.001){
          sceneColor*=max(0.,1.-night-dusk);
          if(dusk>.001)sceneColor+=textureLod(evening,uv,lod).rgb*dusk;
          if(night>.001)sceneColor+=textureLod(blueHour,uv,lod).rgb*night;
        }
        return mix(sceneColor,sky,smoothstep(.55,.99,coord.y));
      }
      void main(){
        vec3 v=normalize(point-cameraPosition);
        vec3 norm=normalize(n);
        float seed=hash(floor(center.xz*1.4)+floor(center.y*.34));
        float block=hash(floor(center.xz*.194)+floor(center.y*.34));
        vec3 bow=vec3(norm.z,0.,-norm.x)*(.009*(pane.x-.5)+.004*(seed-.5));
        bow.y=.004*sin(6.28*pane.y);
        vec3 r=reflect(v,normalize(norm+bow));
        float f=pow(max(0.,1.-abs(dot(norm,v))),3.);
        vec3 sky=pow(clamp(atmosphericLight(r),0.,2.4),vec3(.45455));
        vec3 campus=environment(r,sky,length(fwidth(r)));
        vec3 field=fieldAt(point+norm*.84);
        field.g=directVisibility(point+norm*.47,field.g,dusk,night);
        vec3 warm=mix(vec3(1.,.658,.41),vec3(1.,.935,.789),seed);
        float upFloor=smoothstep(3.,12.,point.y);
        float skyView=smoothstep(-.064,.085,r.y);
        vec3 backdrop=mix(vec3(.16,.208,.246),sky,skyView);
        vec3 reflected=mix(backdrop,campus,probeWeight*(.923-.63*upFloor));
        float grey=dot(reflected,vec3(.21,.72,.07));
        reflected=mix(reflected,vec3(grey),.18)*vec3(.745,.853,.941);
        // Trace the sight line to a virtual box behind the exterior glass.
        // Adjacent panes share a ceiling grid. Its lines shift as you pass.
        vec3 right=vec3(norm.z,0.,-norm.x);
        vec2 slope=vec2(dot(right,v),v.y)/max(.096,abs(dot(v,norm)));
        float span=max(.94,dimensions.x);
        float cellWidth=clamp(floor(5.92/span),1.,5.);
        float origin=abs(norm.z)>abs(norm.x)?center.x*sign(norm.z):-center.z*sign(norm.x);
        float start=floor(origin/span+.5);
        vec2 face=vec2((mod(start,cellWidth)+pane.x)/cellWidth,pane.y);
        vec2 ray=slope/vec2(cellWidth*span,max(2.8,dimensions.y));
        // Distance to the exit plane is nonnegative on both sides. Adding
        // epsilon to a signed, nearly parallel ray can flip its sign and
        // flood several mip levels of the wet pavement with one hot pixel.
        vec2 hit=abs(step(vec2(0.),ray)-face)/max(abs(ray),vec2(.000001));
        float depth=4.4+block*2.9;
        float dist=min(depth,min(hit.x,hit.y));
        vec2 at=face+ray*dist;
        float side=step(hit.x,hit.y)*step(hit.x,depth);
        float top=step(hit.y,hit.x)*step(hit.y,depth)*step(.5,at.y);
        float floorHit=step(hit.y,hit.x)*step(hit.y,depth)*(1.-top);
        float back=1.-max(side,max(top,floorHit));
        float seam=min(min(at.x,1.-at.x),min(at.y,1.-at.y));
        vec2 ceilCoord=vec2(at.x*3.,dist*.54);
        vec2 ceiling=abs(fract(ceilCoord)-.5);
        vec2 aa=max(fwidth(ceilCoord),vec2(.009));
        vec2 lit=1.-smoothstep(vec2(.231,.034),vec2(.231,.034)+aa,ceiling);
        float panel=top*lit.x*lit.y*(1.-smoothstep(.25,.87,aa.y));
        float beam=1.-smoothstep(.40,.51,max(ceiling.x,ceiling.y));
        float furniture=step(.077,at.y)*(1.-smoothstep(.193,.242,at.y))*step(.14,fract(at.x*3.+seed));
        float interior=.27+top*(.164+.078*beam)-floorHit*.127+side*.052;
        interior+=back*(.08*smoothstep(.0,.14,seam)-.121*furniture);
        interior*=1.-.143*dist/depth;
        interior+=.052*step(.3,fract(at.x*3.2+.6))*back;
        float blindHeight=mix(.093,.83,hash(floor(center.xz*.273)-floor(center.y)*1.1));
        float blind=smoothstep(blindHeight,blindHeight+.027,pane.y+slope.y*.039)*step(.51,block);
        float freq=34.+floor(dimensions.y);
        float line=abs(fract((pane.y+slope.y*.03)*freq)-.5);
        float slat=mix(.49,1.-smoothstep(.07,.391,line),1.-smoothstep(.32,1.31,fwidth(pane.y)*freq));
        float shade=mix(.53,1.,smoothstep(.08,.61,field.r));
        float shutter=mix(interior,.32+.164*slat,blind);
        float fresnel=clamp(.465+seed*.092+f*.365+skyView*.052,.41,.928);
        vec3 lining=mix(vec3(.71,.783,.83),warm,.18+.42*field.g);
        vec3 tinting=mix(vec3(.83,.916,1.),vec3(.95,.999,1.),seed);
        vec3 color=mix(shutter*lining*shade,reflected*tinting,fresnel);
        color*=mix(.77,1.,shade)*(.87+.126*block);
        color+=.037*tint+.092*panel*warm;
        float canopy=exp(-5.3*max(0.,1.-pane.y));
        color*=1.-.295*canopy;
        // Daylight spilling onto the ceiling and clear-coated glazing.
        color+=vec3(.084,.065,.034)*field.g*(.56+top*.48);
        color+=vec3(1.,.91,.74)*pow(max(0.,dot(toSun,r)),450.)*.72*(.13+.87*field.g);
        float on=smoothstep(.28,.375,block*.83+seed*.17);
        float brightness=.54+.343*block+.107*seed;
        vec3 roomBase=warm*brightness*(.454+shutter*.98+panel*.85+top*.164);
        roomBase=mix(roomBase,warm*(.86+.201*slat),blind*.91);
        vec3 room=mix(vec3(.048,.079,.144)+vec3(.072,.055,.026)*shutter,roomBase,on);
        room+=.038*vec3(1.,.79,.48)*panel;
        room=mix(room,reflected*vec3(.93,.992,1.13),clamp(.173+.549*f+.194*(1.-on),.09,.7));
        room+=sky*.089+vec3(.202,.112,.05)*canopy;
        room+=vec3(.093,.058,.014)*field.b;
        color=mix(color,room,night+.24*dusk);
        color+=vec3(.156,.063,.026)*field.b*dusk;
        float signBay=step(18.2,point.y)*step(abs(point.x),6.32)*step(abs(point.z+29.5),2.);
        color=mix(color,reflected*vec3(.44,.57,.67)+vec3(.026,.066,.089),signBay*.87);
        // Manifestation on the lower storey and the narrow rubber seals.
        float stripe=1.-smoothstep(.012,.029,abs(abs(point.y-1.24)-.058));
        color=mix(color,vec3(.72,.802,.833),stripe*.39);
        vec2 frame=min(pane,1.-pane)*dimensions;
        float edge=min(frame.x,frame.y);
        float pixel=fwidth(edge)+.001;
        float seal=(1.-smoothstep(.009,.018+pixel*.55,edge))*(1.-smoothstep(.059,.168,pixel));
        color*=.65+.35*smoothstep(.0,.095,edge);
        color=mix(color,vec3(.064,.082,.091),seal*.84);
        float fog=1.-exp(-airDensity*airDensity*dot(point-cameraPosition,point-cameraPosition));
        color=mix(color,mix(vec3(.82,.92,.982),vec3(.083,.137,.24),night)+vec3(.13,-.19,-.39)*dusk,fog);
        gl_FragColor=vec4(pow(max(color,vec3(0.)),vec3(2.2)),1.);
        #include <colorspace_fragment>
      }`
  })
}

function cityLights(clock:TimeUniforms){
  const material=new T.MeshLambertMaterial({name:'Distant towers',fog:false})
  material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,clock)
    shader.vertexShader='varying vec3 windows; varying vec3 sightLine; varying float storeys;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      float span=abs(normal.x)>.5?length(instanceMatrix[2].xyz):length(instanceMatrix[0].xyz);
      storeys=length(instanceMatrix[1].xyz)/3.13;
      sightLine=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz-cameraPosition;
      vec2 centre=instanceMatrix[3].xz;
      float seed=floor(abs(centre.x)*3.+abs(centre.y)*5.);
      float spacing=mix(1.56,2.89,fract(seed*.2749));
      windows=vec3(uv*floor(vec2(span/spacing,storeys)+.5),seed);
    `)
    shader.fragmentShader=skyFunctions.replace(/\bPI\b/g,'skyPi')+
      'varying vec3 windows; varying vec3 sightLine; varying float storeys;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      // Flat, curtain-wall and recessed balcony elevations. Vary the bay
      // proportions by block and group neighbouring rooms into apartments.
      float code=floor(windows.z+.5);
      float kind=fract(code*.6923);
      float office=1.-step(.31,kind);
      float balcony=step(.66,kind);
      vec2 local=fract(windows.xy);
      vec2 side=abs(local-.5);
      vec2 cell=floor(windows.xy);
      vec2 footprint=clamp(fwidth(windows.xy),.015,.42);
      float group=hash(floor(cell*vec2(.463,1.))+vec2(code,19.3));
      float bay=hash(vec2(cell.x,code+71.));
      float pane=hash(cell+vec2(41.,7.)+code*.53);
      float row=hash(vec2(code+38.,cell.y));
      float stairwell=1.-smoothstep(.07,.15,bay);
      vec2 halfSpan=vec2(.322+.147*office+.123*balcony,.316+.116*office);
      halfSpan.x-=.131*stairwell;
      vec2 edge=smoothstep(halfSpan-.51*footprint,halfSpan+.51*footprint,side);
      float wall=step(1.,storeys);
      float room=(1.-edge.x)*(1.-edge.y)*wall;
      float recess=balcony*step(.34,bay)*(1.-stairwell);
      float rail=1.-smoothstep(.041,.041+footprint.y,abs(local.y-.237));
      float floorEdge=smoothstep(.419-.71*footprint.y,.46,side.y);
      float mullion=1.-smoothstep(.017,.025+footprint.x,side.x);
      float blind=smoothstep(.32+.51*group,.48+.51*group,local.y);
      float band=(.57*recess+.117)*floorEdge*wall;
      vec3 glass=mix(vec3(.137,.227,.31),vec3(.419,.593,.731),.19*pane+.41*bay+.4*blind);
      glass*=1.-.54*recess;
      glass+=vec3(.071,.115,.122)*row*office;
      glass+=vec3(.263,.284,.249)*rail*recess;
      glass+=vec3(.093)*mullion;
      diffuseColor.rgb*=mix(vec3(1.-.09*stairwell),glass,room)*(1.-band);
      diffuseColor.rgb*=1.-recess*(1.-floorEdge)*.29*wall;
      float threshold=mix(.68,.83,office)-office*.36*step(.75,row);
      float occupied=smoothstep(threshold-.055,threshold+.044,.71*group+.29*pane);
      float wattage=(.4+.79*pane)*max(occupied,.58*stairwell);
      vec3 lamp=mix(vec3(1.,.497,.192),vec3(.48,.708,.944),smoothstep(.53,.88,row+.14*group));
      totalEmissiveRadiance+=lamp*room*wattage*(1.-.59*blind)*(night+.36*dusk)*(1.-.48*mullion);
    `).replace('#include <opaque_fragment>',`
      vec3 dir=normalize(sightLine);
      float d=length(sightLine);
      float altitude=max(0.,dir.y);
      vec3 haze=atmosphericLight(dir);
      vec3 grey=mix(vec3(.51,.614,.713),vec3(.026,.045,.085),night);
      grey=mix(grey,vec3(.378,.225,.217),dusk);
      vec3 tint=mix(grey,min(vec3(.97,.86,.76),haze),.26);
      float veil=mix(.326,.95,smoothstep(118.,526.,d));
      float base=exp(-altitude*11.);
      vec3 cement=outgoingLight*(.48-.186*dusk-.103*night);
      float sheen=room*office*smoothstep(.03,.32,altitude)*(.12+.1*bay);
      cement+=min(haze,vec3(.69,.78,.91))*sheen*(1.-.85*night);
      cement+=room*vec3(.024,.037,.068)*(.52+.36*bay)*night;
      cement+=vec3(.041,.058,.072)*(1.-night);
      outgoingLight=mix(cement,tint,veil*(.71+.26*base));
      outgoingLight=mix(outgoingLight,haze,smoothstep(438.,556.,d));
      #include <opaque_fragment>
    `)
  }
  return material
}

export class Surfaces {
  uniforms:TimeUniforms
  solid = new T.MeshLambertMaterial({name:'Stone',side:T.DoubleSide,vertexColors:false})
  faces = new T.MeshLambertMaterial({name:'Cladding',side:T.DoubleSide,vertexColors:true})
  metal = new T.MeshPhongMaterial({name:'Powder coated aluminium',side:T.DoubleSide,specular:0x817973,shininess:54})
  soffit = new T.MeshPhongMaterial({name:'Soffit panels',vertexColors:true,side:T.DoubleSide,specular:0x4f3821,shininess:19})
  private scan=campusMaterials()
  paving=this.scan.paving
  lawn=this.scan.lawn
  road=this.scan.road
  granite=this.scan.granite
  timber=this.scan.timber
  stone=this.scan.stone
  bark=this.scan.bark
  palmBark=this.scan.palmBark
  glass:T.ShaderMaterial
  skyline:T.MeshLambertMaterial
  lamp = new T.MeshLambertMaterial({name:'Lights',side:T.DoubleSide,emissive:0xffbb62})
  glow = new T.MeshBasicMaterial({name:'Glow',transparent:true,map:radial(),depthWrite:false,blending:T.AdditiveBlending})
  shade = new T.MeshBasicMaterial({name:'Contact',map:radial(),depthWrite:false,transparent:true,opacity:.61})
  pool = new T.MeshBasicMaterial({name:'Light pools',map:radial(),depthWrite:false,transparent:true,blending:T.AdditiveBlending})
  constructor(clouds:T.Texture) {
    const sunSky=sample('sky_day'),moonSky=sample('sky_night'),eveningSky=sample('sky_sunset')
    for(const t of [sunSky,moonSky,eveningSky])t.wrapT=T.ClampToEdgeWrapping
    this.uniforms={
      damp:{value:0},footfalls:{value:Array.from({length:4},()=>new T.Vector3(0,0,-20))},
      night:{value:0},dusk:{value:0},eveningSky:{value:eveningSky},elapsed:{value:0},clouds:{value:clouds},
      sunSky:{value:sunSky},moonSky:{value:moonSky},
      toSun:{value:new T.Vector3(...directions.day).normalize()},
    }
    for(const mat of [this.solid,this.faces,this.stone,this.bark,this.palmBark,this.timber])attachIrradiance(mat,this.uniforms)
    attachIrradiance(this.metal,this.uniforms,'metal')
    attachIrradiance(this.soffit,this.uniforms,'soffit')
    this.glass=createGlass(this.uniforms)
    this.skyline=cityLights(this.uniforms)
    this.setNight(0)
  }
  setNight(n:number,dusk=0){
    this.uniforms.dusk.value=dusk
    this.uniforms.night.value=n
    n+=dusk*.51
    this.lamp.emissiveIntensity=.04+3.65*n
    this.pool.opacity=clamp(n*1.16,0,1)*.58
    this.glow.opacity=n*.43
    this.shade.opacity=.54-.16*n
  }
}
