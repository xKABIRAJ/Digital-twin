// Bake scripts must not overwrite good textures if WebGL failed to compile a
// shader or the page raised an exception during the off-screen capture.
export function diagnostics(page){
  const errors=[]
  page.on('pageerror',error=>errors.push(error.stack||error.message))
  page.on('console',message=>{
    const text=message.text()
    if(message.type()==='error'||/INVALID_|incomplete framebuffer|framebuffer is incomplete|shader error|context lost/i.test(text)){
      errors.push(text.slice(0,2400))
    }else if(message.type()!=='debug')console.log(text.slice(-1300))
  })
  return ()=>{
    if(errors.length)throw Error(errors.slice(0,3).join('\n'))
  }
}
