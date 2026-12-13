export const qualityLevels=['fast','auto','high'] as const
export type Quality=typeof qualityLevels[number]

export function qualityFrom(value:string|null):Quality{
  return value==='fast'||value==='high'?value:'auto'
}

// Set independent budgets for the main camera, directional shadows and the
// planar reflection. A dense phone screen should not request a desktop GPU's
// memory budget, even when the user prefers additional detail.
export function renderBudget(mode:Quality,small:boolean){
  const full=mode==='high',light=mode==='fast'
  return {
    pixels:small?(full?2100000:light?810000:1350000):(full?4150000:light?1220000:2450000),
    shadow:small?(full?2048:light?1024:1536):(full?3584:light?1536:2560),
    reflection:small?(full?832:light?384:512):(full?1536:light?640:1024),
    still:full?(small?.122:.05):light?.245:small?.25:.18,
    motion:full?(small?.033:.015):light?.068:small?.066:.041,
  }
}

export function pixelRatio(mode:Quality,small:boolean,photo:boolean,area:number,dpr:number,scale:number){
  const budget=renderBudget(mode,small)
  const maxPixels=photo?Math.max(budget.pixels,3830000):budget.pixels
  const density=photo?Math.max(dpr,1.5):mode==='high'?Math.max(dpr,1.4):dpr
  const limit=photo||mode==='high'?2:mode==='fast'?1:small?1.75:1.52
  const ideal=Math.min(density,limit,Math.sqrt(maxPixels/area))
  if(photo||mode==='high')return ideal
  return ideal*scale*(mode==='fast'?.885:1)
}
