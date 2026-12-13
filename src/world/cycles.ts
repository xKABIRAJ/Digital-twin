import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { CRANK_RADIUS, WHEEL_RADIUS, createCycleFleetState } from '../cycling.ts'
import { type Site, type V3, rotated } from './geometry.ts'
import { attachIrradiance } from './irradiance.ts'
import type { Surfaces } from './materials.ts'
import { PI, TAU, cos, sin, random, rect } from './plan.ts'

const rim = 0xb8c3c4
const tyre = 0x242730
const leather = 0x5b4435
const paint = 0xffffff
const palette = [0xd5972c, 0x2a858d, 0xb44235, 0x4076ad, 0xe3ddd5, 0x2d3946]

export type ParkedCycle = {
  id: number
  x: number
  y: number
  z: number
  yaw: number
  color: number
  active: boolean
}

export type CycleFleet = {
  readonly bikes: ParkedCycle[]
  nearest(x: number, z: number, maxDist?: number): ParkedCycle | undefined
  checkout(id: number): ParkedCycle | undefined
  park(id: number, x: number, y: number, z: number, yaw: number): void
}

export type ActiveBicycle = {
  root: T.Group
  setColor(hex: number): void
  update(state: {
    speed: number
    steer: number
    lean: number
    pitch?: number
    wheelAngle: number
    crankAngle: number
  }): void
}

function colorize(g: T.BufferGeometry, color: number): T.BufferGeometry {
  const rgb = new T.Color(color)
  const data = new Float32Array(g.attributes.position.count * 3)
  for (let i = 0; i < data.length; i += 3) rgb.toArray(data, i)
  g.setAttribute('color', new T.BufferAttribute(data, 3))
  return g
}

function makeBar(p: V3, q: V3, r: number): T.BufferGeometry {
  const a = new T.Vector3(...p)
  const b = new T.Vector3(...q)
  const d = b.clone().sub(a)
  const g = new T.CylinderGeometry(r, r, d.length(), r < 0.009 ? 4 : 7, 1, r < 0.007)
  g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize()))
  return g.translate(...b.lerp(a, 0.5).toArray())
}

function makeBox(p: V3, size: V3): T.BufferGeometry {
  return new T.BoxGeometry(...size).translate(...p)
}

function makeHoop(x: number, y: number, z: number, r: number, width: number, arc = TAU): T.BufferGeometry {
  const g = new T.TorusGeometry(r, width, width < 0.02 ? 4 : 7, r > 0.16 ? 28 : 14, arc)
  return g.rotateY(PI / 2).translate(x, y, z)
}

// Static merged geometry for parked instanced cycles (local +Z = front basket).
function bicycle(): [T.BufferGeometry, T.BufferGeometry] {
  const fixed: T.BufferGeometry[] = []
  const enamel: T.BufferGeometry[] = []
  const piece = (g: T.BufferGeometry, col: number) => {
    colorize(g, col)
    ;(col === paint ? enamel : fixed).push(g)
  }
  const bar = (p: V3, q: V3, r: number, col = paint) => piece(makeBar(p, q, r), col)
  const box = (p: V3, size: V3, col: number) => piece(makeBox(p, size), col)
  const hoop = (x: number, y: number, z: number, r: number, width: number, col: number, arc = TAU) =>
    piece(makeHoop(x, y, z, r, width, arc), col)

  const hub = WHEEL_RADIUS
  for (const sign of [-1, 1]) {
    const z = sign * 0.514
    hoop(0, hub, z, 0.315, 0.024, tyre)
    hoop(0, hub, z, 0.285, 0.012, rim)
    hoop(0, hub, z, 0.304, 0.004, 0x5b6365)
    hoop(0, hub, z, 0.367, 0.018, paint, PI)
    bar([-0.067, hub, z], [0.067, hub, z], 0.027, 0x56646a)
    for (let j = 0; j < 14; j++) {
      const a = (j * TAU) / 14
      bar([(j % 2 - 0.5) * 0.077, hub, z], [0, hub + 0.28 * cos(a), z + 0.28 * sin(a)], 0.0026, 0x92a3a1)
    }
    box([0, 0.523, z - 0.125], [0.014, 0.065, 0.023], 0xe8ae36)
  }
  const crank: V3 = [0, 0.321, -0.073]
  const neck: V3 = [0, 0.844, 0.372]
  const post: V3 = [0, 0.754, -0.195]
  bar(crank, post, 0.024)
  bar(crank, [0, 0.691, 0.416], 0.024)
  bar([0, 0.56, -0.151], neck, 0.017)
  bar([0, 0.654, 0.424], neck, 0.032)
  bar(post, [0, 0.876, -0.229], 0.016, rim)
  const saddle = new T.SphereGeometry(1, 10, 5).scale(0.102, 0.036, 0.147)
  piece(saddle.translate(0, 0.901, -0.215), leather)
  bar(neck, [0, 0.998, 0.326], 0.018, rim)
  bar([0, 0.985, 0.325], [0, 1.019, 0.376], 0.015, rim)
  for (const side of [-1, 1]) {
    const rear: V3 = [side * 0.056, hub, -0.514]
    bar(rear, crank, 0.013)
    bar(rear, post, 0.012)
    bar([side * 0.044, hub, 0.514], [side * 0.031, 0.693, 0.412], 0.014)
    bar([0, 1.02, 0.371], [side * 0.195, 1.071, 0.333], 0.014, rim)
    bar([side * 0.176, 1.063, 0.341], [side * 0.282, 1.062, 0.279], 0.021, leather)
    bar([side * 0.103, 0.321, -0.073], [side * 0.103, 0.321 + side * 0.121, -0.073 + side * 0.081], 0.014, rim)
    box([side * 0.125, 0.321 + side * 0.121, -0.073 + side * 0.081], [0.099, 0.025, 0.077], tyre)
    box([side * 0.125, 0.321 + side * 0.121, -0.032 + side * 0.081], [0.065, 0.014, 0.006], 0xe19233)
    bar(rear, [side * 0.081, 0.748, -0.621], 0.008, rim)
    bar(rear, [side * 0.081, 0.748, -0.317], 0.008, rim)
    bar([side * 0.081, 0.748, -0.637], [side * 0.081, 0.748, -0.306], 0.009, rim)
    bar([side * 0.079, 0.748, -0.322], post, 0.008, rim)
    bar([side * 0.049, hub, 0.514], [side * 0.119, 0.757, 0.592], 0.007, 0x52616a)
  }
  for (let i = 0; i < 4; i++) bar([-0.081, 0.748, -0.322 - i * 0.1], [0.081, 0.748, -0.322 - i * 0.1], 0.008, rim)
  hoop(0.076, 0.321, -0.073, 0.082, 0.011, 0x4e5556)
  hoop(0.077, 0.34, -0.514, 0.035, 0.007, 0x465465)
  for (const k of [-1, 1]) bar([0.076, 0.321 + 0.082 * k, -0.073], [0.076, 0.34 + 0.035 * k, -0.514], 0.005, 0x494947)
  box([0, 0.68, -0.689], [0.061, 0.041, 0.027], 0xd64731)
  box([0, 0.751, 0.558], [0.296, 0.012, 0.211], tyre)
  // Two bent rectangular hoops and an open wire basket.
  for (const y of [0.75, 0.806, 0.935]) {
    const f = (y - 0.75) * 0.19
    for (const k of [-1, 1]) {
      const w = 0.145 + f
      const d = 0.102 + f
      bar([k * w, y, 0.556 - d], [k * w, y, 0.556 + d], 0.006, tyre)
      bar([-w, y, 0.556 + k * d], [w, y, 0.556 + k * d], 0.006, tyre)
    }
  }
  for (const k of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      bar([i * 0.048, 0.747, 0.556 + k * 0.102], [i * 0.06, 0.935, 0.556 + k * 0.137], 0.004, 0x3f4c50)
      if (Math.abs(i) < 3) bar([k * 0.145, 0.75, 0.556 + i * 0.034], [k * 0.18, 0.935, 0.556 + i * 0.045], 0.0036, 0x3f4c50)
    }
  }
  box([0, 0.887, 0.698], [0.107, 0.05, 0.009], 0xf1e3c6)
  return [mergeGeometries(fixed), mergeGeometries(enamel)]
}

export function cycleParking(s: Site, scene?: T.Scene): CycleFleet {
  const [body, frame] = bicycle()
  const rng = random(106)
  const bikes: ParkedCycle[] = []
  const rolls: number[] = []

  const registerBike = (x: number, y: number, z: number, yaw: number, roll: number, color: number) => {
    const id = bikes.length
    bikes.push({ id, x, y, z, yaw, color, active: true })
    rolls.push(roll)
  }

  function rack(x: number, z: number, yaw: number, n: number) {
    const at = (a: number, b: number) => rotated(x, z, a, b, yaw)
    const span = 0.822 * n + 0.169
    const rectAt = rect(x, z, span, 2.117, yaw)
    s.ground(rectAt, 0.027, 0xb6b2a7, s.m.granite)
    s.line(rectAt, 0.034, 0.009, 0.038, 0xf8f2de, s.m.solid, true, false)
    s.collision.box(x, z, span - 0.014, 1.835, 1.13, yaw)
    for (let i = 0; i < n; i++) {
      const dx = (i - (n - 1) / 2) * 0.822
      const slot = dx + 0.276
      for (const side of [-1, 1]) {
        const [u, v] = at(slot, side * 0.438)
        s.cylinder(u, 0.35, v, 0.023, 0.64, 0x8e9a9d, 0.023, 0, s.m.metal)
        s.cylinder(u, 0.047, v, 0.067, 0.034, 0x4e5961, 0.067, 0, s.m.metal)
      }
      s.segment(at(slot, -0.465), at(slot, 0.465), 0.662, 0.046, 0.046, 0x8e9a9d, s.m.metal)
      if (i !== 0 && i !== n - 1 && rng() < 0.269) continue
      const [u, v] = at(dx, (rng() - 0.5) * 0.169)
      const roll = -0.086 - rng() * 0.054
      const angle = yaw + 0.155 * rng() - 0.075 + (rng() < 0.2 ? PI : 0)
      const color = palette[Math.floor(rng() * palette.length)]
      // Convert local +Z-forward instance angle into Player heading convention (+sin(yaw), 0, -cos(yaw)).
      const bikeYaw = Math.atan2(sin(angle), -cos(angle))
      registerBike(u, 0.03, v, bikeYaw, roll, color)
    }
  }

  for (const side of [-1, 1]) {
    const angle = (-side * PI) / 2
    for (const z of [-65, -104, -151, -187]) rack(side * (z === -187 ? 45.275 : z === -65 ? 47.91 : 48.61), z, angle, 5)
  }
  rack(72, 6.53, 0.14, 6)
  rack(101, 6, 0.02, 4)
  rack(-32.6, 3.1, PI * 0.5, 5)
  rack(140.89, 28.85, 0, 6)
  rack(177.93, 28.85, 0, 5)
  rack(139.8, -36.83, PI, 5)

  // Convenient kickstand-parked campus bikes on clear walkways (no static collision box).
  const kickstandSpots: [number, number, number, number, number][] = [
    [134.6, -1.45, 1.57, -0.108, palette[1]],
    [136.1, -1.48, 1.52, -0.116, palette[0]],
    [-24.8, 4.1, 0.42, -0.104, palette[2]],
  ]
  for (const [kx, kz, kyaw, kroll, kcol] of kickstandSpots) {
    const ky = Math.max(0.03, s.collision.floorHeight(kx, kz) - 0.005)
    registerBike(kx, ky, kz, kyaw, kroll, kcol)
  }

  let syncMesh: ((bike: ParkedCycle) => void) | undefined

  if (scene) {
    const parkedMat = new T.MeshPhongMaterial({
      name: 'Parked cycles',
      vertexColors: true,
      side: T.DoubleSide,
      specular: 0x4b5056,
      shininess: 38,
    })
    attachIrradiance(parkedMat, s.m.uniforms, 'actor')

    const count = bikes.length
    const bodyMesh = new T.InstancedMesh(body, parkedMat, count)
    const frameMesh = new T.InstancedMesh(frame, parkedMat, count)
    const shadeMesh = new T.InstancedMesh(new T.PlaneGeometry(1, 1), s.m.shade, count)

    for (const mesh of [bodyMesh, frameMesh]) {
      mesh.castShadow = true
      mesh.receiveShadow = true
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    }
    bodyMesh.name = 'Parked cycle trim'
    frameMesh.name = 'Parked cycle frames'

    shadeMesh.castShadow = false
    shadeMesh.receiveShadow = false
    shadeMesh.frustumCulled = false
    shadeMesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    shadeMesh.name = 'Parked cycle shade'

    const dummy = new T.Object3D()
    const hiddenMatrix = new T.Matrix4().makeScale(0, 0, 0).setPosition(0, -20, 0)
    const white = new T.Color(0xffffff)
    const shadeTint = new T.Color(0x282329)
    const frameTint = new T.Color()

    const applyTransform = (bike: ParkedCycle, roll: number) => {
      const i = bike.id
      if (!bike.active) {
        bodyMesh.setMatrixAt(i, hiddenMatrix)
        frameMesh.setMatrixAt(i, hiddenMatrix)
        shadeMesh.setMatrixAt(i, hiddenMatrix)
      } else {
        // bicycle() has front basket at +Z; PI - yaw faces +Z along (+sin(yaw), 0, -cos(yaw)).
        const instanceAngle = PI - bike.yaw
        dummy.position.set(bike.x, bike.y, bike.z)
        dummy.rotation.set(0, instanceAngle, roll, 'YXZ')
        dummy.scale.set(1, 1, 1)
        dummy.updateMatrix()
        bodyMesh.setMatrixAt(i, dummy.matrix)
        frameMesh.setMatrixAt(i, dummy.matrix)

        dummy.position.set(bike.x, bike.y + 0.019, bike.z)
        dummy.rotation.set(-PI / 2, instanceAngle, 0, 'YXZ')
        dummy.scale.set(0.821, 2.37, 1)
        dummy.updateMatrix()
        shadeMesh.setMatrixAt(i, dummy.matrix)
      }
    }

    for (const bike of bikes) {
      bodyMesh.setColorAt(bike.id, white)
      frameMesh.setColorAt(bike.id, frameTint.setHex(bike.color))
      shadeMesh.setColorAt(bike.id, shadeTint)
      applyTransform(bike, rolls[bike.id])
    }

    for (const mesh of [bodyMesh, frameMesh, shadeMesh]) {
      mesh.instanceMatrix.needsUpdate = true
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    }

    scene.add(bodyMesh, frameMesh, shadeMesh)

    syncMesh = (bike: ParkedCycle) => {
      if (bike.active) rolls[bike.id] = -0.108
      applyTransform(bike, rolls[bike.id])
      bodyMesh.instanceMatrix.needsUpdate = true
      frameMesh.instanceMatrix.needsUpdate = true
      shadeMesh.instanceMatrix.needsUpdate = true
    }
  }

  return createCycleFleetState(bikes, syncMesh)
}

function buildWheelGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = []
  const add = (g: T.BufferGeometry, col: number) => parts.push(colorize(g, col))
  add(makeHoop(0, 0, 0, 0.315, 0.024), tyre)
  add(makeHoop(0, 0, 0, 0.285, 0.012), rim)
  add(makeHoop(0, 0, 0, 0.304, 0.004), 0x5b6365)
  add(makeBar([-0.067, 0, 0], [0.067, 0, 0], 0.027), 0x56646a)
  for (let j = 0; j < 14; j++) {
    const a = (j * TAU) / 14
    add(makeBar([(j % 2 - 0.5) * 0.077, 0, 0], [0, 0.28 * cos(a), -0.28 * sin(a)], 0.0026), 0x92a3a1)
  }
  add(makeBox([0, 0.184, 0.125], [0.014, 0.065, 0.023]), 0xe8ae36)
  return mergeGeometries(parts)
}

function buildPedalGeometry(): T.BufferGeometry {
  const parts: T.BufferGeometry[] = [
    colorize(makeBar([-0.022, 0, 0], [0.022, 0, 0], 0.007), 0x56646a),
    colorize(makeBox([0, 0, 0], [0.099, 0.025, 0.077]), tyre),
    colorize(makeBox([0, 0, -0.039], [0.065, 0.014, 0.006]), 0xe19233),
    colorize(makeBox([0, 0, 0.039], [0.065, 0.014, 0.006]), 0xe19233),
  ]
  return mergeGeometries(parts)
}

// Articulated active bicycle rig with local -Z = FORWARD (matching Player heading = 0 -> -Z).
export function createActiveBicycle(m: Surfaces): ActiveBicycle {
  const root = new T.Group()
  root.name = 'Active bicycle'

  const enamelMat = new T.MeshPhongMaterial({
    name: 'Active cycle enamel',
    color: palette[1],
    side: T.DoubleSide,
    specular: 0x5e6369,
    shininess: 54,
  })
  const trimMat = new T.MeshPhongMaterial({
    name: 'Active cycle trim',
    vertexColors: true,
    side: T.DoubleSide,
    specular: 0x62686e,
    shininess: 44,
  })
  attachIrradiance(enamelMat, m.uniforms, 'actor')
  attachIrradiance(trimMat, m.uniforms, 'actor')

  const makeActorMesh = (geo: T.BufferGeometry, mat: T.Material) => {
    const mesh = new T.Mesh(geo, mat)
    mesh.castShadow = true
    mesh.receiveShadow = true
    return mesh
  }

  // Ground contact shadow plane on root (stays flat on ground when rollGroup banks).
  const contactShadow = new T.InstancedMesh(new T.PlaneGeometry(0.821, 2.37), m.shade, 1)
  contactShadow.castShadow = false
  contactShadow.receiveShadow = false
  contactShadow.setMatrixAt(0, new T.Matrix4().makeRotationX(-PI / 2).setPosition(0, 0.02, 0))
  contactShadow.setColorAt(0, new T.Color(0x282329))
  contactShadow.instanceMatrix.needsUpdate = true
  if (contactShadow.instanceColor) contactShadow.instanceColor.needsUpdate = true
  root.add(contactShadow)

  const hub = WHEEL_RADIUS
  const crankPos: V3 = [0, 0.321, 0.073]
  const neckPos: V3 = [0, 0.844, -0.372]
  const postPos: V3 = [0, 0.754, 0.195]

  // 1) rollGroup: banks (-state.lean) and pitches (state.pitch), carrying rear diamond frame, wheels, fork & cranks.
  const rollGroup = new T.Group()
  rollGroup.name = 'rollGroup'
  root.add(rollGroup)

  const rearEnamel: T.BufferGeometry[] = [
    makeBar(crankPos, postPos, 0.024),
    makeBar(crankPos, [0, 0.691, -0.416], 0.024),
    makeBar([0, 0.56, 0.151], neckPos, 0.017),
    makeBar([0, 0.654, -0.424], neckPos, 0.032),
    makeHoop(0, hub, 0.514, 0.367, 0.018, PI),
  ]
  const rearTrim: T.BufferGeometry[] = [
    colorize(makeBar(postPos, [0, 0.876, 0.229], 0.016), rim),
    colorize(new T.SphereGeometry(1, 10, 5).scale(0.102, 0.036, 0.147).translate(0, 0.901, 0.215), leather),
    colorize(makeHoop(0.076, 0.321, 0.073, 0.082, 0.011), 0x4e5556),
    colorize(makeHoop(0.077, 0.34, 0.514, 0.035, 0.007), 0x465465),
    colorize(makeBox([0, 0.68, 0.689], [0.061, 0.041, 0.027]), 0xd64731),
  ]
  for (const k of [-1, 1]) {
    rearTrim.push(colorize(makeBar([0.076, 0.321 + 0.082 * k, 0.073], [0.076, 0.34 + 0.035 * k, 0.514], 0.005), 0x494947))
  }
  for (const side of [-1, 1]) {
    const rear: V3 = [side * 0.056, hub, 0.514]
    rearEnamel.push(makeBar(rear, crankPos, 0.013), makeBar(rear, postPos, 0.012))
    rearTrim.push(
      colorize(makeBar(rear, [side * 0.081, 0.748, 0.621], 0.008), rim),
      colorize(makeBar(rear, [side * 0.081, 0.748, 0.317], 0.008), rim),
      colorize(makeBar([side * 0.081, 0.748, 0.637], [side * 0.081, 0.748, 0.306], 0.009), rim),
      colorize(makeBar([side * 0.079, 0.748, 0.322], postPos, 0.008), rim),
    )
  }
  for (let i = 0; i < 4; i++) {
    rearTrim.push(colorize(makeBar([-0.081, 0.748, 0.322 + i * 0.1], [0.081, 0.748, 0.322 + i * 0.1], 0.008), rim))
  }

  rollGroup.add(
    makeActorMesh(mergeGeometries(rearEnamel), enamelMat),
    makeActorMesh(mergeGeometries(rearTrim), trimMat),
  )

  // 2) rearWheel at [0, 0.339, +0.514]
  const wheelGeo = buildWheelGeometry()
  const rearWheel = new T.Group()
  rearWheel.name = 'rearWheel'
  rearWheel.position.set(0, hub, 0.514)
  rearWheel.add(makeActorMesh(wheelGeo, trimMat))
  rollGroup.add(rearWheel)

  // 3) steerGroup pivoted at head-tube [0, 0.844, -0.372] around inclined steering axis through front axle [0, 0.339, -0.514]
  const dySteer = neckPos[1] - hub
  const dzSteer = -0.372 - -0.514
  const steerRake = Math.atan2(dzSteer, dySteer)
  const frontHubDist = Math.hypot(dySteer, dzSteer)

  const steerPivot = new T.Group()
  steerPivot.position.set(...neckPos)
  steerPivot.rotation.x = steerRake
  rollGroup.add(steerPivot)

  const steerGroup = new T.Group()
  steerGroup.name = 'steerGroup'
  steerPivot.add(steerGroup)

  const toSteerSpace = (g: T.BufferGeometry) => g.translate(-neckPos[0], -neckPos[1], -neckPos[2]).rotateX(-steerRake)

  const frontEnamel: T.BufferGeometry[] = [
    toSteerSpace(makeHoop(0, hub, -0.514, 0.367, 0.018, PI)),
    toSteerSpace(makeBar([-0.031, 0.693, -0.412], [0.031, 0.693, -0.412], 0.015)),
  ]
  const frontTrim: T.BufferGeometry[] = [
    colorize(toSteerSpace(makeBar([0, 0.693, -0.414], [0, 0.998, -0.326], 0.018)), rim),
    colorize(toSteerSpace(makeBar([0, 0.985, -0.325], [0, 1.019, -0.376], 0.015)), rim),
    colorize(toSteerSpace(makeBar([0, 0.885, -0.358], [0, 0.885, -0.445], 0.007)), 0x52616a),
    colorize(toSteerSpace(makeBox([0, 0.751, -0.558], [0.296, 0.012, 0.211])), tyre),
    colorize(toSteerSpace(makeBox([0, 0.887, -0.698], [0.107, 0.05, 0.009])), 0xf1e3c6),
  ]

  for (const side of [-1, 1]) {
    frontEnamel.push(toSteerSpace(makeBar([side * 0.044, hub, -0.514], [side * 0.031, 0.693, -0.412], 0.014)))
    frontTrim.push(
      colorize(toSteerSpace(makeBar([0, 1.02, -0.371], [side * 0.195, 1.071, -0.333], 0.014)), rim),
      colorize(toSteerSpace(makeBar([side * 0.176, 1.063, -0.341], [side * 0.282, 1.062, -0.279], 0.021)), leather),
      colorize(toSteerSpace(makeBar([side * 0.049, hub, -0.514], [side * 0.119, 0.757, -0.592], 0.007)), 0x52616a),
    )
  }

  for (const y of [0.75, 0.806, 0.935]) {
    const f = (y - 0.75) * 0.19
    for (const k of [-1, 1]) {
      const w = 0.145 + f
      const d = 0.102 + f
      frontTrim.push(
        colorize(toSteerSpace(makeBar([k * w, y, -0.556 - d], [k * w, y, -0.556 + d], 0.006)), tyre),
        colorize(toSteerSpace(makeBar([-w, y, -0.556 + k * d], [w, y, -0.556 + k * d], 0.006)), tyre),
      )
    }
  }
  for (const k of [-1, 1]) {
    for (let i = -3; i <= 3; i++) {
      frontTrim.push(
        colorize(toSteerSpace(makeBar([i * 0.048, 0.747, -0.556 - k * 0.102], [i * 0.06, 0.935, -0.556 - k * 0.137], 0.004)), 0x3f4c50),
      )
      if (Math.abs(i) < 3) {
        frontTrim.push(
          colorize(toSteerSpace(makeBar([k * 0.145, 0.75, -0.556 - i * 0.034], [k * 0.18, 0.935, -0.556 - i * 0.045], 0.0036)), 0x3f4c50),
        )
      }
    }
  }

  steerGroup.add(
    makeActorMesh(mergeGeometries(frontEnamel), enamelMat),
    makeActorMesh(mergeGeometries(frontTrim), trimMat),
  )

  // 4) frontWheel inside steerGroup at front axle [0, 0.339, -0.514]
  const frontWheel = new T.Group()
  frontWheel.name = 'frontWheel'
  frontWheel.position.set(0, -frontHubDist, 0)
  frontWheel.rotation.x = -steerRake
  frontWheel.add(makeActorMesh(wheelGeo, trimMat))
  steerGroup.add(frontWheel)

  // 5) crankGroup at [0, 0.321, +0.073] (crankAngle = 0 -> right pedal at +Y top, left pedal at -Y bottom)
  const crankGroup = new T.Group()
  crankGroup.name = 'crankGroup'
  crankGroup.position.set(...crankPos)
  rollGroup.add(crankGroup)

  const crankParts: T.BufferGeometry[] = [
    colorize(makeBar([-0.103, 0, 0], [0.103, 0, 0], 0.016), 0x56646a),
    colorize(makeBar([0.103, 0, 0], [0.103, CRANK_RADIUS, 0], 0.014), rim),
    colorize(makeBar([-0.103, 0, 0], [-0.103, -CRANK_RADIUS, 0], 0.014), rim),
  ]
  for (let j = 0; j < 5; j++) {
    const a = (j * TAU) / 5
    crankParts.push(colorize(makeBar([0.076, 0, 0], [0.076, 0.078 * cos(a), -0.078 * sin(a)], 0.0055), 0x5b6365))
  }
  crankGroup.add(makeActorMesh(mergeGeometries(crankParts), trimMat))

  const pedalGeo = buildPedalGeometry()
  const pedalL = new T.Group()
  pedalL.name = 'pedalL'
  pedalL.position.set(-0.125, -CRANK_RADIUS, 0)
  pedalL.add(makeActorMesh(pedalGeo, trimMat))

  const pedalR = new T.Group()
  pedalR.name = 'pedalR'
  pedalR.position.set(0.125, CRANK_RADIUS, 0)
  pedalR.add(makeActorMesh(pedalGeo, trimMat))

  crankGroup.add(pedalL, pedalR)

  return {
    root,
    setColor(hex: number) {
      enamelMat.color.setHex(hex)
    },
    update(state) {
      rollGroup.rotation.z = -state.lean
      rollGroup.rotation.x = state.pitch ?? 0
      steerGroup.rotation.y = -state.steer
      rearWheel.rotation.x = -state.wheelAngle
      frontWheel.rotation.x = -steerRake - state.wheelAngle
      crankGroup.rotation.x = -state.crankAngle
      pedalL.rotation.x = state.crankAngle
      pedalR.rotation.x = state.crankAngle
    },
  }
}
