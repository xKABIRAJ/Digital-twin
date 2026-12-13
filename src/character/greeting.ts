import { clamp, cos, hypot, lerp, sin } from '../world/plan.ts'

export type Greeting={x:number,z:number,wave:number}

// Acknowledge a passing student once. The head can follow a greeting out to
// the side but never looks backwards or changes the player's travel heading.
export class Acknowledgement {
  glance=0
  smile=0
  nod=0
  private cooldown=0
  reset(){
    this.glance=this.smile=this.nod=this.cooldown=0
  }
  update(dt:number,x:number,z:number,heading:number,speed:number,peer?:Greeting){
    this.cooldown=Math.max(0,this.cooldown-dt)
    let target=0,interest=0
    if(peer&&peer.wave>0&&speed<4.8){
      const dx=peer.x-x,dz=peer.z-z
      const diff=heading-Math.atan2(dx,-dz)
      const relative=Math.atan2(sin(diff),cos(diff))
      const angle=clamp((1.97-Math.abs(relative))/.72,0,1)
      const distance=clamp((4.74-hypot(dx,dz))/1.34,0,1)
      interest=peer.wave*distance*angle
      target=interest*clamp(relative,-.76,.76)
      if(interest>.29&&!this.cooldown)this.cooldown=2.45
    }
    this.glance=lerp(this.glance,target,1-Math.exp(-7.8*dt))
    this.smile=lerp(this.smile,interest*.64,1-Math.exp(-(interest>0?6.1:3.3)*dt))
    const beat=clamp((2.37-this.cooldown)/.569,0,1)
    this.nod=-.174*sin(beat*Math.PI)**2
  }
}

export type CasualGreetingContext = {
  name: string
  area: string
  areaEn: string
  time: 'day' | 'sunset' | 'night'
  wet: boolean
  riding: boolean
  lang: 'en' | 'zh'
  seed: number
}

export function casualGreeting(ctx: CasualGreetingContext): string {
  const who = ctx.name.trim()
  const idx = Math.abs(Math.floor(ctx.seed))

  if (ctx.lang === 'zh') {
    const call = who || '同学'
    if (ctx.riding) {
      const lines = [
        `嗨，${call}！在${ctx.area}骑车好惬意呀，注意慢行～`,
        `${call}，骑车兜风呢！${ctx.area}这边路挺顺的！`,
        `早呀${call}！骑单车逛${ctx.area}真不错！`,
      ]
      return lines[idx % lines.length]
    }
    if (ctx.wet) {
      const lines = [
        `嗨，${call}！雨后的${ctx.area}空气好清新，小心路滑哦～`,
        `${call}！刚下完雨，${ctx.area}的地面映着天光真好看！`,
        `你好呀，${call}！雨后逛${ctx.area}凉快多了吧？`,
      ]
      return lines[idx % lines.length]
    }
    if (ctx.time === 'sunset') {
      const lines = [
        `嗨，${call}！傍晚的${ctx.area}晚霞太美啦～`,
        `${call}，出来散步看日落吗？${ctx.area}这边光线超好！`,
        `你好，${call}！落日下的${ctx.area}很适合拍照哦！`,
      ]
      return lines[idx % lines.length]
    }
    if (ctx.time === 'night') {
      const lines = [
        `晚上好，${call}！夜里的${ctx.area}灯光好温馨呀～`,
        `嗨，${call}！这么晚还在${ctx.area}逛校园呀，早点休息哦！`,
        `${call}，晚上好！${ctx.area}的夜景真安静呢。`,
      ]
      return lines[idx % lines.length]
    }
    const dayLines = [
      `嗨，${call}！今天在${ctx.area}逛得开心吗？`,
      `你好呀，${call}！${ctx.area}这边天气真不错呢～`,
      `${call}，好巧在${ctx.area}遇到你！`,
    ]
    return dayLines[idx % dayLines.length]
  }

  const call = who || 'there'
  if (ctx.riding) {
    const lines = [
      `Hey ${call}! Nice ride through ${ctx.areaEn} — enjoy the breeze!`,
      `Hi ${call}! Cruising by ${ctx.areaEn}? Watch the corners!`,
      `Hey ${call}, great day for a bike ride around ${ctx.areaEn}!`,
    ]
    return lines[idx % lines.length]
  }
  if (ctx.wet) {
    const lines = [
      `Hey ${call}! Fresh air after the rain around ${ctx.areaEn}, right?`,
      `Hi ${call}! Love the reflections around ${ctx.areaEn} after the shower.`,
      `Hey ${call}, watch your step on the wet stone near ${ctx.areaEn}!`,
    ]
    return lines[idx % lines.length]
  }
  if (ctx.time === 'sunset') {
    const lines = [
      `Hey ${call}! Golden hour looks amazing over ${ctx.areaEn}!`,
      `Hi ${call}! Catching the sunset stroll near ${ctx.areaEn}?`,
      `Hey ${call}, the evening light around ${ctx.areaEn} is unreal today!`,
    ]
    return lines[idx % lines.length]
  }
  if (ctx.time === 'night') {
    const lines = [
      `Evening, ${call}! ${ctx.areaEn} looks so peaceful under the lights.`,
      `Hey ${call}! Taking a night walk around ${ctx.areaEn}?`,
      `Hi ${call}, nice evening breeze here by ${ctx.areaEn}!`,
    ]
    return lines[idx % lines.length]
  }
  const dayLines = [
    `Hey ${call}! Enjoying your walk around ${ctx.areaEn}?`,
    `Hi ${call}! Great seeing you over by ${ctx.areaEn}!`,
    `Hey ${call}, lovely afternoon here at ${ctx.areaEn}!`,
  ]
  return dayLines[idx % dayLines.length]
}
