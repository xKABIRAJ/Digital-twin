import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Collision } from '../src/world/collision.ts'
import { areaName, bounds, places, mixAngle } from '../src/world/plan.ts'

test('Long steps and diagonal contacts cannot cross a thin shore',()=>{
  const world=new Collision()
  world.edge([-8,-3],[8,-3],.1)
  const p={x:0,z:2}
  world.move(p,5,-14)
  assert.ok(Math.abs(p.x-5)<1e-4)
  assert.ok(p.z>-3&&p.z<-2.4)
})
test('Camera retracts behind a wall and clears a low border',()=>{
  const world=new Collision()
  world.box(2,0,1,5,.35)
  world.box(0,4,4,.4,8)
  assert.equal(world.cameraRange(0,1.7,0,1,0,0,7),7)
  const d=world.cameraRange(0,1.7,0,0,0,1,7)
  assert.ok(d>3.1&&d<3.7)
})
test('Player can walk under the bridge, camera cannot pass through its deck',()=>{
  const world=new Collision()
  world.box(0,-5,10,8,6,0,4)
  const p={x:0,z:1}
  world.move(p,0,-13)
  assert.ok(Math.abs(p.z+12)<1e-4)
  const d=world.cameraRange(0,1,0,0,.8,-.6,8)
  assert.ok(d>3.1&&d<3.8)
})
test('The trailing lens eases past palm trunks while retaining hard clearance',()=>{
  const world=new Collision()
  world.circle(0,0,.28,9)
  let last=5.4
  for(let i=0;i<=80;i++){
    const x=2-i*.025
    const limit=world.cameraRange(x,1.51,-3.58,0,.2,.98,5.4)
    const smooth=world.cameraRange(x,1.51,-3.58,0,.2,.98,5.4,.86)
    assert.ok(smooth<=limit&&smooth>2.6)
    assert.ok(Math.abs(last-smooth)<.19)
    last=smooth
  }
  assert.ok(last<3.12)
})
test('Rounded obstacles and rotated facades support smooth sliding',()=>{
  const world=new Collision()
  world.box(0,0,12,.1,3,Math.PI*.25)
  world.circle(13,3,.51,6)
  const p={x:0,z:2}
  world.move(p,0,-4)
  assert.ok(p.x>.85&&p.z<0&&p.x+p.z>.51)
  const q={x:13,z:6}
  world.move(q,0,-9)
  assert.ok(Math.abs(q.z-3.85)<1e-4)
})
test('Map positions are named and inside the playable boundary',()=>{
  assert.equal(new Set(places.map(p=>p.id)).size,places.length)
  for(const p of places){
    const [x,z]=p.spawn
    assert.ok(bounds.x0<x&&x<bounds.x1&&bounds.z0<z&&z<bounds.z1)
    assert.equal(areaName(x,z),p.name,p.id)
  }
})
test('Turning from 179° to -179° takes the shortest arc',()=>{
  const d=Math.PI/180
  assert.ok(Math.abs(mixAngle(179*d,-179*d,.5)-Math.PI)<1e-6)
})

test('Foot placement follows the highest polygon and handles irregular footprints',()=>{
  const world=new Collision()
  world.surface([[-25,-20],[5,-20],[5,15],[-25,15]],.035)
  world.surface([[-9,-13],[-3,-9],[-9,-5]],.183)
  world.surface([[-9,-13],[-3,-9],[-9,-5]],4.72)
  assert.equal(world.floorHeight(-6,-9),.189)
  assert.ok(Math.abs(world.floorHeight(-4,-12)-.041)<1e-7)
  assert.ok(Math.abs(world.floorHeight(-14,-7)-.041)<1e-7)
  assert.ok(world.floorHeight(10,20)<.02)
})

test('The top floor selects the matching footstep sound',()=>{
  const world=new Collision()
  const patch=(size)=>[[-size,-size],[-size,size],[size,size],[size,-size]]
  world.surface(patch(5),.05,'grass')
  world.surface(patch(2),.06,'asphalt')
  world.surface(patch(1),.14,'wood')
  world.surface(patch(.8),.012,'stone')
  assert.deepEqual([0,1.25,4,7].map(x=>world.footing(x,0)),['wood','asphalt','grass','stone'])
})
