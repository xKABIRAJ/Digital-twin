import { strict as assert } from 'node:assert'
import test from 'node:test'
import {
  BicyclePhysics,
  CRANK_RADIUS,
  GEAR_RATIO,
  WHEELBASE,
  WHEEL_RADIUS,
  createCycleFleetState,
} from '../src/cycling.ts'

const dryStone = { footing: 'stone', slope: 0, wet: 0 }
const dryAsphalt = { footing: 'asphalt', slope: 0, wet: 0 }
const dryWood = { footing: 'wood', slope: 0, wet: 0 }
const dryGrass = { footing: 'grass', slope: 0, wet: 0 }

function simulate(bike, seconds, input, surface, dt = 1 / 60) {
  const steps = Math.round(seconds / dt)
  let totalDistance = 0
  let totalYaw = 0
  let clicks = 0
  for (let i = 0; i < steps; i++) {
    const out = bike.step(dt, input, surface)
    totalDistance += out.distance
    totalYaw += out.yawDelta
    if (out.click) clicks++
  }
  return { totalDistance, totalYaw, clicks }
}

test('Exports exact bicycle geometry and drivetrain constants', () => {
  assert.equal(WHEELBASE, 1.028)
  assert.equal(WHEEL_RADIUS, 0.339)
  assert.equal(CRANK_RADIUS, 0.1456)
  assert.ok(Math.abs(GEAR_RATIO - 0.082 / 0.035) < 1e-12)
})

test('Zero turn-in-place when speed is zero', () => {
  const bike = new BicyclePhysics()
  const out = simulate(bike, 0.6, { throttle: 0, steer: 1, sprint: false, brake: false }, dryStone)
  assert.equal(bike.speed, 0)
  assert.equal(out.totalDistance, 0)
  assert.equal(out.totalYaw, 0)
  assert.ok(bike.steer > 0.4, `fork should still turn while stopped, got ${bike.steer}`)
  assert.ok(Math.abs(bike.lean) < 1e-6)
  assert.equal(bike.coasting, false)
  assert.equal(bike.braking, false)
})

test('Flat cruise and sprint reach realistic equilibrium speeds with coupled cadence', () => {
  const cruise = new BicyclePhysics()
  simulate(cruise, 30, { throttle: 1, steer: 0, sprint: false, brake: false }, dryStone)
  assert.ok(cruise.speed > 6.8 && cruise.speed < 7.4, `expected ~7.1 m/s cruise, got ${cruise.speed}`)
  assert.equal(cruise.coasting, false)
  assert.equal(cruise.braking, false)
  const expectedCadence = cruise.speed / WHEEL_RADIUS / GEAR_RATIO
  assert.ok(Math.abs(cruise.cadence - expectedCadence) < 0.05)
  assert.ok(cruise.wheelAngle > 50 && cruise.crankAngle > 20)

  const sprint = new BicyclePhysics()
  simulate(sprint, 30, { throttle: 1, steer: 0, sprint: true, brake: false }, dryStone)
  assert.ok(sprint.speed > 10.1 && sprint.speed < 10.9, `expected ~10.5 m/s sprint, got ${sprint.speed}`)
  assert.ok(sprint.speed > cruise.speed + 2.8)
})

test('Rolling resistance orders equilibrium speeds asphalt > stone > wood > grass', () => {
  const speeds = {}
  for (const [name, surface] of Object.entries({
    asphalt: dryAsphalt,
    stone: dryStone,
    wood: dryWood,
    grass: dryGrass,
  })) {
    const bike = new BicyclePhysics()
    simulate(bike, 20, { throttle: 1, steer: 0, sprint: false, brake: false }, surface)
    speeds[name] = bike.speed
  }
  assert.ok(speeds.asphalt > speeds.stone, JSON.stringify(speeds))
  assert.ok(speeds.stone > speeds.wood, JSON.stringify(speeds))
  assert.ok(speeds.wood > speeds.grass, JSON.stringify(speeds))
  assert.ok(speeds.stone - speeds.grass > 1.1, `grass should be noticeably slower: ${JSON.stringify(speeds)}`)
})

test('Slope gravity slows uphill pedaling and accelerates downhill coasting', () => {
  const flat = new BicyclePhysics()
  const uphill = new BicyclePhysics()
  simulate(flat, 14, { throttle: 1, steer: 0, sprint: false, brake: false }, dryStone)
  simulate(uphill, 14, { throttle: 1, steer: 0, sprint: false, brake: false }, { footing: 'stone', slope: 0.08, wet: 0 })
  assert.ok(uphill.speed < flat.speed - 2.2, `uphill ${uphill.speed} vs flat ${flat.speed}`)

  const downhill = new BicyclePhysics()
  simulate(downhill, 6, { throttle: 0, steer: 0, sprint: false, brake: false }, { footing: 'stone', slope: -0.06, wet: 0 })
  assert.ok(downhill.speed > 2.2, `coasting downhill should accelerate, got ${downhill.speed}`)
  assert.equal(downhill.coasting, true)
})

test('Kinematic steering, banking lean, speed/grip limits, and caster self-centering', () => {
  const bike = new BicyclePhysics()
  simulate(bike, 8, { throttle: 1, steer: 0, sprint: false, brake: false }, dryAsphalt)
  const cruiseSpeed = bike.speed

  const rightTurn = simulate(bike, 1.0, { throttle: 1, steer: 1, sprint: false, brake: false }, dryAsphalt)
  assert.ok(bike.steer > 0 && rightTurn.totalYaw > 0.25)
  assert.ok(bike.lean > 0.25 && bike.lean <= 0.56, `expected right lean, got ${bike.lean}`)

  const leftTurn = simulate(bike, 1.6, { throttle: 1, steer: -1, sprint: false, brake: false }, dryAsphalt)
  assert.ok(bike.steer < 0 && leftTurn.totalYaw < -0.25)
  assert.ok(bike.lean < -0.25 && bike.lean >= -0.56, `expected left lean, got ${bike.lean}`)

  // Speed-dependent steer limit + wet/grass grip reduction
  const slowBike = new BicyclePhysics()
  slowBike.speed = 2.0
  simulate(slowBike, 0.8, { throttle: 0.2, steer: 1, sprint: false, brake: false }, dryAsphalt)
  const fastBike = new BicyclePhysics()
  fastBike.speed = 10.0
  simulate(fastBike, 0.8, { throttle: 1, steer: 1, sprint: true, brake: false }, dryAsphalt)
  assert.ok(fastBike.steer < slowBike.steer * 0.5, `fast steer ${fastBike.steer} vs slow ${slowBike.steer}`)

  const wetGrassBike = new BicyclePhysics()
  wetGrassBike.speed = cruiseSpeed
  simulate(wetGrassBike, 0.6, { throttle: 1, steer: 1, sprint: false, brake: false }, { footing: 'grass', slope: 0, wet: 1 })
  const dryAsphaltBike = new BicyclePhysics()
  dryAsphaltBike.speed = cruiseSpeed
  simulate(dryAsphaltBike, 0.6, { throttle: 1, steer: 1, sprint: false, brake: false }, dryAsphalt)
  assert.ok(wetGrassBike.steer < dryAsphaltBike.steer)

  // Caster-trail self-centering is faster at higher speed
  const centerSlow = new BicyclePhysics()
  centerSlow.speed = 0.5
  centerSlow.steer = 0.14
  centerSlow.step(0.12, { throttle: 0, steer: 0, sprint: false, brake: false }, dryAsphalt)

  const centerFast = new BicyclePhysics()
  centerFast.speed = 7.0
  centerFast.steer = 0.14
  centerFast.step(0.12, { throttle: 0, steer: 0, sprint: false, brake: false }, dryAsphalt)

  assert.ok(Math.abs(centerFast.steer) < Math.abs(centerSlow.steer) * 0.4,
    `fast center ${centerFast.steer} should decay much faster than slow ${centerSlow.steer}`)
})

test('Rim braking stops cleanly, wet surface extends stopping distance, reverse scoots up to -1.35 m/s', () => {
  const dry = new BicyclePhysics()
  dry.speed = 7.1
  let dryDist = 0
  let sawBraking = false
  let minPitch = 0
  for (let i = 0; i < 180; i++) {
    const out = dry.step(1 / 60, { throttle: 0, steer: 0, sprint: false, brake: true }, dryAsphalt)
    dryDist += out.distance
    if (dry.braking) sawBraking = true
    if (dry.pitch < minPitch) minPitch = dry.pitch
    if (dry.speed === 0) break
  }
  assert.equal(dry.speed, 0)
  assert.equal(sawBraking, true)
  assert.ok(minPitch < -0.015, `expected brake dive pitch < 0, got ${minPitch}`)

  const wet = new BicyclePhysics()
  wet.speed = 7.1
  let wetDist = 0
  for (let i = 0; i < 240; i++) {
    const out = wet.step(1 / 60, { throttle: 0, steer: 0, sprint: false, brake: true }, { footing: 'asphalt', slope: 0, wet: 1 })
    wetDist += out.distance
    if (wet.speed === 0) break
  }
  assert.equal(wet.speed, 0)
  assert.ok(wetDist > dryDist * 1.1, `wet braking ${wetDist}m should exceed dry ${dryDist}m`)

  // Reverse throttle brakes when moving fast, then scoots gently backward up to -1.35 m/s near standstill
  const rev = new BicyclePhysics()
  rev.speed = 4.0
  rev.step(0.05, { throttle: -1, steer: 0, sprint: false, brake: false }, dryStone)
  assert.equal(rev.braking, true)
  assert.ok(rev.speed < 4.0)

  const scoot = new BicyclePhysics()
  simulate(scoot, 2.5, { throttle: -1, steer: 0, sprint: false, brake: false }, dryStone)
  assert.equal(scoot.braking, false)
  assert.ok(scoot.speed <= -1.25 && scoot.speed >= -1.351, `expected reverse scoot ~ -1.35 m/s, got ${scoot.speed}`)
})

test('Freewheel coasting ratchets clicks periodically and settles cranks horizontally', () => {
  const bike = new BicyclePhysics()
  bike.speed = 6.5
  bike.crankAngle = 0 // exact top dead center should still break symmetry cleanly
  bike.cadence = 6.5 / WHEEL_RADIUS / GEAR_RATIO

  const prevWheel = bike.wheelAngle
  const out = simulate(bike, 1.5, { throttle: 0, steer: 0, sprint: false, brake: false }, dryAsphalt)
  const wheelDelta = bike.wheelAngle - prevWheel

  assert.equal(bike.coasting, true)
  assert.ok(bike.speed > 4.0, 'bike should retain rolling momentum while coasting')
  assert.ok(out.clicks >= 25, `expected periodic freewheel ratchet clicks, got ${out.clicks} over ${wheelDelta.toFixed(1)} rad`)
  assert.ok(Math.abs(Math.sin(bike.crankAngle)) > 0.96,
    `cranks should settle horizontally (3 & 9 o'clock), got sin=${Math.sin(bike.crankAngle)}`)

  // Reset restores clean initial state
  bike.reset()
  assert.equal(bike.speed, 0)
  assert.equal(bike.steer, 0)
  assert.equal(bike.lean, 0)
  assert.equal(bike.leanRate, 0)
  assert.equal(bike.pitch, 0)
  assert.equal(bike.wheelAngle, 0)
  assert.equal(bike.crankAngle, 0)
  assert.equal(bike.cadence, 0)
  assert.equal(bike.coasting, false)
  assert.equal(bike.braking, false)
})

test('CycleFleet state tracks nearest, checkout, and park accurately', () => {
  const synced = []
  const fleet = createCycleFleetState(
    [
      { id: 0, x: 134.6, y: 0.04, z: -1.45, yaw: 1.57, color: 0x2a858d, active: true },
      { id: 1, x: 136.1, y: 0.04, z: -1.48, yaw: 1.52, color: 0xd5972c, active: true },
    ],
    b => synced.push({ id: b.id, active: b.active, x: b.x, z: b.z }),
  )

  const near = fleet.nearest(134.2, -1.6, 2.45)
  assert.equal(near?.id, 0)
  assert.equal(fleet.nearest(0, 0, 2.45), undefined)

  const taken = fleet.checkout(0)
  assert.equal(taken?.id, 0)
  assert.equal(taken?.active, false)
  assert.equal(fleet.checkout(0), undefined)
  assert.equal(fleet.nearest(134.2, -1.6, 2.45)?.id, 1)

  fleet.park(0, 12.5, 0.04, -30.2, 0.75)
  assert.equal(fleet.bikes[0].active, true)
  assert.equal(fleet.nearest(12.2, -30.0, 2.45)?.id, 0)
  assert.equal(fleet.bikes[0].yaw, 0.75)
  assert.equal(synced.length, 2)
})
