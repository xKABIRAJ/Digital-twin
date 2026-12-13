import * as T from 'three'
import { TAU, sin, cos } from '../world/plan.ts'
import { Part, type XYZ } from './mesh.ts'
import { portrait } from './portraits.ts'
import { navy, fleece, white, locks, chrome } from './finish.ts'

export function makeHead(bone:T.Bone,material:T.Material,b:Part) {
  const {cap,glasses,variant,bob,bun,head}=b.look
  const face=portrait(bone,b.look)
  if(cap){
    const y=.061
    b.cloth(fleece,[[.0,.096,.123,.002],[.016,.097,.119,.006],[.067,.089,.101,.006],[.095,.07,.084,.007],[.112,.034,.055],[.116,.001,.001]],[0,y,0])
    b.cloth(navy,[[0,.097,.124,.002],[.009,.098,.123,.003]],[0,y,0])
    b.oval(navy,[0,.06,-.114],[.091,.009,.076],[.14,0,0])
    b.oval(fleece,[0,.064,-.114],[.093,.009,.077],[.14,0,0])
    for(let i=0;i<6;i++){
      const a=(i+.5)*TAU/6
      b.thread(0xe1dcd0,[[.097*sin(a),.071,.004+.124*cos(a)],[.09*sin(a),.127,.006+.103*cos(a)],
        [.071*sin(a),.156,.006+.085*cos(a)],[.035*sin(a),.173,.004+.055*cos(a)],[0,.177,0]],.0012)
    }
    b.oval(navy,[0,.178,0],[.011,.005,.011])
    b.oval(white,[0,.102,-.108],[.021,.022,.006],[.4,0,0])
    b.oval(navy,[0,.101,-.113],[.014,.014,.004],[.4,0,0])
  }
  if(bun){
    b.oval(navy,[0,.087,.104],[.035,.029,.036])
    b.oval(head,[0,.091,.133],[.058,.054,.045],undefined,locks)
  }
  if(glasses){
    const rim=bob?0x75452b:variant===0?0x4a3730:0x232834
    const shape=variant===2?.59:.86
    const power=(v:number)=>Math.sign(v)*Math.abs(v)**shape
    for(const side of [-1,1]){
      const frame:XYZ[]=[]
      for(let i=0;i<=28;i++){
        const a=i*TAU/28
        frame.push([side*(.0335+power(sin(a))*.0285),.034+.024*power(cos(a))*Math.sqrt(shape),-.108+sin(a)*.005])
      }
      b.thread(rim,frame,.00175)
      b.thread(rim,[[side*.061,.041,-.103],[side*.067,.043,-.09],[side*.079,.047,-.017],[side*.079,.032,.01]],.00185)
      b.oval(0xd4a668,[side*.062,.041,-.105],[.003,.002,.002],undefined,chrome)
    }
    b.thread(rim,[[-.007,.039,-.113],[0,.043,-.115],[.007,.039,-.113]],.0018)
  }
  b.attach(bone,material)
  return face
}
