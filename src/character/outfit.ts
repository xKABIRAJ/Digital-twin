import * as T from 'three'
import { neckline, shoulderStrap } from './straps.ts'
import { sneakers } from './denim.ts'
import { hand } from './portraits.ts'
import { thigh, shin } from './gait.ts'
import { PI, clamp, cos, sin } from '../world/plan.ts'
import { painted } from '../world/materials.ts'
import { Part, joint, type XYZ } from './mesh.ts'
import { pants, fleece, navy, white, skin, stitch, chrome, cotton } from './finish.ts'

export function legs(body:T.Bone,side:number,mat:T.Material,b:Part){
  const hip=joint(body,side*.095,0,0)
  const knee=joint(hip,0,-thigh,0)
  const ankle=joint(knee,0,-shin,0)
  sneakers(ankle,side)
  if(!b.look.sport){
    b.cloth(0x323a43,[[-shin-.037,.039,.046],[-shin+.021,.036,.041],[-shin+.108,.042,.045]],undefined,undefined,cotton)
    b.attach(knee,mat)
    return {hip,knee,ankle}
  }
  b.cloth(pants,[[-.305,.092,.093],[-.268,.098,.104],[-.07,.103,.12],[.051,.094,.121]])
  b.stroke(fleece,[side*.094,-.297,0],[side*.102,-.012,0],.009)
  b.attach(hip,mat)
  b.cloth(skin,[[-.655,.038,.04,.012],[-.635,.047,.05,.013],[-.58,.06,.069,.02],[-.517,.058,.062,.012],
    [-.466,.05,.055],[-.432,.054,.058,-.003],[-.404,.057,.058,-.003],[-.377,.055,.059],
    [-.329,.067,.072],[-.256,.077,.081],[-.145,.085,.092]])
  b.flex(hip,knee,mat,-1)
  b.cloth(white,[[-.45,.041,.05],[-.381,.039,.042],[-.302,.044,.047,.006],[-.23,.055,.055,.012],[-.189,.061,.063,.015]],undefined,undefined,cotton)
  b.cloth(fleece,[[-.226,.058,.059,.013],[-.206,.061,.062,.016]])
  b.attach(knee,mat)
  return {hip,knee,ankle}
}

export function arm(torso:T.Bone,side:number,mat:T.Material,b:Part) {
  const shoulder=joint(torso,.191*side,.425,.001)
  const elbow=joint(shoulder,0,-.307,.002)
  const sleeve=b.look.jacket?(b.look.variant===0?0x99403d:0xf5edda):fleece
  if(b.look.tee){
    b.cloth(fleece,[[-.169,.074,.08],[-.117,.077,.084],[-.045,.075,.084],[.008,.071,.076],[.042,.063,.066],[.061,.043,.049],[.072,.022,.025],[.074,.001,.002]])
    b.cloth(navy,[[-.174,.075,.081],[-.156,.076,.082]])
    b.attach(shoulder,mat)
    b.cloth(skin,[[-.578,.031,.033],[-.541,.033,.037],[-.459,.04,.046],
      [-.395,.049,.054],[-.356,.05,.055],[-.329,.045,.05,.002],[-.305,.044,.049,.004],
      [-.273,.046,.049],[-.198,.053,.059],[-.11,.061,.062],[-.055,.063,.067]])
  }else{
    b.cloth(sleeve,[[-.547,.046,.045],[-.526,.061,.062],[-.513,.068,.067],[-.487,.065,.061],
      [-.463,.072,.07,.004],[-.45,.068,.065,.003],[-.389,.076,.074,.01],[-.374,.068,.068,.01],
      [-.353,.074,.073,.008],[-.322,.068,.07,.004],[-.301,.066,.071,.006],[-.274,.071,.07],
      [-.254,.068,.065],[-.22,.076,.076],[-.181,.077,.078],[-.119,.078,.082],
      [-.085,.078,.079],[-.022,.075,.08],[.031,.063,.064],[.057,.05,.051],[.073,.009,.011]],undefined,undefined,cotton)
    for(const y of [-.149,-.187])b.cloth(b.look.jacket?fleece:navy,[[y,.081,.085],[y+.015,.082,.086]])
    if(b.look.hero){
      b.thread(0xb3afa7,[[side*.025,.06,.025],[side*.069,.005,.027],[side*.076,-.082,.022],[side*.073,-.205,.021]],.002)
      b.thread(0xb5af9d,[[side*.067,-.33,.019],[side*.071,-.362,.024],[side*.067,-.434,.024],[side*.063,-.508,.015]],.002)
      if(side===-1){
        b.oval(navy,[-.077,-.063,0],[.007,.041,.041])
        b.oval(0xdf9e49,[-.082,-.063,0],[.005,.029,.03])
        b.box(navy,[-.086,-.064,0],[.004,.036,.008],.002,[.53,0,0])
      }
    }
  }
  b.flex(shoulder,elbow,mat)
  if(b.look.tee){
    if(side===-1)b.cloth(navy,[[-.25,.04,.044],[-.223,.041,.045]])
  }else{
    b.cloth(stitch,[[-.266,.045,.045],[-.258,.051,.051],[-.224,.054,.054]])
    if(b.look.jacket)b.cloth(sleeve,[[-.249,.053,.053],[-.239,.054,.054]],undefined,undefined,cotton)
    if(b.look.hero)b.cloth(0xaaa393,[[-.256,.052,.052],[-.253,.052,.052]])
  }
  hand(elbow,b.look,side)
  if(b.look.hero&&side===-1){
    b.cloth(0x273549,[[-.282,.043,.043],[-.26,.044,.044]])
    b.box(0x3e4c58,[side*.041,-.271,0],[.019,.036,.037],.008,undefined,chrome)
    b.box(0x16232b,[side*.051,-.271,0],[.005,.029,.031],.004)
  }
  b.attach(elbow,mat)
  return {shoulder,elbow}
}

// Make each student's outfit recognisable in silhouette as well as by colour.
function varsity(b:Part){
  const trim=b.look.variant===0?0x983c39:0xffdd8c
  b.cloth(trim,[[.501,.194,.143],[.541,.118,.117],[.562,.105,.107]])
  b.cloth(fleece,[[.518,.173,.14],[.53,.148,.132]])
  b.cloth(trim,[[-.02,.25,.171],[-.005,.252,.171]])
  b.thread(trim,[[0,.015,-.169],[0,.079,-.181],[0,.218,-.175],[0,.353,-.178],[0,.44,-.165],[0,.514,-.141]],.011)
  for(let j=0;j<6;j++){
    const y=.061+j*.08
    b.oval(0xe7e0c3,[0,y,y>.43?-.171:-.19],[.012,.012,.008],undefined,chrome)
  }
  for(const side of [-1,1]){
    b.stroke(trim,[side*.079,.064,-.167],[side*.166,.151,-.128],.013)
    b.stroke(0x29364a,[side*.079,.064,-.174],[side*.166,.151,-.136],.006)
  }
  b.box(trim,[-.099,.361,-.163],[.069,.081,.012],.006,[0,.26,0])
  b.box(fleece,[-.099,.361,-.17],[.057,.066,.011],.006,[0,.26,0])
  b.stroke(trim,[-.099,.381,-.18],[-.099,.341,-.18],.004)
  b.stroke(trim,[-.116,.369,-.177],[-.099,.341,-.18],.005)
  b.stroke(trim,[-.083,.369,-.181],[-.099,.341,-.18],.005)
}

function pocket(b:Part){
  const surface=(u:number,v:number):XYZ=>{
    const across=u*2-1,opening=clamp((v-.35)/.65,0,1)
    const width=.174-.084*sin(opening*1.37)
    const x=across*width
    const y=.053+.157*v+.008*across**2+.0024*cos(3*across+v*5)
    const curve=Math.sqrt(1-(x/.259)**2)
    const corner=sin(v*PI)*sin(u*PI)
    const drape=(.017+.004*sin(11*u+v*3)+.003*sin(7*v-27*u))*corner
    const z=-(.174+.006*(1-v))*curve-.007-drape
    return [x,y,z]
  }
  b.panel(fleece,surface,28,18,cotton)
  const seam=(point:(t:number)=>XYZ,width:number)=>{
    const path=Array.from({length:19},(_,i)=>point(i/18))
    b.thread(0xc6bbaa,path,width,cotton)
    b.thread(0xe9e0ce,path.map(([x,y,z])=>[x,y+.001,z-width*.69]),width*.87,cotton)
  }
  for(const u of [0,1]){
    seam(t=>surface(u,t*.369),.002)
    seam(t=>surface(u,.348+.652*t),.006)
    seam(t=>surface(u?.961:.039,.35+.635*t),.0013)
  }
  seam(t=>surface(t,.011),.0026)
  seam(t=>surface(t,.99),.0025)
}

function lanyard(b:Part){
  for(const side of [-1,1]){
    b.thread(navy,[[side*.102,.54,-.066],[side*.114,.464,-.145],[side*.08,.393,-.181],[0,.217,-.192]],.009)
  }
  b.box(0xdbc399,[0,.213,-.192],[.024,.037,.014],.005,undefined,chrome)
  b.box(0x1d4977,[0,.153,-.19],[.128,.089,.013],.007)
  b.box(0xfff9e7,[0,.148,-.198],[.112,.063,.006],.003)
  b.box(0x88bad0,[.03,.149,-.203],[.038,.047,.006],.002)
  b.oval(skin,[.03,.154,-.208],[.01,.012,.004])
  b.oval(0x30445a,[.03,.135,-.208],[.015,.01,.004])
  for(let j=0;j<3;j++)b.box(j===0?0xb84239:0x416184,[-.024,.167-j*.014,-.202],[j===2?.029:.045,.006,.004],.001)
}

export function sweater(bone:T.Bone,mat:T.Material,b:Part,withBag=true) {
  const {tee,sport,hero,jacket,idCard,variant}=b.look
  if(sport)b.oval(pants,[0,.02,.018],[.226,.114,.137])
  b.cloth(stitch,[[-.035,.245,.161],[-.025,.249,.165],[.029,.253,.168]])
  b.cloth(fleece,[[.002,.236,.157],[.032,.254,.166],[.061,.261,.177,.007],[.078,.25,.174],[.099,.258,.18],[.137,.245,.162],[.195,.234,.155],[.25,.239,.163],[.277,.245,.167],[.321,.251,.172],[.432,.261,.162],[.5,tee?.188:.202,tee?.124:.132],
    [tee?.53:.538,tee?.085:.109,tee?.084:.105]])
  b.oval(skin,[0,.521,.015],[.073,.076,.071])
  if(jacket)varsity(b)
  else if(tee)neckline(b)
  else{
    b.oval(stitch,[0,.444,.119],[.21,.123,.14])
    b.thread(fleece,[[-.19,.475,.115],[-.18,.53,0],[0,.503,-.109],[.169,.53,.009],[.192,.48,.117],[0,.456,.194],[-.19,.475,.115]],.042)
    if(hero){
      b.thread(0xd4c9b9,[[-.18,.492,.148],[-.143,.552,.025],[0,.542,-.111],[.143,.564,.025],[.18,.492,.148]],.006)
      b.thread(0xaaa394,[[-.185,.447,.216],[-.094,.481,.258],[0,.471,.253],[.094,.485,.257],[.183,.45,.215]],.004)
      pocket(b)
    }
  }
  for(const side of [-1,1]){
    if(hero){
      // The metal eyelet stays sewn to the hood while the cord can swing.
      b.oval(0x9a8769,[.049*side,.517,-.144],[.012,.012,.006],undefined,chrome)
      b.oval(0x34343a,[.049*side,.517,-.149],[.008,.008,.003])
    }else if(!tee&&!jacket&&!idCard){
      b.thread(0xc3b6a3,[[.049*side,.517,-.145],[.076*side,.43,-.178],[.091*side,.36,-.183]],.006,cotton)
      b.box(navy,[.091*side,.353,-.183],[.01,.024,.011],.003,undefined,chrome)
    }
    if(!sport&&withBag)shoulderStrap(b,side)
  }
  if(idCard)lanyard(b)
  b.attach(bone,mat,[b.look.female?.806:.817,.967,.813])
  if(hero)for(const side of [-1,1]){
    const cord=joint(bone,.049*side*.817,.517*.967,-.15*.813)
    cord.name=side<0?'DrawcordL':'DrawcordR'
    const x=.034*side,y=-.161+side*.005
    b.thread(0xc3b6a3,[[0,0,0],[.019*side,-.065,-.023],[x,y,-.032]],.0049,cotton)
    b.box(navy,[x,y-.007,-.032],[.009,.024,.01],.003,undefined,chrome)
    b.box(0xc1b18d,[x,y-.013,-.032],[.01,.003,.011],.001,undefined,chrome)
    b.attach(cord,mat)
  }
  if(hero||sport||tee&&!idCard){
    const logo=painted(512,188,c=>{
      c.fillStyle=hero||(!sport&&variant!==6)?'#223b59':'#fff7eb'
      c.textAlign='center'
      if(sport){
        c.font='bold 48px Arial'
        c.fillText('HKUST  ·  GZ',256,42)
        c.font='italic 900 144px Arial'
        c.fillText(String(10+7*variant),249,173)
        return
      }
      if(!hero){
        c.font='900 66px Arial'
        c.fillText(variant===5?'CAMPUS':'HKUST',256,61)
        c.fillStyle=variant===5?'#22958e':variant===3?'#fff7eb':'#93374b'
        for(let j=0;j<3;j++){
          c.beginPath()
          c.moveTo(157,81+j*20)
          c.bezierCurveTo(200,133+j*20,312,133+j*20,355,81+j*20)
          c.bezierCurveTo(324,149+j*20,188,149+j*20,157,81+j*20)
          c.fill()
        }
        return
      }
      c.font='900 103px Arial';c.textAlign='center';c.fillText('HKUST',256,102)
      c.font='bold 46px Arial';c.fillText('G U A N G Z H O U',256,166)
    })
    const label=new T.Mesh(new T.PlaneGeometry(hero?.225:.26,hero?.082:.103),new T.MeshLambertMaterial({map:logo,transparent:true,alphaTest:.4}))
    label.rotation.y=PI
    label.position.set(0,.293,-.151)
    label.scale.x=.882
    label.receiveShadow=true
    bone.add(label)
  }
}
