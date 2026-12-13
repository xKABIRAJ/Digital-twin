import { build } from 'vite'
import { readFile,writeFile } from 'node:fs/promises'

// A second, in-memory build allows all the artwork and the runtime to live in
// one standalone HTML file. No service worker, server or network permission.
const result=await build({
  configFile:false,logLevel:'error',base:'./',publicDir:false,
  build:{
    assetsInlineLimit:()=>true,cssCodeSplit:false,write:false,modulePreload:false,
    rolldownOptions:{output:{codeSplitting:false}},
  }
})
const files=(Array.isArray(result)?result[0]:result).output
const js=files.filter(f=>f.type==='chunk')
const css=files.find(f=>f.fileName.endsWith('.css'))
if(js.length!==1||js[0].imports.length||!css||js[0].code.includes('import.meta.url')){
  throw Error('Expected a single standalone module and stylesheet, with all module assets inlined')
}
const [license,credits]=await Promise.all(['THREE-LICENSE.txt','CREDITS.txt'].map(f=>readFile('public/'+f,'utf8')))
let html=files.find(f=>f.fileName==='index.html').source
  .replace(/<link [^>]*rel="stylesheet"[^>]*>/g,()=>'<style>'+css.source+'</style>')
  .replace(/<script [^>]*src="[^"]+"[^>]*><\/script>/g,()=>'<script type="module">'+js[0].code.replace(/<\/script/gi,'<\\/script')+'</script>')
  .replace('</head>',()=>'<!--\n'+license+'\n'+credits+'\n-->\n</head>')
for(const file of files.filter(f=>f.fileName.endsWith('.svg'))){
  html=html.replaceAll('./'+file.fileName,'data:image/svg+xml;base64,'+Buffer.from(file.source).toString('base64'))
}
const markup=html.replace(/<script type="module">[\s\S]*?<\/script>/g,'')
const unresolved=markup.match(/<(?:script|img) [^>]*src="(?!data:)[^"]+|<link [^>]*href="(?!data:)[^"]+/)
if(unresolved)throw Error('Unresolved offline resource '+unresolved[0])
await writeFile('dist/campus.html',html)
console.log('dist/campus.html   '+(Buffer.byteLength(html)/1e6).toFixed(2)+' MB, standalone')
