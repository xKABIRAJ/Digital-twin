import { abs, clamp, cos, PI } from './plan.ts'

export const deck={ y:4.72,z:-120,half:3,stairAt:42.5,width:4,length:11.2,steps:28,eyeX:7.1,eyeZ:4.6 }
export function edgeAt(x:number) {
  return deck.half + 4.14*(1+cos(PI*clamp(abs(x)/16,0,1)))
}
export function aboveDeck(x:number,z:number) {
  const dz=z-deck.z
  return abs(x)<53 && abs(dz)<=edgeAt(x)+.04 && (x/deck.eyeX)**2+(dz/deck.eyeZ)**2>=.996
}

// Only a stair can transfer a pedestrian between the two levels. The same x,z
// under the deck must keep the pedestrian at river level.
export function levelAt(x:number,z:number,previous:number) {
  const side=x<0?-1:1
  const run=(deck.z-z)*side-deck.half
  if(abs(abs(x)-deck.stairAt)<deck.width/2 && run>0 && run<=deck.length){
    const step=clamp(Math.ceil((1-run/deck.length)*deck.steps),1,deck.steps)
    return step*deck.y/deck.steps
  }
  return previous>deck.y-.32 && aboveDeck(x,z)?deck.y:0
}

export const tread=deck.length/deck.steps, rise=deck.y/deck.steps
export type Stair={along:number,side:number,weight:number,height:number}

// Physical contact uses discrete steps. The camera follows their centreline
// and the gait blends in on the landings before the first riser.
export function stairAt(x:number,z:number,level:number):Stair|undefined {
  if(abs(abs(x)-deck.stairAt)>=deck.width/2)return
  const side=x<0?-1:1
  const along=deck.length+deck.half+(z-deck.z)*side
  if(along< -1.15||along>deck.length+1.15||along>deck.length&&level===0)return
  const weight=clamp((Math.min(along,deck.length-along)+1.15)/.9,0,1)
  const height=clamp(along/tread+.5,0,deck.steps)*rise
  return {along,side,weight:weight*weight*(3-2*weight),height}
}
