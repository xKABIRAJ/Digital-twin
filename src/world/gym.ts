import * as T from 'three'
import { type Site, type V3, rotated, tint } from './geometry.ts'
import { PI, TAU, type Point, ellipse, rect, hall, clamp, cos, sin, hypot, random } from './plan.ts'
import { lobby } from './lobbies.ts'
import { returns } from './gate.ts'
import { painted } from './materials.ts'
import { attachIrradiance } from './irradiance.ts'

const ivory=0xf5f2e8,slate=0x334448,zinc=0x879393,light=0xffe7bc
const centerX=hall[0],centerZ=hall[1]
const corners:Point[]=[
  [240.6,-92],[242.23,-102.3],[250,-113.6],[263.7,-122.5],[282,-126.87],
  [302.56,-127.18],[325.83,-124.65],[351.3,-116.59],[372.2,-105.3],
  [385.93,-93.16],[393.72,-79.77],[390.43,-73.85],[381.03,-68.8],
  [370.7,-69.44],[355.21,-81.3],[339.12,-87.64],[318.37,-87.2],
  [299.71,-81.2],[277.6,-74.27],[260.8,-74.12],[248.6,-79],[242.31,-85.56],
]
// Offset the common perimeter along its own normals. This keeps the rain
// canopy continuous around both the convex pool end and the concave garden.
const outline=new T.CatmullRomCurve3(corners.map(([x,z])=>new T.Vector3(x,0,z)),true)
outline.arcLengthDivisions=1800
const bays=164
function sample(i:number){
  const u=(i/bays+1)%1
  const {x,z}=outline.getPointAt(u)
  const tangent=outline.getTangentAt(u)
  const nx=tangent.z,nz=-tangent.x
  const yaw=Math.atan2(nx,nz)
  return {x,z,yaw,
    at:(d:number):Point=>[x+nx*d,z+nz*d],
    pt:(d:number,h:number):V3=>[x+nx*d,h,z+nz*d]}
}
const sections=Array.from({length:bays},(_,i)=>sample(i))
const rim=(offset:number)=>sections.map(p=>p.at(offset))
const height=(x:number)=>{
  const a=clamp((x-310)/88,0,1)
  return 12.8-5.3*a*a*(3-2*a)
}

// Blue-white lettering on the copper screen and on both sides of the
// elliptical roof uses the same clock as the building lights. A soft spill
// around each stroke remains visible even on hardware without HDR bloom.
function channelLetters(s:Site,texture:T.CanvasTexture,w:number,h:number,roof=false){
  const {night,dusk}=s.m.uniforms
  const group=new T.Group()
  const panel=new T.PlaneGeometry(w,h)
  const face=new T.Mesh(panel,new T.MeshPhongMaterial({map:texture,
    alphaTest:.42,alphaToCoverage:true,specular:0x425357,shininess:31}))
  face.castShadow=!roof
  face.receiveShadow=true
  face.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{night,dusk})
    shader.fragmentShader='uniform float night,dusk;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight+=vec3(2.18,3.89,5.92)*(night+.42*dusk);
      #include <opaque_fragment>
    `)
  }
  const {width,height}=texture.image
  const halo=painted(width,height,c=>{
    c.shadowColor='#51bcff'
    c.shadowBlur=roof?27:14
    for(let i=0;i<3;i++)c.drawImage(texture.image,0,0)
    c.globalCompositeOperation='destination-out'
    c.drawImage(texture.image,0,0)
  })
  const glow=new T.Mesh(panel,new T.MeshBasicMaterial({map:halo,transparent:true,
    blending:T.AdditiveBlending,depthWrite:false}))
  glow.material.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,{night,dusk})
    shader.fragmentShader='uniform float night,dusk;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight*=1.64*(night+.33*dusk);
      #include <opaque_fragment>
    `)
  }
  glow.position.z=-.013
  group.add(face,glow)
  return group
}

// Per-blade falloff follows the sloping eaves all the way round the hall.
// This avoids putting dozens of dynamic point lights into the scene.
function louvers(s:Site){
  const material=new T.MeshPhongMaterial({name:'Copper sun screens',specular:0x695246,shininess:41})
  material.onBeforeCompile=shader=>{
    shader.uniforms.lightUp=s.m.uniforms.night
    shader.uniforms.goldenHour=s.m.uniforms.dusk
    shader.vertexShader='varying float aboveSill;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      aboveSill=(position.y+.5)*length(instanceMatrix[1].xyz);
    `)
    shader.fragmentShader='uniform float lightUp,goldenHour; varying float aboveSill;\n'+
      shader.fragmentShader.replace('#include <opaque_fragment>',`
        float wash=.144+1.84*exp(-.716*aboveSill)+.175*exp(-.122*aboveSill);
        outgoingLight+=vec3(1.,.456,.082)*wash*(lightUp+.31*goldenHour);
        #include <opaque_fragment>
      `)
  }
  attachIrradiance(material,s.m.uniforms,'metal')
  return material
}

function nameplate(s:Site,x:number,z:number,yaw:number){
  const sign=painted(1180,396,c=>{
    c.textAlign='center'
    c.fillStyle='#35454c'
    c.font='900 205px "PingFang SC","Microsoft YaHei",sans-serif'
    c.fillText('体育馆',590,189,924)
    c.font='bold 145px Arial,sans-serif'
    c.fillText('SPORTS HALL',590,358,1102)
  })
  const w=10.64,h=3.59,depth=.13
  const group=new T.Group()
  const edges=new T.Mesh(returns(sign.image,w,h,depth,true),
    new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x626361,shininess:46}))
  const face=channelLetters(s,sign,w,h)
  face.position.z=depth+.001
  edges.castShadow=edges.receiveShadow=true
  group.add(edges,face)
  group.position.set(x,8.34,z)
  group.rotation.y=yaw
  group.name='体育馆 · Sports Hall'
  s.root.add(group)
  // Short standoffs take up the setback along the curve of the screen.
  for(let i=-4;i<=4;i+=2){
    const [a,b]=rotated(x,z,i,-.27,yaw)
    s.box(a,7.82,b,.068,.09,.602,slate,yaw,s.m.metal,false)
  }
  for(const i of [-1,0,1]){
    const [a,b]=rotated(x,z,i*3,1.41,yaw)
    s.box(a,4.33,b,.76,.197,.31,zinc,yaw,s.m.metal,false)
    s.box(a,4.437,b,.68,.033,.229,light,yaw,s.m.lamp,false)
  }
}

function gardenRoof(s:Site,shell:Point[]){
  // Slice the planted roof across the slope. A single triangulated polygon
  // would span the entire footprint and leave a crease through the garden.
  const turf=s.batch(s.m.lawn,centerX,centerZ)
  const edge:number[]=[]
  for(const x of [...new Set(shell.map(p=>p[0]))].sort((a,b)=>a-b)){
    const hits:number[]=[]
    for(const [j,[u,v]] of shell.entries()){
      const [a,b]=shell[(j+1)%shell.length]
      if((u-x)*(a-x)>0||u===a)continue
      hits.push(v+(b-v)*(x-u)/(a-u))
    }
    const l=turf.vertex(x,height(x),Math.min(...hits),0xb5d477)
    turf.vertex(x,height(x),Math.max(...hits),0x99c861)
    if(edge.length){
      const k=edge[edge.length-1]
      turf.indices.push(k,k+1,l+1,k,l+1,l)
    }
    edge.push(l)
  }
  const trail=(knots:Point[],width:number)=>{
    const path=new T.CatmullRomCurve3(knots.map(([x,z])=>new T.Vector3(x,0,z)))
    const n=Math.ceil(path.getLength()/.69)
    const surface=s.batch(s.m.faces,centerX,centerZ,false)
    for(let j=0;j<=n;j++){
      const {x,z}=path.getPointAt(j/n),dir=path.getTangentAt(j/n)
      const w=width/2
      const a=x-dir.z*w,b=x+dir.z*w
      const k=surface.vertex(a,height(a)+.047,z+dir.x*w,0xeee2c4)
      surface.vertex(b,height(b)+.047,z-dir.x*w,0xe2d8bd)
      if(j)surface.indices.push(k-2,k,k+1,k-2,k+1,k-1)
      if(j%6===2){
        const u=x-dir.z*(w+.26),v=z+dir.x*(w+.26),h=height(u)
        s.cylinder(u,h+.24,v,.11,.48,slate,.11,0,s.m.metal,false)
        s.cylinder(u,h+.473,v,.115,.146,light,.115,0,s.m.lamp,false)
        s.lightPool(u,v,5.06,4.61,h+.142,0,0xffba52)
      }
    }
  }
  trail([[304,-102],[313,-108],[326,-105],[337,-108],[351,-99],[365,-97],[374,-86],[383,-78]],1.52)
  trail([[306,-92],[320,-99],[337,-108],[342,-102],[353,-93],[365,-97]],1.03)
  trail([[311,-108],[315,-117],[324,-119],[328,-114],[336,-115],[345,-108],[358,-107],[365,-97]],1.06)
  // Raised vents on gravel collars follow the level of the garden.
  for(const [x,z] of [[311,-101],[318,-113],[325,-110],[333,-111],[344,-111],[358,-103],[373,-91],[382,-83]]){
    const h=height(x)
    s.cylinder(x,h+.061,z,1.921,.164,0xb1765b,1.713,0,s.m.solid,false)
    s.cylinder(x,h+.62,z,1.09,1.264,zinc)
    s.cylinder(x,h+1.23,z,1.153,.17,ivory)
    s.cylinder(x,h+1.321,z,.863,.062,slate)
    for(let j=-2;j<=2;j++)s.box(x+j*.266,h+1.368,z,.083,.031,1.27,0x718486,0,s.m.metal,false)
    s.lightPool(x,z,6.16,6.34,h+.17)
  }
}

function poolRoof(s:Site){
  const yaw=.44
  const top=(u:number,v:number)=>rotated(centerX,centerZ,u,v,yaw)
  // Corrugated elliptical drum, standing seams, clerestory and a service
  // path through the planted roof. The crown is 15.85 m above the forecourt.
  const a=31.71,b=17.68
  const perimeter=(r:number)=>ellipse(centerX,centerZ,a+r,b+r,112,yaw)
  s.slab(perimeter(1.87),12.84,.095,0xb97950,zinc)
  s.slab(perimeter(.03),12.92,2.82,0xa2a8aa,0x707c84,s.m.soffit)
  for(const y of [13.04,15.6])s.line(perimeter(.092),y,.14,.158,0xc6cacc,s.m.metal,true,false)
  for(let i=0;i<260;i++){
    const angle=i*TAU/260
    const x=a*sin(angle),z=-b*cos(angle)
    const theta=yaw+Math.atan2(x/(a*a),z/(b*b))
    const [u,v]=top(x,z)
    const r=i%5===0?.115:.049
    s.box(u,14.36,v,r,2.527,.092,0x9da7aa,theta,s.m.metal,false)
    if(i%6===0){
      const [p,q]=rotated(u,v,0,.107,theta)
      s.box(p,14.01,q,1.071,.34,.057,0x536876,theta,s.m.glass,false)
    }
  }
  for(let j=-33;j<=33;j++){
    const x=j*.94
    const [p,q]=top(x,0)
    s.box(p,15.795,q,.067,.108,2*b*Math.sqrt(1-(x/a)**2),0xb4bdbf,yaw,s.m.metal,false)
  }
  const text=painted(2048,1152,c=>{
    c.translate(1024,576)
    c.textAlign='center'
    c.textBaseline='middle'
    c.fillStyle='white'
    for(const side of [-1,1]){
      const title=side>0?'HKUST(GZ)':'香港科技大学(广州)'
      const span=side>0?.638:.863
      c.font=side>0?'bold 129px Arial':'bold 106px "PingFang SC","Microsoft YaHei",sans-serif'
      for(let j=0;j<title.length;j++){
        const t=(2*j/(title.length-1)-1)*span
        c.save()
        c.translate(side*882*sin(t),side*456*cos(t))
        c.rotate(Math.atan2(-456*sin(t),882*cos(t))+(side<0?PI:0))
        c.fillText(title[j],0,0,113)
        c.restore()
      }
    }
  })
  const name=channelLetters(s,text,63.42,35.36,true)
  name.position.set(centerX,15.91,centerZ)
  name.rotation.set(-PI/2,yaw,0,'YXZ')
  s.root.add(name)
  for(const [i,[x,z]] of perimeter(.54).entries()){
    if(i%3)continue
    s.cylinder(x,13.16,z,.168,.437,zinc)
    s.cylinder(x,13.42,z,.201,.104,light,.201,0,s.m.lamp,false)
    s.lightPool(x,z,5.91,4.94,12.98,yaw)
  }
}

export function sportsHall(s:Site){
  const rng=random(64027)
  const shell=rim(.07),base=rim(-1.4),lip=rim(2.16)
  s.map('building',shell)
  const walkway=rim(5.48)
  s.ground(walkway,.026,0xdad7d0,s.m.granite)
  s.map('path',walkway)
  s.line(walkway,.056,.083,.152,0xbcb8b2,s.m.solid,true,false)
  s.collision.path(base,4.5,.26)
  s.collision.path(lip,4.11,.128,true,3.81)
  s.collision.path(shell,12.8,.22,true,4.08)
  s.slab(base,.004,.22,slate)
  s.slab(lip,3.79,.339,ivory,ivory,s.m.soffit)
  s.line(rim(2.085),3.795,.063,.121,light,s.m.lamp,true,false)
  s.line(rim(1.59),3.751,.061,.132,0x7d878a,s.m.metal,true,false)
  s.line(rim(-1.48),.279,.231,.134,slate,s.m.solid,true,false)
  s.line(rim(.08),4.37,.36,.28,0x482e24,s.m.metal,true,false)
  const fascia=s.batch(s.m.soffit,centerX,centerZ)
  const copper=louvers(s)
  gardenRoof(s,shell)
  for(let i=0;i<bays;i++){
    const a=sections[i],b=sections[(i+1)%bays],mid=sample(i+.5)
    const y=height(a.x),h=height(b.x)
    const [x,z]=mid.at(-1.387)
    const [x1,z1]=a.at(-1.4),[x2,z2]=b.at(-1.4)
    const w=hypot(x1-x2,z1-z2)
    s.box(x,1.986,z,w+.075,3.628,.133,0x496579,mid.yaw,s.m.glass)
    s.box(...a.pt(-1.278,1.957),.118,3.7,.21,slate,a.yaw,s.m.metal,false)
    s.box(...mid.pt(-1.287,2.957),w+.065,.093,.17,slate,mid.yaw,s.m.metal,false)
    if(i%4===0){
      s.cylinder(...a.pt(.973,1.912),.157,3.803,ivory,.157,0,s.m.solid)
      s.cylinder(...a.pt(.973,.201),.17,.371,slate)
      s.collision.circle(...a.at(.973),.173,3.79)
      s.cylinder(...mid.pt(.341,3.755),.172,.082,light,.172,0,s.m.lamp,false)
      s.lightPool(...mid.at(.82),7.25,8.22,.089,mid.yaw)
    }
    fascia.quad(a.pt(0,4.51),b.pt(0,4.51),b.pt(0,h),a.pt(0,y),0x8a4525,0xbe6c35)
    fascia.quad(a.pt(.176,y-.17),b.pt(.176,h-.17),b.pt(.176,h+.15),a.pt(.176,y+.15),ivory)
    // Individual terracotta blades create parallax and a fine shadow gap.
    for(let j=0;j<8;j++){
      const t=sample(i+(j+.5)/8)
      const heightHere=height(t.x)-4.635
      const width=hypot(a.x-b.x,a.z-b.z)/8*.859
      s.box(...t.pt(.115,4.49+heightHere*.5),width,heightHere,.233,tint(0xc87135,.94+.12*rng()),t.yaw+.062,copper,false)
    }
    s.rod(a.pt(.179,y+.16),b.pt(.179,h+.16),.084,ivory,s.m.metal,false)
    s.rod(a.pt(.232,4.518),b.pt(.232,4.518),.048,0xffd6a2,s.m.lamp,false)
    if(i%7===0){
      const paving=rect(...mid.at(1),2.66,4.31,mid.yaw)
      s.ground(paving,.034,0xd8d2c4,s.m.granite)
    }
  }
  // Locate the two public doorways between columns and face the sign out
  // towards the approaches from the athletics stand and the academic core.
  const closest=(px:number,pz:number,door=false)=>sections.reduce((best,p,i)=>{
    if(door&&i%4!==2)return best
    return hypot(p.x-px,p.z-pz)<hypot(best.x-px,best.z-pz)?p:best
  },sections[0])
  const sign=closest(246,-109)
  nameplate(s,...sign.at(.39),sign.yaw)
  for(const [x,z] of [[246,-109],[272,-74],[347,-116]]){
    const p=closest(x,z,true)
    const [u,v]=p.at(-1.12)
    lobby(s,u,v,p.yaw,{title:'体育馆',description:'SPORTS HALL'},true)
  }
  poolRoof(s)
}
