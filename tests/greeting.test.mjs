import { strict as assert } from 'node:assert'
import test from 'node:test'
import { Acknowledgement, casualGreeting } from '../src/character/greeting.ts'

test('A greeting from the front elicits one nod, relaxed eye contact and a smile',()=>{
  for(const rate of [24,60,144]){
    for(const side of [-1,1]){
      const response=new Acknowledgement()
      let dips=0,previous=0
      for(let frame=0;frame<rate*2;frame++){
        response.update(1/rate,0,0,Math.PI*4,2.4,{x:side*1.7,z:-1.41,wave:.95})
        if(response.nod<-.118&&previous>=-.118)dips++
        previous=response.nod
        assert.ok(Math.abs(response.glance)<=.76)
      }
      assert.equal(dips,1)
      assert.ok(response.glance*side<-.65&&response.smile>.51)
      for(let frame=0;frame<rate*2;frame++)response.update(1/rate,0,0,0,2.4)
      assert.ok(Math.abs(response.glance)<.001&&response.smile<.001)
    }
  }
})

test('A student behind, out of range or passing during a sprint does not take over the pose',()=>{
  const response=new Acknowledgement()
  for(const [x,z,speed] of [[0,1,1.8],[1,-5,0],[-1,-1,6.45]]){
    for(let i=0;i<35;i++){
      response.update(.02,0,0,0,speed,{x,z,wave:1})
      assert.equal(response.glance,0)
      assert.equal(response.smile,0)
      assert.ok(Math.abs(response.nod)<1e-9)
    }
  }
  response.update(.08,0,0,0,0,{x:1,z:-1,wave:1})
  response.reset()
  assert.equal(response.glance,0)
  assert.equal(response.nod,0)
  assert.equal(response.smile,0)
})

test('casualGreeting personalizes EN and ZH campus greetings by name, context, time and seed', () => {
  const base = {
    name: 'Kabiraj',
    area: '红鸟广场',
    areaEn: 'Red Bird Plaza',
    time: 'day',
    wet: false,
    riding: false,
    lang: 'en',
    seed: 0,
  }
  const enNamed = casualGreeting(base)
  assert.ok(enNamed.includes('Kabiraj') && enNamed.includes('Red Bird Plaza'))
  assert.equal(/[\u4e00-\u9fff]/.test(enNamed), false)

  const enAnon = casualGreeting({ ...base, name: '   ' })
  assert.ok(enAnon.includes('there'))

  const enRide = casualGreeting({ ...base, riding: true })
  assert.ok(/ride|cruising|bike/i.test(enRide) && enRide.includes('Kabiraj'))

  const enWet = casualGreeting({ ...base, wet: true })
  assert.ok(/rain|shower|wet/i.test(enWet))

  const enSunset = casualGreeting({ ...base, time: 'sunset' })
  assert.ok(/golden|sunset|evening/i.test(enSunset))

  const enNight = casualGreeting({ ...base, time: 'night' })
  assert.ok(/evening|night/i.test(enNight))

  const zhNamed = casualGreeting({ ...base, lang: 'zh' })
  assert.ok(zhNamed.includes('Kabiraj') && zhNamed.includes('红鸟广场'))

  const zhAnon = casualGreeting({ ...base, name: '', lang: 'zh' })
  assert.ok(zhAnon.includes('同学'))

  const variants = new Set([0, 1, 2].map(seed => casualGreeting({ ...base, seed })))
  assert.equal(variants.size, 3)
})
