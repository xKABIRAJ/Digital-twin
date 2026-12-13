// Local coordinates in metres. The entrance is at +z, the library along -z.
// The central paths, map and collision shapes all use this same coordinate system.
export type Point = [x: number, z: number]
export const PI = Math.PI, TAU = Math.PI * 2
export const { sin, cos, abs, hypot, floor, max, min } = Math
export const clamp = (v: number, a: number, b: number) => min(b, max(a, v))
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t
export const mixAngle = (a: number, b: number, t: number) => a + Math.atan2(sin(b - a), cos(b - a)) * t

export function random(seed: number) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
}

export function polar(radius: number, a: number, x = 0, z = 0): Point {
  return [x + sin(a) * radius, z - cos(a) * radius]
}

export function ellipse(x: number, z: number, rx: number, rz: number, steps = 48, yaw = 0): Point[] {
  return Array.from({length: steps}, (_, i) => {
    const dx = sin(TAU*i/steps)*rx, dz = -cos(TAU*i/steps)*rz
    return [x+dx*cos(yaw)+dz*sin(yaw), z+dz*cos(yaw)-dx*sin(yaw)]
  })
}

export function arc(r: number, a: number, b: number, x = 0, z = 0, n = 0): Point[] {
  n ||= Math.max(2, Math.ceil(Math.abs(b-a)*18))
  return Array.from({length: n+1}, (_, i) => polar(r, lerp(a, b, i/n), x, z))
}

export function sector(inner: number, outer: number, a: number, b: number, x = 0, z = 0): Point[] {
  return [...arc(outer,a,b,x,z), ...arc(inner,b,a,x,z)]
}

export function rect(x: number, z: number, w: number, d: number, yaw = 0): Point[] {
  return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]) =>
    [x + i*w*.5*cos(yaw) + j*d*.5*sin(yaw), z + j*d*.5*cos(yaw) - i*w*.5*sin(yaw)])
}

// The entrance–library axis points about 30° east of north. In this local
// frame the riverside straight runs diagonally, past the west-side stand.
// Dimensions are scaled with the academic core, including the 400 m oval.
export const campusBearing=30.45*PI/180
export function northUp(x:number,z:number):Point{
  return [x*cos(campusBearing)-z*sin(campusBearing),x*sin(campusBearing)+z*cos(campusBearing)]
}
export const atlas={width:632,x:148,z:0}
export const bounds = { x0: -119, x1: 430, z0: -277, z1: 91 }
const fieldScale=.69
export const field={
  x:312,z:-193,yaw:PI*.25,scale:fieldScale,
  half:84.39*fieldScale/2,radius:36.5*fieldScale,lane:1.22*fieldScale,lanes:8,
  width:68*fieldScale,length:105*fieldScale,
}
export const hall:Point=[276,-102]
export const outside=field.radius+field.lane*field.lanes
export function onField(u:number,v:number):Point{
  return [field.x+u*cos(field.yaw)+v*sin(field.yaw),field.z+v*cos(field.yaw)-u*sin(field.yaw)]
}
export function fieldCoords(x:number,z:number):Point{
  const dx=x-field.x,dz=z-field.z
  return [dx*cos(field.yaw)-dz*sin(field.yaw),dz*cos(field.yaw)+dx*sin(field.yaw)]
}
export function oval(r:number,spaced=false):Point[]{
  // The strip mesh needs only two endpoints per straight. For interpolated
  // runner paths use even chord lengths so the turns cannot bow the straight.
  const n=spaced?Math.ceil(field.half*128/(r*PI)):1
  const straight=(side:number)=>Array.from({length:n-1},(_,i):Point=>
    [side*r,side*field.half*(2*(i+1)/n-1)])
  return [...arc(r,-PI/2,PI/2,0,-field.half,64),...straight(1),
    ...arc(r,PI/2,PI*1.5,0,field.half,64),...straight(-1)].map(([u,v])=>onField(u,v))
}
export const behindStand=(u:number,v:number)=>onField(-56.4+u,v-2.57)
export const practiceSpots=[onField(-14,19),onField(-6,6)]
export const localFieldGLSL=`
  vec2 fieldCoords(vec2 p){
    vec2 delta=p-vec2(${field.x}.,${field.z}.);
    float c=${cos(field.yaw).toFixed(9)},s=${sin(field.yaw).toFixed(9)};
    return mat2(c,s,-s,c)*delta;
  }
`

export type Place = {
  id: string
  name: string
  en: string
  icon: string
  center: Point
  spawn: Point
  yaw: number
  pitch?: number
  upper?: boolean
  detail: string
}

export const places: Place[] = [
  { id:'plaza', name:'红鸟广场', en:'Red Bird Plaza', icon:'bird', center:[0,0], spawn:[0,22.6], yaw:0, pitch:-.022,
    detail:'沿着棕榈大道走进校园，红鸟日晷立在环形水景中央。穿过日晷后方的行政楼，就能看到中央河道。' },
  { id:'gate', name:'学校正门', en:'Main Entrance', icon:'gate', center:[0,60], spawn:[-.68,71.04], yaw:.02, pitch:.064,
    detail:'从笃学路走上弧形入口广场，浅色石墙上是蓝金色校徽和中英文校名。穿过两排棕榈树便是红鸟广场。' },
  { id:'admin', name:'行政楼', en:'Administration Building', icon:'building', center:[0,-36], spawn:[.3,-62], yaw:Math.PI, pitch:-.10,
    detail:'两翼阶梯式退台，顶部的玻璃连廊横跨中央通道。夜里，檐下的灯带会勾勒出整座楼的弧线。' },
  { id:'activity', name:'大学活动中心', en:'University Activity Center', icon:'stage', center:[78,-19], spawn:[84,20.4], yaw:.17, pitch:-.043,
    detail:'活动中心紧邻行政楼，屋面从绿坡向上扬起。绕到临街一侧，可以看到尖角屋檐的轮廓。' },
  { id:'canal', name:'中央河道', en:'Central Waterway', icon:'waves', center:[0,-77], spawn:[-6.24,-70.6], yaw:.15,
    detail:'河道从教学楼之间穿过，几座小桥连接两岸的步道。沿水向前，可以从连廊下走到图书馆。' },
  { id:'hub', name:'中央枢纽', en:'Central Hub · Sky Garden', icon:'hub', center:[0,-120], spawn:[-3.4,-127.2], yaw:.07, pitch:.063, upper:true,
    detail:'在空中花园俯看河道和图书馆。沿连廊往东或往西走，两端的室外楼梯都能回到地面。' },
  { id:'west', name:'西区学术楼', en:'West Academic Buildings', icon:'building', center:[-67,-131], spawn:[-26,-157], yaw:-1.30, pitch:-.137,
    detail:'玻璃幕墙前的白色竖向遮阳构件，随着楼层错动。走近楼角，可以看清悬挑的玻璃体块。' },
  { id:'east', name:'东区学术楼', en:'East Academic Buildings', icon:'building', center:[67,-131], spawn:[30,-88], yaw:1.29, pitch:-.107,
    detail:'学术楼围合出中央庭院。沿步道穿过楼间的通廊，往外走便是运动区。' },
  { id:'library', name:'图书馆', en:'Library', icon:'book', center:[0,-209], spawn:[-8.65,-171], yaw:.22, pitch:-.138,
    detail:'圆窗和拱形开口打破了立面上密集的格栅。沿水边可以走过拱洞，从另一侧回望校园。' },
  { id:'sports', name:'运动场', en:'Sports Ground', icon:'track', center:[field.x,field.z], spawn:onField(-field.radius-2.5*field.lane,-36.45), yaw:PI-field.yaw, pitch:.044,
    detail:'越过东区学术楼和室外球场，沿河湾就能找到红色跑道。白色看台背后是三片网球场，往宿舍方向是体育馆。' },
  { id:'gym', name:'体育馆', en:'Sports Hall', icon:'gym', center:hall, spawn:[222,-103], yaw:1.418, pitch:-.096,
    detail:'橙色竖向格栅沿着弧形外墙展开，上方是椭圆形金属屋顶。沿白色雨棚往北绕行，可前往看台和田径场。' },
  { id:'residence', name:'学生生活区', en:'Student Residences', icon:'building', center:[154,-4], spawn:[126.8,-4], yaw:1.56, pitch:-.081,
    detail:'宿舍楼之间的步行街连接两排花树和长椅。向西穿过路口就是大学活动中心，向东沿街走可从楼间小路前往体育馆。' },
]
export const bridges = [62, 85, 114, 132, 168, 194, 233]
export function river(s: number) {
  const f = Math.min(1, (s-49)/14, (238-s)/14)
  const w = Math.max(.6, 4.9 + 1.5*sin(s*.095) + 1.1*cos(s*.16)) * Math.max(.45, f)
  const x = (sin((s-49)*.08)*2.25 + sin((s-49)*.146)*.95) * f
  return { x, w, left: x-w, right: x+w }
}

export function areaName(x: number, z: number) {
  // Viewpoints across a plaza or on a bridge often lie outside the building footprint.
  for(const p of places)if(hypot(x-p.spawn[0],z-p.spawn[1])<6.35)return p.name
  if (x > 116 && z < -48) {
    const [u,v]=fieldCoords(x,z)
    if(u< -43&&u> -74&&abs(v)<25)return '网球场'
    if(hypot(u,max(0,abs(v)-field.half))<outside+12)return '运动场'
    if(x>228&&z> -137)return '体育馆'
    if(x>233)return '运动场'
    return z< -113?'室外球场':'体育区草坪'
  }
  if (x > 110) return '学生生活区'
  if (z > 52 && abs(x)<30) return '学校正门'
  if (z > 33 && abs(x)<12) return '棕榈大道'
  if (z > 25 && abs(x)>28) return '校前花园'
  if (z > -54 && x>50) return '大学活动中心'
  if (z > -55 && x < -51) return '西侧草坪'
  if (z < -169 && abs(x)<43) return '图书馆'
  if (z < -52 && abs(x)>29) return x<0 ? '西区学术楼' : '东区学术楼'
  if (z < -52) return z > -88 || z < -161 ? '中央河道' : '中央枢纽'
  if (z < -22 || (abs(x)>27 && z<6)) return '行政楼'
  return '红鸟广场'
}
