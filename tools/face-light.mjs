// Offline cosine-weighted visibility on the head. Projecting both sides of
// each triangle also captures light blocked by the folds of the outer ear.
// Coordinates here are quantized in hundredths of a millimetre.
export function faceLight(vertices,normals,indices){
  const size=512,rays=192,n=vertices.length/3
  const depth=new Float32Array(size*size)
  const total=new Float32Array(n),open=new Float32Array(n)
  const u=new Float32Array(n),v=new Float32Array(n),w=new Float32Array(n)
  for(let j=0;j<rays;j++){
    const phi=j*2.39996323,dy=(j+.5)*2/rays-1,scale=Math.sqrt(1-dy*dy)
    const c=Math.cos(phi),s=Math.sin(phi),dx=c*scale,dz=s*scale
    depth.fill(-Infinity)
    for(let i=0;i<n;i++){
      const x=vertices[3*i],y=vertices[3*i+1],z=vertices[3*i+2]
      u[i]=size/2+(-s*x+c*z)*.014
      v[i]=size/2+(-dy*(c*x+s*z)+scale*y)*.014
      w[i]=dx*x+dy*y+dz*z
    }
    for(let k=0;k<indices.length;k+=3){
      const a=indices[k],b=indices[k+1],d=indices[k+2]
      const x=u[a],y=v[a],z=w[a]
      const ux=u[b]-x,uy=v[b]-y,vx=u[d]-x,vy=v[d]-y
      const det=ux*vy-uy*vx
      if(Math.abs(det)<1.e-6)continue
      const left=Math.max(0,Math.ceil(Math.min(x,u[b],u[d])))
      const right=Math.min(size-1,Math.floor(Math.max(x,u[b],u[d])))
      const top=Math.max(0,Math.ceil(Math.min(y,v[b],v[d])))
      const bottom=Math.min(size-1,Math.floor(Math.max(y,v[b],v[d])))
      for(let r=top;r<=bottom;r++)for(let t=left;t<=right;t++){
        const p=((t-x)*vy-(r-y)*vx)/det
        if(p<0||p>1)continue
        const q=(ux*(r-y)-uy*(t-x))/det
        if(q<0||p+q>1)continue
        const h=z+(w[b]-z)*p+(w[d]-z)*q
        const m=t+r*size
        if(h>depth[m])depth[m]=h
      }
    }
    for(let i=0;i<n;i++){
      const cos=(normals[3*i]*dx+normals[3*i+1]*dy+normals[3*i+2]*dz)/32767
      if(cos<=0)continue
      total[i]+=cos
      const pos=Math.round(u[i])+Math.round(v[i])*size
      const delta=depth[pos]-w[i]-63-34/cos
      if(delta<=0)open[i]+=cos
      else open[i]+=cos*.23*Math.exp(-delta/173)
    }
  }
  return open.map((value,i)=>Math.round(Math.min(1,value/(total[i]||1))*65535))
}
