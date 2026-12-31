import * as pdf from './lib/pdf.min.mjs'
import {cards} from './cards.js'
const url=f=>new URL('./lib/'+f,import.meta.url).href
pdf.GlobalWorkerOptions.workerSrc=url('pdf.worker.min.mjs')
let model,vocab,anchors,maps
async function encode(texts){
 const length=72, n=texts.length, ids=new BigInt64Array(n*length), mask=new BigInt64Array(n*length)
 texts.forEach((s,i)=>{
  const tokens=['[CLS]',...(s.normalize('NFKC').toLowerCase().match(/[\u3400-\u9fff]|[a-z0-9]+|\S/gu)||[]).slice(0,length-2),'[SEP]']
  tokens.forEach((t,j)=>{ids[i*length+j]=BigInt(vocab.get(t)??100);mask[i*length+j]=1n})
 })
 const out=await model.run(Object.fromEntries(model.inputNames.map(k=>[k,new ort.Tensor('int64',k==='input_ids'?ids:k==='attention_mask'?mask:new BigInt64Array(ids.length),[n,length])])))
 const tensor=out.last_hidden_state||Object.values(out)[0],width=tensor.dims.at(-1)
 return texts.map((_,i)=>{
  const start=i*tensor.data.length/n
  const vec=tensor.data.slice(start,start+width),len=Math.hypot(...vec)
  return vec.map(x=>x/len)
 })
}
export async function prepare(){
 ort.env.wasm.numThreads=1
 ort.env.wasm.wasmPaths=new URL('./runtime/',import.meta.url).href
 vocab=new Map((await (await fetch(url('bgevocab.txt'))).text()).split(/\r?\n/).map((s,i)=>[s,i]))
 model=await ort.InferenceSession.create(await loadParts(),{executionProviders:['wasm']})
 anchors=await encode(cards.map(r=>r[1]+' '+r[2]))
}
async function classify(pages){
 const list=pages.filter(p=>p.text.length>4)
 for(let i=0;i<list.length;i+=6){
  const group=list.slice(i,i+6)
  const vectors=await encode(group.map(p=>p.text.slice(0,200)))
  vectors.forEach((v,j)=>{
   const [score,k]=anchors.map((a,k)=>[v.reduce((sum,x,l)=>sum+x*a[l],0),k]).sort((x,y)=>y[0]-x[0])[0]
   if(score>=.62)group[j].tag=cards[k][0]
  })
 }
}
class MapReader{
 async fetch({name}){
  maps??=await JSZip.loadAsync(await (await fetch(url('cmaps.zip'))).arrayBuffer())
  if(!/^[\w.-]+$/.test(name))throw Error()
  return {cMapData:await maps.file(name+'.bcmap').async('uint8array'),isCompressed:true,compressionType:1}
 }
}
function decode(b){
 if(b[0]===255&&b[1]===254)return new TextDecoder('utf-16le').decode(b)
 try{return new TextDecoder('utf-8',{fatal:true}).decode(b)}catch{return new TextDecoder('big5').decode(b)}
}
function legacy(b){
 const compound=CFB.read(b,{type:'array'})
 function stream(name){
  const x=CFB.find(compound,name).content
  return new DataView(x.buffer,x.byteOffset,x.byteLength)
 }
 const d=stream('WordDocument'),t=stream(d.getUint16(10,true)&512?'1Table':'0Table')
 if(d.getUint16(10,true)&256)throw Error()
 let i=d.getUint32(418,true),text=''
 while(t.getUint8(i)===1)i+=3+t.getUint16(i+1,true)
 if(t.getUint8(i)!==2)throw Error()
 const n=(t.getUint32(i+1,true)-4)/12
 if(!Number.isInteger(n)||n>50000)throw Error()
 i+=5
 for(let j=0;j<n;j++){
  const cp=t.getUint32(i+4*j,true),count=Math.min(d.getUint32(76,true),t.getUint32(i+4*j+4,true))-cp
  if(count<=0)break
  const f=t.getUint32(i+4*(n+1)+8*j+2,true),compressed=f&0x40000000
  const offset=(f&0x3fffffff)/(compressed?2:1)
  text+=new TextDecoder(compressed?'big5':'utf-16le').decode(new Uint8Array(d.buffer,d.byteOffset+offset,count*(compressed?1:2)))
 }
 return text
}
function xml(s){
 if(/<!DOCTYPE/i.test(s))throw Error()
 const x=new DOMParser().parseFromString(s,'application/xml')
 if(x.querySelector('parsererror'))throw Error()
 return x
}
const tags=(x,k)=>Array.from(x.getElementsByTagNameNS('*',k))
const runs=x=>tags(x,'t').map(t=>t.textContent).join('')
async function office(bytes,ext,add){
 if(ext==='txt')return add(decode(bytes),'文字')
 if(ext==='doc'&&bytes[0]!==80){
  if(bytes[0]===208)return add(legacy(bytes),'主文')
  if(/<html\b/i.test(decode(bytes).slice(0,2000)))return add(decode(bytes).replace(/<!--[\s\S]*?-->|<head\b[\s\S]*?<\/head>|<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>/gi,'').replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&lt;/g,'<').replace(/&gt;/g,'>'),'表單主文')
  return add(tags(xml(decode(bytes)),'p').map(runs).join('\n'),'主文')
 }
 const z=await JSZip.loadAsync(bytes)
 if(Object.values(z.files).reduce((a,f)=>a+(f._data?.uncompressedSize||0),0)>100000000)throw Error()
 const part=async name=>xml(await z.file(name).async('string'))
 if(ext!=='xlsx')return add(tags(await part('word/document.xml'),'p').map(runs).join('\n'),'主文')
 const key='xl/sharedStrings.xml',shared=z.file(key)?tags(await part(key),'si').map(runs):[]
 for(const name of Object.keys(z.files).filter(x=>/^xl\/worksheets\/sheet\d+\.xml$/.test(x))){
  const rows=tags(await part(name),'row')
  add(rows.map(r=>tags(r,'c').map(c=>{
   const val=tags(c,'v')[0]?.textContent??runs(c)
   return c.getAttribute('t')==='s'?shared[+val]:val
  }).join(' ')).join('\n'),name.split('/').pop().slice(0,-4))
 }
}
const excluded=/審查意見|審查註記|退補通知|補正通知|補正回[覆復]|審查結果表|修正後版本|人工答案/
const simd85=WebAssembly.validate(Uint8Array.of(0,97,115,109,1,0,0,0,1,5,1,96,0,1,123,3,2,1,0,10,10,1,8,0,65,0,253,15,253,98,11))
export const lanes85=()=>Math.min((navigator.deviceMemory||4)<=2?1:(navigator.deviceMemory||4)<=4?2:4,Math.max(1,Math.floor((navigator.hardwareConcurrency||2)/2)))
async function worker85(langs=['chi_tra','eng']){
 const make=k=>Tesseract.createWorker(langs,1,{workerPath:url('worker.min.js'),corePath:url(k),langPath:url(''),workerBlobURL:false,cacheMethod:'none',gzip:true,errorHandler:()=>{}})
 if(simd85)try{return await make('../tesseract-core-simd-lstm.js')}catch{}
 return make('tesseract-core-lstm.js')
}
// Store only the last run, in this tab. Never persist applicant data.
let last85=new Map()
const reused85=new WeakSet()
const key85=(doc,index,mode)=>[doc.hash,doc.ext,index===0?'main':'attachment',mode,Boolean(model&&anchors)].join('/')
export async function read85(files,mode,status,reuse){
 if(!reuse)last85.clear()
 const docs=await extract(files,mode,status)
 await enrich(docs,files,status)
 await confirmDigits(docs,files,status)
 const next=new Map()
 let count=0
 for(const [i,d] of docs.entries()){
  if(reused85.has(d))count++
  if(!reuse||!d.hash||!d.pages.length||d.notes.some(s=>/隔離|失敗|無法|沒有可讀/.test(s))||d.pages.some(p=>p.visualError||p.numberFailed))continue
  next.set(key85(d,i,mode),structuredClone(d))
 }
 last85=next
 return {docs,count}
}

export async function extract(files,mode,status){
 const workers=[], count=lanes85()
 async function scan(canvas,lane=0){
  const worker=workers[lane]??=await worker85()
  return (await worker.recognize(canvas)).data
 }
 const docs=[]
 try{
 for(const [i,f] of files.entries()){
  const id='F'+String(i+1).padStart(2,'0'), ext=f.name.split('.').pop().toLowerCase()
  const doc={id,ext,pages:[],notes:[],hash:''};docs.push(doc)
  const note=s=>doc.notes.push(s)
  status(id+'　讀取 '+ext.toUpperCase())
  if(excluded.test(f.name)){note('疑含人工意見，已隔離，請另送原始附件');continue}
  const bytes=new Uint8Array(await f.arrayBuffer())
  doc.hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('')
  const prior=last85.get(key85(doc,i,mode))
  if(prior){
   Object.assign(doc,structuredClone(prior),{id})
   for(const page of doc.pages)page.ref=id+page.ref.slice(3)
   reused85.add(doc)
   status(id+'　內容未變更，沿用 '+doc.pages.length+' 頁辨識資料')
   continue
  }
  function add(raw,label,ocr){
   const text=raw.normalize('NFKC').replace(/[ \t\u3000]/g,'').trim()
   const weak=text.length<8||/�{2,}/.test(text)||ocr?.confidence<60
   if(weak)note(label+' 文字過少或難辨')
   doc.pages.push({ref:id+' '+label,text:text.slice(0,250000),weak,ocr:!!ocr})
   if(text.length>250000)note(label+' 過長，僅讀前 25 萬字')
  }
  try{
   if(ext==='pdf'){
    const task=pdf.getDocument({data:bytes,CMapReaderFactory:MapReader,isEvalSupported:false,useWorkerFetch:false,standardFontDataUrl:url('standard_fonts/'),wasmUrl:url('wasm/'),maxImageSize:40000000})
    try{
     const d=await task.promise
     if(d.numPages>150)note('僅讀取前 150 頁')
     const total=Math.min(150,d.numPages),start=performance.now()
     let next=1,done=0
     async function laneRun(lane){
     while(next<=total){
      const j=next++
      const label='第'+j+'頁'
      if(j===1)status(id+'　讀取 PDF 共 '+total+' 頁，最多 '+Math.min(count,total)+' 頁並行')
      try{
       const page=await d.getPage(j)
       const content=await page.getTextContent()
       const raw=content.items.map(a=>(a.str||'')+(a.hasEOL?'\n':' ')).join('')
       let ocr
       if(mode==='all'||raw.replace(/\s/g,'').length<55||raw.includes('�')){
        const canvas=document.createElement('canvas'),base=page.getViewport({scale:1})
        const viewport=page.getViewport({scale:2000/Math.max(base.width,base.height)})
        canvas.width=viewport.width;canvas.height=viewport.height
        try{await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;ocr=await scan(canvas,lane)}
        catch{note(label+' OCR 失敗')}
        canvas.width=0
       }
       add(raw+'\n'+(ocr?.text||''),label,ocr);page.cleanup()
      }catch{note(label+' 無法讀取')}
      done++
      const sec=(performance.now()-start)/1000
      status(id+'　已完成 '+done+' / '+total+' 頁（'+Math.floor(done*100/total)+'%）'+(done>=count&&done<total?'，本檔估計還需 '+Math.ceil(sec/done*(total-done))+' 秒':''))
     }}
     await Promise.all(Array.from({length:Math.min(total,count)},(_,lane)=>laneRun(lane)))
     const order=x=>Number(x.match(/第(\d+)頁/)?.[1]||0)
     doc.pages.sort((a,b)=>order(a.ref)-order(b.ref));doc.notes.sort((a,b)=>order(a)-order(b))
    }finally{await task.destroy()}
   }else if(/^(png|webp|jpe?g)$/.test(ext)){
    const img=await createImageBitmap(f),canvas=document.createElement('canvas'),scale=Math.min(2,2200/Math.max(img.width,img.height))
    canvas.width=img.width*scale;canvas.height=img.height*scale
    const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(img,0,0,canvas.width,canvas.height);img.close()
    const data=await scan(canvas);add(data.text,'圖片',data);canvas.width=0
   }else{
    if(ext!=='txt')note('僅取主文或儲存格快取值，未核內嵌圖、公式與版面')
    await office(bytes,ext,add)
   }
  }catch{note('格式不支援、加密或讀取失敗，請另存無密碼 PDF')}
  if(!doc.pages.length)note('沒有可讀內容')
  if(doc.pages.some(p=>excluded.test(p.text))){doc.pages=[];note('混有審查資料，整份隔離，請拆分原件')}
 }
 }finally{await Promise.allSettled(workers.map(w=>w.terminate()))}
 status('中文語意分類及附件交叉核對中…')
 if(model&&anchors)try{await classify(docs.filter(d=>!reused85.has(d)).flatMap(d=>d.pages))}catch{docs[0]?.notes.push('語意分類失敗，請按文字複核')}
 return docs
}

async function loadParts(){
 const parts=["./runtime/bge-0.bin", "./runtime/bge-1.bin", "./model/bge-2.bin", "./model/bge-3.bin", "./model/bge-4.bin", "./model/bge-5.bin"]
 const modelBytes=new Uint8Array(24010842)
 let pos=0
 for(const part of parts){
  const response=await fetch(new URL(part,import.meta.url))
  if(!response.ok)throw Error(part)
  const bytes=new Uint8Array(await response.arrayBuffer())
  modelBytes.set(bytes,pos)
  pos+=bytes.length
 }
 if(pos!==modelBytes.length)throw Error('模型分段不完整')
 return modelBytes
}


// Raster features are used to choose pages for inspection, never as proof of compliance.
function texture(canvas){
 const c=document.createElement('canvas');c.width=c.height=256
 const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,256,256);g.drawImage(canvas,0,0,256,256)
 const d=g.getImageData(0,0,256,256).data,grid=[]
 let count=0,color=0,green=0,blue=0,hot=0
 for(let y=0;y<16;y++){
  let row=''
  for(let x=0;x<16;x++){
   let chroma=0,detail=0,ink=0,grass=0,sea=0,red=0
   const palette=new Set()
   for(let j=0;j<16;j++)for(let i=0;i<16;i++){
    const k=((16*y+j)*256+(16*x+i))*4,r=d[k],a=d[k+1],b=d[k+2],delta=Math.max(r,a,b)-Math.min(r,a,b)
    if(Math.min(r,a,b)<202)ink++
    if(delta>21)chroma++
    if(r>a+60&&r>b+52)red++
    if(a>r+9&&a>b-8&&a<211)grass++
    if(b>r+12&&b>a&&b<230)sea++
    if(i&&Math.abs(a-d[k-3])>10)detail++
    palette.add(((r>>4)<<8)|((a>>4)<<4)|(b>>4))
   }
   const dense=ink>110&&palette.size>20&&detail>21
   if(dense)count++
   if(dense&&chroma>48)color++
   if(dense&&grass>25)green++
   if(dense&&sea>25)blue++
   if(red>22)hot++
   row+=dense?(chroma>48?'C':'G'):'.'
  }
  grid.push(row)
 }
 return {count,color,green,blue,hot}
}
export async function enrich(docs,files,status,skipNumber=false){
 let ocr2
 async function fetchNumber(canvas,page){
   const s=page.text.normalize('NFKC').replace(/\s/g,'')
   if(!/沼液|施灌|肥分|公噸經/.test(s)||!/核定|審查通過|施灌量|公噸經/.test(s)||/每年\d{1,4}(\.\d+)?公噸/.test(s))return
   try{
    ocr2??=await worker85()
    const crops=[[.08,.31,.88,.63],[.13,.51,.76,.30]]
    for(const [x,y,w,h] of crops){
     let c=document.createElement('canvas');c.width=Math.round(canvas.width*w);c.height=Math.round(canvas.height*h)
     const ctx=c.getContext('2d');ctx.filter='grayscale(1) contrast(160%)'
     ctx.drawImage(canvas,Math.round(x*canvas.width),Math.round(y*canvas.height),c.width,c.height,0,0,c.width,c.height)
     const r=await ocr2.recognize(c)
     const q=r.data.text.normalize('NFKC').replace(/\s/g,'')
     const candidates=Array.from(q.matchAll(/(?:每年|年施灌量|年使用量)[:約為]?(\d{1,4}(?:\.\d{1,4})?)公噸/g),m=>m[1])
     if(!page.checks)page.checks=[]
     page.checks.push({candidates,confidence:r.data.confidence})
     c.width=0
    }
   }catch{page.numberFailed=true}
 }
 try{
 for(let i=1;i<docs.length;i++){
  let doc=docs[i],file=files[i]
  if(reused85.has(doc)||!doc.pages.length||!file)continue
  let pdfdoc
  try{
   if(doc.ext==='pdf')pdfdoc=await pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),CMapReaderFactory:MapReader,isEvalSupported:false,useWorkerFetch:false,standardFontDataUrl:url('standard_fonts/'),wasmUrl:url('wasm/'),maxImageSize:40000000}).promise
   for(const page of doc.pages){
    const label=page.ref.match(/第(\d+)頁/)
    const c=document.createElement('canvas')
    try{
     status('圖證複核 '+page.ref)
     if(pdfdoc&&label){
      const pg=await pdfdoc.getPage(+label[1]),original=pg.getViewport({scale:1})
      const maxi=/施灌量|核定本|公噸經/.test(page.text.replace(/\s/g,''))?2750:600
      const v=pg.getViewport({scale:maxi/Math.max(original.width,original.height)})
      c.width=Math.ceil(v.width);c.height=Math.ceil(v.height)
      await pg.render({canvasContext:c.getContext('2d'),viewport:v}).promise;pg.cleanup()
     }else if(/^(jpe?g|png|webp)$/.test(doc.ext)){
      const im=await createImageBitmap(file),s=700/Math.max(im.width,im.height)
      c.width=s*im.width;c.height=s*im.height;c.getContext('2d').drawImage(im,0,0,c.width,c.height);im.close()
     }else continue
     page.visual=texture(c);page.pixel=pixels5(c);page.vec=feature6(c)
     if(!skipNumber)await fetchNumber(c,page)
    }catch{page.visualError=true}finally{c.width=0}
   }
  }catch{doc.notes.push('圖像特徵複核失敗，請查看原檔')}finally{if(pdfdoc)await pdfdoc.destroy()}
 }
 }finally{if(ocr2)await ocr2.terminate()}
 return docs
}

export async function preview(file,n,canvas){
 const ext=file.name.split('.').pop().toLowerCase()
 if(ext==='pdf'){
  const d=await pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),CMapReaderFactory:MapReader,isEvalSupported:false,useWorkerFetch:false,standardFontDataUrl:url('standard_fonts/'),wasmUrl:url('wasm/'),maxImageSize:40000000}).promise
  try{
   const page=await d.getPage(n),u=page.getViewport({scale:1}),v=page.getViewport({scale:1850/Math.max(u.width,u.height)})
   canvas.width=Math.ceil(v.width);canvas.height=Math.ceil(v.height)
   await page.render({canvasContext:canvas.getContext('2d'),viewport:v}).promise
  }finally{await d.destroy()}
 }else{
  const im=await createImageBitmap(file),s=Math.min(1,1900/Math.max(im.width,im.height))
  canvas.width=im.width*s;canvas.height=im.height*s;canvas.getContext('2d').drawImage(im,0,0,canvas.width,canvas.height);im.close()
 }
}


// Retry on a distinct crop when an annual approval quantity has not been resolved.
export async function confirmDigits(docs,files,status){
 let worker
 try{
 for(let i=1;i<docs.length;i++){
  const file=files[i],doc=docs[i]
  if(reused85.has(doc)||!file||doc.ext!=='pdf')continue
  for(const page of doc.pages){
   const text=page.text.normalize('NFKC').replace(/\s/g,'')
   const h=page.checks?.flatMap(x=>x.candidates)||[]
   if(h.length>=2||!(/施灌量|公噸經|沼液沼渣|沼液.{0,6}肥分/.test(text)&&/施灌量|公噸經|核定本|審查通過/.test(text))||/每年\d{1,4}(\.\d{1,4})?公噸/.test(text))continue
   if(!h.length&&!/施灌量|公噸經|施灌地號/.test(text))continue
   let d
   try{
    status('核定函數字複讀 '+page.ref)
    d=await pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),CMapReaderFactory:MapReader,isEvalSupported:false,useWorkerFetch:false,standardFontDataUrl:url('standard_fonts/'),wasmUrl:url('wasm/'),maxImageSize:40000000}).promise
    const pg=await d.getPage(+page.ref.match(/第(\d+)頁/)[1])
    worker??=await worker85()
    page.checks??=[]
    for(const [left,top,width,height,max] of [[.13,.51,.77,.32,2800],[.06,.58,.87,.24,2400],[.12,.53,.8,.28,2750]]){
     const u=pg.getViewport({scale:1}),v=pg.getViewport({scale:max/Math.max(u.width,u.height)})
     const c=document.createElement('canvas');c.width=Math.ceil(width*v.width);c.height=Math.ceil(height*v.height)
     const g=c.getContext('2d')
     await pg.render({canvasContext:g,viewport:v,transform:[1,0,0,1,-left*v.width,-top*v.height]}).promise
     let z=document.createElement('canvas');z.width=c.width;z.height=c.height
     let ctx=z.getContext('2d');ctx.filter='grayscale(1) contrast(160%)';ctx.drawImage(c,0,0)
     const {data}=await worker.recognize(z)
     let clean=data.text.normalize('NFKC').replace(/\s/g,'')
     const candidates=Array.from(clean.matchAll(/(?:每年|年施灌量|年使用量)[:約為]?(\d{1,4}(?:\.\d{1,4})?)公噸/g),m=>m[1])
     page.checks.push({candidates,confidence:data.confidence})
     c.width=z.width=0
     if(page.checks.filter(x=>x.candidates.length).length>=2)break
    }
   }catch{page.numberFailed=true}finally{if(d)await d.destroy()}
  }
 }
 }finally{if(worker)await worker.terminate()}
}

function pixels5(c){
 const w=c.width,h=c.height,px=c.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data
 const mask=new Uint8Array(w*h),tiles=new Uint16Array(24*32),blocks=new Uint16Array(24*32),dark=new Uint16Array(24*32)
 let colored=0,red=0
 for(let y=0,k=0;y<h;y++)for(let x=0;x<w;x++,k++){
 const i=k*4,r=px[i],g=px[i+1],b=px[i+2],idx=Math.floor(y*32/h)*24+Math.floor(x*24/w)
 if(px[i+3]<120)continue
 if(r>148&&r-g>64&&r-b>44){mask[k]=1;red++}
 if(Math.max(r,g,b)-Math.min(r,g,b)>23&&Math.min(r,g,b)<207){tiles[idx]++;colored++}
 if(r+g+b<560)dark[idx]++
 if(x>0&&Math.abs(g-px[i-3])>26)blocks[idx]++
 }
 const area=w*h/768
 const photo=Array.from(tiles,(n,i)=>+(n>area*.27&&blocks[i]>area*.049&&dark[i]>area*.18))
 function groups(a,W,H,minimum){
 let result=[]
 for(let i=0;i<a.length;i++){
 if(!a[i])continue
 let s=[i],n=0,l=W,r=0,t=H,b=0;a[i]=0
 while(s.length){
 let k=s.pop(),x=k%W,y=Math.floor(k/W)
 n++;l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(y,b)
 for(let u=Math.max(0,x-1);u<=Math.min(W-1,x+1);u++)for(let v=Math.max(0,y-1);v<=Math.min(H-1,y+1);v++){let j=v*W+u;if(a[j]){a[j]=0;s.push(j)}}
 }
 if(n>=minimum)result.push({box:[l/W,t/H,(r-l+1)/W,(b-t+1)/H].map(v=>Math.round(v*1000)/10),n})
 }
 return result.sort((a,b)=>b.n-a.n).slice(0,25)
 }
 return {ink:Math.round(10000*colored/(w*h))/100,red,marks:groups(mask,w,h,Math.max(5,w*h*.000025)),panels:groups(photo,24,32,7)}
}
function feature6(source){
 const c=document.createElement('canvas'),w=288,h=360;c.width=w;c.height=h
 const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,w,h);g.drawImage(source,0,0,w,h)
 const z=g.getImageData(0,0,w,h).data, A=Array.from({length:120},()=>new Float32Array(12))
 for(let k=0;k<w*h;k++){
 const x=k%w,y=Math.floor(k/w),i=k*4,r=z[i],v=z[i+1],b=z[i+2],l=(r+v+b)/3,s=Math.max(r,v,b)-Math.min(r,v,b)
 let a=A[Math.floor(y/30)*10+Math.floor(x*10/w)]
 a[0]+=l<232;a[1]+=l<120;a[2]+=s>22;a[3]+=v>r+8&&v>b+5;a[4]+=b>r+14&&b>v+3
 a[5]+=r>145&&r-v>53&&r-b>40;a[6]+=r>v+5&&v>b+10&&l<154
 const dx=x?Math.abs(v-z[i-3]):0,dy=y?Math.abs(v-z[i-w*4+1]):0
 a[7]+=dx>28;a[8]+=dy>28;a[9]+=dx>58&&dy<15;a[10]+=dy>58&&dx<15;a[11]+=s>30&&l<135&&dx<9&&dy<9
 }
 const f=[]
 for(let j=0;j<12;j++){
 const q=A.map(a=>a[j]/864).sort((a,b)=>b-a)
 f.push(...[q.reduce((a,b)=>a+b)/120,q[0],q[5],q[24],q[59],q.filter(x=>x>.028).length/120].map(x=>Math.round(x*1000)))
 }
 for(let y=0;y<3;y++)for(let x=0;x<2;x++){
 let vals=A.filter((a,i)=>Math.floor(i/40)===y&&Math.floor(i%10/5)===x)
 for(let j of [0,1,2,3,4,5,6,7,8,11])f.push(Math.round(vals.reduce((n,a)=>n+a[j],0)/17.28))
 }
 return f
}


export async function detail7(file,t){
 const c=document.createElement('canvas')
 await preview(file,t.no,c)
 const W=c.width,H=c.height
 if(t.type==='plan'){
  const worker=await worker85(['chi_tra'])
  try{
   await worker.setParameters({tessedit_pageseg_mode:'11'})
   const {data}=await worker.recognize(c,{}, {text:true,blocks:true})
   const labels=[]
   for(const b of data.blocks||[])for(const p of b.paragraphs)for(const l of p.lines){
    const hits=l.text.replace(/\s/g,'').match(/大門|出入口|道路|放流口|放流池|雨水|雨排|採樣|取樣|豬舍|厭氣|平台|曝氣|沉澱|堆肥/g)||[]
    for(const term of hits)labels.push({term,y:Math.round(50*(l.bbox.y0+l.bbox.y1)/H)})
   }
   if(!labels.some(x=>x.term==='大門')){
    const strip=document.createElement('canvas');strip.width=W*2;strip.height=Math.floor(.45*H)
    strip.getContext('2d').drawImage(c,0,H-strip.height/2,W,strip.height/2,0,0,strip.width,strip.height)
    const low=(await worker.recognize(strip)).data.text.replace(/\s/g,'')
    if(low.includes('大門'))labels.push({term:'大門',y:89,region:true})
   }
   if(!labels.some(x=>/沉澱|曝氣|放流|厭氣/.test(x.term))){
    for(const turn of [1,-1]){
     const rot=document.createElement('canvas');rot.width=H;rot.height=W
     const g=rot.getContext('2d');g.translate(H/2,W/2);g.rotate(turn*Math.PI/2);g.drawImage(c,-W/2,-H/2)
     const txt=(await worker.recognize(rot)).data.text.replace(/\s/g,'')
     const hits=txt.match(/大門|道路|放流口|放流池|雨水|採樣|豬舍|厭氣|平台|曝氣|沉澱|堆肥/g)||[]
     if(hits.length>1){labels.push(...hits.map(term=>({term,turn})));break}
    }
   }
   return {labels}
  }finally{await worker.terminate();c.width=0}
 }
 if(t.type!=='sign'&&t.type!=='meter')return {}
 // Segment photo panels using occupied rows and columns. Compare near-duplicate views by coarse brightness pattern.
 const ctx=c.getContext('2d'),z=ctx.getImageData(0,0,W,H).data
 const active=(x,y)=>{const i=(y*W+x)*4;return z[i]+z[i+1]+z[i+2]<658}
 function spans(a,min){
 const out=[];let last=-100
 a.forEach((v,i)=>{if(v){if(i-last>3)out.push([i,i]);last=i;out.at(-1)[1]=i}})
 return out.filter(([a,b])=>b-a>min)
 }
 const step=4,cols=Math.floor(W/step),rows=Math.floor(H/step),xs=Array.from({length:cols},(_,i)=>i*step)
 const lines=Array.from({length:rows},(_,y)=>xs.map(x=>+active(x,y*step)))
 const panels=[]
 for(const [top,end] of spans(lines.map(r=>r.reduce((a,b)=>a+b,0)>cols*.14),rows*.06)){
  for(const [l,r] of spans(xs.map((_,x)=>lines.slice(top,end+1).reduce((n,a)=>n+a[x],0)>(end-top)*.36),cols*.10)){
   const a=document.createElement('canvas');a.width=a.height=24
   const g=a.getContext('2d');g.drawImage(c,l*step,top*step,(r-l)*step,(end-top)*step,0,0,24,24)
   const d=g.getImageData(0,0,24,24).data,vec=[]
   let green=0,brown=0
   for(let i=0;i<d.length;i+=4){
    const R=d[i],G=d[i+1],B=d[i+2]
    vec.push((R+G+B)/3)
    green+=G>R+8&&G>B+8;brown+=R>G+5&&G>B+9&&G<154
   }
   const mean=vec.reduce((a,b)=>a+b)/vec.length
   const sd=Math.sqrt(vec.reduce((a,b)=>a+(b-mean)**2,0)/vec.length)
   if(sd<12)continue
   panels.push({box:[l/cols,top/rows,r/cols,end/rows].map(n=>Math.round(n*100)),green:Math.round(green/5.76),brown:Math.round(brown/5.76),v:vec.map(n=>(n-mean)/sd)})
  }
 }
 const pairs=[]
 panels.forEach((a,i)=>panels.slice(i+1).forEach((b,j)=>{
  if(Math.abs(a.box[1]-b.box[1])>4)return
  pairs.push([i+1,i+j+2,Math.round(a.v.reduce((s,n,k)=>s+n*b.v[k],0)/5.76)])
 }))
 c.width=0
 return {panels:panels.map(({v,...d})=>d),pairs}
}


