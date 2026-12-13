import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stairAt, deck, tread, rise } from '../src/world/elevation.ts'
import { seatedPose, stairPose, stepPose, strideFor, thigh, shin, sole, restingHeight } from '../src/character/gait.ts'
import { GroundSupport } from '../src/character/support.ts'

const tau=Math.PI*2
for(const up of [true,false]){
  test('Shoes clear the 18.2 cm plaza bridge edge while stepping '+(up?'up':'down'),()=>{
    const ground={floorHeight:(_x,z)=>(z<=0)===up?.196:.014}
    const support=new GroundSupport(ground)
    for(const hz of [24,30,60,120])for(const speed of [2.75,4,5,6.45]){
      const run=Math.min(1,Math.max(0,(speed-2.8)/2.6))
      const {frequency,reach,stance}=strideFor(speed,run)
      for(let start=0;start<36;start++){
        support.reset(ground.floorHeight(0,3))
        let previous
        for(let i=-Math.floor(.67*hz);i<.75*hz;i++){
          const z=-speed*(i+.33)/hz
          support.update(1/hz,0,z,ground.floorHeight(0,z),0,0,-speed)
          const phase=tau*((start/36+frequency*i/hz+2)%1)
          const pose=stepPose(phase,run,1,stance,reach,support)
          const y=pose.pelvis+support.height
          if(previous!==undefined)assert.ok(Math.abs(y-previous)*hz<1.55,'Continuous torso trajectory')
          previous=y
          for(const {hip,knee,ankle} of pose.legs){
            const tilt=hip+knee+ankle
            const ankleY=y-thigh*Math.cos(hip)-shin*Math.cos(hip+knee)
            const ankleZ=z-thigh*Math.sin(hip)-shin*Math.sin(hip+knee)
            for(const d of [-.179,-.077,.067]){
              const shoeY=ankleY-sole*Math.cos(tilt)-d*Math.sin(tilt)
              const shoeZ=ankleZ-sole*Math.sin(tilt)+d*Math.cos(tilt)
              assert.ok(shoeY>=ground.floorHeight(0,shoeZ)-1e-6,'Sole clearance')
            }
          }
        }
      }
    }
  })
}

test('Steady strides keep the head support smooth at contact, including the walk-run blend',()=>{
  for(const run of [0,.16,.33,.51,.72,.93,1]){
    const speed=2.75+3.7*run
    const {frequency,reach,stance}=strideFor(speed,run)
    const cycle=(u)=>stepPose(u*tau,run,1,stance,reach).pelvis
    let low=Infinity,high=-Infinity
    for(let i=0;i<600;i++){
      const t=i/600,y=cycle(t)
      high=Math.max(y,high)
      low=Math.min(y,low)
      for(const rate of [24,30,60,120]){
        const next=cycle(t+frequency/rate)
        assert.ok(Math.abs(y-next)*rate<.36,'No single-frame hip drop at '+rate+' Hz')
      }
    }
    assert.ok(high-low<.031)
    if(run===1)assert.ok(high-low>.018,'Retain push-off and suspension')
  }
})
for(const [title,speed,run] of [['slow walk',1.26,0],['walk',2.75,0],['jog',4.2,1],['sprint',6.45,1]]){
  test(title+' keeps the supporting sole planted and the recovery foot clear',()=>{
    const {reach,stance,frequency}=strideFor(speed,run)
    const samples=540
    let flight=0
    const previous=[undefined,undefined]
    for(let i=0;i<samples;i++){
      const {pelvis,legs}=stepPose(i*tau/samples,run,1,stance,reach)
      if(!legs.some(leg=>leg.planted))flight++
      for(const [index,leg] of legs.entries()){
        const {hip,knee,ankle,planted}=leg
        const tilt=hip+knee+ankle
        const y=pelvis-thigh*Math.cos(hip)-shin*Math.cos(hip+knee)
        const z=-thigh*Math.sin(hip)-shin*Math.sin(hip+knee)
        const height=y-sole*Math.cos(tilt)-Math.max(.067*Math.sin(tilt),-.179*Math.sin(tilt))
        assert.ok(height>=-1e-6)
        assert.ok(knee<=0&&knee>=-2.62)
        assert.ok(pelvis>.74&&pelvis<1)
        if(planted){
          assert.ok(Math.abs(height)<1e-6)
          if(previous[index]!==undefined){
            const speedBack=(z-previous[index])*samples*frequency
            assert.ok(Math.abs(speedBack-speed)<1e-6)
          }
        }
        previous[index]=planted?z:undefined
      }
    }
    assert.equal(flight>0,!!run)
    assert.equal(stepPose(1,run,0,stance,reach).pelvis,restingHeight)
  })
}
test('Seated students plant both feet on either lawn or granite',()=>{
  for(const ground of [.014,.047,.056,.069])for(const front of [.365,.461,.51]){
    const pelvis=.58
    const {hip,knee,ankle}=seatedPose(pelvis,front,ground)
    assert.ok(Math.abs(hip+knee+ankle)<1e-6)
    assert.ok(Math.abs(thigh*Math.cos(hip)+shin*Math.cos(hip+knee)+sole+ground-pelvis)<1e-6)
    assert.ok(Math.abs(thigh*Math.sin(hip)+shin*Math.sin(hip+knee)-front)<1e-6)
  }
})

for(const forward of [1,-1])for(const double of [0,1]){
  test((double?'Running ':'Walking ')+(forward>0?'up':'down')+' keeps the toe and heel above all 28 risers',()=>{
    let lastY,low=Infinity,high=-Infinity
    const pinned=[null,null]
    let contacts=0
    for(let i=0;i<2800;i++){
      const along=(forward===1?i:2800-i)*tread/100
      const stair=stairAt(deck.stairAt,deck.z-deck.half-deck.length+along,deck.y)
      const {pelvis,legs}=stairPose({...stair,forward,across:0,double},1,0)
      const y=pelvis+stair.height
      if(along>1&&along<deck.length-1){
        low=Math.min(low,pelvis)
        high=Math.max(high,pelvis)
      }
      if(lastY)assert.ok(Math.abs(y-lastY)<.011,'Continuous pelvis height')
      lastY=y
      for(const [k,{hip,knee,ankle,planted}] of legs.entries()){
        const theta=hip+knee+ankle
        const c=Math.cos(theta),s=Math.sin(theta)
        const z=along+forward*(thigh*Math.sin(hip)+shin*Math.sin(hip+knee))
        const h=y-thigh*Math.cos(hip)-shin*Math.cos(hip+knee)
        let contact=Infinity
        for(const offset of [-.18,-.114,0,.066]){
          const point=z-forward*(offset*c-sole*s)
          const floor=Math.max(0,Math.min(deck.steps,Math.floor(point/tread)+1))*rise
          const clearance=h-sole*c-offset*s-floor
          assert.ok(clearance>=-1e-6,'No penetration at tread '+point/tread)
          contact=Math.min(clearance,contact)
        }
        if(planted){
          assert.ok(contact<1e-5,'Sole touches the tread')
          if(pinned[k]===null)contacts++
          else assert.ok(Math.abs(z-pinned[k])<1e-5,'No sliding during stance')
        }
        pinned[k]=planted?z:null
      }
    }
    assert.ok(Math.abs(contacts-deck.steps/(double+1))<=1)
    assert.ok(high-low<.032,'No extra bounce on top of the staircase slope')
  })
}
