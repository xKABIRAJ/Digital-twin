// Rows in the reflection atlas, shared by the baker and the glass shader.
// Each camera sees the four cardinal directions as adjacent square images.
export const probes=[
  [4.5,3.6,4.2],    // Red Bird Plaza
  [1,3.42,-82],     // canal
  [1,3.55,-172],    // library
  [274,4.3,-172],   // track
  [148,2.16,-4],    // residential promenade
  [146,2.77,36],    // south garden
  [236,3.6,-101],   // sports hall
  [0,2.68,68],      // entrance
] as const

export const projection=/* glsl */`
  const float rows=${probes.length}.;
  vec3 probeAt(float row){
    ${probes.map((p,i)=>'if(row=='+i+'.)return vec3('+p.map(n=>n.toFixed(3)).join(',')+');').join('\n    ')}
    return vec3(0.);
  }
  float rowAt(vec3 p){
    if(p.x>114.)return p.z< -136.?3.:p.z< -36.?6.:p.z<13.?4.:5.;
    if(p.z>42.)return 7.;
    return p.z> -46.?0.:p.z> -123.?1.:2.;
  }
`
