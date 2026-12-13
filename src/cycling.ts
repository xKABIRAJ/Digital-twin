import type { Footing } from './world/collision.ts'

export const WHEELBASE = 1.028
export const WHEEL_RADIUS = 0.339
export const CRANK_RADIUS = 0.1456
export const GEAR_RATIO = 0.082 / 0.035

const MASS = 78
const EFFECTIVE_MASS = 81
const G = 9.81
const RHO = 1.225
const HEAD_RAKE = 0.28
const COS_RAKE = Math.cos(HEAD_RAKE)
const MAX_STEER = 0.62
const MAX_LEAN = 0.56
const RATCHET_STEP = Math.PI / 9

const CRR: Record<Footing, number> = {
  asphalt: 0.0055,
  stone: 0.0080,
  wood: 0.0115,
  grass: 0.0280,
}

const DRY_MU: Record<Footing, number> = {
  asphalt: 0.85,
  stone: 0.78,
  wood: 0.65,
  grass: 0.52,
}

const DRY_LAT_ACCEL: Record<Footing, number> = {
  asphalt: 5.95,
  stone: 5.80,
  wood: 4.90,
  grass: 4.10,
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v)

export type CycleInput = {
  throttle: number   // -1..1 (>0 pedals forward, <0 brakes when moving forward or gently scoots backward when stopped)
  steer: number      // -1..1 (+1 steers right, -1 steers left)
  sprint: boolean    // Shift: standing/tucked sprint power & lower CdA
  brake: boolean     // Space: handbrake
}

export type CycleSurface = {
  footing: Footing
  slope: number      // dh/ds elevation grade along heading (+ = uphill, - = downhill)
  wet: number        // 0..1 after-rain dampness
}

export type ParkedCycleState = {
  id: number
  x: number
  y: number
  z: number
  yaw: number
  color: number
  active: boolean
}

export function createCycleFleetState(
  bikes: ParkedCycleState[],
  onSync?: (bike: ParkedCycleState) => void,
) {
  return {
    bikes,
    nearest(x: number, z: number, maxDist = 2.45): ParkedCycleState | undefined {
      let best: ParkedCycleState | undefined
      let bestD2 = maxDist * maxDist
      for (const bike of bikes) {
        if (!bike.active) continue
        const dx = bike.x - x
        const dz = bike.z - z
        const d2 = dx * dx + dz * dz
        if (d2 <= bestD2) {
          bestD2 = d2
          best = bike
        }
      }
      return best
    },
    checkout(id: number): ParkedCycleState | undefined {
      const bike = bikes[id]
      if (!bike || !bike.active) return undefined
      bike.active = false
      onSync?.(bike)
      return bike
    },
    park(id: number, x: number, y: number, z: number, yaw: number): void {
      const bike = bikes[id]
      if (!bike) return
      bike.x = x
      bike.y = y
      bike.z = z
      bike.yaw = yaw
      bike.active = true
      onSync?.(bike)
    },
  }
}

function cadenceEnvelope(chainOmega: number, sprint: boolean): number {
  const optLo = sprint ? 6.5 : 4.5
  const optHi = sprint ? 14.0 : 9.8
  const spinMax = sprint ? 21.0 : 16.8
  if (chainOmega < optLo) {
    return 0.74 + 0.26 * Math.sin(0.5 * Math.PI * clamp(chainOmega / optLo, 0, 1))
  }
  if (chainOmega <= optHi) return 1
  if (chainOmega >= spinMax) return 0
  const t = (chainOmega - optHi) / (spinMax - optHi)
  return 1 - t * t
}

export class BicyclePhysics {
  speed = 0          // m/s (+ = forward)
  steer = 0          // front fork steering angle in rad (+ = right)
  lean = 0           // banking roll angle in rad (+ = leaning right)
  leanRate = 0       // rad/s
  pitch = 0          // longitudinal squat/brake dive in rad
  wheelAngle = 0     // cumulative wheel rotation in rad
  crankAngle = 0     // cumulative crank rotation in rad (0 = right pedal top, + = forward stroke)
  cadence = 0        // crank angular speed in rad/s
  coasting = false   // true when wheels spin faster than crank (freewheel ratcheting)
  braking = false    // true when active brake force is applied

  private ratchetAngle = 0

  reset(): void {
    this.speed = 0
    this.steer = 0
    this.lean = 0
    this.leanRate = 0
    this.pitch = 0
    this.wheelAngle = 0
    this.crankAngle = 0
    this.cadence = 0
    this.coasting = false
    this.braking = false
    this.ratchetAngle = 0
  }

  step(dt: number, input: CycleInput, surface: CycleSurface): { distance: number, yawDelta: number, click: boolean } {
    if (!(dt > 0) || !Number.isFinite(dt)) {
      return { distance: 0, yawDelta: 0, click: false }
    }

    const throttle = clamp(input.throttle, -1, 1)
    const steerCmd = clamp(input.steer, -1, 1)
    const wet = clamp(surface.wet, 0, 1)
    const footing: Footing = CRR[surface.footing] !== undefined ? surface.footing : 'stone'

    const crr = CRR[footing] * (1 + 0.08 * wet)
    const mu = DRY_MU[footing] * (1 - 0.32 * wet)
    const maxLatAccel = DRY_LAT_ACCEL[footing] * (1 - 0.30 * wet)

    const slopeAngle = Math.atan(Number.isFinite(surface.slope) ? surface.slope : 0)
    const normalWeight = MASS * G * Math.cos(slopeAngle)
    const gravityForce = -MASS * G * Math.sin(slopeAngle)
    const rollForce = crr * normalWeight
    const maxTireFriction = mu * normalWeight
    const cda = input.sprint && throttle > 0 ? 0.585 : 0.76

    const steps = Math.min(240, Math.max(1, Math.ceil(dt / (1 / 120))))
    const h = dt / steps

    let totalDistance = 0
    let totalYawDelta = 0
    let anyClick = false

    for (let i = 0; i < steps; i++) {
      const prevSpeed = this.speed
      const prevWheelOmega = Math.max(0, prevSpeed / WHEEL_RADIUS)
      const prevChainOmega = prevWheelOmega / GEAR_RATIO

      // 1. Longitudinal forces: pedaling power/cadence, reverse scoot, rim braking, aero, rolling resistance, slope gravity
      let driveForce = 0
      let brakeForce = 0
      let activeBraking = false

      if (input.brake) {
        brakeForce = Math.min(520, maxTireFriction)
        activeBraking = Math.abs(prevSpeed) > 0.025 || Math.abs(gravityForce) > rollForce
      } else if (throttle > 0) {
        const peakPower = input.sprint ? 485 : 215
        const maxLaunch = Math.min(input.sprint ? 285 : 178, maxTireFriction * 0.56)
        const availPower = peakPower * throttle * cadenceEnvelope(prevChainOmega, input.sprint)
        const refSpeed = Math.max(Math.abs(prevSpeed), 0.85)
        driveForce = prevSpeed >= -0.05
          ? Math.min(maxLaunch * throttle, availPower / refSpeed)
          : Math.min(340 * throttle, maxTireFriction)
      } else if (throttle < 0) {
        if (prevSpeed > 0.2) {
          brakeForce = Math.min(410 * (-throttle), maxTireFriction)
          activeBraking = true
        } else {
          // Gentle foot-scoot reverse up to -1.35 m/s near standstill
          const targetReverse = 1.35 * throttle
          if (prevSpeed > targetReverse) {
            const maxScoot = Math.min(210 * (-throttle), maxTireFriction * 0.5)
            driveForce = Math.max(-maxScoot, (targetReverse - prevSpeed) * 320)
          }
        }
      }

      this.braking = activeBraking

      const aeroForce = -0.5 * RHO * cda * prevSpeed * Math.abs(prevSpeed)
      const activeForce = driveForce + gravityForce + aeroForce
      const coulombForce = rollForce + brakeForce

      let nextSpeed = prevSpeed
      if (prevSpeed === 0) {
        if (Math.abs(activeForce) > coulombForce) {
          const net = activeForce - Math.sign(activeForce) * coulombForce
          nextSpeed = (net / EFFECTIVE_MASS) * h
        } else {
          nextSpeed = 0
        }
      } else {
        const dir = Math.sign(prevSpeed)
        const net = activeForce - dir * coulombForce
        const candidate = prevSpeed + (net / EFFECTIVE_MASS) * h
        if (candidate * dir <= 0) {
          // Exact zero-crossing arrest prevents Coulomb jitter and forward-brake overshoot into reverse
          if (activeBraking && throttle < 0 && !input.brake && prevSpeed > 0) {
            nextSpeed = 0
          } else {
            const decel = -net / EFFECTIVE_MASS
            const tZero = Math.abs(decel) > 1e-9 ? clamp(prevSpeed / decel, 0, h) : h
            const tRem = h - tZero
            const activeAtRest = (input.brake ? 0 : driveForce) + gravityForce
            if (tRem > 0 && Math.abs(activeAtRest) > coulombForce) {
              const netRest = activeAtRest - Math.sign(activeAtRest) * coulombForce
              nextSpeed = (netRest / EFFECTIVE_MASS) * tRem
            } else {
              nextSpeed = 0
            }
          }
        } else {
          nextSpeed = candidate
        }
      }

      this.speed = nextSpeed
      const accel = (this.speed - prevSpeed) / h

      // 2. Speed-dependent steering grip limit & caster-trail self-centering
      const maxSteer = Math.min(MAX_STEER, Math.atan((maxLatAccel * WHEELBASE) / (this.speed * this.speed + 1.1)))
      const targetSteer = steerCmd * maxSteer
      const releasing = Math.abs(steerCmd) <= 0.02
      const steerRate = releasing
        ? 1.8 + 2.5 * Math.abs(this.speed)
        : 8.2 + 1.1 * Math.min(Math.abs(this.speed), 8)
      this.steer += (targetSteer - this.steer) * (1 - Math.exp(-steerRate * h))
      this.steer = clamp(this.steer, -maxSteer, maxSteer)

      // 3. Kinematic bicycle curvature & yaw delta (zero turn-in-place when speed === 0)
      const kappa = Math.tan(this.steer * COS_RAKE) / WHEELBASE
      const yawRate = this.speed * kappa
      totalDistance += this.speed * h
      totalYawDelta += yawRate * h

      // 4. Dynamic banking lean (2nd-order damped roll dynamics around centrifugal-gravity equilibrium)
      const leanEq = clamp(Math.atan((this.speed * this.speed * kappa) / G), -MAX_LEAN, MAX_LEAN)
      const rollAccel = 132.25 * (leanEq - this.lean) - 21.16 * this.leanRate
      this.leanRate += rollAccel * h
      this.lean = clamp(this.lean + this.leanRate * h, -0.62, 0.62)

      // 5. Longitudinal pitch (brake dive < 0, acceleration squat > 0)
      const targetPitch = clamp(accel * 0.0075, -0.055, 0.035)
      this.pitch += (targetPitch - this.pitch) * (1 - Math.exp(-14 * h))

      // 6. Wheel & freewheel crank kinematics
      const wheelOmega = this.speed / WHEEL_RADIUS
      this.wheelAngle += wheelOmega * h
      const chainOmega = Math.max(0, wheelOmega) / GEAR_RATIO
      const pedalingForward = throttle > 0 && !input.brake

      if (pedalingForward) {
        this.coasting = false
        const launchCadence = this.speed >= 0 ? throttle * 1.1 * Math.exp(-this.speed * 1.4) : 0
        const targetCadence = Math.max(chainOmega, launchCadence)
        this.cadence += (targetCadence - this.cadence) * (1 - Math.exp(-30 * h))
        this.crankAngle += this.cadence * h
      } else if (this.speed > 0.35) {
        this.coasting = true
        // Settle cranks smoothly toward nearest horizontal 3 & 9 o'clock coasting pedals (sin(crankAngle) -> ±1)
        const targetLevel = (Math.round(this.crankAngle / Math.PI - 0.5) + 0.5) * Math.PI
        const levelVel = clamp((targetLevel - this.crankAngle) * 4.2, -2.8, Math.max(0, chainOmega * 0.65))
        this.cadence += (levelVel - this.cadence) * (1 - Math.exp(-8.5 * h))
        this.crankAngle += this.cadence * h

        const relWheelOmega = Math.max(0, wheelOmega - this.cadence * GEAR_RATIO)
        this.ratchetAngle += relWheelOmega * h
        if (this.ratchetAngle >= RATCHET_STEP) {
          this.ratchetAngle %= RATCHET_STEP
          anyClick = true
        }
      } else {
        this.coasting = false
        this.cadence *= Math.exp(-14 * h)
        if (Math.abs(this.cadence) < 1e-4) this.cadence = 0
        this.crankAngle += this.cadence * h
      }
    }

    return { distance: totalDistance, yawDelta: totalYawDelta, click: anyClick }
  }
}
