import * as T from 'three'
import { painted } from './materials.ts'
import { cos, sin, TAU, PI } from './plan.ts'

// Original reliefs for the sundial. Draw four 1.05 m × .65 m panels as one
// height field. Each ridge has a rounded lip and a narrow, recessed channel.
function stonePanels(c:CanvasRenderingContext2D){
  const grey=(n:number)=>'rgb('+n+','+n+','+n+')'
  c.scale(2,2)
  c.lineJoin=c.lineCap='round'
  c.fillStyle=grey(81)
  c.fillRect(0,0,1536,240)
  function trace(shape:Path2D|string,height=169,width=3,fill=0){
    const path=typeof shape==='string'?new Path2D(shape):shape
    if(fill){
      c.fillStyle=grey(fill)
      c.fill(path)
    }
    c.strokeStyle=grey(56)
    c.lineWidth=width+2
    c.stroke(path)
    c.strokeStyle=grey(height*.77)
    c.lineWidth=width
    c.stroke(path)
    c.strokeStyle=grey(height)
    c.lineWidth=width*.49
    c.stroke(path)
  }
  function ring(x:number,y:number,r:number,height=172,width=3,fill=0){
    const p=new Path2D()
    p.arc(x,y,r,0,TAU)
    trace(p,height,width,fill)
  }
  function mist(x:number,y:number,k:number){
    c.save()
    c.translate(x,y)
    c.scale(k,Math.abs(k))
    trace('M0 7 Q23 9 41 -1 C48 -5 49 -11 56 -10 Q72 -27 82 -11 C104 -12 105 10 82 8 L32 8 M80 -10 C84 3 65 6 64 -3 Q63 -9 71 -9 Q77 -8 73 -4 M55 1 L41 3 M79 14 Q91 21 130 15 Q100 25 91 24 L69 24',134,3.3)
    c.restore()
  }
  function surf(offset=0){
    c.save()
    c.translate(0,offset)
    for(let j=0;j<3;j++){
      for(let i=0;i<6;i++){
        c.save()
        c.translate(i*84-(j%2)*42-25,183+21*j)
        trace('M-26 27 Q-6 29 22 8 C61 -25 81 24 52 19 Q37 16 50 8 Q57 8 54 12 Q66 3 48 1 Q42 0 31 10 Q7 37 -22 33Z',187,3.5,128)
        trace('M31 15 Q12 40 4 41 M39 12 Q16 43 8 46 M40 18 Q27 39 22 43',159,2)
        c.restore()
      }
    }
    c.restore()
  }
  function landscape(peak:number,phase:number){
    const p=new Path2D()
    p.moveTo(0,250)
    for(let j=0;j<=192;j++){
      const x=j*2,u=.034*x+phase
      const y=peak-Math.abs(39*sin(u)+12*cos(2*u)+10*sin(2.2*u))+2*sin(8*u)
      p.lineTo(x,y)
    }
    p.lineTo(384,250)
    trace(p,138,5,104)
    for(let i=0;i<4;i++){
      c.translate(0,6)
      trace(p,127,1.5)
    }
    c.translate(0,-24)
  }
  function rays(x:number,y:number){
    for(let i=0;i<31;i++){
      const a=TAU*i/31,r=51+12*sin(i*2.8)
      trace('M'+(x+36*cos(a))+' '+(y+36*sin(a))+' L'+(x+r*cos(a))+' '+(y+r*sin(a)),142,2)
    }
    ring(x,y,30,204,5,129)
    ring(x,y,23,173,2.5,166)
  }
  function sun(){
    rays(130,81)
    mist(38,55,.61)
    mist(213,42,1.07)
    landscape(144,1.1)
    mist(302,123,-1.24)
    landscape(192,2.5)
    // A small riverside pavilion, roof tiers and stone stairs.
    c.save()
    c.translate(265,57)
    trace('M-25 123 L-25 54 L25 54 L25 123 M-14 123 V49 M14 123 V49 M0 122 V51 M0 -16 V6',183,6,126)
    for(let j=0;j<3;j++){
      c.save()
      c.translate(0,j*29)
      c.scale(.73+.16*j,1)
      trace('M-56 11 Q-30 23 0 -3 Q30 23 56 11 Q47 28 0 25 Q-47 28 -56 11Z',204,4,159)
      for(let k=-4;k<=4;k++)trace('M'+(k*7)+' 12 l'+(k*2)+' 7',189,1.9)
      c.restore()
    }
    c.restore()
    mist(22,161,1.33)
    surf(6)
  }
  function dial(){
    for(let i=0;i<2;i++){
      c.save()
      if(i){c.translate(384,240);c.rotate(PI)}
      mist(23,44,.98)
      mist(121,89,-.94)
      mist(28,157,.82)
      c.restore()
    }
    c.save()
    c.translate(192,120)
    ring(0,0,99,176,4,94)
    for(let i=0;i<48;i++){
      c.rotate(TAU/48)
      if(i%4){
        trace('M0 77 L0 93',146,2.7)
      }else{
        trace('M0 64 L-5 83 L0 93 L5 83Z',195,3,161)
        ring(0,57,2.2,138,1.7)
      }
    }
    for(const r of [72,51,46])ring(0,0,r,197,r===51?2:4)
    trace('M0 -44 A22 22 0 0 1 0 0 A22 22 0 0 0 0 44 A44 44 0 0 1 0 -44Z',186,3,156)
    ring(0,-22,6.4,138,3,81)
    ring(0,22,6.4,179,3,187)
    c.restore()
  }
  function sailing(){
    mist(240,44,.93)
    mist(37,69,.94)
    rays(254,109)
    landscape(189,2.4)
    for(const [x,y,k] of [[113,78,.76],[170,36,1],[244,83,.7]]){
      c.save()
      c.translate(x,y)
      c.scale(k,k)
      trace('M0 -6 L0 138',214,5)
      trace('M-19 118 Q-36 65 -17 15 L47 0 Q82 67 62 113Z',193,4.5,154)
      for(let j=0;j<8;j++){
        const t=j*12,r=17*sin((t+14)/122*PI)
        trace('M'+(-17-r*.6)+' '+(20+t)+' Q-2 '+(12+t)+' '+(49+r+t*.09)+' '+(6+t*1.07),202,2.7)
      }
      c.restore()
    }
    trace('M52 154 Q169 190 326 155 L284 198 L100 198Z M75 166 Q193 201 310 164',203,5,135)
    surf(5)
  }
  function lotus(){
    rays(88,70)
    mist(219,44,1.08)
    mist(107,126,-.74)
    mist(287,122,.82)
    surf(-3)
    c.translate(192,189)
    for(let j=5;j>=0;j--)for(const side of j?[-1,1]:[1]){
      c.save()
      c.rotate(side*j*.262)
      const tip=j%2?-120:-143
      trace('M0 0 Q-49 -37 0 '+tip+' Q49 -37 0 0Z',200,5,136)
      for(let k=-1;k<=1;k++)trace('M0 -8 Q'+k*29+' -57 0 '+(tip+15),186,2.7)
      c.restore()
    }
    for(let j=-3;j<=3;j++)ring(j*13,1-5*cos(j*.86),6,219,3.4,176)
  }
  for(const [i,draw] of [dial,sun,sailing,lotus].entries()){
    c.save()
    c.translate(384*i,0)
    c.save()
    c.beginPath()
    c.rect(11,11,362,218)
    c.clip()
    draw()
    c.restore()
    trace('M2 4 H382 V236 H2 Z',184,5.5)
    trace('M10 12 H374 V228 H10 Z',152,3.4)
    for(const x of [16,368])for(const y of [17,223]){
      c.save()
      c.translate(x,y)
      c.scale(x<192?1:-1,y<120?1:-1)
      trace('M0 43 V0 H47 V10 H31 V26 H11 V9 H21 V16',200,3.7)
      c.restore()
    }
    c.restore()
  }
}

export function carvedStone(stone:T.Texture){
  const height=painted(3072,480,stonePanels,false)
  height.wrapS=T.RepeatWrapping
  height.repeat.set(4,1)
  const mat=new T.MeshStandardMaterial({name:'Sundial relief',color:0xbebdb4,roughness:.81,
    map:stone,normalMap:height})
  mat.onBeforeCompile=shader=>{
    shader.fragmentShader=shader.fragmentShader.replace('#include <map_fragment>',`
      float grain=texture2D(map,vMapUv*vec2(9.,.65)).r;
      diffuseColor.rgb*=clamp(.66+2.1*grain,.64,1.32);
    `).replace('#include <normal_fragment_maps>',`
      // The cylindrical UV patch is much wider than tall. Correct the
      // derivative frame before evaluating the relief in metres.
      tbn[0]*=6.44;
      vec2 p=vNormalMapUv;
      vec2 pixel=vec2(1./3072.,1./480.);
      vec2 dx=dFdx(p),dy=dFdy(p);
      float spread=clamp(max(length(dx/pixel),length(dy/pixel)),1.62,11.);
      vec3 eye=normalize(vViewPosition)*tbn;
      // Trace from the outer ridge towards the stone. Interpolate the
      // crossing to keep a single line along the lip at grazing angles.
      vec2 parallax=eye.xy/max(.46,eye.z)*pixel*7.5*(1.-smoothstep(3.,6.,spread));
      vec2 q=p;
      if(spread<6.){
        float last=.95;
        float delta=1.;
        for(int i=1;i<=12;i++){
          float layer=.95-float(i)*.075;
          float before=delta;
          delta=layer-textureGrad(normalMap,p+parallax*(layer-.5),dx,dy).r;
          if(delta<=0.){
            q=p+parallax*(mix(last,layer,before/(before-delta))-.5);
            break;
          }
          last=layer;
        }
      }
      float h=textureGrad(normalMap,q,dx,dy).r;
      vec2 stepX=vec2(pixel.x*spread,0.),stepY=vec2(0.,pixel.y*spread);
      float l=textureGrad(normalMap,q-stepX,dx,dy).r;
      float r=textureGrad(normalMap,q+stepX,dx,dy).r;
      float b=textureGrad(normalMap,q-stepY,dx,dy).r;
      float u=textureGrad(normalMap,q+stepY,dx,dy).r;
      vec2 slope=vec2(l-r,b-u)*5.5/spread;
      float cavity=max(.0,(l+r+b+u)*.25-h);
      float recess=clamp(.738+.56*h-cavity*1.43,.36,1.13);
      diffuseColor.rgb*=recess;
      normal=normalize(tbn*vec3(slope,1.));
    `)
  }
  return mat
}
