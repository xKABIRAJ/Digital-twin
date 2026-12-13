import { strict as assert } from 'node:assert'
import { test } from 'node:test'
import * as T from 'three'
import { frame, defaultRange, pivot, restingFov, closestRange, portraitLens, portraitPose, firstPersonEye, firstPersonPitch, firstPersonFrame } from '../src/lens.ts'
import { places, bounds } from '../src/world/plan.ts'
import { advanceLight, lightingWeights, timeFrom, sunProjection, directions } from '../src/world/daylight.ts'
import { Overview } from '../src/overview.ts'

test('Aerial framing stays above the roofs and holds the same target through a full orbit',()=>{
  for(const place of places)for(const aspect of [.46,1.6,2.2]){
    const camera=new T.PerspectiveCamera(60,aspect,.063,575)
    const view=new Overview(...place.spawn)
    const center=new T.Vector3(...view.target.slice(3,6))
    for(const [yaw,pitch,zoom] of [[0,0,0],[.4,-5,-2],[-2,4,4],[6,-1,.4]]){
      view.orbit(yaw,pitch)
      view.dolly(zoom)
      view.update(camera,1,0,0)
      camera.updateMatrixWorld()
      const projected=center.clone().project(camera)
      assert.ok(camera.position.y>=44.999&&camera.fov>=19&&camera.fov<=77)
      assert.ok(Math.hypot(projected.x,projected.y)<.0001&&Math.abs(projected.z)<1,place.id)
    }
  }
})

test('Walking and portrait cameras frame the student at each spawn',()=>{
  const point=new T.Vector3()
  for(const aspect of [.47,.75,1.,1.4,1.6,2.25]){
    const camera=new T.PerspectiveCamera(restingFov(aspect),aspect,.063,575)
    for(const {yaw,pitch=.054,id} of places){
      for(const d of [2.12,3.36,defaultRange,8,10.9])for(const side of [0,1]){
        const {dx,dy,dz,pan}=frame(aspect,yaw,pitch,d,side)
        camera.position.set(dx,pivot+dy,dz)
        camera.rotation.set(-pitch,pan-yaw,0,'YXZ')
        camera.updateMatrixWorld()
        for(const y of [.02,1.04,1.83]){
          point.set(0,y,0).project(camera)
          assert.ok(Math.abs(point.y)<.991&&Math.abs(point.x)<.42,[id,aspect,d,side,y,point.x,point.y].join(' '))
          if(!side||aspect<.58||d===2.12)assert.ok(Math.abs(point.x)<1e-6,'Centred close-up / portrait')
        }
      }
    }
  }
})
test('Light blends are bounded, reversible and consistent with URL modes',()=>{
  for(const mode of ['day','night','sunset'])assert.equal(timeFrom(mode),mode)
  for(const mode of ['dusk','',null])assert.equal(timeFrom(mode),'day')
  let night=0,sunset=0
  for(const target of ['sunset','night','day','sunset','night','sunset','day']){
    for(let i=0;i<(target==='day'?22:84);i++){
      night=advanceLight(night,target==='night',.015)
      sunset=advanceLight(sunset,target==='sunset',.015)
      const {day,dusk,dark,lamps}=lightingWeights(night,sunset)
      for(const value of [day,dusk,dark,lamps])assert.ok(value>=-1e-6&&value<=1+1e-6)
      assert.ok(Math.abs(day+dusk+dark-1)<1e-7)
    }
    if(target==='night')assert.deepEqual([night,sunset],[1,0])
    if(target==='sunset')assert.deepEqual([night,sunset],[0,1])
  }
  const reverse=advanceLight(advanceLight(.36,true,.09),false,.09)
  assert.ok(Math.abs(reverse-.36)<1e-7)
})

test('Optical zoom holds the boom outside the model and frames both eyes',()=>{
  const camera=new T.PerspectiveCamera()
  for(const aspect of [.45,.95,1.85]){
    let prior=Infinity
    for(let step=0;step<=63;step++){
      const range=closestRange-step*.02
      const {reach,lift,ratio}=portraitLens(range)
      assert.equal(reach,closestRange)
      assert.ok(ratio>=.27&&ratio<prior)
      prior=ratio
      camera.fov=restingFov(aspect)*ratio
      camera.aspect=aspect
      camera.updateProjectionMatrix()
      const {dx,dy,dz,pan}=frame(aspect,0,0,reach,0,lift)
      camera.position.set(dx,pivot+dy,dz)
      camera.rotation.set(0,pan,0,'YXZ')
      camera.updateMatrixWorld()
      for(const x of [-.038,.038]){
        const eye=new T.Vector3(x,1.65,.11).project(camera)
        assert.ok(Math.abs(eye.x)<.36&&Math.abs(eye.y)<.77)
      }
    }
  }
})

test('Portrait gaze wraps with yaw, follows the camera and releases in profile',()=>{
  for(const heading of [-32,-Math.PI,0,4,761]){
    const front=heading-Math.PI
    for(const offset of [-.51,0,.51]){
      const pose=portraitPose(heading,front+offset,.37,2.1)
      assert.ok(Math.abs(pose.turn+offset)<1e-10)
      assert.ok(pose.lift>0&&pose.strength===1)
    }
    assert.equal(portraitPose(heading,heading,0,2.1).strength,0)
    assert.equal(portraitPose(heading,heading+1.57,0,2.1).strength,0)
    assert.equal(portraitPose(heading,front,4.2,2.1).strength,0)
    assert.equal(portraitPose(heading,front,0,7.9).strength,0)
    const side=portraitPose(heading,front+1,-.22,2.1)
    assert.ok(side.lift<0&&side.strength>0&&side.strength<1)
  }
})

test('Horizon projections include every campus corner and stay constant along rays',()=>{
  for(const mode of ['sunset','night']){
    const {slope,extent:[x,z,width,depth]}=sunProjection(mode)
    const [u,v,w]=directions[mode]
    assert.ok(Math.abs(u-v*slope[0])<1e-10&&Math.abs(w-v*slope[1])<1e-10)
    for(const a of [bounds.x0,bounds.x1])for(const b of [bounds.z0,bounds.z1])for(const h of [0,7,21,36]){
      const s=(a-h*slope[0]-x)/width,t=(b-h*slope[1]-z)/depth
      assert.ok(s>=-1e-9&&s<=1.00000001&&t>=-1e-9&&t<=1.00000001)
    }
  }
})

test('First-person walking optics hold eye height, forward lead, lateral sway and wide pitch bounds',()=>{
  assert.ok(firstPersonEye>1.55&&firstPersonEye<1.65)
  assert.ok(firstPersonPitch[0]<-1.05&&firstPersonPitch[1]>1.05)
  for(const yaw of [-Math.PI,-1.2,0,.75,2.4,Math.PI]){
    const rest=firstPersonFrame(yaw,yaw,0,0,0,false,0)
    assert.ok(Math.abs(rest.dy-firstPersonEye)<1e-10)
    assert.ok(Math.abs(Math.hypot(rest.dx,rest.dz)-.078)<1e-10)
    const forwardDot=rest.dx*Math.sin(yaw)-rest.dz*Math.cos(yaw)
    assert.ok(Math.abs(forwardDot-.078)<1e-10,'Forward lead aligns with gaze yaw')
    assert.ok(Math.abs(rest.roll)<1e-12)

    const stepped=firstPersonFrame(yaw,yaw,.015,.012,.14,false,0)
    assert.ok(Math.abs(stepped.dy-(firstPersonEye+.015))<1e-10)
    const rightDot=(stepped.dx-rest.dx)*Math.cos(yaw)+(stepped.dz-rest.dz)*Math.sin(yaw)
    assert.ok(Math.abs(rightDot-.012)<1e-10,'Sway is perpendicular to gaze yaw')
    assert.ok(stepped.roll<0&&Math.abs(stepped.roll+.14*.28)<1e-10)
  }
})

test('First-person cycling optics bank along a constant-radius lean arc and lower into sprint tuck',()=>{
  for(const heading of [-2.1,-.4,0,1.15,Math.PI]){
    const upright=firstPersonFrame(heading,heading,0,0,0,true,0)
    const tucked=firstPersonFrame(heading,heading,0,0,0,true,1)
    assert.ok(tucked.dy<upright.dy-.05,'Sprint tuck lowers rider eye height')
    const uprightFwd=upright.dx*Math.sin(heading)-upright.dz*Math.cos(heading)
    const tuckedFwd=tucked.dx*Math.sin(heading)-tucked.dz*Math.cos(heading)
    assert.ok(tuckedFwd>uprightFwd+.05,'Sprint tuck shifts eye forward over stem')
    assert.ok(tucked.fovRatio>upright.fovRatio,'Sprint tuck widens cycling FOV')

    for(const lean of [-.42,-.18,.18,.42]){
      const banked=firstPersonFrame(heading,heading,0,0,lean,true,0)
      const fwd=banked.dx*Math.sin(heading)-banked.dz*Math.cos(heading)
      const across=banked.dx*Math.cos(heading)+banked.dz*Math.sin(heading)
      assert.ok(Math.abs(fwd-uprightFwd)<1e-10,'Lean preserves forward offset along heading')
      assert.ok(Math.abs(Math.hypot(across,banked.dy)-upright.dy)<1e-10,'Lean arcs around tire contact patch')
      assert.equal(Math.sign(across),Math.sign(lean),'Eye shifts toward inside of turn')
      assert.ok(banked.dy<upright.dy,'Banking lowers eye vertically')
      assert.ok(Math.abs(banked.roll+lean*.68)<1e-10,'Horizon roll banks opposite lean with partial levelling')
    }
  }
})
