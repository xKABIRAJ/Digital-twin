import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Site, V3 } from './geometry.ts'
import {
  type Place, type Point, PI, TAU, abs, cos, sin, hypot, max, min,
  clamp, lerp, mixAngle, places, areaName, northUp,
} from './plan.ts'
import { deck } from './elevation.ts'

export type RoboDogStyle = 'go2' | 'spot'

export type RoboDogInfo = {
  id: string
  name: string
  en: string
  x: number
  z: number
  level: number
  battery: number
  engaged: boolean
}

export type RoboDogDirectory = {
  nearest(x: number, z: number, level: number, maxDist?: number): RoboDogInfo | undefined
  setEngaged(id: string | undefined): void
}

export type LocationAnswer = {
  reply: string
  place?: Place
  cycleTarget?: { x: number, z: number }
  distance?: number
  compass?: string
}

export type RoboDogGround = {
  floorHeight(x: number, z: number): number
  blocked(x: number, z: number, y?: number, r?: number): boolean
}

export type RoboDogSpec = {
  id: string
  style: RoboDogStyle
  name: string
  en: string
  waypoints: Point[]
  closed: boolean
  phase: number
  speed: number
  battery: number
  seed: number
}

export type RoboDogLegPose = { hip: number, knee: number }
export type RoboDogPose = {
  bodyY: number
  bodyPitch: number
  bodyRoll: number
  headYaw: number
  headPitch: number
  headRoll: number
  lidarYaw: number
  visorGlow: number
  frontLegs: [RoboDogLegPose, RoboDogLegPose]
  hindLegs: [RoboDogLegPose, RoboDogLegPose]
}

export const ROBODOG_CULL_DISTANCE = 85
export const ROBODOG_ATTEND_RANGE = 4.2

// Three autonomous campus robotic dogs patrolling unobstructed main walkways:
// Go2-01 (Red Bird Plaza, Unitree Go2), Spot-02 (Central Waterway, Spot industrial),
// and Go2-03 (Student Residences, Unitree Go2).
export const ROBODOG_SPECS: readonly RoboDogSpec[] = [
  {
    id: 'go2-01',
    style: 'go2',
    name: 'Go2-01 · Red Bird Guide',
    en: 'Red Bird Guide Dog',
    waypoints: [
      [0, 17.5], [4.8, 17.7], [5.4, 20.6], [2.4, 22.8],
      [-2.4, 22.8], [-5.4, 20.6], [-4.8, 17.7],
    ],
    closed: true,
    phase: 0.21,
    speed: 1.08,
    battery: 94,
    seed: 11,
  },
  {
    id: 'spot-02',
    style: 'spot',
    name: 'Spot-02 · Waterway Patrol',
    en: 'Waterway Patrol Dog',
    waypoints: [
      [-6.8, -68.5], [-8.2, -77.5], [-8.8, -85.0], [-8.5, -95.0],
    ],
    closed: false,
    phase: 0.18,
    speed: 1.12,
    battery: 88,
    seed: 23,
  },
  {
    id: 'go2-03',
    style: 'go2',
    name: 'Go2-03 · Residence Guide',
    en: 'Residence Guide Dog',
    waypoints: [
      [132.5, -3.5], [150.0, -3.5], [168.0, -3.5],
    ],
    closed: false,
    phase: 0.05,
    speed: 1.05,
    battery: 91,
    seed: 37,
  },
]

const COMPASS_EN = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'] as const
const COMPASS_ZH = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'] as const

const PLACE_DETAIL_EN: Record<string, string> = {
  plaza: 'Walk in along Palm Avenue to find the Red Bird sundial rising from the circular reflecting pool, with the Administration Building and Central Waterway just beyond.',
  gate: 'The curved entrance plaza opens off Duxue Road with the university crest and bilingual stone wall, leading straight into Palm Avenue and Red Bird Plaza.',
  admin: 'Stepped twin wings flank a central passage spanned by an upper glass skybridge whose warm soffit strip lights glow after dusk.',
  activity: 'Next to the Administration Building, its sweeping roof lifts up from the green lawn toward a crisp pointed eave along the street.',
  canal: 'The Central Waterway winds between the academic wings with seven footbridges linking the stone and timber banks all the way to the Library.',
  hub: 'The elevated Sky Garden overlooks the waterway and Library; outdoor staircases on both the east and west ends connect back down to ground level.',
  west: 'Tall vertical white sun-shading fins step across the glazed curtain walls around a shaded academic courtyard.',
  east: 'Academic buildings wrap around a quiet central court, with breezeways leading east toward the outdoor courts and sports precinct.',
  library: 'Circular portholes and arched openings punctuate the louvered facade; footpaths pass right through the waterside arches.',
  sports: 'Across the canal bend past the outdoor courts lies the red 400 m running track, white grandstand, and three tennis courts.',
  gym: 'Orange vertical louvers wrap the curved Sports Hall beneath an elliptical metal roof, with a white canopy path heading north to the track.',
  residence: 'The pedestrian promenade between the student dormitories is lined with flowerbeds, benches, and shady trees, connecting west to the Activity Center and east toward the Sports Hall.',
}

const AREA_NAME_EN: Record<string, string> = {
  '红鸟广场': 'Red Bird Plaza',
  '学校正门': 'Main Entrance',
  '棕榈大道': 'Palm Avenue',
  '校前花园': 'Front Garden',
  '大学活动中心': 'University Activity Center',
  '西侧草坪': 'West Lawn',
  '图书馆': 'Library',
  '西区学术楼': 'West Academic Buildings',
  '东区学术楼': 'East Academic Buildings',
  '中央河道': 'Central Waterway',
  '中央枢纽': 'Central Hub · Sky Garden',
  '行政楼': 'Administration Building',
  '学生生活区': 'Student Residences',
  '网球场': 'Tennis Courts',
  '运动场': 'Sports Ground',
  '体育馆': 'Sports Hall',
  '室外球场': 'Outdoor Courts',
  '体育区草坪': 'Sports Lawn',
}

export function areaNameEn(x: number, z: number, level = 0): string {
  if (level >= deck.y * 0.5) return 'Central Hub · Sky Garden'
  const zh = areaName(x, z)
  return AREA_NAME_EN[zh] ?? 'HKUST(GZ) Campus'
}

const PLACE_ALIASES: Record<string, string[]> = {
  plaza: ['plaza', 'red bird', 'bird', 'sundial', '红鸟', '广场', '日晷'],
  gate: ['gate', 'entrance', 'main gate', 'main entrance', '正门', '校门', '大门', '入口', '笃学路'],
  admin: ['admin', 'administration', '行政', '行政楼'],
  activity: ['activity', 'uac', 'stage', '活动中心', '大学活动中心', '学活', '礼堂'],
  canal: ['canal', 'waterway', 'river', 'bridge', '河道', '中央河道', '水岸', '河边'],
  hub: ['hub', 'sky garden', 'garden', 'deck', 'roof', 'rooftop', '中央枢纽', '枢纽', '空中花园', '天台'],
  west: ['west', 'west academic', '西区', '西学术', '西侧学术'],
  east: ['east', 'east academic', '东区', '东学术', '东侧学术'],
  library: ['library', 'lib', 'book', 'books', 'study', 'read', '图书馆', '自习', '借书'],
  sports: ['sports', 'sports ground', 'track', 'stadium', 'field', 'pitch', 'tennis', 'football', 'soccer', '运动场', '操场', '田径', '跑道', '网球'],
  gym: ['gym', 'sports hall', 'hall', 'indoor', 'basketball', '体育馆', '健身'],
  residence: ['residence', 'residences', 'dorm', 'dorms', 'dormitory', 'housing', '生活区', '学生生活区', '宿舍', '学生宿舍', '住宿'],
}

const BIKE_KEYWORDS = ['bike', 'bicycle', 'cycle', 'cycling', 'ride', '单车', '自行车', '骑车', '骑行', '共享单车']
const HERE_KEYWORDS = ['where am i', 'current location', 'my location', 'here', '我在哪', '我在哪里', '当前位置', '这里', '在哪儿']

function compassInfo(dx: number, dz: number) {
  const [east, south] = northUp(dx, dz)
  const bearing = Math.atan2(east, -south)
  const idx = ((Math.round(bearing / (PI / 4)) % 8) + 8) % 8
  return { en: COMPASS_EN[idx], zh: COMPASS_ZH[idx] }
}

function relativeDirection(dx: number, dz: number, yaw: number) {
  const fwd = dx * sin(yaw) - dz * cos(yaw)
  const right = dx * cos(yaw) + dz * sin(yaw)
  const a = Math.atan2(right, fwd)
  if (abs(a) <= PI / 4) return { en: 'straight ahead', zh: '正前方' }
  if (a > PI / 4 && a < 3 * PI / 4) return { en: 'to your right', zh: '右手边' }
  if (a < -PI / 4 && a > -3 * PI / 4) return { en: 'to your left', zh: '左手边' }
  return { en: 'behind you', zh: '后方' }
}

function isChineseQuery(q: string) {
  return /[\u4e00-\u9fff]/.test(q)
}

function matchPlace(normalized: string): Place | undefined {
  let best: { place: Place, score: number } | undefined
  for (const place of places) {
    const terms = [place.id, place.name.toLowerCase(), place.en.toLowerCase(), ...(PLACE_ALIASES[place.id] ?? [])]
    for (const term of terms) {
      if (!normalized.includes(term)) continue
      const score = term.length + (term === normalized ? 20 : 0)
      if (!best || score > best.score) best = { place, score }
    }
  }
  return best?.place
}

export function answerLocationQuery(
  query: string,
  playerX: number,
  playerZ: number,
  playerYaw: number,
  playerLevel: number,
  nearestBike?: { x: number, z: number },
  lang: 'en' | 'zh' | 'auto' = 'auto',
): LocationAnswer {
  const raw = query.trim()
  const q = raw.toLowerCase()
  const zh = lang === 'zh' ? true : lang === 'en' ? false : isChineseQuery(raw)
  const onDeck = playerLevel >= deck.y * 0.5
  const currentAreaZh = onDeck ? '空中花园' : areaName(playerX, playerZ)
  const currentAreaEn = areaNameEn(playerX, playerZ, playerLevel)

  const ranked = places
    .map(p => {
      const dx = p.spawn[0] - playerX, dz = p.spawn[1] - playerZ
      return { place: p, dist: Math.round(hypot(dx, dz)), dx, dz }
    })
    .sort((a, b) => a.dist - b.dist)

  // 1. Specific campus landmark query (takes precedence over generic "where is ...").
  const matched = q ? matchPlace(q) : undefined
  if (matched) {
    const dx = matched.spawn[0] - playerX
    const dz = matched.spawn[1] - playerZ
    const distance = Math.round(hypot(dx, dz))
    const dir = compassInfo(dx, dz)
    const rel = relativeDirection(dx, dz, playerYaw)
    const compass = zh ? dir.zh : dir.en
    const detailEn = PLACE_DETAIL_EN[matched.id] ?? ''
    if (distance <= 8 && Boolean(matched.upper) === onDeck) {
      const reply = zh
        ? `你现在就在${matched.name}附近！${matched.detail}`
        : `You are right at ${matched.en}! ${detailEn}`
      return { reply, place: matched, distance, compass }
    }
    const levelNoteEn = matched.upper && !onDeck ? ' Take the outdoor stairs up to the upper sky deck.' : ''
    const levelNoteZh = matched.upper && !onDeck ? ' 可从东西两侧室外楼梯登上二层空中花园。' : ''
    const reply = zh
      ? `${matched.name}在你的${rel.zh}（${dir.zh}方向），直线距离约 ${distance} 米。${levelNoteZh}${matched.detail}`
      : `${matched.en} is about ${distance} m ${dir.en}, ${rel.en}.${levelNoteEn} ${detailEn}`
    return { reply, place: matched, distance, compass }
  }

  // 2. Nearest bicycle query.
  if (BIKE_KEYWORDS.some(k => q.includes(k))) {
    if (nearestBike) {
      const dx = nearestBike.x - playerX, dz = nearestBike.z - playerZ
      const distance = Math.round(hypot(dx, dz))
      const dir = compassInfo(dx, dz)
      const rel = relativeDirection(dx, dz, playerYaw)
      const compass = zh ? dir.zh : dir.en
      const reply = zh
        ? `最近的校园单车在你的${rel.zh}（${dir.zh}方向），距离约 ${distance} 米。点击“导航去骑车”即可沿箭头直达，走近后按 B 键骑行！`
        : `The nearest campus bicycle is ${distance} m ${dir.en}, ${rel.en}. Tap "Route to bike" to follow the arrows right to it, then press B to ride!`
      return { reply, cycleTarget: { x: nearestBike.x, z: nearestBike.z }, distance, compass }
    }
    const reply = zh
      ? '附近暂未检测到停放单车，你可以前往红鸟广场西侧、学术楼庭院或学生生活区车棚寻找单车。'
      : 'No parked bicycles are detected right next to you, but there are cycle racks near Red Bird Plaza, the academic courts, and Student Residences.'
    return { reply }
  }

  // 3. Current location query ("Where am I?" / "我在哪").
  if (HERE_KEYWORDS.some(k => q.includes(k)) || q === 'where' || q === 'location' || q === 'position' || q === '位置') {
    const top3 = ranked.slice(0, 3)
    const dir0 = compassInfo(top3[0].dx, top3[0].dz)
    if (zh) {
      const list = top3
        .map(r => `${r.place.name}（${compassInfo(r.dx, r.dz).zh} ${r.dist} 米）`)
        .join('、')
      return {
        reply: `你当前位于「${currentAreaZh}」。周边最近地标：${list}。`,
        place: top3[0].place,
        distance: top3[0].dist,
        compass: dir0.zh,
      }
    }
    const list = top3
      .map(r => `${r.place.en} (${r.dist} m ${compassInfo(r.dx, r.dz).en})`)
      .join(', ')
    return {
      reply: `You are at ${currentAreaEn}. Nearest landmarks: ${list}.`,
      place: top3[0].place,
      distance: top3[0].dist,
      compass: dir0.en,
    }
  }

  // 4. Helpful fallback suggesting nearest landmark & example queries.
  const closest = ranked[0]
  const dir = compassInfo(closest.dx, closest.dz)
  const compass = zh ? dir.zh : dir.en
  const reply = zh
    ? `我是校园导览机器狗！你可以问我“我在哪”、“最近单车”，或任意地标（如图书馆、红鸟广场、学生生活区、体育馆、空中花园）。距离你最近的地标是${closest.place.name}（${dir.zh}约 ${closest.dist} 米）。`
    : `I can guide you anywhere on the HKUST(GZ) campus! Ask "Where am I?", "Nearest bike", or any landmark such as Library, Red Bird Plaza, Student Residences, Sports Hall, or Sky Garden. Right now the closest landmark is ${closest.place.en} (${closest.dist} m ${dir.en}).`
  return { reply, place: closest.place, distance: closest.dist, compass }
}

function wrapAngle(a: number) {
  return Math.atan2(sin(a), cos(a))
}

function samplePath(pts: Point[], u: number, closed: boolean): { x: number, z: number, tx: number, tz: number, length: number } {
  const n = pts.length
  const segCount = closed ? n : n - 1
  const lengths: number[] = []
  let total = 0
  for (let i = 0; i < segCount; i++) {
    const a = pts[i], b = pts[(i + 1) % n]
    const l = hypot(b[0] - a[0], b[1] - a[1])
    lengths.push(l)
    total += l
  }
  const target = clamp(closed ? (((u % 1) + 1) % 1) : u, 0, 1) * total
  let acc = 0
  for (let i = 0; i < segCount; i++) {
    const segLen = max(1e-5, lengths[i])
    if (target <= acc + segLen || i === segCount - 1) {
      const t = clamp((target - acc) / segLen, 0, 1)
      const a = pts[i], b = pts[(i + 1) % n]
      return {
        x: lerp(a[0], b[0], t),
        z: lerp(a[1], b[1], t),
        tx: (b[0] - a[0]) / segLen,
        tz: (b[1] - a[1]) / segLen,
        length: max(1, total),
      }
    }
    acc += segLen
  }
  return { x: pts[0][0], z: pts[0][1], tx: 0, tz: -1, length: max(1, total) }
}

export class RoboDogController {
  readonly spec: RoboDogSpec
  x = 0
  y = 0
  z = 0
  level = 0
  facing = 0
  speed = 0
  gaitPhase = 0
  attention = 0
  engaged = false
  headYaw = 0
  headPitch = 0
  lidarYaw = 0

  private phase: number
  private sign = 1
  private pauseTimer = 0
  private lateralOffset = 0

  constructor(spec: RoboDogSpec, ground?: RoboDogGround) {
    this.spec = spec
    this.phase = clamp(spec.phase, 0, 1)
    const pt = samplePath(spec.waypoints, this.phase, spec.closed)
    this.x = pt.x
    this.z = pt.z
    this.facing = Math.atan2(-pt.tx, -pt.tz)
    this.y = ground ? ground.floorHeight(this.x, this.z) : 0.049
  }

  info(): RoboDogInfo {
    return {
      id: this.spec.id,
      name: this.spec.name,
      en: this.spec.en,
      x: this.x,
      z: this.z,
      level: this.level,
      battery: this.spec.battery,
      engaged: this.engaged,
    }
  }

  step(dt: number, ground: RoboDogGround, playerX: number, playerZ: number, playerLevel = 0) {
    const safeDt = clamp(dt, 0, 0.25)
    if (safeDt <= 0) {
      this.y = ground.floorHeight(this.x, this.z)
      return
    }

    this.lidarYaw = (this.lidarYaw + safeDt * 7.8) % TAU

    const sameLevel = abs(playerLevel - this.level) < 0.75
    const dist = hypot(this.x - playerX, this.z - playerZ)
    const attentive = sameLevel && (this.engaged || dist <= ROBODOG_ATTEND_RANGE)
    const attentionGoal = this.engaged
      ? 1
      : attentive
        ? clamp(1.3 - dist / ROBODOG_ATTEND_RANGE, 0.35, 1)
        : 0
    this.attention = lerp(this.attention, attentionGoal, 1 - Math.exp(-safeDt * 6.5))

    const shouldStop = this.engaged || (attentive && dist < 3.4) || this.pauseTimer > 0
    if (this.pauseTimer > 0) this.pauseTimer = max(0, this.pauseTimer - safeDt)

    const targetSpeed = shouldStop ? 0 : attentive ? this.spec.speed * 0.42 : this.spec.speed
    this.speed = lerp(this.speed, targetSpeed, 1 - Math.exp(-safeDt * 7.5))
    if (this.speed < 0.008 && targetSpeed === 0) this.speed = 0

    const cur = samplePath(this.spec.waypoints, this.phase, this.spec.closed)
    let nextPhase = this.phase + (this.sign * this.speed * safeDt) / cur.length
    if (this.spec.closed) {
      nextPhase = ((nextPhase % 1) + 1) % 1
    } else if (nextPhase >= 1 || nextPhase <= 0) {
      nextPhase = clamp(nextPhase, 0, 1)
      this.sign *= -1
      this.pauseTimer = 1.6
    }

    const next = samplePath(this.spec.waypoints, nextPhase, this.spec.closed)
    const nx = -next.tz, nz = next.tx
    let targetX = next.x + nx * this.lateralOffset
    let targetZ = next.z + nz * this.lateralOffset
    let targetY = ground.floorHeight(targetX, targetZ)

    // Keep clear of any campus obstacles along walkways.
    if (ground.blocked(targetX, targetZ, targetY + 0.25, 0.28)) {
      let cleared = false
      for (const offset of [0, 0.45, -0.45, 0.9, -0.9, 1.35, -1.35]) {
        const cx = next.x + nx * offset
        const cz = next.z + nz * offset
        const cy = ground.floorHeight(cx, cz)
        if (!ground.blocked(cx, cz, cy + 0.25, 0.28)) {
          targetX = cx
          targetZ = cz
          targetY = cy
          this.lateralOffset = lerp(this.lateralOffset, offset, 1 - Math.exp(-safeDt * 8))
          cleared = true
          break
        }
      }
      if (!cleared) {
        targetX = this.x
        targetZ = this.z
        targetY = ground.floorHeight(this.x, this.z)
        this.speed = 0
      } else {
        this.phase = nextPhase
      }
    } else {
      this.lateralOffset = lerp(this.lateralOffset, 0, 1 - Math.exp(-safeDt * 2.5))
      this.phase = nextPhase
    }

    this.x = targetX
    this.z = targetZ
    this.y = targetY

    // Face player when engaged or stopped nearby; otherwise follow patrol heading.
    const toPlayer = Math.atan2(this.x - playerX, this.z - playerZ)
    const pathHeading = Math.atan2(-next.tx * this.sign, -next.tz * this.sign)
    const desiredFacing = (this.engaged || (attentive && dist < 3.4)) ? toPlayer : pathHeading
    this.facing = mixAngle(this.facing, desiredFacing, 1 - Math.exp(-safeDt * (this.engaged ? 6.5 : 5.2)))

    // Attentive front sensor head tracking toward player.
    const relBearing = wrapAngle(toPlayer - this.facing)
    const targetHeadYaw = attentive ? clamp(relBearing, -0.72, 0.72) : 0
    const targetHeadPitch = attentive ? clamp(Math.atan2(1.05, max(1.0, dist)) * 0.42, 0.08, 0.34) : 0
    this.headYaw = lerp(this.headYaw, targetHeadYaw, 1 - Math.exp(-safeDt * 8))
    this.headPitch = lerp(this.headPitch, targetHeadPitch, 1 - Math.exp(-safeDt * 7.5))

    const strideFreq = 2.15 + this.speed * 1.1
    this.gaitPhase = (this.gaitPhase + safeDt * TAU * strideFreq * min(1, this.speed / 0.25)) % TAU
  }

  pose(time: number): RoboDogPose {
    const t = time + this.spec.seed * 0.19
    const motion = clamp(this.speed / 0.55, 0, 1)
    // Smooth diagonal trot gait: Pair A (frontL + hindR) vs Pair B (frontR + hindL).
    const stride = 0.34 * motion
    const lift = 0.52 * motion

    const legAt = (phase: number): RoboDogLegPose => {
      const swing = sin(phase)
      const clearance = max(0, cos(phase))
      return {
        hip: 0.44 + stride * swing + 0.14 * clearance * motion,
        knee: -0.88 - lift * clearance,
      }
    }

    const pairA = legAt(this.gaitPhase)
    const pairB = legAt(this.gaitPhase + PI)
    const trotBob = motion * 0.011 * abs(sin(this.gaitPhase))
    const idleHum = (1 - motion) * 0.004 * sin(t * 2.2)
    const greetNod = this.attention * (0.045 + 0.028 * sin(t * 3.1))

    return {
      bodyY: 0.45 + trotBob + idleHum - this.attention * 0.014,
      bodyPitch: greetNod + motion * 0.022 * sin(this.gaitPhase * 2),
      bodyRoll: motion * 0.024 * cos(this.gaitPhase),
      headYaw: this.headYaw,
      headPitch: this.headPitch + (this.engaged ? 0.05 * sin(t * 4.2) : 0),
      headRoll: this.attention * 0.11 * sin(t * 1.35 + this.spec.seed),
      lidarYaw: this.lidarYaw,
      visorGlow: this.engaged ? 1 : 0.45 + 0.55 * this.attention,
      frontLegs: [pairA, pairB],
      hindLegs: [pairB, pairA],
    }
  }
}

class RobotCollector {
  private pieces: T.BufferGeometry[] = []

  add(geo: T.BufferGeometry, hex: number) {
    const nonIndexed = geo.index ? geo.toNonIndexed() : geo
    if (!nonIndexed.getAttribute('normal')) nonIndexed.computeVertexNormals()
    const pos = nonIndexed.getAttribute('position')
    if (!nonIndexed.getAttribute('uv')) {
      nonIndexed.setAttribute('uv', new T.BufferAttribute(new Float32Array(pos.count * 2), 2))
    }
    const c = new T.Color(hex)
    const colors = new Float32Array(pos.count * 3)
    for (let i = 0; i < pos.count; i++) c.toArray(colors, i * 3)
    nonIndexed.setAttribute('color', new T.BufferAttribute(colors, 3))
    this.pieces.push(nonIndexed)
  }

  rbox(pt: V3, size: V3, radius: number, hex: number, rx = 0, ry = 0, rz = 0) {
    const g = new RoundedBoxGeometry(size[0], size[1], size[2], 2, radius)
    if (rz) g.rotateZ(rz)
    if (rx) g.rotateX(rx)
    if (ry) g.rotateY(ry)
    g.translate(...pt)
    this.add(g, hex)
  }

  cyl(pt: V3, rTop: number, rBot: number, len: number, hex: number, rx = 0, rz = 0, segs = 14) {
    const g = new T.CylinderGeometry(rTop, rBot, len, segs, 1)
    if (rz) g.rotateZ(rz)
    if (rx) g.rotateX(rx)
    g.translate(...pt)
    this.add(g, hex)
  }

  ring(pt: V3, radius: number, tube: number, hex: number, rx = 0, ry = 0) {
    const g = new T.TorusGeometry(radius, tube, 8, 18)
    if (rx) g.rotateX(rx)
    if (ry) g.rotateY(ry)
    g.translate(...pt)
    this.add(g, hex)
  }

  rod(a: V3, b: V3, r: number, hex: number, segs = 8) {
    const pa = new T.Vector3(...a), pb = new T.Vector3(...b)
    const dir = pb.clone().sub(pa)
    const len = dir.length()
    const g = new T.CylinderGeometry(r, r, len, segs, 1)
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()))
    g.translate((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5)
    this.add(g, hex)
  }

  sphere(pt: V3, r: V3, hex: number) {
    const g = new T.SphereGeometry(1, 12, 9)
    g.scale(...r)
    g.translate(...pt)
    this.add(g, hex)
  }

  mount(parent: T.Object3D, material: T.Material, name: string) {
    const merged = mergeGeometries(this.pieces, false)
    this.pieces.length = 0
    const mesh = new T.Mesh(merged, material)
    mesh.name = name
    mesh.castShadow = true
    mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }
}

export type RoboDogModel = {
  root: T.Group
  body: T.Group
  head: T.Group
  lidar: T.Group
  visorMat: T.MeshBasicMaterial
  frontLegs: [{ hip: T.Group, knee: T.Group }, { hip: T.Group, knee: T.Group }]
  hindLegs: [{ hip: T.Group, knee: T.Group }, { hip: T.Group, knee: T.Group }]
  applyPose(pose: RoboDogPose, night: number): void
}

const CARBON = 0x1e2228
const RUBBER = 0x13161b
const SILVER = 0xd2d9e0
const GUNMETAL = 0x3a434e
const SPOT_AMBER = 0xe8a825
const GO2_PEARL = 0xf0f2f5

export function createRoboDogModel(
  material: T.Material,
  style: RoboDogStyle = 'go2',
  name = 'Robotic dog',
): RoboDogModel {
  const build = new RobotCollector()
  const root = new T.Group()
  root.name = name

  const body = new T.Group()
  body.name = 'chassis'
  body.position.set(0, 0.45, 0)
  root.add(body)

  const visorMat = new T.MeshBasicMaterial({ color: 0x36f0d2 })

  // 1. Style-specific industrial chassis armor & frame.
  if (style === 'spot') {
    // Spot-style Industrial: matte carbon-fiber spine + chamfered safety-amber/gold armor plates.
    build.rbox([0, 0, 0], [0.21, 0.14, 0.65], 0.016, CARBON)
    build.rbox([0, 0.078, 0.01], [0.195, 0.026, 0.60], 0.010, SPOT_AMBER)
    build.rbox([0, -0.072, 0.02], [0.175, 0.022, 0.46], 0.008, RUBBER)
    build.rbox([0, 0.004, 0.34], [0.18, 0.11, 0.055], 0.014, CARBON)
    for (const side of [-1, 1]) {
      build.rbox([side * 0.114, 0.008, 0], [0.028, 0.118, 0.56], 0.010, SPOT_AMBER)
      build.rbox([side * 0.102, 0.066, 0], [0.036, 0.024, 0.58], 0.008, SPOT_AMBER, 0, 0, -side * 0.36)
      // Exposed rotary hip servo housings + metallic collar rings.
      for (const z of [-0.245, 0.245]) {
        build.cyl([side * 0.132, -0.02, z], 0.046, 0.046, 0.058, CARBON, 0, PI / 2, 14)
        build.ring([side * 0.158, -0.02, z], 0.039, 0.006, SILVER, 0, PI / 2)
      }
      // Top rear grab handle
      build.rbox([side * 0.058, 0.112, 0.21], [0.016, 0.044, 0.016], 0.004, CARBON)
    }
    build.rbox([0, 0.132, 0.21], [0.132, 0.016, 0.018], 0.005, SPOT_AMBER)
  } else {
    // Unitree Go2-style: sleek pearl-white sculpted shell over brushed gunmetal-titanium frame.
    build.rbox([0, -0.006, 0], [0.205, 0.128, 0.62], 0.020, GUNMETAL)
    build.rbox([0, 0.048, -0.01], [0.224, 0.072, 0.61], 0.028, GO2_PEARL)
    build.rbox([0, 0.008, 0.325], [0.185, 0.092, 0.065], 0.024, GO2_PEARL)
    build.rbox([0, -0.068, 0.01], [0.165, 0.022, 0.44], 0.009, CARBON)
    for (const side of [-1, 1]) {
      build.rbox([side * 0.112, 0.012, -0.01], [0.024, 0.094, 0.54], 0.011, GO2_PEARL)
      // Exposed metallic rotary servo rings at hips.
      for (const z of [-0.245, 0.245]) {
        build.cyl([side * 0.128, -0.02, z], 0.045, 0.045, 0.056, GUNMETAL, 0, PI / 2, 16)
        build.ring([side * 0.156, -0.02, z], 0.040, 0.007, SILVER, 0, PI / 2)
      }
      // Thin glowing cyan LED strips along both flanks.
      const flankLed = new T.Mesh(new T.BoxGeometry(0.008, 0.010, 0.36), visorMat)
      flankLed.name = side < 0 ? 'FlankLedL' : 'FlankLedR'
      flankLed.position.set(side * 0.126, 0.014, 0)
      body.add(flankLed)
    }
  }
  build.mount(body, material, 'Chassis')

  // 2. Spinning 360° LiDAR turret (back-mounted pedestal for Spot; chin optical LiDAR rotor for Go2).
  const lidar = new T.Group()
  lidar.name = 'lidar'
  if (style === 'spot') {
    lidar.position.set(0, 0.092, -0.08)
    body.add(lidar)
    build.cyl([0, 0.022, 0], 0.044, 0.056, 0.044, CARBON, 0, 0, 14)
    build.cyl([0, 0.064, 0], 0.052, 0.052, 0.042, 0x10141c, 0, 0, 16)
    build.cyl([0, 0.090, 0], 0.049, 0.052, 0.014, SPOT_AMBER, 0, 0, 16)
    build.rbox([0, 0.064, -0.048], [0.026, 0.018, 0.014], 0.004, SILVER)
    build.mount(lidar, material, 'LiDAR')
  } else {
    lidar.position.set(0, -0.026, -0.352)
    body.add(lidar)
    build.cyl([0, 0, 0], 0.034, 0.034, 0.022, GUNMETAL, 0, 0, 14)
    build.rbox([0, 0, -0.030], [0.016, 0.012, 0.010], 0.003, SILVER)
    build.mount(lidar, material, 'LiDAR')
  }

  // 3. Articulated front sensor head & LEDs.
  const head = new T.Group()
  head.name = 'sensorHead'
  head.position.set(0, 0.010, -0.335)
  body.add(head)

  if (style === 'spot') {
    build.rbox([0, 0, -0.018], [0.195, 0.118, 0.078], 0.016, CARBON)
    build.rbox([0, 0.054, -0.014], [0.174, 0.022, 0.070], 0.008, SPOT_AMBER)
    // Recessed stereo depth camera bay & twin metallic lens bezels.
    build.rbox([0, -0.006, -0.054], [0.156, 0.062, 0.016], 0.006, 0x0d1016)
    for (const side of [-1, 1]) {
      build.cyl([side * 0.048, -0.006, -0.060], 0.020, 0.020, 0.014, SILVER, PI / 2, 0, 12)
      build.cyl([side * 0.048, -0.006, -0.066], 0.013, 0.013, 0.008, 0x090d14, PI / 2, 0, 12)
    }
    build.mount(head, material, 'SensorHead')

    const visor = new T.Mesh(new T.BoxGeometry(0.118, 0.013, 0.010), visorMat)
    visor.name = 'LEDVisor'
    visor.position.set(0, 0.032, -0.058)
    head.add(visor)
  } else {
    build.rbox([0, 0.010, -0.022], [0.198, 0.102, 0.092], 0.026, GO2_PEARL)
    build.rbox([0, -0.004, -0.062], [0.152, 0.056, 0.020], 0.010, 0x10151e)
    for (const side of [-1, 1]) {
      build.cyl([side * 0.044, 0.002, -0.071], 0.015, 0.015, 0.010, GUNMETAL, PI / 2, 0, 10)
    }
    // Chin LiDAR bezel collar
    build.cyl([0, -0.040, -0.042], 0.042, 0.036, 0.024, GUNMETAL, 0, 0, 16)
    build.mount(head, material, 'SensorHead')

    // Glowing cyan 4D optical LiDAR hemisphere under the chin/nose.
    const chinDome = new T.Mesh(new T.SphereGeometry(0.036, 14, 10), visorMat)
    chinDome.name = 'LEDVisor'
    chinDome.scale.set(1, 0.78, 1)
    chinDome.position.set(0, -0.048, -0.044)
    head.add(chinDome)

    const browLed = new T.Mesh(new T.BoxGeometry(0.128, 0.012, 0.008), visorMat)
    browLed.name = 'LEDVisorBrow'
    browLed.position.set(0, 0.024, -0.072)
    head.add(browLed)
  }

  // 4. Articulated 2-segment robotic legs matching each approved style.
  const makeLeg = (namePrefix: string, x: number, z: number) => {
    const sgn = Math.sign(x)
    const hip = new T.Group()
    hip.name = namePrefix + 'Hip'
    hip.position.set(x, -0.02, z)
    body.add(hip)

    if (style === 'spot') {
      // Carbon hip drum, amber upper fairing, visible silver actuator strut rod & metallic collar.
      build.cyl([0, 0, 0], 0.038, 0.038, 0.046, CARBON, 0, PI / 2, 12)
      build.rbox([0, -0.118, 0], [0.036, 0.232, 0.054], 0.009, CARBON)
      build.rbox([sgn * 0.020, -0.112, 0], [0.012, 0.172, 0.040], 0.005, SPOT_AMBER)
      build.rod([sgn * 0.024, -0.028, 0.024], [sgn * 0.024, -0.212, 0.016], 0.006, SILVER, 8)
      build.cyl([0, -0.175, 0], 0.026, 0.026, 0.020, SILVER, 0, 0, 12)
      build.cyl([0, -0.235, 0], 0.030, 0.030, 0.044, CARBON, 0, PI / 2, 12)
      build.ring([sgn * 0.022, -0.235, 0], 0.024, 0.005, SILVER, 0, PI / 2)
    } else {
      // Exposed metallic rotary servo rings at hips & knees + pearl-white upper shell.
      build.cyl([0, 0, 0], 0.040, 0.040, 0.048, GUNMETAL, 0, PI / 2, 14)
      build.ring([sgn * 0.024, 0, 0], 0.033, 0.006, SILVER, 0, PI / 2)
      build.rbox([0, -0.116, 0], [0.036, 0.228, 0.052], 0.012, GO2_PEARL)
      build.rbox([0, -0.118, 0], [0.024, 0.218, 0.058], 0.008, GUNMETAL)
      build.cyl([0, -0.235, 0], 0.032, 0.032, 0.044, GUNMETAL, 0, PI / 2, 14)
      build.ring([sgn * 0.022, -0.235, 0], 0.026, 0.0055, SILVER, 0, PI / 2)
    }
    build.mount(hip, material, namePrefix + 'Upper')

    const knee = new T.Group()
    knee.name = namePrefix + 'Knee'
    knee.position.set(0, -0.235, 0)
    hip.add(knee)

    if (style === 'go2') {
      // Sporty arched matte-black lower leg with rubber traction foot.
      build.rod([0, 0, 0], [0, -0.112, -0.018], 0.018, CARBON, 10)
      build.rod([0, -0.112, -0.018], [0, -0.224, 0], 0.014, CARBON, 10)
      build.sphere([0, -0.228, 0], [0.025, 0.023, 0.028], RUBBER)
    } else {
      // Tapered carbon lower shin + metallic ankle collar + spherical rubber traction paw pad.
      build.cyl([0, -0.112, 0], 0.020, 0.014, 0.224, CARBON, 0, 0, 10)
      build.cyl([0, -0.185, 0], 0.017, 0.017, 0.014, SILVER, 0, 0, 10)
      build.sphere([0, -0.228, 0], [0.026, 0.023, 0.029], RUBBER)
    }
    build.mount(knee, material, namePrefix + 'Lower')
    return { hip, knee }
  }

  const frontLegs: [{ hip: T.Group, knee: T.Group }, { hip: T.Group, knee: T.Group }] = [
    makeLeg('frontL', -0.168, -0.245),
    makeLeg('frontR', 0.168, -0.245),
  ]
  const hindLegs: [{ hip: T.Group, knee: T.Group }, { hip: T.Group, knee: T.Group }] = [
    makeLeg('hindL', -0.168, 0.245),
    makeLeg('hindR', 0.168, 0.245),
  ]

  const calmColor = new T.Color(0x28c7b8)
  const brightColor = new T.Color(0x6affea)

  function applyPose(pose: RoboDogPose, night: number) {
    body.position.y = pose.bodyY
    body.rotation.set(pose.bodyPitch, 0, pose.bodyRoll)
    head.rotation.set(pose.headPitch, pose.headYaw, pose.headRoll)
    lidar.rotation.y = pose.lidarYaw
    const glow = clamp(pose.visorGlow + night * 0.35, 0, 1)
    visorMat.color.copy(calmColor).lerp(brightColor, glow)
    for (let i = 0; i < 2; i++) {
      frontLegs[i].hip.rotation.x = pose.frontLegs[i].hip
      frontLegs[i].knee.rotation.x = pose.frontLegs[i].knee
      hindLegs[i].hip.rotation.x = pose.hindLegs[i].hip
      hindLegs[i].knee.rotation.x = pose.hindLegs[i].knee
    }
  }

  return { root, body, head, lidar, visorMat, frontLegs, hindLegs, applyPose }
}

export type RoboDogIrradianceHook = (
  material: T.Material,
  clock: { night: { value: number }, dusk: { value: number } },
  mode?: 'walls' | 'soffit' | 'metal' | 'actor',
) => void

export function roboDogs(
  s: Pick<Site, 'collision' | 'm'>,
  scene: T.Scene,
  shadeActor?: RoboDogIrradianceHook,
  specs: readonly RoboDogSpec[] = ROBODOG_SPECS,
) {
  const mat = new T.MeshPhongMaterial({
    name: 'Campus robotic dog',
    vertexColors: true,
    specular: 0x55606e,
    shininess: 48,
  })
  if (shadeActor) shadeActor(mat, s.m.uniforms, 'actor')

  const shadowTint = new T.Color(0x241d2e)
  const contact = new T.InstancedMesh(new T.PlaneGeometry(0.54, 0.92), s.m.shade, specs.length)
  contact.name = 'Robotic dog shadows'
  contact.frustumCulled = false
  contact.instanceMatrix.setUsage(T.DynamicDrawUsage)
  for (let i = 0; i < specs.length; i++) contact.setColorAt(i, shadowTint)
  scene.add(contact)

  const matrix = new T.Matrix4()
  const rot = new T.Quaternion()
  const euler = new T.Euler()
  const pos = new T.Vector3()
  const scl = new T.Vector3(1, 1, 1)

  const units = specs.map(spec => {
    const controller = new RoboDogController(spec, s.collision)
    const model = createRoboDogModel(mat, spec.style, spec.name)
    model.root.position.set(controller.x, controller.y, controller.z)
    model.root.rotation.y = controller.facing
    model.applyPose(controller.pose(0), 0)
    scene.add(model.root)
    return { controller, model }
  })

  const directory: RoboDogDirectory = {
    nearest(x: number, z: number, level: number, maxDist = 4.5) {
      let best: RoboDogInfo | undefined
      let bestDist = maxDist
      for (const { controller } of units) {
        if (abs(controller.level - level) > 0.75) continue
        const d = hypot(controller.x - x, controller.z - z)
        if (d <= bestDist) {
          bestDist = d
          best = controller.info()
        }
      }
      return best
    },
    setEngaged(id: string | undefined) {
      for (const { controller } of units) {
        controller.engaged = controller.spec.id === id
      }
    },
  }

  const update = (dt: number, t: number, px: number, pz: number, level = 0) => {
    let visible = 0
    const night = s.m.uniforms.night.value
    for (const { controller, model } of units) {
      const dist = hypot(controller.x - px, controller.z - pz)
      if (dist > ROBODOG_CULL_DISTANCE && !controller.engaged) {
        model.root.visible = false
        continue
      }
      model.root.visible = true
      controller.step(dt, s.collision, px, pz, level)
      model.root.position.set(controller.x, controller.y, controller.z)
      model.root.rotation.y = controller.facing
      model.applyPose(controller.pose(t), night)

      rot.setFromEuler(euler.set(-PI / 2, controller.facing, 0, 'YXZ'))
      matrix.compose(pos.set(controller.x, controller.y + 0.02, controller.z), rot, scl)
      contact.setMatrixAt(visible, matrix)
      contact.setColorAt(visible++, shadowTint)
    }
    contact.count = visible
    contact.visible = visible > 0
    contact.instanceMatrix.needsUpdate = true
    if (contact.instanceColor) contact.instanceColor.needsUpdate = true
  }

  return { directory, update }
}
