import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import { pixelRatio, qualityFrom, qualityLevels, renderBudget } from '../src/quality.ts'

test('Quality never bypasses the device pixel budget, including portrait exports',()=>{
  for(const mode of qualityLevels)for(const phone of [false,true])for(const dpr of [1,2,3]){
    const budget=renderBudget(mode,phone)
    for(const area of [375*814,1280*760,1920*1080,3840*2160]){
      const current=pixelRatio(mode,phone,false,area,dpr,1)
      const photo=pixelRatio(mode,phone,true,area,dpr,.62)
      assert.ok(current*current*area<=budget.pixels+1)
      assert.ok(photo>=current)
      assert.ok(photo*photo*area<=Math.max(budget.pixels,3830000)+1)
    }
  }
})

test('High detail holds a stable resolution and automatic rendering can scale down',()=>{
  assert.equal(qualityFrom('other'),'auto')
  assert.equal(qualityFrom(null),'auto')
  const scale=(mode,k)=>pixelRatio(mode,false,false,1440*900,1,k)
  assert.equal(scale('high',.62),scale('high',1))
  assert.ok(scale('auto',.62)<scale('auto',1))
  assert.ok(scale('high',1)>scale('auto',1)&&scale('auto',1)>scale('fast',1))
})
