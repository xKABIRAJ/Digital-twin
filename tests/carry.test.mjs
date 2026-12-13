import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Carry } from '../src/character/carry.ts'

const motion=['lift','rock','sway','swing','trail']
function turn(rate){
  const bag=new Carry()
  for(let i=0;i<rate*.3;i++)bag.update(1/rate,0,0,0,.21,i<rate*.1?.115:0)
  return bag
}

test('The straps hold the bag in place while the pendant keeps swinging',()=>{
  const bag=turn(60)
  assert.ok(bag.sway>.06&&bag.swing>.29)
  for(let i=0;i<19;i++)bag.update(1/60,0,0,0,0,0)
  assert.ok(Math.abs(bag.sway)<.01&&bag.swing<-.1)
  for(let i=0;i<170;i++)bag.update(1/60,0,0,0,0,0)
  for(const key of motion)assert.ok(Math.abs(bag[key])<.0001,key+' settled')
})

test('The same 300 ms turn yields similar accessory motion at 30, 60 and 120 Hz',()=>{
  const reference=turn(120)
  for(const rate of [30,60]){
    const actual=turn(rate)
    for(const key of motion)assert.ok(Math.abs(actual[key]-reference[key])<.012,key+' at '+rate)
    const before=motion.map(k=>actual[k])
    actual.update(0,1,1,1,-.21,1)
    motion.forEach((key,i)=>assert.ok(Math.abs(actual[key]-before[i])<1e-10,key+' held at zero dt'))
  }
})

test('Foot strikes and abrupt starts stay within strap and cord limits across slow frames',()=>{
  const bag=new Carry()
  for(let i=0;i<120;i++){
    bag.update(i%9===0?.1:1/30,i*.41,1,1,i%24<12?.22:-.22,i%12<6?.135:-.062)
    assert.ok(Math.abs(bag.lift)<=.022&&Math.abs(bag.rock)<=.082&&Math.abs(bag.sway)<=.107)
    assert.ok(bag.swing>=-.32&&bag.swing<=.56&&bag.trail>=-.416&&bag.trail<=.19)
  }
})
