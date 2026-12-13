import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Collision } from '../src/world/collision.ts'
import { deck, aboveDeck, levelAt } from '../src/world/elevation.ts'
import { along, closestLeg, lengthOf, Pathfinder } from '../src/world/navigation.ts'

test('Ground and roof remain separate, including the opening over the water',()=>{
  assert.equal(aboveDeck(0,deck.z),false)
  assert.equal(levelAt(0,deck.z,deck.y),0)
  for(const x of [-39,-20,11,37]){
    assert.equal(aboveDeck(x,deck.z),true)
    assert.equal(levelAt(x,deck.z,0),0)
    assert.equal(levelAt(x,deck.z,deck.y),deck.y)
  }
})

test('Both 28-step stairs connect to the upper level without a jump',()=>{
  for(const side of [-1,1]){
    const x=deck.stairAt*side
    let y=0
    for(let step=0;step<deck.steps;step++){
      const z=deck.z-side*(deck.half+deck.length*(1-(step+.5)/deck.steps))
      const h=levelAt(x,z,y)
      assert.ok(h>y&&h-y<.18)
      y=h
    }
    assert.equal(levelAt(x,deck.z,y),deck.y)
  }
})

test('The route planner rounds walls and cannot cut diagonally through them',()=>{
  const world=new Collision()
  world.box(2,10,1,11,6)
  const from={x:-5,z:10,level:0}
  const goal={spawn:[10,10]}
  const route=new Pathfinder(world).path(from,goal)
  const length=lengthOf(route)
  assert.ok(length>15&&length<24)
  const p={...from}
  for(let m=.1;m<length;m+=.1){
    const next=along(route,m)
    world.move(p,next.x-p.x,next.z-p.z)
    assert.ok(Math.hypot(p.x-next.x,p.z-next.z)<.0001)
  }
  assert.ok(closestLeg(route,p).nearest<.01)
})

test('A walk starting midway up a stair can continue up or turn back',()=>{
  const world=new Collision()
  const paths=new Pathfinder(world)
  const x=deck.stairAt,z=deck.z-deck.half-deck.length/2
  const start={x,z,level:levelAt(x,z,0)}
  const up=paths.path(start,{spawn:[25,deck.z],upper:true})
  const down=paths.path(start,{spawn:[x,-162]})
  assert.ok(up[1].level===deck.y&&up[1].z>z)
  assert.ok(down[1].level===0&&down[1].z<z)
  assert.ok(along(up,1).level>start.level)
  assert.ok(along(down,1).level<start.level)
})
