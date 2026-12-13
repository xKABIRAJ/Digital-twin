import { clamp, cos, sin } from '../world/plan.ts'

// Analytic solution of the underdamped oscillator around a moving equilibrium.
// The response stays stable across long frames and does not depend on the
// number of render steps for a constant load.
class Suspension {
  displacement=0
  private velocity=0
  private decayRate:number
  private oscillation:number
  private stiffness:number
  constructor(frequency:number,damping:number){
    this.decayRate=frequency*damping
    this.stiffness=frequency*frequency
    this.oscillation=Math.sqrt(this.stiffness-this.decayRate**2)
  }
  pull(dt:number,load:number){
    const x=this.displacement-load
    const v=this.velocity
    const a=this.decayRate,b=this.oscillation
    const decay=Math.exp(-a*dt),s=sin(b*dt)/b,c=cos(b*dt)
    this.displacement=load+decay*(x*c+(v+a*x)*s)
    this.velocity=decay*(v*c-(a*v+this.stiffness*x)*s)
    return this.displacement
  }
}

// Two shoulder straps hold the top of the bag close to the body. The mass
// below the attachment pitches on acceleration and lags through a turn. The
// lighter pendant swings from its own eyelet on a roughly 10 cm cord.
export class Carry {
  private straps=new Suspension(29,.68)
  private pitch=new Suspension(19,.55)
  private roll=new Suspension(15,.59)
  private lateral=new Suspension(9.9,.29)
  private fore=new Suspension(11.1,.34)
  lift=0
  rock=0
  sway=0
  swing=0
  trail=0
  update(dt:number,step:number,motion:number,effort:number,bank:number,drive:number){
    const stride=motion*(.68+.32*effort)
    const strike=stride*cos(2*step)
    const weight=stride*sin(step)
    this.lift=clamp(this.straps.pull(dt,.018*strike-.046*drive),-.021,.022)
    this.rock=clamp(this.pitch.pull(dt,.043*strike-.46*drive),-.082,.028)
    this.sway=clamp(this.roll.pull(dt,.043*weight+.368*bank),-.107,.107)
    this.swing=clamp(this.lateral.pull(dt,.17*weight+1.52*bank-1.17*this.sway),-.32,.56)
    this.trail=clamp(this.fore.pull(dt,.23*strike-1.91*drive+.071*stride),-.416,.19)
  }
}
