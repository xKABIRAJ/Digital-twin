import { icon } from './icons.ts'
import { CampusMap } from './map.ts'
import { WalkingGuide } from './walking.ts'
import { type SkyMode } from '../world/daylight.ts'
import { areaName, type Place } from '../world/plan.ts'
import type { Site } from '../world/geometry.ts'
import { answerLocationQuery, areaNameEn, type RoboDogInfo } from '../world/robodogs.ts'
import { casualGreeting } from '../character/greeting.ts'
import type { Player } from '../player.ts'
import { type Quality, qualityLevels } from '../quality.ts'

const $=<T extends HTMLElement=HTMLElement>(id:string)=>document.getElementById(id)! as T
const button=(id:string,key:string,title:string,size=21)=>'<button id="'+id+'" class="round glass" aria-label="'+title+'" title="'+title+'">'+icon(key,size)+'</button>'
const keys=(...list:string[])=>list.map(k=>'<kbd>'+k+'</kbd>').join('')
const control=(mark:string,text:string)=>'<span class="control">'+mark+'<span>'+text+'</span></span>'

const helpRows=[
  ['移动',keys('W','A','S','D')],['奔跑 / 加速骑行',keys('Shift')+' + 移动'],['自由环视',icon('mouse',18)+' 点击画面后移动鼠标'],['释放鼠标',keys('Esc')],
  ['拖动环视','按住鼠标拖动'],['拉近或拉远','滚动滚轮'],
  ['左右转动',keys('Q','E')],['俯仰视角',keys('PgUp','PgDn')],['回正视角',keys('R')],['第一人称视角',keys('V')],['骑行 / 下车',keys('B')],['单车刹车',keys('Space')],['坐下 / 起身',keys('X')],['Talk to robot dog',keys('L')],
  ['切换昼夜',keys('T')],['切换黄昏',keys('G')],
  ['校园地图',keys('M')],['拍照模式',keys('C')],['拍照时切换景深',keys('B')],['隐藏界面',keys('H')],['操作说明',keys('?')],
  ['切换雨后效果',keys('P')],['结束步行引导',keys('N')],['拍照时俯瞰',keys('V')],
]
const touchRows=[['移动','拖动左下角摇杆'],['奔跑 / 加速','移动时按住奔跑键'],['环视','单指拖动画面'],['拉近或拉远','双指捏合'],['第一人称视角','轻触顶部视角按钮'],['骑行单车','靠近单车时轻触骑行提示'],['坐下 / 起身','靠近长椅时轻触坐下按钮'],['Talk to robot dog','Tap Talk when nearby'],['校园地图','轻触小地图'],['拍照模式','轻触相机按钮'],['拍照时对焦','开启景深后轻触画面'],['俯瞰校园','拍照时轻触俯瞰校园']]
const dogChipsByLang:Record<'en'|'zh',string[]>={
  en:['Where am I?','Library','Student Residences','Sports Hall','Red Bird Plaza','Sky Garden','Nearest Bike'],
  zh:['我在哪','图书馆','学生生活区','体育馆','红鸟广场','空中花园','最近单车'],
}
const guide=(rows:string[][])=>rows.map(([text,label])=>'<div><span>'+text+'</span><b>'+label+'</b></div>').join('')

function layout(){
  const birdUrl=document.querySelector<HTMLImageElement>('#loading img')!.src
  $('hud').innerHTML=`
    <div id="play">
      <button id="guidance" class="glass" hidden title="结束步行引导 (N)" aria-label="结束步行引导">
        <span id="bearing">${icon('arrow',19)}</span><span id="remaining"></span>${icon('close',16)}
      </button>
      <div class="brand"><img src="${birdUrl}" alt=""><div><h1>香港科技大学（广州）</h1><div class="subtitle">HKUST(GZ) <i></i> CAMPUS WALK</div></div></div>
      <div id="tools">
        <div id="time" class="glass" role="group" aria-label="时段">
          <button id="day" aria-label="白天" aria-pressed="true" title="切换白天 (T)">${icon('sun',19)}<span>白天</span></button>
          <button id="sunset" aria-pressed="false" aria-label="黄昏" title="切换黄昏 (G)">${icon('sunset',19)}<span>黄昏</span></button>
          <button id="night" aria-label="夜晚" aria-pressed="false" title="切换夜晚 (T)">${icon('moon',18)}<span>夜晚</span></button>
        </div>
        ${button('fpv','eye','切换第一人称视角 (V)')}
        ${button('wet','drop','切换雨后效果 (P)')}
        ${button('sound','mute','开启环境音')}
        ${button('screen','expand','进入全屏 (F)',19)}
        ${button('help','help','操作说明 (?)',23)}
      </div>
      <div id="position">
        <button id="minimap" aria-label="校园地图" title="打开校园地图 (M)">
          <canvas id="mini" width="420" height="420"></canvas>
          <span class="north">N</span>
          <span class="map-tip">${icon('map',17)}</span>
        </button>
        <span class="area-name">${icon('pin',17)}<strong id="area">红鸟广场</strong></span>
      </div>
      <div id="greeting-bubble" aria-live="polite"></div>
      <div id="actions">
        <button id="ride" class="glass" hidden>${icon('bike',19)}<span id="ride-text">骑行单车</span><kbd>B</kbd></button>
        <button id="sit" class="glass" hidden>${icon('seat',19)}<span id="sit-text">Sit · 坐下</span><kbd>X</kbd></button>
        <button id="talk" class="glass" hidden>${icon('bot',19)}<span id="talk-text">Talk</span><kbd>L</kbd></button>
      </div>
      <div id="tips">
        ${control(keys('W','A','S','D'),'移动')}
        ${control(keys('Shift'),'奔跑')}
        ${control(icon('mouse',21),'<span id="look-hint">点击画面环视</span>')}
        ${control(keys('M'),'地图')}
      </div>
      <div id="joystick" aria-label="方向摇杆"><span></span></div>
      ${button('run','run','按住奔跑',29)}
      ${button('photo','camera','拍照模式 (C)',26)}
    </div>
    <div id="viewfinder" hidden>
      <div class="frame"><i></i><i></i><i></i><i></i></div>
      <div class="photo-views">
        <button class="glass" id="back">${icon('return',18)} 返回漫游</button>
        <button class="glass" id="aerial" aria-pressed="false" title="切换俯瞰视角 (V)">${icon('layers',19)} 俯瞰校园</button>
      </div>
      <div class="photo-tools">${button('portrait','avatar','隐藏角色')}${button('bokeh','iris','开启景深 (B)')}${button('zoom-in','plus','拉近')}${button('zoom-out','minus','拉远')}</div>
      <button id="shutter" aria-label="保存照片" title="保存照片 (空格键)"></button>
      <span id="focus-mark" hidden></span>
      <span class="photo-caption">保存照片</span>
    </div>
    <div id="flash" hidden></div>
    ${button('restore','return','显示界面 (H)')}
    <dialog id="guide" aria-labelledby="guide-title">
      <header><h2 id="guide-title">${icon('game',24)}操作说明</h2>${button('close-help','close','关闭')}</header>
      <h3>校园漫游</h3>
      <p>从红鸟广场绕过日晷，穿过行政楼就能看到中央河道。打开地图选择地标，可跟随地面箭头步行，也可直接前往。按 N 或点击距离提示可结束引导。</p>
      <div id="quality" role="group" aria-label="画质">
        <span>画质</span>
        <button id="fast" title="降低分辨率和阴影精度，优先保持流畅">流畅</button>
        <button id="auto" title="根据帧率自动调整渲染分辨率">自动</button>
        <button id="high" title="提高渲染分辨率、倒影和阴影精度，显卡负载较高">精细</button>
      </div>
      <div class="guide-grid desktop">${guide(helpRows)}</div>
      <label id="mouse-setting" for="sensitivity">鼠标灵敏度
        <input id="sensitivity" type="range" min="25" max="200" value="100" step="5">
        <output for="sensitivity" id="sensitivity-value"></output>
      </label>
      <label id="name-setting" for="player-name">Your Name / 称呼
        <input id="player-name" type="text" maxlength="24" autocomplete="off" placeholder="e.g. Kabiraj">
      </label>
      <div class="guide-grid touch">${guide(touchRows)}</div>
      <footer>本场景根据<a href="https://www.hkust-gz.edu.cn/zh/campus-life/photo-gallery/?variant=zh-cn" target="_blank" rel="noopener noreferrer">学校公开照片</a>进行外景建模，布局和尺寸为近似还原。</footer>
    </dialog>
    <dialog id="map" aria-labelledby="map-title">
      <header><h2 id="map-title">${icon('map',24)}校园地图</h2><div class="visits">已到访 <b id="count"></b></div>${button('close-map','close','关闭')}</header>
      <div class="atlas">
        <div class="paper">
          <canvas width="1180" height="1180" id="plan" aria-label="校区示意图"></canvas>
          <div id="pins"></div><b class="map-north">N</b>
        </div>
        <section class="places-info">
          <div id="places"></div>
          <div class="destination">
            <h3 id="place-heading"></h3><span id="place-en" lang="en"></span>
            <p id="place-copy"></p>
            <div class="go"><button id="navigate">${icon('route',18)}步行引导</button><button id="travel">直接前往${icon('arrow',17)}</button></div>
          </div>
        </section>
      </div>
    </dialog>
    <dialog id="robodog" aria-labelledby="dog-title">
      <header>
        <div class="dog-head">
          <h2 id="dog-title">${icon('bot',24)}<span id="dog-name"></span></h2>
          <span id="dog-en" lang="en"></span>
        </div>
        <div id="dog-lang" role="group" aria-label="Language">
          <button type="button" data-lang="en" aria-pressed="true">EN</button>
          <button type="button" data-lang="zh" aria-pressed="false">中文</button>
        </div>
        <span id="dog-battery"></span>
        ${button('close-dog','close','Close')}
      </header>
      <div id="dog-log" aria-live="polite"></div>
      <div id="dog-chips"></div>
      <form id="dog-form">
        <input id="dog-input" type="text" autocomplete="off" placeholder="Ask about any campus location, e.g. Where is the library?">
        <button id="dog-send" type="submit" aria-label="Send">${icon('send',18)}</button>
      </form>
    </dialog>`
  $('restore').hidden=true
}

export type HudEvents={
  quality:Quality
  setQuality:(mode:Quality)=>void
  daylight:(time:SkyMode)=>void
  afterRain:(on:boolean)=>void
  sound:(enable:boolean)=>Promise<boolean>
  travel:(p:Place)=>void
  mode:(mode:'play'|'photo'|'dialog')=>void
  depthOfField?: (on:boolean)=>void
  ride?: (mounted:boolean)=>void
  dogChirp?: ()=>void
  nearestBike?: ()=>{x:number,z:number}|undefined
  capture:()=>void
}
export class Hud {
  private time:SkyMode='day'
  private audio=false
  private map:CampusMap
  private guide:WalkingGuide
  private paused=false
  private photo=false
  private bokeh=false
  private focusTimer=0
  private timer=0
  private clean=false
  private rideLabel=''
  private sitLabel=''
  private talkLabel=''
  private activeDog?:RoboDogInfo
  private dogLang:'en'|'zh'='en'
  private playerName=''
  private wet=false
  private lastGreetingAt=-10000
  private greetingTimer=0
  private greetingSeed=1
  constructor(private site:Site,private player:Player,private events:HudEvents,time:SkyMode,wet:boolean){
    layout()
    const selectQuality=(mode:Quality)=>{
      for(const id of qualityLevels)$(id).setAttribute('aria-pressed',String(mode===id))
    }
    selectQuality(events.quality)
    for(const id of qualityLevels)$(id).onclick=()=>{
      events.setQuality(id)
      selectQuality(id)
    }
    this.guide=new WalkingGuide(site,player,text=>this.notify(text))
    this.map=new CampusMap(site.features,player,this.guide,(p,walk)=>{
      this.close()
      if(walk){
        this.guide.start(p)
        return
      }
      this.guide.stop()
      events.travel(p)
      this.notify(p.name)
    })
    this.setDaytime(time)
    this.wet=wet
    const weather=()=>{
      this.wet=wet
      this.events.afterRain(wet)
      this.updateButton('wet',wet,'drop','drop','开启雨后效果 (P)','关闭雨后效果 (P)')
    }
    weather()
    $('fpv').onclick=()=>{
      this.toggleFpv()
      $('game').focus({preventScroll:true})
    }
    this.syncFpv()
    $('ride').onclick=()=>{
      this.toggleRide()
      $('game').focus({preventScroll:true})
    }
    $('sit').onclick=()=>{
      this.toggleSit()
      $('game').focus({preventScroll:true})
    }
    $('talk').onclick=()=>{
      const dog=this.nearbyDog()
      if(dog)this.openDog(dog)
    }
    try{
      const savedLang=localStorage.getItem('hkustgz.dogLang')
      if(savedLang==='en'||savedLang==='zh')this.dogLang=savedLang
      const savedName=localStorage.getItem('hkustgz.playerName')
      if(savedName)this.playerName=savedName.slice(0,24)
    }catch{ /* Storage may be disabled in offline documents. */ }
    const nameInput=$<HTMLInputElement>('player-name')
    nameInput.value=this.playerName
    nameInput.oninput=()=>{
      this.playerName=nameInput.value.trim().slice(0,24)
      try{localStorage.setItem('hkustgz.playerName',this.playerName)}catch{ /* Keep in memory. */ }
    }
    for(const btn of Array.from($('dog-lang').querySelectorAll<HTMLButtonElement>('button'))){
      btn.onclick=()=>this.setDogLang(btn.dataset.lang==='zh'?'zh':'en')
    }
    this.syncDogLang()
    $<HTMLFormElement>('dog-form').onsubmit=e=>{
      e.preventDefault()
      const input=$<HTMLInputElement>('dog-input')
      const text=input.value.trim()
      if(!text)return
      input.value=''
      this.askDog(text)
    }
    $('wet').onclick=()=>{
      wet=!wet
      weather()
      this.notify(wet?'雨后 · 地面湿润':'晴天 · 地面干燥')
    }
    for(const mode of ['day','sunset','night'] as const)$(mode).onclick=()=>this.setDaytime(mode)
    $('screen').onclick=()=>this.fullscreen()
    if(!document.fullscreenEnabled)$('screen').hidden=true
    document.addEventListener('fullscreenchange',()=>this.updateButton('screen',!!document.fullscreenElement,'expand','collapse','进入全屏 (F)','退出全屏 (F)'))
    $('help').onclick=()=>this.open('guide')
    $('minimap').onclick=()=>this.open('map')
    for(const id of ['close-help','close-map','close-dog'])$(id).onclick=()=>this.close()
    for(const id of ['map','guide','robodog']){
      const dialog=$<HTMLDialogElement>(id)
      dialog.oncancel=e=>{e.preventDefault();this.close()}
      dialog.onclick=e=>{
        const b=dialog.getBoundingClientRect()
        if(e.target===dialog&&(e.clientX<b.x||e.clientX>b.right||e.clientY<b.y||e.clientY>b.bottom))this.close()
      }
    }
    $('sound').onclick=async()=>{
      try{
        this.audio=await events.sound(!this.audio)
        this.updateButton('sound',this.audio,'mute','sound','开启环境音','关闭环境音')
        this.notify(this.audio?'环境音已开启':'环境音已关闭')
      }catch{this.notify('浏览器未能开启声音')}
    }
    $('photo').onclick=()=>this.photoMode(true)
    $('back').onclick=()=>this.photoMode(false)
    $('aerial').onclick=()=>this.overview(!player.aerial)
    $('portrait').onclick=()=>{
      player.showAvatar=!player.showAvatar
      this.updateButton('portrait',!player.showAvatar,'avatar','off','隐藏角色','显示角色')
    }
    $('bokeh').hidden=!events.depthOfField
    $('bokeh').onclick=()=>this.setFocus(!this.bokeh,true)
    $('zoom-in').onclick=()=>player.dolly(-.145)
    $('zoom-out').onclick=()=>player.dolly(.145)
    $('shutter').onclick=()=>{
      events.capture()
      $('flash').hidden=false
      setTimeout(()=>$('flash').hidden=true,240)
    }
    $('restore').onclick=()=>this.toggleClean()
    $('hud').hidden=false
  }
  private updateButton(id:string,active:boolean,a:string,b:string,on:string,off:string){
    const el=$(id)
    el.title=active?off:on
    el.setAttribute('aria-label',el.title)
    el.setAttribute('aria-pressed',String(active))
    el.innerHTML=icon(active?b:a,21)
  }
  notify(text:string){
    const n=$('notice')
    n.textContent=text
    n.classList.add('visible')
    window.clearTimeout(this.timer)
    this.timer=window.setTimeout(()=>n.classList.remove('visible'),1850)
  }
  private setDaytime(time:SkyMode){
    this.time=time
    this.events.daylight(time)
    for(const mode of ['day','sunset','night']){
      $(mode).setAttribute('aria-pressed',String(mode===time))
      document.body.classList.toggle(mode,mode===time)
    }
  }
  private async fullscreen(){
    try{
      if(document.fullscreenElement)await document.exitFullscreen()
      else await document.documentElement.requestFullscreen()
    }catch{this.notify('浏览器未允许全屏显示')}
  }
  focusAt(x:number,y:number){
    if(!this.photo||!this.bokeh)return false
    const mark=$('focus-mark')
    mark.hidden=false
    mark.style.left=x+'px'
    mark.style.top=y+'px'
    window.clearTimeout(this.focusTimer)
    this.focusTimer=window.setTimeout(()=>mark.hidden=true,920)
    return true
  }
  private setFocus(enabled:boolean,notify=false){
    if(!this.events.depthOfField)return
    this.bokeh=enabled
    this.events.depthOfField(enabled)
    this.updateButton('bokeh',enabled,'iris','iris','开启景深 (B)','关闭景深 (B)')
    $('focus-mark').hidden=true
    if(notify)this.notify(enabled?'已开启景深，点击画面选择焦点':'已关闭景深')
  }
  private overview(enabled:boolean){
    this.setFocus(false)
    this.player.setOverview(enabled)
    $('aerial').setAttribute('aria-pressed',String(enabled))
    $('bokeh').hidden=enabled||!this.events.depthOfField
    $('portrait').hidden=enabled
  }
  private photoMode(enable:boolean){
    this.overview(false)
    this.photo=enable
    this.player.showAvatar=true
    this.updateButton('portrait',false,'avatar','off','隐藏角色','显示角色')
    $('play').hidden=enable
    $('viewfinder').hidden=!enable
    this.events.mode(enable?'photo':'play')
    this.guide.update(enable)
    $('game').focus({preventScroll:true})
  }
  private syncFpv(){
    const on=this.player.firstPerson
    const el=$('fpv')
    el.title=on?'切换第三人称视角 (V)':'切换第一人称视角 (V)'
    el.setAttribute('aria-label',el.title)
    el.setAttribute('aria-pressed',String(on))
  }
  private toggleFpv(){
    this.player.setFirstPerson(!this.player.firstPerson)
    this.syncFpv()
    this.notify(this.player.firstPerson?'第一人称视角':'第三人称视角')
  }
  private toggleRide(){
    const result=this.player.toggleRide()
    if(result==='mounted'){
      this.events.ride?.(true)
      this.notify('已骑上单车 · Space 刹车')
      this.updateRide()
    }else if(result==='dismounted'){
      this.events.ride?.(false)
      this.notify('已停好单车')
      this.updateRide()
    }
  }
  private updateRide(){
    const el=$('ride')
    if(this.photo||this.clean){el.hidden=true;return}
    if(this.player.riding){
      el.hidden=false
      el.classList.add('riding')
      const kmh=Math.round(Math.abs(this.player.bikePhysics.speed)*3.6)
      const label=kmh+' km/h · 下车'
      if(this.rideLabel!==label){
        this.rideLabel=label
        $('ride-text').textContent=label
      }
      el.title='下车停放 (B)'
      el.setAttribute('aria-label',el.title)
      return
    }
    if(this.player.nearbyCycle()){
      el.hidden=false
      el.classList.remove('riding')
      const label='骑行单车'
      if(this.rideLabel!==label){
        this.rideLabel=label
        $('ride-text').textContent=label
      }
      el.title='骑行校园单车 (B)'
      el.setAttribute('aria-label',el.title)
      return
    }
    el.hidden=true
  }
  private toggleSit(){
    const result=this.player.toggleSit()
    if(result==='sat'){
      this.notify(this.dogLang==='zh'?'已坐下 · 按 X 或移动起身':'Seated · press X or move to stand')
      this.updateSit()
    }else if(result==='stood'){
      this.updateSit()
    }
  }
  private updateSit(){
    const el=$('sit')
    if(this.photo||this.clean||this.paused||this.player.riding){el.hidden=true;return}
    if(this.player.seated){
      el.hidden=false
      el.classList.add('sitting')
      const label='Stand · 起身'
      if(this.sitLabel!==label){
        this.sitLabel=label
        $('sit-text').textContent=label
      }
      el.title='Stand up / 起身 (X)'
      el.setAttribute('aria-label',el.title)
      return
    }
    if(this.player.nearbySeat()){
      el.hidden=false
      el.classList.remove('sitting')
      const label='Sit · 坐下'
      if(this.sitLabel!==label){
        this.sitLabel=label
        $('sit-text').textContent=label
      }
      el.title='Sit down / 坐下 (X)'
      el.setAttribute('aria-label',el.title)
      return
    }
    el.hidden=true
  }
  private setDogLang(lang:'en'|'zh'){
    if(this.dogLang===lang)return
    this.dogLang=lang
    try{localStorage.setItem('hkustgz.dogLang',lang)}catch{ /* Keep in memory. */ }
    this.syncDogLang()
    if(this.activeDog){
      $('dog-log').innerHTML=''
      this.appendDogMessage('bot',this.dogGreeting(this.activeDog))
    }
    this.talkLabel=''
    this.updateTalk()
  }
  private syncDogLang(){
    const zh=this.dogLang==='zh'
    for(const btn of Array.from($('dog-lang').querySelectorAll<HTMLButtonElement>('button'))){
      btn.setAttribute('aria-pressed',String(btn.dataset.lang===this.dogLang))
    }
    const chips=$('dog-chips')
    chips.innerHTML=''
    for(const label of dogChipsByLang[this.dogLang]){
      const chip=document.createElement('button')
      chip.type='button'
      chip.textContent=label
      chip.onclick=()=>this.askDog(label)
      chips.append(chip)
    }
    $<HTMLInputElement>('dog-input').placeholder=zh
      ?'问我任何校园地点，如：图书馆在哪 / 最近单车'
      :'Ask about any campus location, e.g. Where is the library?'
    $('dog-send').setAttribute('aria-label',zh?'发送':'Send')
    const close=$('close-dog')
    close.title=zh?'关闭':'Close'
    close.setAttribute('aria-label',close.title)
  }
  private dogGreeting(dog:RoboDogInfo){
    if(this.dogLang==='zh'){
      return `你好！我是 ${dog.name}。可以问我你现在在哪、如何前往任意校园地标，或者最近单车的位置。`
    }
    return `Hi! I'm ${dog.en}. Ask me where you are, how to reach any campus landmark, or where to find the nearest bicycle.`
  }
  private clearPointNear(cx:number,cz:number):[number,number]{
    if(!this.site.collision.blocked(cx,cz,.3,.35))return [cx,cz]
    let best:[number,number]=[cx,cz],bestD=Infinity
    for(const r of [1.0,1.4,1.8]){
      for(let i=0;i<16;i++){
        const a=i*Math.PI*2/16
        const tx=cx+Math.cos(a)*r,tz=cz+Math.sin(a)*r
        if(this.site.collision.blocked(tx,tz,.3,.35))continue
        const d=Math.hypot(tx-this.player.x,tz-this.player.z)
        if(d<bestD){bestD=d;best=[tx,tz]}
      }
      if(bestD<Infinity)break
    }
    return best
  }
  private nearbyDog(){
    return this.site.robodogs?.nearest(this.player.x,this.player.z,this.player.level,4.5)
  }
  private appendDogMessage(role:'bot'|'user',text:string,place?:Place,cycleTarget?:{x:number,z:number}){
    const log=$('dog-log')
    const bubble=document.createElement('div')
    bubble.className='dog-msg '+role
    const copy=document.createElement('p')
    copy.textContent=text
    bubble.append(copy)
    const zh=this.dogLang==='zh'
    if(place||cycleTarget){
      const actions=document.createElement('div')
      actions.className='dog-actions'
      if(place){
        const walk=document.createElement('button')
        walk.type='button'
        walk.className='dog-guide'
        walk.innerHTML=icon('route',16)+(zh?'步行引导':'Guide me')
        walk.onclick=()=>{
          this.close()
          this.guide.start(place)
        }
        const go=document.createElement('button')
        go.type='button'
        go.className='dog-travel'
        go.innerHTML=(zh?'直接前往':'Go now')+icon('arrow',15)
        go.onclick=()=>{
          this.close()
          this.guide.stop()
          this.events.travel(place)
          this.notify(place.name)
        }
        actions.append(walk,go)
      }
      if(cycleTarget){
        const bikeBtn=document.createElement('button')
        bikeBtn.type='button'
        bikeBtn.className='dog-guide'
        bikeBtn.innerHTML=icon('bike',16)+(zh?'导航去骑车':'Route to bike')
        bikeBtn.onclick=()=>{
          const [cx,cz]=this.clearPointNear(cycleTarget.x,cycleTarget.z)
          const bikePlace:Place={
            id:'nearest-bike',
            name:zh?'最近单车':'Nearest Bike',
            en:'Nearest Bike',
            icon:'bike',
            center:[cx,cz],
            spawn:[cx,cz],
            yaw:0,
            detail:'',
          }
          this.close()
          this.guide.start(bikePlace)
        }
        actions.append(bikeBtn)
      }
      bubble.append(actions)
    }
    log.append(bubble)
    log.scrollTop=log.scrollHeight
  }
  private openDog(dog:RoboDogInfo){
    this.activeDog=dog
    this.paused=true
    this.events.mode('dialog')
    this.site.robodogs?.setEngaged(dog.id)
    this.events.dogChirp?.()
    $('dog-name').textContent=dog.name
    $('dog-en').textContent=dog.en
    $('dog-battery').textContent=Math.round(dog.battery)+'%'
    this.syncDogLang()
    $('dog-log').innerHTML=''
    this.appendDogMessage('bot',this.dogGreeting(dog))
    $<HTMLDialogElement>('robodog').showModal()
    $<HTMLInputElement>('dog-input').focus({preventScroll:true})
  }
  private askDog(query:string){
    const text=query.trim()
    if(!text)return
    this.appendDogMessage('user',text)
    const answer=answerLocationQuery(
      text,this.player.x,this.player.z,this.player.yaw,this.player.level,this.events.nearestBike?.(),this.dogLang,
    )
    this.appendDogMessage('bot',answer.reply,answer.place,answer.cycleTarget)
    this.events.dogChirp?.()
  }
  private updateTalk(){
    const el=$('talk')
    if(this.photo||this.clean||this.paused){el.hidden=true;return}
    const dog=this.nearbyDog()
    if(dog){
      el.hidden=false
      const zh=this.dogLang==='zh'
      const label=zh?'对话 · '+dog.name.split('·')[0].trim():'Talk · '+dog.en
      if(this.talkLabel!==label){
        this.talkLabel=label
        $('talk-text').textContent=label
      }
      el.title=zh?'与校园机器狗对话 (L)':'Talk to campus robot dog (L)'
      el.setAttribute('aria-label',el.title)
      return
    }
    el.hidden=true
  }
  private updateGreeting(){
    if(this.photo||this.clean||this.paused)return
    const g=this.site.greeting
    if(!g||g.wave<=.2)return
    const now=performance.now()
    if(now-this.lastGreetingAt<8500)return
    this.lastGreetingAt=now
    const text=casualGreeting({
      name:this.playerName,
      area:areaName(this.player.x,this.player.z),
      areaEn:areaNameEn(this.player.x,this.player.z,this.player.level),
      time:this.time,
      wet:this.wet,
      riding:this.player.riding,
      lang:this.dogLang,
      seed:this.greetingSeed++,
    })
    const bubble=$('greeting-bubble')
    bubble.innerHTML=icon('wave',17)+'<span></span>'
    bubble.querySelector('span')!.textContent=text
    bubble.classList.add('visible')
    window.clearTimeout(this.greetingTimer)
    this.greetingTimer=window.setTimeout(()=>bubble.classList.remove('visible'),3400)
  }
  private toggleClean(){
    this.clean=!this.clean
    $('play').hidden=this.clean
    $('restore').hidden=!this.clean
    if(this.clean)this.notify('按 H 恢复界面')
  }
  private open(id:'guide'|'map'){
    this.paused=true
    this.events.mode('dialog')
    $<HTMLDialogElement>(id).showModal()
    if(id==='map')this.map.open()
  }
  private close(){
    for(const id of ['map','guide','robodog'])$<HTMLDialogElement>(id).close()
    if(this.activeDog){
      this.site.robodogs?.setEngaged(undefined)
      this.activeDog=undefined
    }
    this.paused=false
    this.events.mode('play')
    $('game').focus({preventScroll:true})
  }
  action(code:string){
    if(document.activeElement instanceof HTMLInputElement&&code!=='Escape')return false
    if(this.paused){
      if($<HTMLDialogElement>('robodog').open){
        if(code==='Escape'){this.close();return true}
        return false
      }
      if(code==='Escape'||code==='KeyM'&&$<HTMLDialogElement>('map').open||code==='Slash'&&$<HTMLDialogElement>('guide').open){
        this.close();return true
      }
      return false
    }
    if(code==='KeyT')this.setDaytime(this.time==='night'?'day':'night')
    else if(code==='KeyG')this.setDaytime(this.time==='sunset'?'day':'sunset')
    else if(code==='KeyP')$('wet').click()
    else if(code==='KeyR')this.player.center()
    else if(code==='KeyF'&&document.fullscreenEnabled)this.fullscreen()
    else if(this.photo){
      if(code==='KeyC'||code==='Escape')this.photoMode(false)
      else if(code==='KeyV')this.overview(!this.player.aerial)
      else if(code==='KeyB'&&!this.player.aerial)this.setFocus(!this.bokeh,true)
      else if(code==='Space')$('shutter').click()
      else return false
    }
    else if(code==='KeyH'||code==='Escape'&&this.clean)this.toggleClean()
    else if(code==='KeyV')this.toggleFpv()
    else if(code==='KeyB')this.toggleRide()
    else if(code==='KeyX'&&!this.clean)this.toggleSit()
    else if(code==='KeyL'&&!this.clean){
      const dog=this.nearbyDog()
      if(dog)this.openDog(dog)
    }
    else if(code==='KeyM')this.open('map')
    else if(code==='KeyN'&&this.guide.active)this.guide.stop()
    else if(code==='Slash'||code==='F1')this.open('guide')
    else if(code==='KeyC'&&!this.clean)this.photoMode(true)
    else return false
    return true
  }
  update(){
    this.guide.update(this.photo||this.clean)
    if(!this.photo&&!this.clean)this.map.update()
    this.updateRide()
    this.updateSit()
    this.updateTalk()
    this.updateGreeting()
  }
}
