import type { Player, Movement } from './player.ts'
import { clamp, hypot } from './world/plan.ts'

type Drag={x:number,y:number}

function setupSensitivity(){
  const slider=document.querySelector<HTMLInputElement>('#sensitivity')!
  const display=document.querySelector<HTMLOutputElement>('#sensitivity-value')!
  const key='hkustgz.mouseSensitivity'
  try{
    const n=Number(localStorage.getItem(key))
    if(n>=Number(slider.min)&&n<=Number(slider.max))slider.valueAsNumber=n
  }catch{ /* Some browsers disable storage for offline documents. */ }
  const read=()=>slider.valueAsNumber/100
  const update=()=>display.value=slider.value+'%'
  slider.oninput=()=>{
    update()
    try{localStorage.setItem(key,slider.value)}catch{ /* Retain the in-memory setting. */ }
  }
  update()
  return read
}

export class Controls {
  private keys=new Set<string>()
  private fingers=new Map<number,Drag>()
  private stickId=-1
  private analog={right:0,forward:0}
  private sprint=false
  private stick:HTMLElement
  private stickKnob:HTMLElement
  private mode:'play'|'photo'|'dialog'='play'
  constructor(private canvas:HTMLCanvasElement,private player:Player,action:(key:string)=>boolean,notice:(text:string)=>void,focus:(x:number,y:number)=>void){
    const stick=this.stick=document.getElementById('joystick')!
    this.stickKnob=stick.querySelector('span')!
    const sprint=document.getElementById('run')!
    window.addEventListener('keydown',e=>{
      if(e.altKey||e.metaKey||e.ctrlKey)return
      if(e.code==='Escape' && document.pointerLockElement===canvas){document.exitPointerLock();return}
      if(!e.repeat && action(e.code)){e.preventDefault();return}
      const move=/^(Key[WASDQE]|Arrow(Left|Up|Down|Right)|Shift(Right|Left)|Page(Up|Down))$/.test(e.code)
      const brake=this.mode==='play'&&player.riding&&e.code==='Space'
      if(this.mode==='dialog'||(!move&&!brake))return
      this.keys.add(e.code)
      e.preventDefault()
    })
    window.addEventListener('keyup',e=>this.keys.delete(e.code))
    window.addEventListener('blur',()=>this.release())
    document.addEventListener('visibilitychange',()=>this.release())
    // A click engages relative mouse look. A drag still works on an embedded
    // page where pointer lock is disallowed, and when composing a photograph.
    let click:Drag|null=null
    const hint=document.getElementById('look-hint')!
    const hasLock=typeof canvas.requestPointerLock==='function'
    const sensitivity=setupSensitivity()
    if(!hasLock){
      hint.textContent='拖动环视'
      document.getElementById('mouse-setting')!.hidden=true
    }
    const failed=()=>{
      if(this.mode==='play')notice('鼠标未锁定，可拖动环视或稍后再点一次')
    }
    document.addEventListener('pointerlockerror',failed)
    document.addEventListener('pointerlockchange',()=>{
      const locked=document.pointerLockElement===canvas
      if(locked&&this.mode!=='play'){document.exitPointerLock();return}
      click=null
      if(!locked)this.clear()
      hint.textContent=locked?'Esc 释放鼠标':'点击画面环视'
      canvas.classList.toggle('locked',locked)
    })
    document.addEventListener('mousemove',e=>{
      if(this.mode!=='play'||document.pointerLockElement!==canvas||(!e.movementX&&!e.movementY))return
      // FPS motion follows the mouse. Drag motion below follows the scenery.
      const factor=sensitivity()
      player.mouseLook(e.movementX*.0025*factor,e.movementY*.00225*factor)
    })
    const pinch=()=>{
      const [a,b]=this.fingers.values()
      return Math.max(1,hypot(a.x-b.x,a.y-b.y))
    }
    canvas.addEventListener('contextmenu',e=>e.preventDefault())
    canvas.addEventListener('pointerdown',e=>{
      if(this.mode==='dialog'||this.fingers.size>1||document.pointerLockElement===canvas)return
      canvas.setPointerCapture(e.pointerId)
      const eligible=this.mode==='photo'||e.pointerType==='mouse'&&hasLock
      click=eligible&&e.button===0&&this.fingers.size===0?{x:e.clientX,y:e.clientY}:null
      this.fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
      canvas.classList.add('drag')
      canvas.focus({preventScroll:true})
    })
    canvas.addEventListener('pointermove',e=>{
      const p=this.fingers.get(e.pointerId)
      if(!p||this.mode==='dialog'||document.pointerLockElement===canvas)return
      if(click&&hypot(e.clientX-click.x,e.clientY-click.y)>4)click=null
      const d=this.fingers.size===2?pinch():0
      const dx=e.clientX-p.x,dy=e.clientY-p.y
      p.x=e.clientX;p.y=e.clientY
      if(d)player.dolly(Math.log(d/pinch()))
      else{
        const scale=clamp(3.14/Math.max(1,Math.min(innerWidth,innerHeight)),.0028,.0068)
        player.orbit(dx*scale,-dy*scale*.77)
      }
    })
    const release=(e:PointerEvent)=>{
      const tap=click&&e.type==='pointerup'&&this.fingers.has(e.pointerId)
      const engage=tap&&this.mode==='play'
      if(tap&&this.mode==='photo')focus(e.clientX,e.clientY)
      click=null
      this.fingers.delete(e.pointerId)
      if(!this.fingers.size)canvas.classList.remove('drag')
      if(engage){
        try {
          // Legacy implementations return void and signal failure via the event.
          canvas.requestPointerLock()?.catch(()=>{})
        }catch{failed()}
      }
    }
    for(const k of ['pointerup','pointercancel','lostpointercapture'] as const)canvas.addEventListener(k,release)
    canvas.addEventListener('wheel',e=>{
      e.preventDefault()
      if(this.mode!=='dialog')player.dolly(clamp(e.deltaY*(e.deltaMode===1?.038:.0011),-.28,.28))
    },{passive:false})
    const moveStick=(e:PointerEvent)=>{
      if(this.stickId!==e.pointerId)return
      const b=stick.getBoundingClientRect()
      const dx=e.clientX-(b.left+b.width/2),dy=e.clientY-(b.top+b.height/2)
      const range=b.width*.325,mag=Math.max(hypot(dx,dy),range)
      this.analog.right=dx/mag
      this.analog.forward=-dy/mag
      this.stickKnob.style.transform='translate('+range*dx/mag+'px,'+range*dy/mag+'px)'
    }
    stick.onpointerdown=e=>{
      if(this.stickId!==-1)return
      stick.setPointerCapture(e.pointerId)
      this.stickId=e.pointerId
      moveStick(e)
    }
    stick.onpointermove=moveStick
    stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{
      if((e as PointerEvent).pointerId===this.stickId)this.stopStick()
    }
    sprint.onpointerdown=e=>{sprint.setPointerCapture(e.pointerId);this.sprint=true;sprint.classList.add('pressed')}
    sprint.onpointerup=sprint.onpointercancel=sprint.onlostpointercapture=()=>{this.sprint=false;sprint.classList.remove('pressed')}
  }
  setMode(mode:'play'|'photo'|'dialog'){
    this.mode=mode
    this.release()
  }
  private release(){
    if(document.pointerLockElement===this.canvas)document.exitPointerLock()
    this.clear()
  }
  private stopStick(){
    this.stickId=-1
    this.analog.right=this.analog.forward=0
    this.stickKnob.style.transform=''
    this.stick.classList.remove('pressed')
  }
  clear(){
    this.keys.clear()
    this.fingers.clear()
    this.stopStick()
    this.sprint=false
    document.querySelector('#game')?.classList.remove('drag')
    document.querySelector('#run')?.classList.remove('pressed')
  }
  value():Movement {
    const is=(a:string,b='')=>Number(this.keys.has(a)||this.keys.has(b))
    const walk=this.mode==='play'
    return {
      right:walk?is('KeyD','ArrowRight')-is('KeyA','ArrowLeft')+this.analog.right:0,
      forward:walk?is('KeyW','ArrowUp')-is('KeyS','ArrowDown')+this.analog.forward:0,
      turn:is('KeyE')-is('KeyQ'),tilt:is('PageUp')-is('PageDown'),
      run:this.sprint||!!is('ShiftLeft','ShiftRight'),
      brake:walk&&this.player.riding&&this.keys.has('Space'),
    }
  }
}
