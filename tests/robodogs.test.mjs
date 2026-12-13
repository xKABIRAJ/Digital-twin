import { strict as assert } from 'node:assert'
import test from 'node:test'
import * as T from 'three'
import { Collision } from '../src/world/collision.ts'
import { places, rect, river, bridges, sector, polar, PI } from '../src/world/plan.ts'
import { deck } from '../src/world/elevation.ts'
import {
  answerLocationQuery,
  createRoboDogModel,
  ROBODOG_ATTEND_RANGE,
  ROBODOG_CULL_DISTANCE,
  ROBODOG_SPECS,
  RoboDogController,
  roboDogs,
} from '../src/world/robodogs.ts'

function buildPatrolCollision() {
  const c = new Collision()
  c.surface(rect(155, -90, 588, 374), 0.012, 'stone')
  c.surface(rect(158.67, -4, 80.36, 3.9), 0.043, 'stone')
  // Red Bird Plaza bollards, palms and entrance raised flowerbeds.
  for (const side of [-1, 1]) {
    c.path(sector(23.8, 27.2, side * 2.43, side * 3.003), 0.25, 0.17)
    for (const a of [0.3, 1.36, 1.825, 2.36, 2.81]) {
      const [bx, bz] = polar(15.41, side * a)
      c.circle(bx, bz, 0.118, 0.7)
    }
    c.circle(side * 6.29, 23.7, 0.36, 7.8)
  }
  // Central Waterway west bank edge, bridge curbs & bollards.
  for (let s = 50; s <= 110; s++) {
    const a = river(s - 1), b = river(s)
    if (!bridges.some(br => Math.abs(br - s + 0.5) < 2.49)) {
      c.edge([a.left, -(s - 1)], [b.left, -s], 0.29, 0.2)
    }
  }
  for (const z of [-47, -66, -87]) c.circle(river(-z).x - 9, z, 0.118, 0.7)
  // Student Residences planters & benches.
  for (let i = 0; i < 5; i++) {
    const x = 122.8 + i * 18.4
    for (const side of [-1, 1]) {
      const z = -4 + side * 3.932
      c.box(x, z, 8.29, 2.32, 0.31)
      if (i > 0 && i < 4 && side === (i % 2 ? 1 : -1)) {
        c.box(x + 1.59 * side, z - side * 1.615, 2.36, 0.62, 1, side === 1 ? PI : 0)
      }
    }
  }
  return c
}

test('All 3 patrolling robotic dogs stay obstacle-free and track ground height along campus walkways', () => {
  assert.equal(ROBODOG_SPECS.length, 3)
  assert.deepEqual(ROBODOG_SPECS.map(s => s.id), ['go2-01', 'spot-02', 'go2-03'])
  assert.deepEqual(ROBODOG_SPECS.map(s => s.style), ['go2', 'spot', 'go2'])

  const world = buildPatrolCollision()
  const plaza = places.find(p => p.id === 'plaza')
  const spot1 = new RoboDogController(ROBODOG_SPECS[0], world)
  // Spot-01 starts right in front of #plaza spawn [0, 22.6] looking -Z.
  assert.ok(spot1.z < plaza.spawn[1] && Math.hypot(spot1.x - plaza.spawn[0], spot1.z - plaza.spawn[1]) < 8)

  for (const spec of ROBODOG_SPECS) {
    const dog = new RoboDogController(spec, world)
    let moved = 0
    let prevX = dog.x, prevZ = dog.z
    for (let i = 0; i < 900; i++) {
      dog.step(1 / 30, world, 400, 400, 0)
      moved += Math.hypot(dog.x - prevX, dog.z - prevZ)
      prevX = dog.x
      prevZ = dog.z
      assert.equal(world.blocked(dog.x, dog.z, dog.y + 0.25, 0.28), false, `${spec.id} blocked at (${dog.x.toFixed(2)}, ${dog.z.toFixed(2)})`)
      assert.ok(Math.abs(dog.y - world.floorHeight(dog.x, dog.z)) < 1e-9)
    }
    assert.ok(moved > 20, `${spec.id} actively patrols`)
  }
})

test('Robotic dog slows, stops, faces player, tilts sensor head and brightens visor when nearby or engaged', () => {
  const world = buildPatrolCollision()
  const dog = new RoboDogController(ROBODOG_SPECS[0], world)
  // Patrol freely first.
  for (let i = 0; i < 60; i++) dog.step(1 / 60, world, 200, 200, 0)
  assert.ok(dog.speed > 0.7)
  const trotPose = dog.pose(1.0)
  assert.equal(trotPose.frontLegs[0].hip, trotPose.hindLegs[1].hip, 'Diagonal trot pairs frontL with hindR')
  assert.equal(trotPose.frontLegs[1].hip, trotPose.hindLegs[0].hip, 'Diagonal trot pairs frontR with hindL')

  // Approach within 2.4 m (< ROBODOG_ATTEND_RANGE).
  const px = dog.x + 1.8, pz = dog.z + 1.4
  assert.ok(Math.hypot(px - dog.x, pz - dog.z) < ROBODOG_ATTEND_RANGE)
  for (let i = 0; i < 90; i++) dog.step(1 / 60, world, px, pz, 0)
  assert.ok(dog.speed < 0.05, 'Stops smoothly when player stands nearby')
  assert.ok(dog.attention > 0.65)
  assert.ok(dog.headPitch > 0.08)

  // Engage in chat -> full visor glow and remains stopped.
  dog.engaged = true
  dog.step(1 / 60, world, px, pz, 0)
  const engagedPose = dog.pose(2.0)
  assert.equal(engagedPose.visorGlow, 1)
  assert.ok(engagedPose.lidarYaw >= 0)
})

test('answerLocationQuery returns pure natural English for English/default queries and Chinese for Chinese queries', () => {
  const hasCjk = s => /[\u4e00-\u9fff]/.test(s)

  // 1. Current location on ground (#plaza) & upper sky deck.
  const hereEn = answerLocationQuery('Where am I?', 0, 22.6, 0, 0)
  assert.ok(hereEn.reply.includes('You are at Red Bird Plaza.') && hereEn.place?.id === 'plaza')
  assert.equal(hasCjk(hereEn.reply), false, 'English current location has zero Chinese chars')
  assert.equal(hasCjk(hereEn.compass ?? ''), false)

  const onDeckEn = answerLocationQuery('Where am I?', 0, deck.z, 0, deck.y)
  assert.ok(onDeckEn.reply.includes('Sky Garden') && !hasCjk(onDeckEn.reply))

  const hereZh = answerLocationQuery('我在哪', 135, -4, 1.56, 0)
  assert.ok(hereZh.reply.includes('学生生活区'))

  const onDeckZh = answerLocationQuery('当前位置', 0, deck.z, 0, deck.y)
  assert.ok(onDeckZh.reply.includes('空中花园'))

  // 2. Specific landmarks in English (zero Chinese characters!) & Chinese.
  const libEn = answerLocationQuery('Where is the library?', 0, 22.6, 0, 0)
  assert.equal(libEn.place?.id, 'library')
  assert.ok(libEn.distance > 180 && libEn.distance < 210)
  assert.equal(libEn.compass, 'NE')
  assert.ok(libEn.reply.includes('straight ahead') && !hasCjk(libEn.reply))

  const dormEn = answerLocationQuery('how do i get to the dorm', 0, 22.6, 0, 0)
  assert.equal(dormEn.place?.id, 'residence')
  assert.ok(dormEn.reply.includes('to your right') && !hasCjk(dormEn.reply))

  const gymEn = answerLocationQuery('take me to the gym', 126.8, -4, 1.56, 0)
  assert.equal(gymEn.place?.id, 'gym')
  assert.equal(hasCjk(gymEn.reply), false)

  const dormZh = answerLocationQuery('学生宿舍怎么走', 0, 22.6, 0, 0)
  assert.equal(dormZh.place?.id, 'residence')
  assert.ok(dormZh.distance > 120 && dormZh.reply.includes('右手边'))

  // 3. Nearest bicycle query returns cycleTarget + route guidance hint.
  const bikeEn = answerLocationQuery('Where is the nearest bike?', 126.8, -4, 1.56, 0, { x: 134.6, z: -1.45 })
  assert.ok(bikeEn.distance >= 7 && bikeEn.distance <= 9)
  assert.deepEqual(bikeEn.cycleTarget, { x: 134.6, z: -1.45 })
  assert.ok(bikeEn.compass && bikeEn.reply.includes('Route to bike') && !hasCjk(bikeEn.reply) && !hasCjk(bikeEn.compass))

  const bikeZh = answerLocationQuery('最近单车在哪', 126.8, -4, 1.56, 0, { x: 134.6, z: -1.45 })
  assert.deepEqual(bikeZh.cycleTarget, { x: 134.6, z: -1.45 })
  assert.ok(bikeZh.reply.includes('导航去骑车') && bikeZh.distance >= 7)

  // 4. Explicit lang override ('en' | 'zh') works regardless of query script.
  const forcedZh = answerLocationQuery('Where is the library?', 0, 22.6, 0, 0, undefined, 'zh')
  assert.equal(forcedZh.place?.id, 'library')
  assert.ok(hasCjk(forcedZh.reply) && forcedZh.reply.includes('图书馆'))

  const forcedEn = answerLocationQuery('图书馆在哪', 0, 22.6, 0, 0, undefined, 'en')
  assert.equal(forcedEn.place?.id, 'library')
  assert.equal(hasCjk(forcedEn.reply), false)
  assert.ok(forcedEn.reply.includes('Library'))

  // 5. Default / empty / fallback queries return pure English.
  for (const q of ['', 'hello', '???']) {
    const help = answerLocationQuery(q, 0, 22.6, 0, 0)
    assert.ok(help.reply.length > 20 && help.place)
    assert.equal(hasCjk(help.reply), false, `Fallback for "${q}" must be pure English`)
    assert.equal(hasCjk(help.compass ?? ''), false)
  }
})

test('3D robotic dog meshes wire actor irradiance, shadows, directory lookup and 85 m culling', () => {
  const world = buildPatrolCollision()
  const shadeCalls = []
  const mockSite = {
    collision: world,
    m: {
      uniforms: { night: { value: 0.1 }, dusk: { value: 0.2 } },
      shade: new T.MeshBasicMaterial(),
    },
  }
  const scene = new T.Scene()
  const { directory, update } = roboDogs(mockSite, scene, (mat, clock, mode) => {
    shadeCalls.push({ mat, clock, mode })
  })

  assert.equal(shadeCalls.length, 1)
  assert.equal(shadeCalls[0].mode, 'actor')
  assert.ok(shadeCalls[0].mat instanceof T.MeshPhongMaterial)
  assert.equal(shadeCalls[0].mat.vertexColors, true)
  assert.equal(shadeCalls[0].mat.shininess, 48)
  assert.equal(shadeCalls[0].mat.specular.getHex(), 0x55606e)

  for (const style of ['go2', 'spot']) {
    const model = createRoboDogModel(shadeCalls[0].mat, style)
    assert.equal(model.frontLegs.length, 2)
    assert.equal(model.hindLegs.length, 2)
    let shadowMeshes = 0
    model.root.traverse(obj => {
      if (obj instanceof T.Mesh && !obj.name.startsWith('LED') && !obj.name.startsWith('FlankLed')) {
        shadowMeshes++
        assert.equal(obj.castShadow, true)
        assert.equal(obj.receiveShadow, true)
      }
    })
    assert.ok(shadowMeshes >= 11, `Expected articulated chassis + legs + lidar + head for ${style}`)
  }

  // Directory nearest() and setEngaged() work cleanly.
  const near = directory.nearest(3.2, 19.5, 0, 6)
  assert.equal(near?.id, 'go2-01')
  assert.equal(near?.engaged, false)
  directory.setEngaged('go2-01')
  assert.equal(directory.nearest(3.2, 19.5, 0, 6)?.engaged, true)
  directory.setEngaged(undefined)
  assert.equal(directory.nearest(3.2, 19.5, 0, 6)?.engaged, false)

  // Distance culling beyond 85 m hides far dogs while showing nearby ones.
  update(1 / 60, 1.0, 0, 22.6, 0)
  const dogRoots = ROBODOG_SPECS.map(s => scene.getObjectByName(s.name))
  assert.equal(dogRoots[0]?.visible, true, 'Go2-01 visible at #plaza')
  assert.equal(dogRoots[1]?.visible, false, 'Spot-02 (>85 m from #plaza) culled')
  assert.equal(dogRoots[2]?.visible, false, 'Go2-03 (>85 m from #plaza) culled')
  assert.ok(Math.hypot(132.5, -3.5 - 22.6) > ROBODOG_CULL_DISTANCE)
})
