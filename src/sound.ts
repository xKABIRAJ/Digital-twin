import type { Footing } from './world/collision.ts'
import { clamp } from './world/plan.ts'

// A small, opt-in Web Audio soundscape. All sounds are synthesised locally.
export class Soundscape {
  private ctx?:AudioContext|OfflineAudioContext
  private clock?:()=>number
  private master?:GainNode
  private wind?:GainNode
  private brook?:GainNode
  private tire?:GainNode
  private tireFilter?:BiquadFilterNode
  private wetTire?:GainNode
  private brakeRub?:GainNode
  private texture?:AudioBuffer
  private enabled=false
  private calls=0
  // The preview recorder supplies an offline audio buffer and the simulation
  // clock. Live playback uses the browser's audio clock.
  async setEnabled(enabled:boolean,output?:{context:OfflineAudioContext,time:()=>number}){
    if(!this.ctx&&enabled){
      const ctx=this.ctx=output?.context??new AudioContext()
      this.clock=output?.time
      this.master=ctx.createGain()
      this.master.gain.value=0
      this.master.connect(ctx.destination)
      const buffer=this.texture=ctx.createBuffer(1,ctx.sampleRate*4,ctx.sampleRate)
      const dst=buffer.getChannelData(0)
      for(let i=0;i<dst.length;i++)dst[i]=Math.random()*2-1
      this.wind=this.ambient(465,.54)
      this.brook=this.ambient(2400,1.6)
    }
    if(!this.ctx)return false
    if(enabled&&!this.clock)await this.ctx.resume()
    this.enabled=enabled&&(!!this.clock||this.ctx.state==='running')
    this.master!.gain.setTargetAtTime(this.enabled?.39:0,this.clock?.()??this.ctx.currentTime,.085)
    this.calls=.21
    return this.enabled
  }
  silence(mute:boolean){
    if(this.ctx&&this.enabled){
      this.master!.gain.setTargetAtTime(mute?0:.39,this.ctx.currentTime,.065)
    }
  }
  private ambient(frequency:number,q:number){
    const ctx=this.ctx!,source=ctx.createBufferSource(),gain=ctx.createGain(),filter=ctx.createBiquadFilter()
    source.buffer=this.texture!
    source.loop=true
    filter.type='bandpass'
    filter.frequency.value=frequency
    filter.Q.value=q
    gain.gain.value=.01
    source.connect(filter).connect(gain).connect(this.master!)
    source.start()
    return gain
  }
  private chirp(at:number,base:number,end:number,length:number,intensity:number){
    const ctx=this.ctx!,osc=ctx.createOscillator(),gain=ctx.createGain()
    osc.frequency.setValueAtTime(base,at)
    osc.frequency.exponentialRampToValueAtTime(end,at+length)
    gain.gain.setValueAtTime(0,at)
    gain.gain.linearRampToValueAtTime(intensity,at+.017)
    gain.gain.exponentialRampToValueAtTime(.00005,at+length)
    osc.connect(gain).connect(this.master!)
    osc.start(at);osc.stop(at+length+.008)
  }
  ballHit(dx:number,dz:number,yaw:number,kick:boolean){
    if(!this.enabled||!this.ctx)return
    const distance=Math.hypot(dx,dz)
    if(distance>32)return
    const ctx=this.ctx,t=(this.clock?.()??ctx.currentTime)+distance/343
    const volume=(kick?.234:.117)*Math.max(0,1-distance/32)/(1+distance*.125)
    const pan=ctx.createStereoPanner()
    pan.pan.value=clamp((dx*Math.cos(yaw)+dz*Math.sin(yaw))/Math.max(1,distance),-.97,.97)
    pan.connect(this.master!)
    // A short leather slap sits above the hollow resonance of the ball.
    const pop=ctx.createOscillator(),shell=ctx.createGain()
    pop.frequency.setValueAtTime(kick?166:138,t)
    pop.frequency.exponentialRampToValueAtTime(77,t+.097)
    shell.gain.setValueAtTime(0,t)
    shell.gain.linearRampToValueAtTime(volume,t+.003)
    shell.gain.exponentialRampToValueAtTime(.00001,t+.154)
    pop.connect(shell).connect(pan)
    pop.start(t);pop.stop(t+.17)
    const slap=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
    slap.buffer=this.texture!
    filter.type='bandpass'
    filter.frequency.value=kick?1160:693
    filter.Q.value=.83
    gain.gain.setValueAtTime(volume*1.23,t)
    gain.gain.exponentialRampToValueAtTime(.00001,t+.098)
    slap.connect(filter).connect(gain).connect(pan)
    slap.start(t,Math.random()*3);slap.stop(t+.109)
  }
  update(dt:number,speed:number,night:number,water:number,strike:number,floor:Footing,wet:number){
    if(!this.enabled||!this.ctx)return
    const ctx=this.ctx,t=this.clock?.()??ctx.currentTime
    this.wind!.gain.setTargetAtTime(.147+.021*Math.sin(t*.66)+.056*Math.sin(t*.27),t,.27)
    this.brook!.gain.setTargetAtTime(water*(.1+.03*Math.cos(t*3.1)),t,.15)
    this.calls-=dt
    if(this.calls<0){
      if(night>.5){
        for(let i=0;i<5;i++)this.chirp(t+i*.085,3480,3740,.061,.028)
        this.calls=1+Math.random()*3.6
      }else{
        const b=1800+Math.random()*1150
        this.chirp(t,b,b*1.43,.175,.043)
        this.chirp(t+.141,b*1.18,b*.87,.189,.032)
        if(Math.random()>.42)this.chirp(t+.32,b*.79,b*1.25,.22,.024)
        this.calls=3+Math.random()*6
      }
    }
    if(!strike)return
    const run=clamp((speed-2.75)/3.7,0,1)
    // Triggered by the actual heel strike, including changes in cadence
    // during acceleration. The brief scuff differs for grass, timber and stone.
    const wood=floor==='wood',grass=floor==='grass',soft=floor==='asphalt'
    const sound=ctx.createBufferSource(),volume=ctx.createGain(),filter=ctx.createBiquadFilter()
    const pan=ctx.createStereoPanner()
    pan.pan.value=strike*.168
    filter.type=grass?'bandpass':'lowpass'
    filter.frequency.value=(grass?2300:wood?1370:soft?545:855)*(.838+Math.random()*.32)
    sound.buffer=this.texture!
    const strength=(.243+run*.139)*(grass?.73:soft?.91:1)
    volume.gain.setValueAtTime(strength,t)
    volume.gain.exponentialRampToValueAtTime(strength*.13,t+.036)
    volume.gain.exponentialRampToValueAtTime(.0001,t+(grass?.195:.137))
    sound.connect(filter).connect(volume).connect(pan).connect(this.master!)
    sound.start(t,Math.random()*3)
    sound.stop(t+.212)
    if(wet>.025&&!grass){
      const flick=ctx.createBufferSource(),spray=ctx.createBiquadFilter(),damp=ctx.createGain()
      flick.buffer=this.texture!
      spray.type='bandpass'
      spray.Q.value=.81
      spray.frequency.setValueAtTime(1210,t)
      spray.frequency.exponentialRampToValueAtTime(4280,t+.109)
      damp.gain.setValueAtTime(0,t)
      damp.gain.linearRampToValueAtTime(.19*strength*wet,t+.018)
      damp.gain.exponentialRampToValueAtTime(.0001,t+.16)
      flick.connect(spray).connect(damp).connect(pan)
      flick.start(t,2*Math.random())
      flick.stop(t+.171)
    }
    if(wood)this.chirp(t,238+Math.random()*31,138,.114,.097)
    this.chirp(t,106+Math.random()*12,43,.092,grass?.054:soft?.113:.14)
  }
  private ensureCycleNodes(){
    if(this.tire||!this.ctx||!this.texture||!this.master)return
    const loop=(type:BiquadFilterType,frequency:number,q:number)=>{
      const ctx=this.ctx!,src=ctx.createBufferSource(),filter=ctx.createBiquadFilter(),gain=ctx.createGain()
      src.buffer=this.texture!
      src.loop=true
      filter.type=type
      filter.frequency.value=frequency
      filter.Q.value=q
      gain.gain.value=0
      src.connect(filter).connect(gain).connect(this.master!)
      src.start(undefined,Math.random()*2)
      return {gain,filter}
    }
    const rolling=loop('bandpass',260,1.15)
    this.tire=rolling.gain
    this.tireFilter=rolling.filter
    this.wetTire=loop('bandpass',3100,.88).gain
    this.brakeRub=loop('bandpass',1820,2.6).gain
  }
  ringBell(){
    if(!this.enabled||!this.ctx||!this.master)return
    const ctx=this.ctx,now=this.clock?.()??ctx.currentTime
    for(const [delay,accent] of [[0,1],[.068,.88]] as const){
      const at=now+delay
      for(const [freq,amp,decay] of [[1568,.095,.54],[2349,.072,.42],[4186,.028,.21]] as const){
        const osc=ctx.createOscillator(),gain=ctx.createGain()
        osc.type='sine'
        osc.frequency.setValueAtTime(freq,at)
        gain.gain.setValueAtTime(.0001,at)
        gain.gain.linearRampToValueAtTime(amp*accent,at+.0035)
        gain.gain.exponentialRampToValueAtTime(.00005,at+decay)
        osc.connect(gain).connect(this.master)
        osc.start(at)
        osc.stop(at+decay+.015)
      }
    }
  }
  dogChirp(){
    if(!this.enabled||!this.ctx||!this.master)return
    const ctx=this.ctx,now=this.clock?.()??ctx.currentTime
    for(const [delay,f0,f1,dur,amp] of [
      [0,740,1120,.085,.072],
      [.092,1080,1560,.095,.082],
    ] as const){
      const at=now+delay
      const osc=ctx.createOscillator(),gain=ctx.createGain()
      osc.type='triangle'
      osc.frequency.setValueAtTime(f0,at)
      osc.frequency.exponentialRampToValueAtTime(f1,at+dur)
      gain.gain.setValueAtTime(.0001,at)
      gain.gain.linearRampToValueAtTime(amp,at+.01)
      gain.gain.exponentialRampToValueAtTime(.00005,at+dur)
      osc.connect(gain).connect(this.master)
      osc.start(at)
      osc.stop(at+dur+.015)
    }
  }
  updateCycling(_dt:number,speed:number,coasting:boolean,click:boolean,braking:boolean,floor:Footing,wet:number){
    if(!this.enabled||!this.ctx||!this.master)return
    if(speed<=.04&&!this.tire)return
    this.ensureCycleNodes()
    if(!this.tire||!this.tireFilter||!this.wetTire||!this.brakeRub)return
    const ctx=this.ctx,t=this.clock?.()??ctx.currentTime
    const roll=clamp(speed/8.8,0,1)
    const grass=floor==='grass',wood=floor==='wood',asphalt=floor==='asphalt'
    const baseFreq=grass?880:wood?240:asphalt?195:310
    this.tireFilter.frequency.setTargetAtTime(baseFreq+roll*(grass?420:260),t,.09)
    this.tire.gain.setTargetAtTime(roll*roll*(grass?.092:wood?.084:asphalt?.054:.072),t,.08)
    const hiss=!grass&&wet>.02?wet*clamp((speed-.6)/7.5,0,1)*.078:0
    this.wetTire.gain.setTargetAtTime(hiss,t,.08)
    const rub=braking&&speed>.25?clamp(speed/6.5,0,1)*.052:0
    this.brakeRub.gain.setTargetAtTime(rub,t,.045)
    if(coasting&&click&&speed>.35){
      const level=.024*clamp(speed/5.5,.35,1)
      this.chirp(t,3920+Math.random()*220,2580,.019,level)
      const pawl=ctx.createBufferSource(),bp=ctx.createBiquadFilter(),g=ctx.createGain()
      pawl.buffer=this.texture!
      bp.type='bandpass'
      bp.frequency.value=5150
      bp.Q.value=3.1
      g.gain.setValueAtTime(level*.85,t)
      g.gain.exponentialRampToValueAtTime(.00005,t+.014)
      pawl.connect(bp).connect(g).connect(this.master)
      pawl.start(t,Math.random()*3)
      pawl.stop(t+.018)
    }
  }
}
