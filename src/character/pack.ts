import * as T from 'three'
import { PI } from '../world/plan.ts'
import { painted } from '../world/materials.ts'
import { Part, joint, type XYZ } from './mesh.ts'
import { pack, seam, white, chrome, nylon } from './finish.ts'

export function backpack(torso:T.Bone,mat:T.Material,b:Part){
  const bag=joint(torso,0,.027,.119)
  bag.scale.set(.844,.928,.79)
  const charm=joint(bag,.195,.329,.201)
  const navy=0x253243
  if(b.look.sport)return {bag,charm}
  b.thread(navy,[[-.075,.434,.092],[-.056,.514,.085],[0,.528,.085],[.056,.514,.085],[.075,.434,.09]],.014)
  b.box(navy,[0,.23,.029],[.362,.447,.111],.055,undefined,nylon)
  b.cloth(seam,[[-.006,.13,.078,.085],[.052,.209,.107,.085],[.156,.204,.114,.086],
    [.314,.197,.113,.086],[.406,.179,.105,.086],[.457,.146,.094,.094],[.478,.09,.063,.097],[.486,.023,.036,.099]])
  b.cloth(pack,[[.026,.145,.082,.112],[.077,.193,.108,.107],[.183,.201,.11,.11],
    [.219,.19,.107,.107],[.292,.193,.117,.104],[.342,.189,.12,.101],[.399,.176,.11,.098],
    [.446,.137,.091,.099],[.47,.088,.058,.101],[.476,.028,.021,.101]])
  b.cloth(navy,[[-.012,.139,.079,.09],[.004,.193,.1,.095],[.039,.203,.121,.097],
    [.072,.204,.124,.098],[.085,.207,.121,.098]],undefined,undefined,nylon)
  b.box(seam,[0,.145,.197],[.349,.184,.115],.043)
  b.cloth(pack,[[.052,.124,.043,.201],[.062,.158,.061,.201],[.094,.175,.065,.201],
    [.148,.169,.07,.201],[.186,.174,.065,.201],[.207,.169,.06,.201],[.231,.152,.044,.201],[.239,.113,.026,.201]])
  b.box(0x4e352a,[0,.193,.263],[.302,.014,.012],.004)
  b.box(0xffcd81,[.101,.169,.274],[.017,.049,.012],.003,[0,0,-.15],chrome)
  for(const i of [-1,1]){
    b.box(0x353e51,[i*.197,.135,.077],[.068,.152,.141],.032,undefined,nylon)
    b.box(0x636b78,[i*.207,.185,.081],[.063,.016,.134])
  }
  if(b.look.hero){
    const metal=0x92867a
    // Both rows of teeth follow the zipper tape around the curved gussets.
    for(const side of [-1,1]){
      const path:XYZ[]=[[.201,.116,.143],[.194,.235,.151],[.19,.332,.142],[.174,.405,.14],[.129,.456,.141],[.06,.477,.132],[0,.48,.132]]
      const edge=path.map(([x,y,z]):XYZ=>[side*x,y,z])
      b.thread(0x513a2e,edge,.009)
      b.thread(0xdbc099,edge.map(([x,y,z])=>[x*.993,y-.002,z+.008]),.0025)
      b.thread(0xa55521,edge.map(([x,y,z])=>[x*.924,y-.018,z+.041]),.0049)
      const track=new T.CatmullRomCurve3(edge.map(p=>new T.Vector3(...p)))
      for(let i=0;i<43;i++){
        const v=track.getPointAt(i/43)
        b.box(metal,[v.x,v.y,v.z+.009],[.006,.006,.004],.001,undefined,chrome)
      }
      b.box(0x303e52,[side*.194,.264,.088],[.023,.035,.155],.005)
      b.box(0x5b5a57,[side*.2,.264,.143],[.024,.044,.041],.005,undefined,chrome)
      b.box(0x242d3c,[side*.211,.264,.144],[.015,.028,.035],.003)
      b.thread(0x643b29,[[side*.158,.197,.247],[side*.155,.106,.256],[side*.14,.08,.257],[side*.096,.068,.266],[0,.068,.268]],.0029)
      // Woven side pocket, with diagonal elastic over the bottle.
      for(let k=0;k<7;k++){
        const x=side*(.184+.007*k)
        b.stroke(0x475768,[x,.115,.151],[x,.186,.137],.002)
      }
      for(const h of [.104,.149])b.box(0x42576b,[side*.228,h,.079],[.005,.009,.108],.002)
    }
    for(let j=0;j<31;j++){
      b.box(0x907361,[-.142+j*.0095,.194,.27],[.005,.007,.003],.001,undefined,chrome)
    }
    b.box(0x7a5941,[.102,.19,.271],[.033,.022,.009],.004,undefined,chrome)
    for(const sign of [-1,1]){
      const x=.1+sign*.013
      b.oval(metal,[x,.465,.152],[.011,.01,.014],undefined,chrome)
      const end=x+sign*.011
      const y=.392+sign*.01
      b.thread(0x343138,[[x,.467,.155],[x+.004,.454,.182],[end,.421,.207],[end,y,.219]],.0038)
      b.box(0x283447,[end,y,.218],[.014,.029,.011],.004,[-.23,.04,.08*sign])
      b.box(0xd3ad6d,[end,y-.006,.224],[.009,.004,.003],.001,undefined,chrome)
    }
    b.cloth(0x4d8892,[[.137,.036,.036],[.161,.041,.041],[.286,.042,.042],[.303,.032,.032],[.309,.026,.026]],[-.214,0,.083])
    b.cloth(white,[[.301,.03,.03],[.33,.03,.03],[.336,.026,.026]],[-.214,0,.083])
    b.cloth(0x536572,[[.304,.031,.031],[.31,.031,.031]],[-.214,0,.083])
    b.thread(0x2e484e,[[-.229,.33,.08],[-.22,.356,.08],[-.202,.356,.08],[-.198,.333,.08]],.005)
    b.box(0x70452f,[0,.335,.222],[.091,.091,.015],.012,[0,0,PI/4])
    b.box(0xcb8344,[0,.336,.23],[.079,.079,.012],.013,[0,0,PI/4])
    for(const i of [-1,1]) b.box(0x64402f,[i*.012,.336,.238],[.009,.042,.006],.003)
    const patch=painted(512,192,c=>{
      c.fillStyle='#fff7da';c.fillRect(0,0,512,192)
      c.strokeStyle='#98602d';c.lineWidth=6;c.setLineDash([10,6]);c.strokeRect(9,9,494,174)
      c.fillStyle='#182e49';c.font='900 92px Arial';c.textAlign='center';c.fillText('HKUST',256,109)
      c.font='bold 39px Arial';c.fillText('G U A N G Z H O U',256,157)
    })
    const badge=new T.Mesh(new T.PlaneGeometry(.163,.06),new T.MeshLambertMaterial({map:patch}))
    badge.position.set(0,.13,.274);bag.add(badge)
    b.oval(0xf5e9c6,[-.109,.273,.214],[.03,.03,.008])
    b.oval(0x148688,[-.109,.273,.22],[.023,.023,.005])
    b.stroke(white,[-.118,.27,.226],[-.102,.284,.226],.003)
  }else{
    b.box(0xfcf4dd,[0,.339,.223],[.106,.047,.007],.003)
    b.box(navy,[0,.339,.229],[.075,.009,.009],.002)
  }
  b.attach(bag,mat)
  if(b.look.hero){
    b.thread(0x292e37,[[0,0,0],[.024,-.049,.007],[.022,-.076,.001]],.005)
    b.oval(0xa9977a,[.021,-.061,.007],[.014,.018,.009],undefined,chrome)
    b.oval(0xe63038,[.022,-.105,.008],[.037,.039,.028])
    b.oval(white,[.022,-.115,.029],[.022,.021,.011])
    for(const side of [-1,1]){
      b.oval(0x191524,[.022+side*.013,-.099,.034],[.004,.006,.004])
      b.oval(0xba2633,[.022+side*.033,-.11,.009],[.011,.018,.018],[0,0,side*.44])
    }
    b.oval(0xf6ac2e,[.022,-.106,.043],[.009,.005,.006])
    b.attach(charm,mat)
  }
  return {bag,charm}
}
