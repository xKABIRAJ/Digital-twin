import { type Site, rotated, type V3, mapLayers } from './geometry.ts'
import { painted } from './materials.ts'
import { places, cos, sin, PI, atlas, campusBearing } from './plan.ts'

type Directory=[x:number,z:number,yaw:number,here:string,destinations:string[]]
const boards:Directory[]=[
  [6.31,19.49,-.23,'plaza',['admin','hub','activity']],
  [-6.98,-24.33,.28,'admin',['hub','library','west']],
  [-7.92,-61.39,.86,'canal',['plaza','hub','east']],
  [8.86,-166,-1.89,'library',['library','hub','sports']],
  [44.78,-88.29,-1.61,'east',['hub','activity','sports']],
  [-40.47,-159.52,1.61,'west',['library','hub','gate']],
  [80.56,8.26,-.03,'activity',['admin','plaza','sports']],
  [118.86,-81.32,-.61,'east',['sports','gym','plaza']],
  [241.16,-172.31,-1.24,'sports',['gym','east','residence']],
  [235.63,-96.18,-1.54,'gym',['sports','residence','east']],
  [10.91,55.17,-.11,'gate',['plaza','activity','gym']],
  [128.14,-6.72,-.917,'residence',['activity','sports','plaza']],
]

// Draw the campus plan from the actual floor outlines. Both the route arrows
// and the red location dot are recalculated for each face of a sign.
function directory(s:Site,x:number,z:number,yaw:number,here:string,targets:string[]){
  const point=(id:string)=>places.find(spot=>spot.id===id)!
  return painted(384,896,c=>{
    c.fillStyle='#1a344d';c.fillRect(0,0,384,896)
    c.fillStyle='#e5b358';c.fillRect(22,24,12,82)
    c.fillStyle='#f5f7f3';c.font='bold 35px "PingFang SC","Microsoft YaHei",sans-serif'
    c.fillText(point(here).name,54,63,303)
    c.font='500 18px Arial';c.fillText(point(here).en.toUpperCase(),55,93,307)
    c.fillStyle='#dfe5e4';c.fillRect(24,133,338,344)
    c.save()
    c.beginPath();c.rect(24,133,338,344);c.clip()
    c.translate(193,305);c.scale(338/atlas.width,338/atlas.width)
    c.translate(-atlas.x,-atlas.z);c.rotate(campusBearing)
    const colors={lawn:'#a7bf91',canal:'#74b1cd',building:'#fffdf5',bridge:'#cec6b3',deck:'#dbca9f',court:'#4598bd',track:'#c59478',path:'#eee9de',road:'#ccd1cf'}
    for(const kind of mapLayers)for(const feature of s.features){
      if(kind==='tree'||feature.kind!==kind)continue
      const {outline}=feature
      c.fillStyle=colors[kind]
      c.beginPath()
      for(const [u,v] of outline)c.lineTo(u,v)
      c.closePath();c.fill()
      if(kind==='building'){c.strokeStyle='#9ba6ac';c.lineWidth=.95;c.stroke()}
    }
    c.fillStyle='#ec633d';c.strokeStyle='#fff';c.lineWidth=3
    c.beginPath();c.arc(x,z,8.9,0,2*PI);c.fill();c.stroke()
    c.restore()
    c.fillStyle='#1c4056';c.font='bold 21px Arial';c.fillText('N',330,164)
    for(const [i,name] of targets.entries()){
      const item=point(name),[a,b]=item.center
      const right=(a-x)*cos(yaw)-(b-z)*sin(yaw)
      const forward=-(a-x)*sin(yaw)-(b-z)*cos(yaw)
      const y=508+i*97
      c.fillStyle='#668292';c.fillRect(26,y,333,1)
      c.fillStyle='#f8f6ea'
      c.font='bold 31px "PingFang SC","Microsoft YaHei",sans-serif';c.fillText(item.name,31,y+43,240)
      c.font='18px Arial';c.fillText(item.en,32,y+72,244)
      c.save();c.translate(327,y+46);c.rotate(Math.round(Math.atan2(right,forward)*4/PI)*PI/4)
      c.strokeStyle='#f8db9f';c.lineWidth=5;c.lineCap='round';c.lineJoin='round';c.beginPath()
      c.moveTo(0,19);c.lineTo(0,-19);c.lineTo(-15,-4);c.moveTo(0,-19);c.lineTo(15,-4);c.stroke()
      c.restore()
    }
    c.fillStyle='#c5cfd4';c.fillRect(29,818,326,1);c.font='bold 19px Arial'
    c.fillText('HKUST (GZ)',29,865);c.font='14px Arial';c.fillText('CAMPUS GUIDE',246,865,109)
  })
}

export function wayfinding(s:Site){
  for(const [x,z,yaw,here,targets] of boards){
    const at=(a:number,y:number,b:number):V3=>{
      const [u,v]=rotated(x,z,a,b,yaw)
      return [u,y,v]
    }
    s.collision.box(x,z,.86,.236,2.17,yaw)
    s.shade(x,z,1.51,1.44,.083,yaw,0x4b4134)
    s.box(x,.126,z,.891,.252,.334,0x817e74,yaw,s.m.stone)
    s.box(x,1.164,z,.798,1.934,.134,0x263543,yaw,s.m.metal)
    s.box(x,2.15,z,.846,.067,.18,0xbda580,yaw,s.m.metal)
    for(const sign of [-1,1]){
      s.box(...at(.393*sign,1.174,0),.038,1.885,.163,0x836d50,yaw,s.m.metal)
      s.box(...at(0,2.109,sign*.081),.738,.024,.018,0xffe3ae,yaw,s.m.lamp,false)
      const angle=yaw+(sign<0?PI:0)
      s.label(directory(s,x,z,angle,here,targets),...at(0,1.235,sign*.069),.733,1.709,angle,true)
    }
    s.lightPool(x,z,2.9,1.76,.074,yaw)
  }
}
