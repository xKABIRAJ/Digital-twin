import * as T from 'three'
import type { Plants } from './plants.ts'
import { Site, type V3 } from './geometry.ts'
import { carvedStone } from './relief.ts'
import { painted } from './materials.ts'
import { PI, TAU, arc, ellipse, polar, sector, sin, cos, type Point } from './plan.ts'

function fin(path:T.Shape,depth:number,material:T.Material) {
  const geo=new T.ExtrudeGeometry(path,{depth,bevelEnabled:true,bevelSegments:4,steps:1,bevelSize:.038,bevelThickness:.05,curveSegments:36})
  geo.translate(0,0,-depth/2)
  const mesh=new T.Mesh(geo,material)
  mesh.castShadow=mesh.receiveShadow=true
  return mesh
}

// A relief on the plinth catches the light at grazing angles. The engraving
// is drawn in the stone's own cylindrical UVs and wraps around its back seam.
function plinth(s:Site){
  const mat=carvedStone(s.m.stone.map!)
  const relief=new T.Mesh(new T.CylinderGeometry(2.68,2.68,.665,160,1,true),mat)
  relief.position.y=.668
  relief.rotation.y=-PI/16
  relief.castShadow=relief.receiveShadow=true
  s.root.add(relief)
  s.cylinder(0,.656,0,2.65,.683,0x65605c)
  for(const [r,y,h,c] of [[2.95,.222,.08,0x647178],[2.82,.28,.085,0x364043],
    [2.72,.331,.036,0xa19b88],[2.704,1.031,.08,0xd4d1bd],[2.31,1.088,.042,0x2b343b],
    [2.18,1.12,.037,0x8c7862],[2.004,1.145,.022,0x373334]]){
    s.cylinder(0,y,0,r,h,c,r,0,s.m.stone)
  }
  s.cylinder(0,.302,0,2.86,.019,0xffbd66,2.86,0,s.m.lamp)
}

function enamel(color:number){
  const mat=new T.MeshPhongMaterial({name:'Baked enamel',color,specular:0xffb998,shininess:83})
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec3 view=normalize(vViewPosition);
      float rim=pow(1.-clamp(dot(view,normal),0.,1.),3.);
      vec3 reflected=inverseTransformDirection(reflect(-view,normal),viewMatrix);
      float sky=smoothstep(-.25,.46,reflected.y);
      outgoingLight+=vec3(.04,.018,.013)*sky+vec3(.14,.094,.083)*rim;
      #include <opaque_fragment>
    `)
  }
  return mat
}

export function redBird(s:Site) {
  const group=new T.Group()
  group.name='Red Bird Sundial'
  const red=enamel(0xb7081c),scarlet=enamel(0xdb0c1a)
  const wing=new T.Shape()
  wing.moveTo(-2.69,3.95)
  wing.bezierCurveTo(-3.47,2.14,-2.05,.04,-.07,0)
  wing.bezierCurveTo(1.99,-.04,3.5,2.09,2.69,3.95)
  wing.bezierCurveTo(2.37,2.49,1.16,1.91,0,1.91)
  wing.bezierCurveTo(-1.16,1.91,-2.37,2.49,-2.69,3.95)
  group.add(fin(wing,1.05,red))
  // Orthogonal curved blade. Its tall end is behind the equatorial dial face.
  const needle=new T.Shape()
  needle.moveTo(-1.88,3.37)
  needle.bezierCurveTo(-2.04,1.89,-1.02,.01,-.12,.005)
  needle.bezierCurveTo(2.48,.06,2.41,2.22,2.04,4.47)
  needle.bezierCurveTo(1.66,6.73,1.12,8.06,2.51,10.75)
  needle.bezierCurveTo(.65,8.93,.82,6.92,1.1,4.49)
  needle.bezierCurveTo(1.35,2.54,.84,1.86,.01,1.83)
  needle.bezierCurveTo(-.71,1.78,-1.45,2.32,-1.88,3.37)
  const gnomon=fin(needle,.25,scarlet)
  gnomon.rotation.y=PI/2
  group.add(gnomon)
  group.position.y=1.146
  group.rotation.y=.247
  group.scale.setScalar(.661)
  s.root.add(group)
  const world=(x:number,y:number,z:number):V3=>{
    const p=new T.Vector3(x,y,z).applyMatrix4(group.matrix)
    return [p.x,p.y,p.z]
  }
  group.updateMatrix()
  s.rod(world(0,3.34,1.88),world(0,4.93,-1.14),.024,0xd4c5a4)
  const dial=painted(1536,256,c=>{
    c.strokeStyle=c.fillStyle='#fff1d5'
    c.textAlign='center'
    c.font='bold 91px Georgia'
    for(let i=0;i<=72;i++){
      const x=37+i*20.3
      if(i%6===0)c.fillText(String(6+i/6),x,168)
      c.fillRect(x,0,i%6===0?4:2,i%6===0?67:37)
      c.fillRect(x,201,i%6===0?4:2,i%6===0?55:30)
    }
  })
  const face=new T.PlaneGeometry(1,1,90,1)
  const position=face.attributes.position
  const bezier=new T.CubicBezierCurve(new T.Vector2(0,1.91),new T.Vector2(1.16,1.91),new T.Vector2(2.37,2.49),new T.Vector2(2.69,3.95))
  for(let i=0;i<position.count;i++){
    const u=position.getX(i)*2,v=position.getY(i)
    const p=bezier.getPointAt(Math.abs(u))
    position.setXYZ(i,p.x*Math.sign(u),p.y+.045,-v*1.05)
  }
  face.computeVertexNormals()
  const marks=new T.Mesh(face,new T.MeshBasicMaterial({map:dial,transparent:true,side:T.DoubleSide,alphaTest:.1}))
  group.add(marks)
  s.collision.circle(0,0,2.97,12)
  s.lightPool(0,0,12,12,.27,0,0xf77038)
  return {red,scarlet}
}

export function plaza(s:Site,p:Plants) {
  const stone=0xc2bbb1, slate=0x64747b
  // The plaza stepping, reflecting basin and four walkways are separate volumes.
  s.water.floor(ellipse(0,0,13.37,13.37,164),.067,0xffffff)
  s.map('canal',ellipse(0,0,13.37,13.37))
  s.cylinder(0,.07,0,8.57,.22,slate)
  s.ground(ellipse(0,0,8.55,8.55,144),.184,0xffffff,s.m.granite)
  s.map('path',ellipse(0,0,8.55,8.55))
  for(const r of [3.13,4.3,5.52,6.8,8.2]){
    s.line(arc(r,0,TAU,0,0,146),.19,.014,.088,0x717a7b,s.m.solid,false,false)
  }
  for(let i=0;i<40;i++){
    const t=i*TAU/40
    s.segment(polar(3.2,t),polar(8.35,t),.19,.011,.035,slate,s.m.solid,false)
    const [x,z]=polar(7.52,t)
    s.box(x,.202,z,.215,.025,.205,slate,-t,s.m.solid,false)
  }
  plinth(s)
  // Curved seating faces inwards. The two sight lines on each axis remain
  // completely open from one end of the plaza to the other.
  for(let i=0;i<4;i++){
    const a=PI/4+i*PI*.5
    for(let j=0;j<3;j++){
      const r=6.52+.59*j
      const pts=sector(r,r+.59,a-.409,a+.409)
      const top=.435+j*.226
      s.slab(pts,.188,top-.188,0x57636b,0x313c45)
      s.line(arc(r,a-.409,a+.409),top-.025,.053,.058,0x92938e,s.m.solid,false,false)
      s.line(arc(r+.03,a-.4,a+.4),top-.083,.026,.041,0xffbd77,s.m.lamp,false,false)
      for(let k=-3;k<=3;k++)s.segment(polar(r,a+k*.108),polar(r+.59,a+k*.108),top+.002,.004,.013,0x293137,s.m.solid,false)
    }
    s.collision.path(sector(6.52,8.3,a-.41,a+.41),.89,.08)
    const start=a-PI/4+(i%2?.176:.219),end=a+PI/4-(i%2?.219:.176)
    for(let j=0;j<=111;j++){
      const angle=start+(end-start)*j/111
      const [x,z]=polar(13.883+.075*sin(j*2.38),angle)
      p.rushes(x,z,.422+.087*sin(j*5.6)+.061*cos(j*1.39),.046)
    }
  }
  s.line(arc(13.59,0,TAU,0,0,168),.062,.12,.52,stone,s.m.solid,false,false)
  s.line(arc(13.3,0,TAU,0,0,168),.078,.031,.061,0xffdf95,s.m.lamp,false,false)
  for(let i=0;i<4;i++){
    const a=PI*.5*i,[x,z]=polar(11,a)
    const width=i%2===0?4.74:3.22
    const road:Point[]=[]
    for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]])road.push([x+u*width*.5*cos(a)-v*2.9*sin(a),z+v*2.9*cos(a)+u*width*.5*sin(a)])
    s.ground(road,.19,0xfdfbf8,s.m.granite)
    s.map('bridge',road)
    for(const sign of [-1,1]){
      const u=x+sign*(width/2-.04)*cos(a),v=z+sign*(width/2-.04)*sin(a)
      s.box(u,.121,v,.12,.15,5.69,0x96938e,-a)
      s.box(u,.20,v,.055,.025,5.69,0xffda92,-a,s.m.lamp,false)
    }
    const cutA=Math.asin((width/2-.15)/13.3),cutB=Math.asin(((i%2===0?3.22:4.74)/2-.15)/13.3)
    const at=(r:number)=>arc(r,a+Math.asin(13.3*sin(cutA)/r),a+PI/2-Math.asin(13.3*sin(cutB)/r))
    s.collision.path([...at(13.28),...at(8.6).reverse()],.23,.07)
    const [lx,lz]=polar(3.15,a)
    s.cylinder(lx,.207,lz,.13,.026,0xffc263,.13,0,s.m.lamp,false)
  }
  for(const r of [14.02,14.48,16.15,19.7,20.15,25.5])s.ground(sector(r,r+(r===14.48?.28:.087),0,TAU-.0001),.023,r===14.48?0xa7a29a:0xbcb5a9)
  return redBird(s)
}
