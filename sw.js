const root=self.registration.scope, family='hsinchu-permit-'+root+'|',version=family+'083-8cd449cf9de2'
const resources=new Set(["app.js", "cards.js", "clip.js", "index.html", "lib/bge-license.txt", "lib/bgevocab.txt", "lib/cfb-license.txt", "lib/cfb.min.js", "lib/chi_tra.traineddata.gz", "lib/cmaps.zip", "lib/eng.traineddata.gz", "lib/jszip-LICENSE.markdown.txt", "lib/jszip.min.js", "lib/ort-license.txt", "lib/ort-notices.txt", "lib/ort.wasm.min.js", "lib/pdf.min.mjs", "lib/pdf.worker.min.mjs", "lib/pdfjs-dist-LICENSE.txt", "lib/pdfjs-dist-cmaps-LICENSE.txt", "lib/standard_fonts/FoxitDingbats.pfb", "lib/standard_fonts/FoxitFixed.pfb", "lib/standard_fonts/FoxitFixedBold.pfb", "lib/standard_fonts/FoxitFixedBoldItalic.pfb", "lib/standard_fonts/FoxitFixedItalic.pfb", "lib/standard_fonts/FoxitSerif.pfb", "lib/standard_fonts/FoxitSerifBold.pfb", "lib/standard_fonts/FoxitSerifBoldItalic.pfb", "lib/standard_fonts/FoxitSerifItalic.pfb", "lib/standard_fonts/FoxitSymbol.pfb", "lib/standard_fonts/LICENSE_FOXIT", "lib/standard_fonts/LICENSE_LIBERATION", "lib/standard_fonts/LiberationSans-Bold.ttf", "lib/standard_fonts/LiberationSans-BoldItalic.ttf", "lib/standard_fonts/LiberationSans-Italic.ttf", "lib/standard_fonts/LiberationSans-Regular.ttf", "lib/tesseract-core-lstm.js", "lib/tesseract-core-lstm.wasm", "lib/tesseract.js-LICENSE.md.txt", "lib/tesseract.js-core-LICENSE.txt", "lib/tesseract.min.js", "lib/tesseract.min.js.LICENSE.txt", "lib/wasm/LICENSE_JBIG2", "lib/wasm/LICENSE_OPENJPEG", "lib/wasm/LICENSE_PDFJS_JBIG2", "lib/wasm/LICENSE_PDFJS_OPENJPEG", "lib/wasm/LICENSE_PDFJS_QCMS", "lib/wasm/LICENSE_QCMS", "lib/wasm/jbig2.wasm", "lib/wasm/openjpeg.wasm", "lib/wasm/openjpeg_nowasm_fallback.js", "lib/wasm/qcms_bg.wasm", "lib/worker.min.js", "lib/worker.min.js.LICENSE.txt", "model/bge-2.bin", "model/bge-3.bin", "model/bge-4.bin", "model/bge-5.bin", "permit.css", "reader.js", "runtime/bge-0.bin", "runtime/bge-1.bin", "runtime/ort-wasm-simd-threaded.mjs", "runtime/ort-wasm-simd-threaded.wasm", "vision/LICENSE.txt", "vision/labels.json", "vision/vision-0.bin", "vision/vision-1.bin", "vision/vision-2.bin", "vision/vision-3.bin", "vision/vision-4.bin", "vision/vision-5.bin", "vision/vision-6.bin", "vision/vision-7.bin", "vision/vision-8.bin"].map(x=>new URL(x,root).href))
self.addEventListener('install',e=>e.waitUntil((async()=>{
 const c=await caches.open(version)
 let count=0;for(const u of resources){
 const r=await fetch(u,{cache:'reload',redirect:'error'})
 if(!r.ok)throw Error('offline asset '+u)
 await c.put(u,r)
 count++
 const pct=Math.round(count*100/resources.size)
 for(const p of await self.clients.matchAll({includeUncontrolled:true,type:'window'}))if(p.url.startsWith(root))p.postMessage({kind:'p82',percent:pct})
 }
 await self.skipWaiting()
})()))
self.addEventListener('activate',e=>e.waitUntil((async()=>{
 for(const n of await caches.keys())if(n.startsWith(family)&&n!==version)await caches.delete(n)
 await self.clients.claim()
})()))
self.addEventListener('fetch',e=>{
 if(e.request.method!=='GET')return
 const url=new URL(e.request.url);url.search='';url.hash=''
 const key=url.href===root?root+'index.html':url.href
 if(resources.has(key))e.respondWith(caches.open(version).then(async c=>(await c.match(key))||fetch(e.request)))
})
