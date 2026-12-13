import { test } from 'node:test'
import { strict as assert } from 'node:assert'
import { readFileSync } from 'node:fs'
import { Vector3 } from 'three'
import { features } from '../src/character/features.ts'

const dir=new URL('../src/character/',import.meta.url)
const parts=JSON.parse(readFileSync(new URL('parts.json',dir),'utf8'))
const data=readFileSync(new URL('students.bin',dir))
const list=(key,Type=Int16Array)=>{
  const [offset,size]=parts[key]
  return new Type(data.buffer,data.byteOffset+offset,size)
}
const actors=Array.from({length:9},(_,i)=>i-1)
const get=(array,i)=>new Vector3().fromArray(array,i).multiplyScalar(.00001)

test('Head variants are distinct and symmetric at rest, with common neck and hair anchors',()=>{
  const markers=new Set()
  for(const id of actors){
    const warp=features(id)
    for(const point of [new Vector3(.003,.103,-.05),new Vector3(.05,-.123,.01)]){
      assert.deepEqual(warp(point.clone()),point)
    }
    const cheek=warp(new Vector3(.052,-.018,-.081))
    const opposite=warp(new Vector3(-.052,-.018,-.081))
    assert.equal(cheek.x,-opposite.x)
    assert.equal(cheek.y,opposite.y)
    assert.equal(cheek.z,opposite.z)
    const bridge=warp(new Vector3(0,-.006,-.117))
    assert.equal(bridge.x,0)
    markers.add([cheek.x,bridge.z].map(x=>x.toFixed(4)).join(':'))
  }
  assert.equal(markers.size,actors.length)
})

test('Occlusion covers every head vertex and the fitted expressions stay local',()=>{
  for(const id of actors){
    const fit=features(id)
    const base=([1,4,6].includes(id)?'female':'male')+'Face'
    const position=list(base+'Pos'),visibility=list(base+'AO',Uint16Array)
    assert.equal(visibility.length,position.length/3)
    assert.ok(Math.max(...visibility)>64500&&Math.min(...visibility)<19000)
    for(const expression of ['Blink','Talk','Smile']){
      const offsets=list(base+expression)
      assert.equal(offsets.length,position.length)
      let moving=0,reach=0
      for(let k=0;k<position.length;k+=3){
        if(offsets[k]===0&&offsets[k+1]===0&&offsets[k+2]===0)continue
        const rest=get(position,k)
        const altered=fit(get(offsets,k).add(rest))
        reach=Math.max(reach,altered.distanceTo(fit(rest)))
        moving++
      }
      assert.ok(moving>25&&reach>.0004&&reach<.035,JSON.stringify({id,expression,moving,reach}))
    }
  }
})
