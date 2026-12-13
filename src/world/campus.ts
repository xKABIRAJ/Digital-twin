import { campusLife } from './life.ts'
import { wayfinding } from './signs.ts'
import { cycleParking } from './cycles.ts'
import * as T from 'three'
import { Site } from './geometry.ts'
import { Surfaces, createSky } from './materials.ts'
import { plaza } from './sundial.ts'
import { administration, academics, hub, activityCenter, library } from './architecture.ts'
import { canalEntrance, forecourt, perimeter, waterway } from './landscape.ts'
import { sportsHall } from './gym.ts'
import { sportsPark } from './sports-park.ts'
import { sportsGround } from './athletics.ts'
import { Plants } from './plants.ts'
import { grassBlades } from './grass.ts'
import { water, Lighting, flight } from './environment.ts'

export function createCampus(scene:T.Scene,clouds:T.Texture,small:boolean){
  clouds.wrapS=T.RepeatWrapping
  const materials = new Surfaces(clouds)
  const site = new Site(materials)
  const plants = new Plants(site)
  forecourt(site,plants)
  const bird=plaza(site,plants)
  administration(site,plants)
  academics(site)
  hub(site,plants)
  library(site)
  activityCenter(site)
  waterway(site,plants)
  perimeter(site,plants)
  sportsPark(site,plants)
  sportsGround(site)
  sportsHall(site)
  canalEntrance(site,plants)
  const cycles=cycleParking(site,scene)
  wayfinding(site)
  site.finish()
  const sky=createSky(materials.uniforms)
  const surface=water(site,small)
  const grass=grassBlades(site,small)
  const lighting=new Lighting(scene,site,bird,small)
  const flock=flight(scene)
  const life=campusLife(site,scene)
  scene.add(site.root,sky,surface,grass.mesh,site.contacts.mesh)
  let clock=0
  function tick(dt:number,x:number,z:number,level:number){
    clock+=dt
    materials.uniforms.elapsed.value=clock
    flock(clock)
    grass.move(x,z,level)
    lighting.update(dt,x,z)
    const hit=life(dt,clock,x,z,level)
    site.contacts.update(x,z)
    return hit
  }
  return {site,lighting,tick,surface,cycles}
}
