import * as T from 'three'
import { type Site, type V3, tint } from './geometry.ts'
import { painted, type TimeUniforms } from './materials.ts'
import { sample } from './textures.ts'
import { datePalm } from './palms.ts'
import { PI, TAU, abs, sin, cos, random, ellipse, max, type Point, polar, lerp } from './plan.ts'

// The atlas is made from individual photographed leaves in tools/nursery.
// Bark, branches and lower forks are real geometry. At the tips we use
// short curved sprays with a separate pivot, droop and phase for each one.
function spray(tile:number,far=false){
  const flower=tile===6,leaf=tile===8
  const n=far||leaf?1:tile<4?3:2
  const g=new T.PlaneGeometry(1,1,n,n)
  const {position,uv}=g.attributes
  const normal=g.attributes.normal
  for(let i=0;i<position.count;i++){
    const t=uv.getY(i),u=uv.getX(i),x=u-.5
    const y=t-(tile<4?.15:flower||leaf?.5:.027)
    const curve=flower?-(y*y+x*x)*.33:tile<4?.19*(y*y+x*x):.26*(x*x+t*t*.5)
    position.setXYZ(i,x,y,leaf?0:-curve)
    const v=new T.Vector3(x*1.13,.39+.71*t,1).normalize()
    normal.setXYZ(i,v.x,v.y,v.z)
    uv.setXY(i,(tile%3+u)/3,(2-Math.floor(tile/3)+t)/3)
  }
  return g
}
const fan=Array.from({length:9},(_,i)=>spray(i))
const farFan=spray(0,true)

function palmLeaf(){
  const rand=random(236)
  const tone=(c:number,w:number)=>'#'+new T.Color(tint(c,w)).getHexString()
  return painted(384,1024,c=>{
    c.strokeStyle='#b9a969'
    c.lineWidth=9
    c.beginPath()
    c.moveTo(192,1024);c.lineTo(192,42);c.stroke()
    for(const side of [-1,1]){
      for(let i=0;i<85;i++){
        const t=i/85, y=889-t*844
        const length=(92+103*sin(PI*t**.73))*(1-.66*t*t)*(.67+.33*rand())
        const endX=192+length*side,endY=y-length*(rand()*.49+.365)-8
        const midX=192+length*.47*side,midY=y+(endY-y)*.61-12*rand()
        const shade=.41+.71*rand()
        const grain=c.createLinearGradient(192,y,endX,endY)
        grain.addColorStop(0,tone(0x67773c,shade))
        grain.addColorStop(.275,tone(0xb5c067,shade))
        grain.addColorStop(1,tone(0xe0df81,shade))
        c.fillStyle=grain
        c.beginPath()
        c.moveTo(192,y+7)
        c.quadraticCurveTo(midX,midY+6,endX,endY)
        c.quadraticCurveTo(midX,midY-4,192,y-3)
        c.fill()
        c.lineWidth=.93
        c.strokeStyle='rgba(235,241,187,.59)'
        c.beginPath();c.moveTo(192,y);c.quadraticCurveTo(midX,midY,endX,endY);c.stroke()
      }
    }
  })
}
function palmBlade(){
  const g=new T.PlaneGeometry(1,1,4,12)
  const {position,uv}=g.attributes
  for(let i=0;i<position.count;i++){
    const t=uv.getY(i),x=uv.getX(i)-.5
    position.setXYZ(i,x,.395*sin(PI*t*.85)-.26*t*t-Math.abs(x)*.35,t)
  }
  g.computeVertexNormals()
  return g
}

function leafMaterial(map:T.Texture,clock:TimeUniforms,palm=false){
  const mat=new T.MeshLambertMaterial({name:'Foliage',map,side:T.DoubleSide,alphaTest:.33,alphaToCoverage:true})
  mat.onBeforeCompile=shader=>{
    shader.uniforms.breeze=clock.elapsed
    shader.uniforms.sunset=clock.night
    shader.uniforms.sunVector=clock.toSun
    shader.vertexShader='uniform float breeze; varying float leafHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec3 centre=instanceMatrix[3].xyz;
      float stem=${palm?'uv.y':'max(0.,position.y)'};
      float phase=dot(centre,vec3(.57,.29,.72));
      float gust=sin(breeze*1.4+phase)+.44*sin(breeze*2.89+centre.y*2.+centre.x+stem*.8);
      transformed.x+=gust*stem*stem*${palm?'.032':'.046'};
      transformed.z+=stem*.02*sin(phase+breeze*1.74);
      leafHeight=clamp(stem,0.,1.);
    `)
    shader.fragmentShader=`
      uniform float sunset;
      uniform vec3 sunVector;
      varying float leafHeight;
    `+shader.fragmentShader.replace('#include <normal_fragment_begin>',`
      #include <normal_fragment_begin>
      vec3 up=mat3(viewMatrix)*vec3(0.,1.,0.);
      vec3 orient=normal*faceDirection;
      orient*=dot(orient,up)<-.19?-1.:1.;
      normal=normalize(orient+up*(.69+.48*leafHeight));
    `).replace('#include <color_fragment>',`
      vec3 dye=vColor.rgb;
      ${palm?'':`
        // Green foliage under the flower heads keeps its own hue.
        if(vMapUv.x>.666667&&vMapUv.y>.33333&&vMapUv.y<.66667){
          float petals=smoothstep(.84,1.29,diffuseColor.r/(diffuseColor.g+.0001));
          dye=mix(vec3(.8,.94,.73),dye*1.46,petals);
        }
      `}
      diffuseColor.rgb*=dye*mix(.55,1.24,leafHeight);
    `).replace('#include <opaque_fragment>',`
      vec3 toLight=mat3(viewMatrix)*sunVector;
      float back=pow(max(0.,-dot(toLight,normalize(vViewPosition))),3.);
      float edge=smoothstep(.01,.66,leafHeight);
      // A thin leaf also transmits oblique light from the back.
      float scatter=(.13+.61*back)*edge*(1.-sunset*.87);
      outgoingLight+=diffuseColor.rgb*vec3(1.2,1.02,.57)*scatter;
      outgoingLight+=diffuseColor.rgb*vec3(.14,.076,.04)*sunset;
      #include <opaque_fragment>
    `)
  }
  mat.customProgramCacheKey=()=>palm?'palm':'sprays'
  return mat
}

// Slightly fluted bases, with the trunk tapering into a thin central leader.
function taper(){
  const g=new T.CylinderGeometry(.31,1,1,12,6,true)
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){
    const t=p.getY(i)+.5
    const a=Math.atan2(p.getX(i),p.getZ(i))
    const r=(1+.24*Math.exp(-t*12))*(1+.052*cos(5*a+t*3.))
    p.setXYZ(i,p.getX(i)*r+.13*sin(t*TAU),p.getY(i),p.getZ(i)*r+.2*sin(t*PI))
  }
  g.computeVertexNormals()
  return g
}
// Patches of lime wash at the base of the avenue trees retain the bark
// normal map. Break the paint line with the grain of the underlying scan.
function limewash(s:Site){
  const bark=s.m.bark,prepare=bark.onBeforeCompile
  const key=bark.customProgramCacheKey()
  bark.customProgramCacheKey=()=>key+' lime'
  bark.onBeforeCompile=(shader,renderer)=>{
    prepare.call(bark,shader,renderer)
    shader.fragmentShader=shader.fragmentShader.replace('#include <roughnessmap_fragment>',`
      float chalk=smoothstep(.1,.26,fieldPosition.y)*(1.-smoothstep(1.05,1.093,fieldPosition.y+.068*patchwork));
      float broken=smoothstep(.007,.081,diffuseColor.r);
      vec3 lime=vec3(.621,.565,.473)*(.79+.221*luminance);
      diffuseColor.rgb=mix(diffuseColor.rgb,lime,broken*chalk*.92);
      #include <roughnessmap_fragment>
    `)
  }
}

const trunkShape=taper()
const fork=new T.CylinderGeometry(.54,1,1,6,1,true)
const twig=new T.CylinderGeometry(.36,1,1,4,1,true)
const palmTrunk=datePalm()
const blade=palmBlade()
export class Plants {
  private rng=random(10125)
  private groundRng=random(813)
  private leaves:T.MeshLambertMaterial
  private palmLeaves:T.MeshLambertMaterial
  constructor(private s:Site) {
    const clock=s.m.uniforms
    limewash(s)
    this.leaves=leafMaterial(sample('forest_diff'),clock)
    this.palmLeaves=leafMaterial(palmLeaf(),clock,true)
  }
  grove(x:number,z:number,h:number){
    const rng=this.groundRng,a=rng()*PI
    for(let k=0;k<3;k++){
      this.s.instance(farFan,this.leaves,tint(0x93b582,.67+rng()*.33),x,-h*.09,z,h*1.78,h*1.34,h*.52,a+k*PI/3,0,0,false)
    }
  }
  // Independent placement keeps the tree canopy unchanged when planting a roof.
  balcony(x:number,y:number,z:number,yaw:number,width:number,bloom=false){
    const rng=random(Math.floor(x*1279+y*4088-z*6563))
    for(let j=0;j<7;j++){
      const a=yaw+j*2.399
      const size=.47+.29*rng()
      const u=width*(rng()-.5)
      const v=rng()*.27-.135
      this.s.instance(fan[4],this.leaves,tint(0xc3d69d,.68+.52*rng()),
        x+cos(yaw)*u+sin(yaw)*v,y,z-sin(yaw)*u+cos(yaw)*v,
        size,size*(.55+.42*rng()),size,a,.3+.71*rng(),.1,false)
      if(bloom&&j%2===0){
        this.s.instance(fan[5],this.leaves,j===2?0xed4979:0xffb1aa,
          x+cos(yaw)*u,y+.12,z-sin(yaw)*u,.59,.42,.5,a,.25,0,false)
      }
    }
  }
  palm(x:number,z:number,h:number){
    const {s,rng}=this
    const size=h/7
    const r=.266*size
    const local=random(Math.floor((x+531)*1481+z*14897))
    s.instance(palmTrunk,s.m.palmBark,0xfff9f5,x,h/2,z,r,h,r,TAU*local())
    s.collision.circle(x,z,r*1.12,h+.2)
    s.map('tree',ellipse(x,z,1.44,1.44,10))
    s.shade(x,z,4,4,.155)
    s.shade(x,z,1.8,1.8,.048)
    s.sphere(x,h-.145,z,r*1.15,.451,r*1.15,0x655431)
    for(let j=0;j<32;j++){
      const seed=j<22?rng:local
      const a=j*2.4+seed()*.17,t=j/32,len=(2.97+seed()*.84)*size**.6*(1.-.307*t**4)
      const gain=.74+.56*seed()
      const col=t<.12?0xa4a055:t<.46?0x9aa961:0xbccd85
      const pitch=.772-t*1.92+.204*(local()-.5)
      const reach=.71+.248*local()
      const y=h-.447+t*.64
      s.instance(blade,this.palmLeaves,tint(col,gain),x,y,z,len*.32,len*.643,len,a,pitch,local()*.48-.24)
      s.rod([x,y-.14,z],[x+sin(a)*reach,y+.067+(.58-pitch)*reach,z+cos(a)*reach],
        .052,t<.28?0x887149:0x9a9d55,s.m.faces,false,fork)
    }
    for(let j=0;j<13;j++){
      const angle=TAU*j/13
      this.rushes(x+r*1.55*sin(angle),z+r*1.55*cos(angle),.183+.168*local(),.03)
    }
  }
  private support(x:number,z:number,top:V3,r:number,angle:number){
    const s=this.s
    const centre:V3=[x+(top[0]-x)*(1.34/top[1]),1.34,z+(top[2]-z)*(1.34/top[1])]
    const ring=r*(1-.76*1.34/top[1])
    s.cylinder(...centre,ring*1.13,.122,0x324a42,ring*1.15,0,s.m.metal,false)
    for(let k=0;k<3;k++){
      const a=angle+k*TAU/3
      const [u,v]=polar(.746,a,x,z)
      const tip:V3=[centre[0]+ring*sin(a),1.34,centre[2]-ring*cos(a)]
      s.rod([u,.049,v],tip,.025,0x315346,s.m.metal)
      s.cylinder(u,.205,v,.029,.393,0x52473a,.029,0,s.m.timber,false)
      s.cylinder(u,.195,v,.034,.039,0x263d36,.034,0,s.m.metal,false)
      s.collision.circle(u,v,.052,.42)
    }
  }
  tree(x:number,z:number,h:number,flower=false,distant=false) {
    const {s,rng}=this
    const size=h/7,r=.164*size
    const seed=rng()*TAU,wide=.81+.32*rng(),tiered=rng()<.39
    const type=flower?3:tiered?1:rng()<.38?2:0
    const green=type===2?0xb4cd94:tiered?0xfff7a5:type===3?0xf2cbae:0xc8e6b4
    const leanX=(rng()-.5)*.51*size,leanZ=(rng()-.5)*.47*size
    const top:V3=[x+leanX,h*.81,z+leanZ]
    s.rod([x,-.06,z],top,r,0x857265,s.m.bark,true,trunkShape)
    s.collision.circle(x,z,r+.05,h*.56)
    if(!distant)s.map('tree',ellipse(x,z,h*.28,h*.28,10))
    s.shade(x,z,h*.97,h*.96,.148)
    if(!distant){
      s.shade(x,z,2.05,2.05,.152)
      if(h<7.63&&(z>-.8||z< -60?seed<2.4:abs(x)>9)){
        this.support(x,z,top,r,seed)
      }
      // Slightly recessed mulch and fresh planting around the root ball.
      if(z< -47||z>5){
        s.cylinder(x,.028,z,r*3.9,.072,0x67472d,r*3.9,0,s.m.bark,false)
        for(let i=0;i<13;i++){
          const [u,v]=polar((2.41+.67*cos(8*i))*r,seed+i*2.399,x,z)
          this.rushes(u,v,.145+.074*sin(3*i+seed),.052)
        }
      }
    }
    const count=distant?9:tiered?15:13
    for(let j=0;j<count;j++){
      const t=j/(count-1)
      const a=seed+2.4*j+.64*(rng()-.5)
      const row=tiered?Math.floor(t*3.95)/3:t
      const base=.36+.336*row+.068*rng()
      const up=(tiered?.081:.155)+rng()*.081
      const radial=h*wide*(.135+.136*(1-t))*(.82+.32*rng())
      const start:V3=[x+leanX*base/.81,h*base,z+leanZ*base/.81]
      const mid:V3=[start[0]+radial*.48*sin(a-.3),h*(base+up*.5),start[2]+radial*.48*cos(a-.3)]
      const end:V3=[start[0]+radial*sin(a),h*(base+up),start[2]+radial*cos(a)]
      const dark=0x745f4f
      s.rod(start,mid,r*(.456-.218*t),dark,s.m.bark,true,fork)
      s.rod(mid,end,r*(.304-.13*t),dark,s.m.bark,true,fork)
      const ends=distant?1:3
      for(let k=0;k<ends;k++){
        const yaw=a+(k===0?0:k===1?-1:1)*(.71+.73*rng())
        let tip=end
        if(k>0){
          const span=h*(.074+.063*rng())
          tip=[mid[0]+span*sin(yaw),mid[1]+h*(.027+.086*rng()),mid[2]+span*cos(yaw)]
          s.rod(mid,tip,r*.179,0x604f42,s.m.solid,false,twig)
        }
        const cards=distant?3:2
        for(let q=0;q<cards;q++){
          const scale=h*(distant?.51:k?.275:.351)*(.82+.38*rng())
          const az=yaw+(q%2?1:-1)*(.15+.69*rng())
          const slope=(q===0?.16:.95)+(tiered?.296:0)+.74*rng()-.24*t
          const tile=flower&&rng()<.33?0:type
          const brightness=(.58+.42*row)*(.72+.47*rng())
          s.instance(distant?farFan:fan[tile],this.leaves,tint(green,brightness),...tip,scale,scale*.84,scale*.59,az,slope,rng()-.5,!distant&&q===0)
        }
      }
    }
    if(!distant){
      for(let j=0;j<7;j++){
        const a=seed+j*2.4
        const [u,v]=polar(.16+.66*rng(),a,x,z)
        s.instance(fan[type],this.leaves,tint(green,.93+.21*rng()),u,h*(.8+.052*rng()),v,2.42*size,1.75*size,1.1*size,a,.47+rng(),.35,false)
      }
      for(let i=0;i<16;i++){
        const [u,v]=polar((rng()**1.75*3.65+.26)*size,rng()*TAU,x,z)
        const y=s.collision.floorHeight(u,v)
        if(y<.084&&!s.collision.blocked(u,v,.11,.075)){
          const l=.049+.085*rng()
          s.instance(fan[8],this.leaves,flower&&i%3===1?0xff7965:0xf1b46c,u,y+.002,v,l*.51,l,l,rng()*PI,-PI/2,0,false)
        }
      }
    }
  }
  bush(x:number,z:number,scale:number,y=.14,color=0x69a037){
    const {s,rng}=this
    const a=rng()*PI
    const pigment=new T.Color(color).lerp(new T.Color(0xd8dbb9),.61).getHex()
    s.shade(x,z,scale*1.62,scale*1.46,y+.007,a,0x282719)
    for(let j=0;j<9;j++){
      const heading=a+j*2.39996
      const d=j<3?.068:.22
      const width=scale*(.813+.38*rng()),h=scale*(.49+.29*rng())
      const gain=(j<3?.88:.6)+rng()*.41
      s.instance(fan[4],this.leaves,tint(pigment,gain),x+sin(heading)*scale*d,y,z+cos(heading)*scale*d,width,h,h,heading,j<3?.16:.52+rng()*.44,.38*rng()-.19,false)
    }
  }
  rushes(x:number,z:number,h:number,y=.066){
    const a=this.groundRng()*TAU
    for(let i=0;i<3;i++){
      this.s.instance(fan[7],this.leaves,0xefe7ac,x,y,z,h*1.21,h,h,a+i*1.047,.25,.1,false)
    }
  }
  flower(x:number,z:number,a:number,w:number,h:number,col:number,base=.1){
    const {s,rng}=this
    for(let j=0;j<3;j++)s.instance(fan[5],this.leaves,col,x,base,z,w,h,h*.53,a+j*1.047,rng()*.42,0,false)
    // Tip the near flowers upward, with a side view and a distinct corolla
    // visible from the bridge above. Keep every stem on the bed itself.
    for(let j=0;j<19;j++){
      const u=(rng()-.5)*w*.78,v=(rng()-.5)*w*.43
      const px=x+u*cos(a)+v*sin(a),pz=z+v*cos(a)-u*sin(a)
      const d=.06+.083*rng(),top=base+h*(.71+.29*rng())-.12*Math.abs(u)
      const angle=rng()*TAU
      const tip:V3=[px+sin(angle)*.04,top,pz+cos(angle)*.04]
      s.rod([px,base+h*.38,pz],tip,.0052,0x649046,s.m.solid,false,twig)
      s.instance(fan[6],this.leaves,tint(col,.93+.33*rng()),...tip,d,d,d,angle,-1.46+.88*rng(),rng()*.8,false)
    }
  }
  flowerPath(path:Point[],width:number,col:number,h=.54,base=.15){
    for(let i=1;i<path.length;i++){
      const [x,z]=path[i-1], [u,v]=path[i]
      const n=max(1,Math.round(Math.hypot(u-x,v-z)/(.72*width)))
      const a=Math.atan2(z-v,u-x)
      for(let j=0;j<n;j++) {
        const f=(j+.5)/n
        this.flower(lerp(x,u,f),lerp(z,v,f),a,width,h*(.86+.38*this.rng()),col,base)
      }
    }
  }
  circlePlant(x:number,z:number,r:number,y:number) {
    for(let j=0;j<13;j++){
      const [px,pz]=polar(r*.8,j/13*TAU,x,z)
      this.bush(px,pz,r*.45,y)
    }
  }
}
