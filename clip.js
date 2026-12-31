import {preview} from './reader.js'
let pending
const url=n=>new URL('./vision/'+n,import.meta.url)
async function bytes(name){
 const r=await fetch(url(name))
 if(!r.ok)throw Error('模型檔讀取失敗')
 return new Uint8Array(await r.arrayBuffer())
}
async function load(){
 ort.env.wasm.numThreads=1;ort.env.wasm.wasmPaths=new URL('./runtime/',import.meta.url).href
 const labels=JSON.parse(new TextDecoder().decode(await bytes('labels.json')))
 const buf=new Uint8Array(89117001)
 let pos=0
 for(let k=0;k<9;k++){
 const part=await bytes('vision-'+k+'.bin')
 buf.set(part,pos);pos+=part.length
 }
 if(pos!==buf.length)throw Error('模型尺寸錯誤')
 const digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buf)),n=>n.toString(16).padStart(2,'0')).join('')
 if(digest!=='583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299')throw Error('模型校驗失敗')
 const net=await ort.InferenceSession.create(buf,{executionProviders:['wasm'],graphOptimizationLevel:'all'})
 return {net,labels}
}
export function init82(){return pending??=load().catch(e=>{pending=null;throw e})}
const mean=[.48145466,.4578275,.40821073],sd=[.26862954,.26130258,.27577711]
async function classify(src,box){
 const {net,labels}=await init82()
 const [x,y,r,b]=box,w=src.width/100,h=src.height/100
 const tmp=document.createElement('canvas');tmp.width=tmp.height=224
 const g=tmp.getContext('2d');g.imageSmoothingQuality='high'
 g.fillStyle='white';g.fillRect(0,0,224,224)
 g.drawImage(src,w*x,h*y,w*(r-x),h*(b-y),0,0,224,224)
 const a=g.getImageData(0,0,224,224).data,n=224*224,z=new Float32Array(n*3)
 let mono=0,green=0
 for(let i=0;i<n;i++){
 for(let j=0;j<3;j++)z[j*n+i]=(a[4*i+j]/255-mean[j])/sd[j]
 const R=a[i*4],G=a[i*4+1],B=a[i*4+2]
 mono+=Math.max(R,G,B)-Math.min(R,G,B)<18;green+=G>R+8&&G>B+6
 }
 const res=await net.run({[net.inputNames[0]]:new ort.Tensor('float32',z,[1,3,224,224])})
 const v=res[net.outputNames[0]].data,l=Math.hypot(...v)
 if(!l||v.length!==512)throw Error('向量格式不符')
 const rank=Object.entries(labels).map(([name,a])=>[name,Math.round(a.reduce((s,x,i)=>s+x*v[i],0)*1000/l)]).sort((a,b)=>b[1]-a[1])
 return {box,mono:Math.round(mono*100/n),green:Math.round(green*100/n),top:rank.slice(0,4)}
}
function signs(src,p){
 const W=src.width,H=src.height,g=src.getContext('2d'),a=g.getImageData(0,0,W,H).data
 const marks=[]
 for(const {box:[x,y,w,h]}of p.pixel?.marks||[]){
 if(w<1||w>7||h<1||h>7||w*W/(h*H)<.68||w*W/(h*H)>1.4)continue
 let l=W,r=0,u=H,b=0,n=0
 for(let j=Math.floor(H*(y-.4)/100);j<H*(y+h+.4)/100;j++)for(let i=Math.floor(W*(x-.4)/100);i<W*(x+w+.4)/100;i++){
 const k=4*(j*W+i)
 if(a[k]>145&&a[k]>a[k+1]+60&&a[k]>a[k+2]+55){l=Math.min(l,i);r=Math.max(r,i);u=Math.min(u,j);b=Math.max(b,j);n++}
 }
 if(n<20)continue
 const fill=n/((r-l+1)*(b-u+1))
 let line=0
 for(let j=Math.max(0,u);j<=Math.min(H-1,b+4);j++){
 let span=0
 for(let i=l-1;i>=Math.max(0,l-.16*W);i--){
 const k=4*(j*W+i);if(a[k]<190&&a[k+1]<190&&a[k+2]<190)span++
 }
 line=Math.max(line,span/W)
 }
 marks.push({x:+(x+w/2).toFixed(1),y:+(y+h/2).toFixed(1),fill:+fill.toFixed(2),line:+line.toFixed(3)})
 }
 return marks
}
export async function inspect82(file,t,p,detail,signal){
 const src=document.createElement('canvas')
 await preview(file,t.no,src)
 try{
 const boxes=['sign','meter'].includes(t.type)&&detail?.panels?.length?detail.panels.slice(0,12).map(z=>z.box):[[0,0,100,100]]
 const regions=[]
 for(const b of boxes){if(signal?.aborted)throw Error('已停止');regions.push(await classify(src,b))}
 return {regions,marks:t.type==='star'?signs(src,p):[]}
 }finally{src.width=0}
}
