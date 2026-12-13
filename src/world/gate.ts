import * as T from 'three'
import { Faces, type Site } from './geometry.ts'
import { painted } from './materials.ts'
import { TAU } from './plan.ts'

// Trace each outline once, including the counters inside the characters.
// The cap retains the antialiasing of the local font. Only the folded metal
// returns need geometry, so curved characters work without a bundled font.
export function returns(canvas:HTMLCanvasElement,width:number,height:number,depth:number,plain=false){
  const {width:w,height:h}=canvas
  const pixels=canvas.getContext('2d')!.getImageData(0,0,w,h).data
  const opaque=(i:number)=>pixels[4*i+3]>127
  const edges=new Map<number,number[]>()
  const link=(a:number,b:number)=>{
    const next=edges.get(a)
    if(next)next.push(b)
    else edges.set(a,[b])
  }
  for(let j=1;j<h-1;j++)for(let i=j*w+1;i<(j+1)*w-1;i++){
    if(!opaque(i))continue
    if(!opaque(i-w))link(i,i+1)
    if(!opaque(i+1))link(i+1,i+1+w)
    if(!opaque(i+w))link(i+w+1,i+w)
    if(!opaque(i-1))link(i+w,i)
  }
  const g=new Faces()
  const x=(k:number)=>k%w,y=(k:number)=>Math.floor(k/w)
  const emit=(k:number,z:number,colour:number)=>g.vertex((x(k)/w-.5)*width,(.5-y(k)/h)*height,z,colour)
  // Simplify the pixel staircase to subpixel accuracy in the final view.
  function facet(path:number[],first:number,last:number){
    const a=path[first],b=path[last],dx=x(b)-x(a),dy=y(b)-y(a)
    let limit=.78*Math.hypot(dx,dy),middle=-1
    for(let i=first+1;i<last;i++){
      const err=Math.abs((x(path[i])-x(a))*dy-(y(path[i])-y(a))*dx)
      if(err>limit){limit=err;middle=i}
    }
    if(middle!==-1){
      facet(path,first,middle)
      facet(path,middle,last)
      return
    }
    const gold=x(a)<211&&(y(a)<114||y(a)>139&&Math.abs(x(a)-129)<24)
    const front=plain?0x2f4147:gold?0xc28d43:0x124680,base=plain?0x120e0b:gold?0x4e3013:0x041e37
    const i=emit(a,0,base)
    emit(a,depth,front);emit(b,depth,front);emit(b,0,base)
    g.indices.push(i,i+1,i+2,i,i+2,i+3)
  }
  for(const start of edges.keys()){
    while(edges.has(start)){
      let k=start
      const path=[start]
      do{
        const out=edges.get(k)!
        const next=out.pop()!
        if(!out.length)edges.delete(k)
        path.push(next)
        k=next
      }while(start!==k)
      if(path.length>5){
        const split=path.length>>1
        facet(path,0,split)
        facet(path,split,path.length-1)
      }
    }
  }
  return g.geometry()
}

// Five recessed luminaires per face. Integrate their overlapping beams on
// the stone, keeping the letters and their contact shadows in front. No
// per-pixel point lights are needed on the rest of the campus.
function wallWash({night,dusk}:Site['m']['uniforms']){
  const light=new T.Mesh(new T.PlaneGeometry(9.82,1.881),new T.ShaderMaterial({
    name:'Gate wall washers',uniforms:{night,dusk},
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    vertexShader:`
      varying vec2 panel;
      void main(){
        panel=vec2(position.x,.94-position.y);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec2 panel;
      uniform float night,dusk;
      void main(){
        float drop=panel.y;
        float spread=.44+drop*.68;
        float light=0.;
        for(int i=-2;i<=2;i++){
          float x=max(0.,abs(panel.x-float(i)*1.936)-.414);
          light+=exp(-x*x/(spread*spread));
        }
        light=(light+.12)*(.36+smoothstep(0.,.24,drop)*.64)/(1.+1.24*drop*drop);
        gl_FragColor=vec4(vec3(.69,.50,.303)*light*(night+.48*dusk),1.);
      }
    `,
  }))
  light.position.set(0,0,.0005)
  light.renderOrder=-1
  return light
}

export function gateSign(s:Site){
  const sign=painted(1536,310,c=>{
    c.fillStyle='#0b4277'
    c.textAlign='left'
    c.font='bold 106px "PingFang SC","Microsoft YaHei",sans-serif'
    c.letterSpacing='4px'
    c.fillText('香港科技大学(广州)',242,113,753)
    c.letterSpacing='0px'
    c.font='bold 73px Arial,sans-serif'
    c.fillText('THE HONG KONG UNIVERSITY OF SCIENCE',242,201,1261)
    c.fillText('AND TECHNOLOGY (GUANGZHOU)',242,287,1081)
    c.fillStyle='#c2904e'
    c.beginPath();c.arc(129,62,49,0,TAU);c.fill()
    c.fillStyle='#805426'
    for(let j=0;j<5;j++)c.fillRect(90-j*2,84+j*5,78+j*4,2)
    c.fillStyle='#0b4277'
    c.fillRect(36,117,188,14)
    for(const sign of [-1,1])for(let i=0;i<2;i++){
      c.strokeStyle='#0b4277'
      c.lineWidth=15;c.beginPath()
      c.moveTo(129+sign*(65-22*i),128)
      c.lineTo(129+sign*(65-22*i),212)
      c.quadraticCurveTo(129+sign*(55-24*i),259,129,266-i*22)
      c.stroke()
    }
    c.strokeStyle='#c2904e'
    c.beginPath();c.moveTo(114,131);c.lineTo(114,217)
    c.lineTo(71,284);c.lineTo(185,284);c.lineTo(144,217);c.lineTo(144,131);c.stroke()
  })
  const width=8.52,height=1.513,depth=.092
  const panel=new T.Group()
  const sides=new T.Mesh(returns(sign.image,width,height,depth),
    new T.MeshPhongMaterial({vertexColors:true,side:T.DoubleSide,specular:0x4d5064,shininess:49}))
  const face=new T.Mesh(new T.PlaneGeometry(width,height),
    new T.MeshPhongMaterial({map:sign,alphaTest:.49,alphaToCoverage:true,specular:0x6f7781,
      emissiveMap:sign,emissive:0x646974,shininess:52}))
  face.material.onBeforeCompile=shader=>{
    shader.uniforms.night=s.m.uniforms.night
    shader.uniforms.dusk=s.m.uniforms.dusk
    shader.fragmentShader='uniform float night,dusk;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight+=diffuseColor.rgb*vec3(.84,.72,.59)*(.53+.53*vMapUv.y)*(night+.48*dusk);
      #include <opaque_fragment>
    `)
  }
  face.position.z=depth+.0005
  face.castShadow=sides.castShadow=face.receiveShadow=sides.receiveShadow=true
  const shadow=painted(768,155,c=>{
    c.shadowBlur=3.5
    c.shadowColor='#0a0b18'
    c.shadowOffsetY=3.2
    c.shadowOffsetX=-1.3
    c.drawImage(sign.image,0,0,768,155)
  })
  const occlusion=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({
    map:shadow,color:0x191628,transparent:true,opacity:.44,depthWrite:false
  }))
  occlusion.position.z=.003
  // Light leaking around the blue metal returns is visible after dark.
  const halo=painted(1536,310,c=>{
    c.shadowColor='#d6edff';c.shadowBlur=12
    for(let i=0;i<3;i++)c.drawImage(sign.image,0,0)
    c.globalCompositeOperation='destination-out'
    c.drawImage(sign.image,0,0)
  })
  const backlight=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({
    map:halo,transparent:true,blending:T.AdditiveBlending,depthWrite:false
  }))
  backlight.position.z=.004
  backlight.material.onBeforeCompile=shader=>{
    shader.uniforms.switchOn=s.m.uniforms.night
    shader.uniforms.sunset=s.m.uniforms.dusk
    shader.fragmentShader='uniform float switchOn,sunset;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      outgoingLight*=1.19*(switchOn+.37*sunset);
      #include <opaque_fragment>
    `)
  }
  panel.add(sides,face,occlusion,wallWash(s.m.uniforms),backlight)
  return panel
}
