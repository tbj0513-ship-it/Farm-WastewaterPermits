import {init82,inspect82} from './clip.js'
import {cards} from './cards.js'
import {prepare,read85,preview,detail7} from './reader.js'
const el=id=>document.getElementById(id)
let ready,report=''
const norm=t=>t.normalize('NFKC').replace(/\s/g,'').replace(/[✓✔☑■]/g,'ˇ')
// P0.8.5: only issue prompts when there is a specific field or a documented search gap.
function diagnose({t,att,docs,flags,kind,q,out,back,tank,whole,annual,days}){
 const issues=[],gaps=[],proposals=[]
 const norm=s=>s.normalize('NFKC').replace(/\s/g,'').replace(/[臺]/g,'台')
 const pages=att.map(x=>({...x,s:norm(x.text)}))
 const find=r=>pages.filter(x=>r.test(x.s))
 const refs=l=>[...new Set(l.map(x=>x.ref+(x.weak?'※':'')))].slice(0,4).join('、')
 const show=(a,id,src,msg)=>a.push('['+id+'] '+src+'｜'+msg)
 const warn=(id,src,msg)=>show(issues,id,src,msg)
 const gap=(id,src,msg)=>show(gaps,id,src,msg)
 const calc=(id,src,msg)=>show(proposals,id,src,msg)
 const form='F01 '
 const round=v=>+v.toFixed(5)
 const ok=whole&&pages.length&&docs.every(x=>x.pages.length&&!x.notes.some(z=>/隔離|失敗|無法|僅讀取前|過長/.test(z)))
 const change=kind.includes('變更'),ext=kind.includes('展延'),renew=kind.includes('重申')
 const agricultural=flags.has('肥分'),reuse=flags.has('澆灌')
 const discharge=/ˇ排放至地面水體|ˇ簡易排放許可文件|ˇ排放地面水體許可證/.test(t)
 const opChange=/ˇ處理設施各單元功能|ˇ[^□ˇ]{0,38}工程計畫書/.test(t)
 const moreWater=/ˇ一、每日最大用水量|ˇ三、每日最大廢/.test(t)
 const volumeChange=change&&(moreWater||opChange)
 const evidence=(id,title,condition,regex,request)=>{
  if(ok&&condition&&!find(regex).length)gap(id,title,'附件未辨識到'+request+'。請查原件、圖像或系統紀錄，確認是否適用及已提供。')
 }
 const addr=t.match(/座落位置地址(.{1,80}?)\(二B\)/)?.[1]
 if(addr&&/地號|段[\d、-]+$/.test(addr)&&!/[街道路巷弄].{0,10}號/.test(addr))warn('A01',form+'基本資料二A','地址欄含地籍資料，請確認是否有門牌；無門牌時以二B地號欄記載，勿重複填入地址。')
 if(/放流口編號:[A-Z0-9]+□畜牧廢水□漁牧綜合經營/.test(t))warn('A02',form+'座標四B','畜牧廢水、漁牧綜合經營兩個來源皆未勾選，請依放流水來源核實。')
 if(/傳統厭氣池□沼氣收集袋[^ˇ]{0,10}□沼氣貯存槽/.test(t))warn('A03',form+'處理單元','填傳統厭氣池但未勾收集袋或貯存槽。請核現場有無沼氣袋及池型，無袋時確認是否應列厭氧塘。')
 const channel=t.match(/渠道名稱:\[.+?\]([^□ˇ]{0,35}?)核准字號:.{0,60}?有效期限:(\d+年\d+月\d+日)/)
 if(channel&&ext)warn('A04',form+'放流口','渠道 '+channel[1]+'，同意期限 '+channel[2]+'。併展延應核最新有效搭排同意及表列效期，對照新許可期間。')
 if(/ˇ農田水利/.test(t)&&!channel)gap('A05',form+'檢核表','有勾搭排文件但渠道及效期未成對讀出。核農田水利界定函、路徑及是否須搭排。')
 if(volumeChange&&/□核准量/.test(t))warn('C01',form+'變更概述','勾水量或處理功能變更，核准量卻未勾；請依原證及本次變更範圍確認是否補勾。')
 if(change&&opChange&&/□涉及功能測試/.test(t)){
 warn('C02',form+'變更概述','單元功能或工程計畫已勾，功能測試未勾。對照原許可操作範圍，若涉及功測請同步補勾及附測試計畫。')
 const plan=find(/工程計[畫劃]|工程改善/)
 if(plan.length&&!find(/工程.{0,6}摘要|變更緣由|變更原因|工程緣起/).length)gap('C03',refs(plan),'有工程資料但未辨識摘要或變更原因。請查各槽體前後差異、更新必要性、工程關聯及功能測試計畫。')
 }
 if(change&&moreWater&&ext)gap('C04',form+'展延併變更','已勾水量變更及展延。請區分展延與增量，先核原許可上限，釐清必要性、新增設施及功測適用性，再決定變更審查範圍。')
 const diff=find(/變更前.{0,80}變更後|變更對照表/)
 if(ok&&change&&volumeChange&&diff.length){
 const groups=[['資源化',/ˇ四、畜牧廢水資源化/,/資源化/],['放流口',/ˇ八、放流口/,/放流口|排放水量/],['處理流程',/ˇ七、廢\(污\)水處理/,/處理及流向|處理單元|厭氣|調整池/],['用水量',/ˇ一、每日最大用水量/,/用水量/]]
 const updates=[]
 for(const x of diff){
 for(const [r,label,p] of [[/□七、廢\(污\)水處理及流向/,'處理及流向（污泥）',/每日最大量\(公斤\/日\):?(\d+(?:\.\d+)?)/g],[/□十、廢\(污\)水處理設施相關成本/,'設施成本（用電）',/申請量:?(\d+(?:\.\d+)?)度\/日/g]]){
 const values=[...x.s.matchAll(p)].map(m=>m[1])
 if(r.test(t)&&values.length===2&&values[0]!==values[1]&&label.includes('污泥')){
 const items=[...x.s.matchAll(/(?:^|[.。])([^。.]{1,35})每日最大量\(公斤\/日\)/g)].map(z=>z[1])
 if(items.length!==2||items[0]!==items[1]){
 updates.push(x.ref+' 污泥用途或欄名待核，'+(items.length===2?items[0]+' '+values[0]+'、'+items[1]+' '+values[1]:'無法配對同名欄位')+'，不可直接比較數值');continue
 }
 }
 if(r.test(t)&&values.length===2&&values[0]!==values[1])updates.push(x.ref+' '+label+values.join(' → '))
 }}
 if(updates.length)warn('C09',form+'變更項目','對照表有差異線索，申請表細項未勾：'+updates.join('、')+'。請逐項核原許可，確認屬異動後調整變更表及申請勾選。')
 const missing=groups.filter(([,m,r])=>m.test(t)&&!diff.some(x=>r.test(x.s))).map(x=>x[0])
 }
 evidence('C06','變更案',change&&volumeChange,/變更前|變更後|變更對照/,'完整變更前後對照表')
 const projects=find(/工程計[畫劃]|工程改善|試車計[畫劃]/)
 if(ext&&!change&&projects.length)gap('C07',refs(projects),'單辦展延但附件出現工程或試車資料，請確認是否新增設施、原資料沿用或另涉變更。')
 if(renew&&(/ˇ試車計畫書/.test(t)||projects.length)){
 gap('C08',refs(projects)||form+'試車勾選','重申併試車，核試車計畫內容、版次、動工及功測起訖與主管機關核備時點；無核備日不能判斷是否提前。')
 }
 if(reuse&&/□貯留廢\(污\)水/.test(t)&&tank===null){
 warn('R01',form+'水措方式及貯留合計','勾回收、未勾貯留，合計未讀得。查回收前是否另設貯留、進流水表與計量方式；適用時補勾及填合計、貯留表，若使用處理單元須另查免填條件。')
 }
 if(reuse&&back>0&&q>0&&out>=back&&out+back>q+0.00001){
 calc('R02',form+'放流與回收','若放流 '+out+' 為未分流基準且其餘流向不變，正常回收後 '+out+' − '+back+' = '+round(out-back)+'；無法澆灌時回收 0，暫按 '+out+' 複核。請分繪兩情境、補註每日最大放流上限，核污泥及庫存後再採認。')
 }
 const ratio=[...t.matchAll(/以設計值(\d+(?:\.\d+)?)%/g)].slice(0,3)
 if(ratio.length===3&&/每日最大廢.{1,4}水產生量/.test(t)&&/每日最大處理水量/.test(t)&&/每天最大排放水量/.test(t)){
 let names=['產生','處理','放流']
 let label=ratio.flatMap((m,i)=>Number(m[1])===100?[names[i]]:[])
 if(label.length)warn('W01',form+'設計比例',label.join('、')+'填100%。請按各自申請量÷原設計容量逐項重算，核原容量佐證，並同步更新水量圖。')
 }
 if(agricultural&&out!==null&&q>0&&out>=q)warn('W02',form+'資源化與放流','已勾部分肥分使用，但放流 '+out+' 不低於自產 '+q+'。請以核定年量換算日均扣減並一併核對原水、其他來源與分流。')
 const approvals=find(/核准|核定|審查通過|同意|農業處|農業部|畜產科/)
 const candidates=[]
 for(const x of approvals){
 if(!/沼液|沼渣|肥分|施灌/.test(x.s))continue
 for(const m of x.s.matchAll(/(?:每年|年施灌量|年使用量|年核准量|年資源化量|年施用量|年用量|年總量|每年施灌量)[^0-9]{0,14}(\d[\d,]*(?:\.\d+)?)(?:公噸|噸|立方公尺|m3)/gi)){
 let amount=Number(m[1].replace(/,/g,''))
 if(amount>0&&q>0&&days>0&&amount<q*days)candidates.push([x,amount])
 }}
 if(agricultural&&!annual&&candidates.length){
 for(const [x,v] of candidates.slice(0,3)){
 const a=v/days
 calc('W03',refs([x]),'疑似年量 '+v+'（請查核定函、單位及日期），按 '+days+' 日暫算日均 '+round(a)+'、比例 '+round(100*a/q)+'%，扣後 '+round(q-a)+'，捨去至兩位 '+(Math.floor((q-a)*100+1e-9)/100).toFixed(2)+'。對照申請放流 '+(out??'待查')+'，核實後同步修圖。')
 }}
 if(agricultural&&!annual&&!candidates.length&&out!=null&&q>out)calc('W04',form+'申請水量','以自產減放流反推 '+round((q-out)*days)+' m³／年，尚未扣污泥等其他分流。查核准函年量後用自產減核准量÷'+days+'日重算放流並核圖；反推量不可替代核准量。')

 if(q>0&&treatmentEnabled()){
  for(const x of pages){
   const m=x.s.match(/(?:每日廢水(?:量)?(?:為|:|=)|原水池.{0,14}進流水量[:=])(\d+(?:\.\d+)?)\(?CMD/i)
   if(m&&Number(m[1])!==q&&!/變更前|原核准/.test(x.s))warn('W06',x.ref,'計算書或原水池進流 '+m[1]+' 與主表自產 '+q+' 不同。請核算自產量，分列設計、申請及回流基準，確認圖表一致。')
   const amount=x.s.match(/施灌量.{0,80}?(\d{5,}(?:\.\d+)?)公噸/)
   if(agricultural&&amount&&+amount[1]>q*days&&!x.checks?.some(a=>a.confidence>=60&&a.candidates.some(v=>x.checks.filter(b=>b.confidence>=60&&b.candidates.includes(v)).length>1)))gap('W07',x.ref,'施灌量文字可能與地號或前文黏連，超過全年自產量 '+round(q*days)+'。請回原函逐字核准年量及單位，再輸入年量換算比例與扣減放流，不自動截取數字。')
  }
 }
 function treatmentEnabled(){return /ˇ設置廢\(污\)水處理設施/.test(t)}

 if(change||ext||renew){
 for(const x of pages){
  const wd=x.s.match(/發文日期:?中華民國(\d{2,3})年(\d{1,2})月(\d{1,2})/)
  const submitted=t.match(/申請日期:中華民國(\d{2,3})年/)
  if(wd&&submitted&&Number(wd[1])<Number(submitted[1])&&/農田水利|水利建造物|搭排/.test(x.s)&&!/目錄|申請文件檢核表/.test(x.s))
    gap('A06',x.ref,'水利相關函文發文日辨識為 '+wd.slice(1).join('/')+'，早於本次申請年度。請核對受水體、管理機關及界定函版本；如有更新或效期屆至，改核最新搭排文件。早於申請年不當然失效。')
  const md=x.s.match(/開始試車日期:?(\d{2,3})年(\d{1,2})月(\d{1,2})日完成試車日期:?(\d{2,3})年[“”]?(\d{1,2})月(\d{1,2})日,?共計(\d+)日/)
  if(md){
    const d=j=>{const y=1911+Number(md[j]),m=+md[j+1],day=+md[j+2],z=new Date(Date.UTC(y,m-1,day));return z.getUTCFullYear()===y&&z.getUTCMonth()===m-1&&z.getUTCDate()===day?+z:NaN}
    const count=(d(4)-d(1))/86400000+1
    if(count>0&&count!==+md[7])warn('C10',x.ref,'試車 '+md.slice(1,4).join('/')+' 至 '+md.slice(4,7).join('/')+' 首尾均計為 '+count+' 日，文字載 '+md[7]+' 日。核對原件日期及試車版本，按實際核備日調整工程、試車及功能測試，不可僅據辨識文字判定。')
  }
 }
 }

 const treatment=/ˇ設置廢\(污\)水處理設施/.test(t)

 // Compare process labels inside each drawing; corroborate with a second page.
 const units=[]
 for(const x of pages){
  if(/變更前|變更後/.test(x.s))continue
  const reversed=[...x.s.matchAll(/(初級沉澱池|最終沉澱池|傳統厭氣池|放流池|調整池|原水池|污泥脫水機|曝氣池|厭氧塘|固液分離機)(T\d\d-)(\d{1,2})/g)]
  if(reversed.length>=3&&/平面配置圖/.test(x.s)){
    for(const m of reversed)units.push({ref:x.ref,key:m[2]+Number(m[3]),name:m[1]})
  }else for(const m of x.s.matchAll(/(T\d\d-)(\d{1,2})(?:[:、])?(初級沉澱池|最終沉澱池|傳統厭氣池|放流池|調整池|原水池|污泥脫水機|曝氣池|厭氧塘|固液分離機)/g)){
   units.push({ref:x.ref,key:m[1]+Number(m[2]),name:m[3]})
  }
  if(out!==null&&/告示牌|放流口編號/.test(x.s)){
   const a=x.s.match(/(?:最大日|每日最大|每天最大)排放水量[:=]?(\d+(?:\.\d+)?)(?:CMD|m3\/日)/i)
   if(a&&Number(a[1])!==out)warn('U02',x.ref,'放流口標示文字辨識為 '+a[1]+'，主表為 '+out+'。請核現場告示牌、原證及本次申請量，確認是否應同步更新。')
  }
 }
 const conflicts=new Set()
 for(const a of units){
  const group=units.filter(b=>a.ref===b.ref&&a.key===b.key)
  const names=[...new Set(group.map(b=>b.name))]
  if(names.length>1&&!conflicts.has(a.ref+a.key)){
   const links=[...new Set(units.filter(b=>b.ref!==a.ref&&b.key!==a.key&&names.includes(b.name)&&b.key.split('-')[0]===a.key.split('-')[0]).map(b=>b.ref+' '+b.name+' '+b.key))]
   warn('U01',a.ref,a.key+' 同頁對應 '+names.join('、')+'。'+(links.length?'另見 '+links.slice(0,3).join('、')+'。':'')+'請釐清質量平衡計算歸屬，統一圖面及單元編號。')
   conflicts.add(a.ref+a.key)
  }
 }
 const process=find(/水質水量|平衡示意|流程圖|質量平衡|T0[1-9]-\d/i)
 const sample=find(/採樣位置示意|採樣位置圖|採樣動線|採樣平面/)
 const layout=find(/配置圖|場區平面圖|位置圖|廠區平面圖/)
 if(ok&&kind.length){
 evidence('D01','全案 · '+kind.join('、'),true,/規費收據|收款收據|收據聯|繳款書|繳費證明|繳款證明|收訖|繳費收據|審查費.{0,20}(元|收據|繳款日期)/,'審查費繳款證明，查是否已繳、免繳或另傳，必要時檢附收據影本')
 if(/其他類環保許可|污染流向|環保許可證/.test(t)){
 const diagrams=find(/全[場廠].{0,50}污染流向|污染流向示意圖|污染流向圖/).filter(x=>!/依污染流向示意圖檢視|申請之水措方式|申請文件檢核表|其他類環保許可證/.test(x.s))
 if(!diagrams.some(x=>/空[氣污]|空污/.test(x.s)&&/廢棄物|廢清|毒性|關注化學/.test(x.s))){
 gap('D02',refs(diagrams)||form+'跨介質欄','未定位到含其他介質的全場污染流向圖。核空、水、廢、毒及關注化學物質與 EMS 上傳紀錄；單一廢水流程圖不足以證明。')
 }}
 if(agricultural){
 const farm=find(/沼液.{0,3}沼渣|肥分使用|施灌/)
 const parts=[['施灌地清冊',/施灌農地.{0,18}(清冊|地號|面積)|施灌地號/],['作物施肥規劃',/作物.{0,14}(需氮|施肥|施灌)|氮素需求/],['監測',/地下水.{0,16}監測|土壤.{0,16}檢測|採樣監測/]]
 let absent=parts.filter(([,r])=>!farm.some(x=>r.test(x.s))).map(x=>x[0])
 if(absent.length)gap('D03',refs(farm)||form+'沼液沼渣','勾部分作農地肥分，尚無法確認完整肥分計畫，未辨識'+absent.join('、')+'。請核完整計畫與有效核准函，僅附函文時確認是否須補全本。')
 }
 if(reuse&&renew){
 evidence('D04','回收重申',true,/地籍謄本|土地登記.{0,4}謄本/,'澆灌地籍謄本')
 evidence('D05','回收重申',true,/澆灌.{0,6}同意書|合作同意|使用同意書/,'合作澆灌同意書，先確認土地權屬')
 }
 if((reuse||opChange)&&treatment){
 const meters=['電[表錶]','進流.{0,4}[錶表]',...(reuse?['回收.{0,4}[錶表]']:[]),'放流.{0,4}[錶表]']
 const miss=meters.filter(r=>!(r.startsWith("進流")&&pages.some(x=>/原廢\(污\)水專用水[表錶]/.test(x.s)&&classify6(x)?.k>=5))&&!find(new RegExp(r)).some(x=>x.ocr||/現況|照片/.test(x.s)))
 if(miss.length)gap('D06',form+'設施及計量','未能從照片或圖說確認'+miss.map(s=>s.split('.')[0].replace('電[表錶]','電')+'表').join('、')+'。請核實設施全景、專用表前後管線及用途。')
 }
 if(treatment&&(renew||opChange)){
 evidence('D07','工程或重新申請',true,/功能計算|水力計算|水力設計|去除率.{0,55}(COD|BOD|SS)/i,'水質水量及處理功能計算書')
 }
 if(opChange||/ˇ放流口或採樣口/.test(t)){
 const nonFull=process.filter(x=>/設計值(?:為|:)?(?:[1-9]\d?)%|申請值(?:為|:)?[1-9]\d?%/.test(x.s))
 if(nonFull.length)warn('W05',refs(nonFull),'圖說讀得未滿100%的標示。請區分申請流向圖與滿載設計平衡圖，核功能及操作參數採設計100%，放流、污泥及藥量採申請基準，並註明各圖比例。')
 if(!find(/(?:用水來源|廢\(污\)水|廢水).{0,24}流向(?:示意)?圖/).some(x=>!/目錄|\.{5,}|…{2,}|檢核表/.test(x.s)))gap('D08',form+'變更項目','未定位到獨立用水來源與廢水流向圖，請依申請值補核，勿直接以平衡圖代替。')
 }
 if(discharge){
 let route=find(/落水[點口]|最終排放|放流路徑|放流管線|承受水體|排水路線|銜接處/)
 let coord=route.filter(x=>/TWD.?97|\d{6}[.,;、，]\d{7}|東向座標/.test(x.s))
 const end=t.match(/承受水體名稱:\[[^\]]+\](.{1,25}?)灌排使用/)?.[1]
 const origin=refs(route)||(form+(end||'地面水體'))
 const outlet= /ˇ放流口或採樣口/.test(t)
 const wrongPlace=!/放流口座標/.test(t)&&/排放口座標\(納管者填寫\)排放口編號:D/.test(t)
 if(wrongPlace)warn('L06',form+'座標','勾選地面水體排放，僅讀到四C納管排放口座標。請確認四B放流口欄位，查實際落水位置及承受水體。')
 if(!coord.length&&(/放流口座標/.test(t)||wrongPlace)&&(ext||outlet||opChange||moreWater||reuse)){
 gap('L01',origin,(wrongPlace?'主表讀得納管欄座標，':'主表有放流口座標，')+'未從附件文字確認放流槽至'+(end||'最終水體')+'間的完整路徑與座標。請核底圖、起點、沿線轉折及落水口 TWD97，並對照場界與定位照片。')
 if(!route.some(x=>/落水口|銜接處|實際入流|排入水體現況/.test(x.s)))gap('L02',origin,'未辨識最終落水口圖說。請查管末確實進入水體的銜接照片、流向及周界位置。')
 }
 if((opChange||change)&&!find(/放流口.{0,9}(近照|遠照|近景|遠景|現況照片)|告示牌.{0,5}(近|遠)/).length)gap('L03',form+'放流口變更核對','未定位到實際放流口及告示牌的遠近照說明，請核照片、場界及流量標示'+(out!=null?'是否為 '+out:'')+'。')
 if(change&&treatment&&(moreWater||reuse||outlet)){
 const missing=['大門','道路','放流口'].filter(w=>!layout.some(x=>x.s.includes(w)))
 if(missing.length)gap('L04',refs(layout)||form+'場區資料','平面圖交叉核對：以既有標示對照場界、作業區、設施、採樣及雨排點號。OCR 未讀出的文字不列缺件。')
 if(reuse&&!layout.some(x=>/二公里|2公里|2km/i.test(x.s)))gap('L05',refs(layout)||form+'位置','圖說未辨識周邊二公里範圍，請查適用範圍、地標、方位、道路及最終排水位置。')
 }
 if(change&&(outlet||opChange||moreWater)){
 if(!sample.length&&process.some(x=>x.ref.includes("圖片")&&/水質水量平衡/.test(x.s)))gap("S05",refs(process.filter(x=>x.ref.includes("圖片"))),"單獨圖檔為水質水量平衡圖，未見獨立採樣圖。請核上傳欄位是否錯置，依實際原水、放流及回收採樣位置補圖。")
 if(!sample.length&&!process.some(x=>x.ref.includes('圖片')&&/水質水量平衡/.test(x.s)))gap('S01',form+'採樣','未定位到獨立採樣位置圖。另查採樣點及示意圖，請勿將水質水量平衡圖當作採樣圖。')
 if(!sample.some(x=>/採樣平台|採樣動線/.test(x.s)&&/道路|進出/.test(x.s)))gap('S02',refs(sample)||form+'採樣','未確認採樣動線、道路及平台圖示，請查場地與採樣點現場照片。')
 if(reuse&&!sample.some(x=>/回收.{0,8}採樣/.test(x.s)))gap('S03',refs(sample)||form+'回收','勾回收卻未在採樣圖辨識回收水採樣點，請對照管線確認。')
 const terminal=sample.filter(x=>/最終沉澱|終沉池/.test(x.s)&&!/放流池|放流槽/.test(x.s))
 if(terminal.length)gap('S04',refs(terminal),'採樣圖有終沉單元，未找到放流池。查放流樣點是否誤落於功能槽，應核對實際放流位置。')
 }
 }
 }
 if(!ok)gap('Q00','讀取範圍',whole?'附件為空、截斷或讀取失敗，請核對讀取清單及原件。':'本次採部分文件模式，不判斷附件是否齊全。')
 const list=a=>a.length?a.join('\n'):'無觸發'
 return ['【欄位與勾選矛盾】',list(issues),'【附條件試算，非核定量】',list(proposals),'【待核實的證據缺口，未辨識不等於缺件】',list(gaps)].join('\n')
}


// P0.8.5 | provenance-aware second pass. No case identifiers, previous decisions or training labels.
function refine(ctx){
 const {docs,t,att,q,p,out,tank,back,kind,flags,whole,days}=ctx
 const list=[],caps=[],caseKey=kind.join('、')
 const ref=xs=>[...new Set(xs.map(x=>x.ref+(x.weak?'※':'')))].slice(0,5).join('、')
 const rule=(k,r,s)=>{if(r)list.push('['+k+'] '+r+'｜'+s)}
 const main='F01'
 const sections=att.map(x=>({...x,s:x.text.normalize('NFKC').replace(/\s/g,'').replace(/汙/g,'污').replace(/沈澱/g,'沉澱')}))
 const renew=kind.includes('重申'),change=kind.includes('變更'),extension=kind.includes('展延'),apply=kind.includes('重申')||kind.includes('新申請')
 const water=/ˇ排放至地面水體|ˇ簡易排放許可文件|ˇ排放地面水體許可證/.test(t)
 const rec=flags.has('澆灌'),fert=flags.has('肥分')
 const catalog=x=>/附件明細表|附件目錄|申請文件檢核表|[.．]{6}|…{3}|附[件圖][一二三四1234][、:].{0,55}附[件圖][二三四五2345][、:]/.test(x.s)
 const form=x=>/未實質涉及|應提出之其他環保許可|申請之水措方式|申請類別\(可複選|本表不列入核准|依污染流向示意圖檢視|負責人簽名或蓋章|確認書填寫/.test(x.s)
 const body=sections.filter(x=>!catalog(x)&&!form(x))
 const pick=(rg,items=body)=>items.filter(x=>rg.test(x.s))
 const idx=sections.filter(catalog)
 const full=!!(whole&&sections.length&&docs.every(d=>d.pages.length&&!d.notes.some(n=>/隔離|失敗|無法|僅讀取前|過長/.test(n))))
 const raster=sections.filter(x=>x.visual)
 const images=sections.filter(x=>x.visual&&x.visual.color>18&&x.visual.count>23)
 const coverage=sections.length+' 頁或圖，含 '+sections.filter(x=>x.ocr).length+' 頁 OCR、'+sections.filter(x=>x.weak).length+' 頁低信度'
 const short=x=>Math.round(x*100000)/100000
 const basis=t.match(/變更內容概述:(.{0,170}?)(?=[ˇ□]展延|[ˇ□]符合許可|[ˇ□]換發)/)?.[1]||''
 const engineering=/ˇ處理設施各單元功能|ˇ[^□ˇ]{0,45}工程計畫書/.test(t)
 const test=pick(/整體試車期程|試車期程開始|試車期間應有|試車計畫書.{0,12}(目錄|壹)/)
 const plan=pick(/工程計[畫劃]書.{0,25}(壹|一|施工|目錄)|水措工程計畫|預定完工日|工程預定進度/)
 const volume=/ˇ一、每日最大用水量|ˇ三、每日最大廢|ˇ八、放流口資料/.test(t)
 const prior=/ˇ應事前變更/.test(t)||change&&(!/ˇ應事後變更/.test(t))&&(/ˇ核准量|ˇ水污染防治措施或其他後續行為|ˇ放流口或採樣口/.test(basis)||volume||engineering)
 const exempt=/ˇ基本資料/.test(basis)&&!prior&&!volume&&!/ˇ其他|ˇ處理設施|ˇ放流口/.test(basis)
 const simple=/ˇ簡易排放許可文件/.test(t)
 const receipts=pick(/(?:繳款|收款|規費|繳費|收據|繳納).{0,40}(?:新臺幣|新台幣|金額|收訖|元整|收款日期|收據號|NT\$)|(?:金額|規費).{0,30}(?:繳款|收據|繳費)/)
 const receiptClues=pick(/繳款|收款|規費|繳費|收據|繳納證明/)
 if(simple&&kind.length){
  const fees=[],items=[]
  if(apply)fees.push(['申請',1900,2400])
  if(extension)fees.push(['展延',1000,1200])
  if(change&&exempt)fees.push(['僅基本資料變更（須核實）',0,0])
  else if(change&&prior)fees.push(['事前變更',1600,2000])
  else if(change&&/ˇ應事後變更/.test(t))fees.push(['事後變更',500,600])
  if(change&&engineering&&plan.length)items.push(['水措工程計畫書',3000,3000])
  if(test.length&&(apply||change)&&/ˇ試車計畫書/.test(t)&&!exempt)items.push(['試車計畫書',3000,3000])
  const separate=items.length?'；另核 '+items.map(x=>x[0]+' '+x[1]+' 元').join('、'):''
  const amount=j=>Math.max(0,...fees.map(x=>x[j]))+items.reduce((a,x)=>a+x[j],0)
  const suffix=fees.length&&(!change||prior||exempt||/ˇ應事後變更/.test(t))?'依上述假設，網路 '+amount(1)+' 元、書面 '+amount(2)+' 元。':'變更分類未明，不推算總額。'
  const note='簡易排放 '+caseKey+'。'+(change&&prior&&!/ˇ應事前變更/.test(t)?'依變更欄暫按事前變更，請核分類。':'')+fees.map(x=>x[0]+'網路 '+x[1]+' 元').join('、')+(extension&&change?'（併辦取高）':'')+separate+'。'+suffix
  const evidence=receipts.length?'已辨識疑似收據，核對案號、金額、收款日與系統狀態。':full?'查 '+coverage+'，'+(receiptClues.length?'雖有費用文字，未能配對具金額的收據。':'未定位到對應繳費憑證。')+'請查系統是否已繳、免繳或另傳，未附者補上收據影本。':'送審資料未齊，暫不判定憑證是否檢附。'
  rule('F40',[main,ref(plan),ref(test),ref(receipts.length?receipts:receiptClues)].filter(Boolean).join('、'),note+evidence+'不含證書費，依實際受理分類、免收事由及另案審查項目複核。')
 }
 // Distinguish a plan, a letter about it, and a catalogue that names it.
 const letters=pick(/(?:審查通過|核定本|核准|同意|發文日期).{0,650}(?:沼液|施灌|肥分)|(?:施灌|肥分|沼渣).{0,400}(?:核定本|核准|核可)/)
 const approvals=letters.filter(x=>/施灌量|主旨|發文日期|核定本/.test(x.s))
 const planBody=body.filter(x=>!letters.includes(x)&&/沼液|沼渣|施灌|作物|肥分/.test(x.s))
 const groups=[['施灌地與面積',/施灌.{0,15}(地號|清冊|面積)|地號.{0,20}公頃/],['作物及用量',/作物.{0,15}(需氮|施肥|施灌|用量)|氮素需求/],['土壤或地下水資料',/地下水.{0,22}(監測|檢測)|土壤.{0,16}(檢測|分析)/]]
 const missing=groups.filter(([,rg])=>!pick(rg,planBody).length).map(x=>x[0])
 if(fert&&full&&approvals.length&&missing.length>=2){
  const separate=pick(/沼液.{0,4}沼渣農地肥分使用計畫書|農地肥分使用計畫書.{0,20}(目錄|基本資料)/,planBody)
  if(!separate.length)rule('H40',ref(approvals),'申請勾選部分沼液沼渣。此處辨識為函文或核定本引用；排除函文、表單與目錄後，未找到獨立計畫書，另未辨到'+missing.join('、')+'。請核初次、變更或展延的適用性；若僅附函文，補完整核定肥分計畫及附件。')
 }
 const addAnnual=(x,a,source)=>{
  const day=a/days,percent=100*day/q
  rule('H41',x.ref,source+' '+a+' 公噸／年。按 '+days+' 日、1 公噸暫折 1 m³，日均 '+day.toFixed(6)+'，占原水 '+q+' 的 '+percent.toFixed(4)+'%。僅扣資源化後 '+short(q-day)+'，與申請放流 '+(out??'未讀得')+' 比對，另核污泥、庫存及核准期間。請確認函文。')
 }
 if(fert&&q>0&&days>0)for(const x of approvals){
  let candidates=(x.checks||[]).flatMap(c=>c.candidates).map(Number).filter(v=>v>0&&v<=q*days)
  let ok=candidates.filter(v=>x.checks.filter(c=>c.confidence>=60&&c.candidates.some(u=>Number(u)===v)).length>=2)
  if(ok.length&&new Set(candidates).size===1)addAnnual(x,ok[0],'兩次局部辨識一致，年量候選')
  else if(candidates.length)rule('H42',x.ref,'局部辨識結果未達兩次一致，候選 '+[...new Set(candidates)].join('、')+'，須查看原圖，不自動採用。')
 }
 const allFlows=pick(/水污染防治措施流向示意圖|廢水流程圖|水流向示意|水流向圖|質量平衡圖|水量平衡示意|水量平衡圖|水量平衡計算|污泥流向/)
 const multi=pick(/(?:空氣|空污|廢氣).{0,220}(?:廢棄物|毒性|關注化學物質)|(?:廢棄物|毒性).{0,220}(?:空氣|空污|廢氣)/)
 const crossTitle=pick(/(?:全[場廠]|污染物?).{0,16}流向(?:示意)?圖/)
 const relevant=pick(/(?:污染流向|污染物流程|污染物流向)/,sections).filter(x=>form(x)||catalog(x))
 if(full&&kind.length&&allFlows.length&&!multi.length&&!crossTitle.some(x=>/空氣|廢氣|廢棄物|毒性|關注化學/.test(x.s))){
  rule('M40',ref(allFlows),'可辨識的圖面為廢水流向、污泥或質量平衡資料。'+(relevant.length?ref(relevant)+' 僅屬表單或目錄引用。':'')+'未配對到獨立全場跨介質污染流向圖。查適用規定及 EMS 紀錄；若未另傳，請附空氣、水、廢棄物、毒性及關注化學物質流向示意圖並上傳，勿以廢水單線圖代替。')
 }

 const diffs=pick(/變更前.{0,55}變更後|變更對照表/,sections).filter(x=>!form(x)&&!catalog(x))
 const diffPages=sections.filter((x,j)=>!form(x)&&!catalog(x)&&diffs.some(y=>y.ref.split(' ')[0]===x.ref.split(' ')[0]&&j>=sections.indexOf(y)&&j<=sections.indexOf(y)+6)&&/變更前|變更後|每日最大量|核准量|污泥量及含水率|處理及流向|以下空白/.test(x.s))
 if(change&&diffs.length){
  for(const x of diffs){
   const flow=[...x.s.matchAll(/申請量\(立方公尺\/日\)T?([\d.]+)/g)].map(m=>+m[1])
   if(flow.length>=2&&flow[1]>flow[0]&&Math.abs(flow[1]-q)<.0001){
    rule('C40',x.ref,'用水 '+flow[0]+' → '+flow[1]+'，增加 '+short(flow[1]-flow[0])+'，變更後同自產量。'+(extension?'展延與增量併送，請先審展延，水量變更待釐清後再核。':'')+'請說明增加原因、原設施餘裕、有無新增或改槽及功能測試需求，對照原核准差異。')
    const oldGraphs=allFlows.filter(y=>/水質水量|平衡圖/.test(y.s)&&[...y.s.matchAll(/水量(?:Q=)?(\d+(?:\.\d+)?)CMD/gi)].some(z=>+z[1]===flow[0]))
    for(const y of oldGraphs.slice(0,1))rule('C41',y.ref+'、'+x.ref,'平衡圖仍有變更前的 '+flow[0]+'，申請改為 '+flow[1]+'。請重附正確版本水質水量圖及計算，變更對照表須完整列出各單元、原核准、變更後數值及圖說，不能只有系統異動欄。')
   }
  }
  const changes=[['處理及流向',/ˇ七、廢\(污\)水處理及流向/,/處理及流向|水處理及流廢|污泥量及含水率/],['放流口',/ˇ八、放流口/,/放流口|排放水量/],['資源化',/ˇ四、畜牧廢水資源化/,/資源化/],['功能或操作參數',/ˇ處理設施各單元功能/,/操作參數|停留時間|槽體/]]
  const uncovered=changes.filter(([,r,hit])=>r.test(t)&&!diffPages.some(x=>hit.test(x.s))).map(x=>x[0])
  if(full&&uncovered.length)rule('C42',ref(diffPages),'跨頁檢查變更前後資料，主表勾選的'+uncovered.join('、')+'尚未找到相應差異說明。請補完整對照，含變更前後數值及附件頁次。')
 }
 if(renew&&rec){
  const irrig=pick(/澆灌之面積|澆灌之水量|澆灌面積/)
  if(full&&irrig.length&&idx.length){
   const a=irrig[0].s.match(/澆灌(?:之)?面積:?(\d+(?:\.\d+)?)平方公尺/)
   const proof=[]
   if(!pick(/地籍謄本|土地登記.{0,6}謄本/,sections).length)proof.push('地籍謄本')
   if(!pick(/合作澆灌|施灌同意書|澆灌同意書|土地使用同意/,sections).length)proof.push('合作澆灌同意書或其他權源（非自有時）')
   if(proof.length)rule('I40',ref(irrig)+'、'+ref(idx),'澆灌 '+back+' m³／日'+(a&&+a[1]>0?'、'+a[1]+' m²，折合 '+short(1000*back/+a[1])+' 毫米／日':'')+'。對照目錄與內文未配對到 '+proof.join('、')+'。查地號、權屬、合作關係、用水需求及雨天去向。')
   const meters=pick(/電[錶表].{0,28}水[錶表]|水[錶表].{0,28}電[錶表]/,idx)
   if(meters.length&&!pick(/進流.{0,4}[錶表]/,meters).length)rule('I41',ref(meters),'照片目錄列電表或水表，未明列進流表。請按電表、進流、回收、放流四類逐張標示並檢附照片，核表號、設置點及前後管線。')
   if(!pick(/水力設計|功能計算|處理效率|去除率|停留時間計算/).length)rule('I42',ref(irrig),'已送水量示意資料，未配對到逐單元功能計算。請補水質、水量、停留時間及污染負荷計算，不能只列出流量。')
  }
 }
 const ratios=[...t.matchAll(/以設計值(\d+(?:\.\d+)?)%/g)].slice(0,3).map(m=>+m[1])
 const balances=pick(/質量平衡圖|水質水量平衡|廢水處理單元質量平衡|處理單元質量平衡/)
 const points=pick(/申請值\d+%|設計值\d+%|設計值\d+計算/)
 const design=ratios.length===3&&ratios[0]===ratios[1]&&ratios[0]>0&&ratios[0]<=100&&p===q?q*100/ratios[0]:null
 if(engineering&&plan.length){
   const method=pick(/施工期程|工程預定|槽.{0,12}設備安裝|預定完工/)
   const details=pick(/工程計畫摘要|工程計劃摘要|槽體更新原因|原許可差異|本次變更原因/)
   if(full&&method.length&&!details.length)rule('E40',ref(method)+'、'+(ref(diffPages)||main),'工程頁可見時程或設備項目，未定位變更原因或摘要。請分槽列舊許可、更新前後容量與操作參數、更新目的及工程計畫關聯，另附摘要。'+(!pick(/功能測試計畫書|功能測試計畫摘要/).length?'功能變更未配對到獨立功測計畫，請確認超出原參數時同步提送。':'請一併核對功測方案。'))
 }
 if(renew&&test.length){
  for(const x of test){
   const z=x.s.match(/開始試車日期:?(\d{2,3}年\d{1,2}月\d{1,2}日).{0,14}完成試車日期:?(\d{2,3}年[“”]?\d{1,2}月\d{1,2}日)/)
   if(z&&!pick(/核備日期[:：]?\d|核備日[:：]?\d|核備文號.{1,20}字第/).length)rule('E41',x.ref,'試車由 '+z[1]+' 至 '+z[2].replace(/[“”]/g,'')+'，未配對核備日。請以本案實際核備為前提重排動工、清水試車及功能測試起訖，核定前不得逕按預排日施工或功測。核對新竹縣環保局下載專區試車計畫書及各階段日期。')
  }
 }
 if(engineering||/ˇ放流口或採樣口/.test(t)){
  const nonFull=balances.filter(x=>/(?:申請值|設計值)[:為]?(?:[1-9]\d?)%/.test(x.s))
  if(nonFull.length){
   const x=nonFull[0],mark=x.s.match(/(?:申請值|設計值)[:為]?([1-9]\d?)%/)
   const a=pick(/每日廢水為|設計流量與水質|單元流量\(m3\/d\)/)
   const m=a.map(y=>y.s.match(/每日廢水為([\d.]+)\(?CMD/i)).find(Boolean)
   rule('B40',ref(nonFull)+'、'+(ref(a)||main),'平衡圖標示 '+mark[1]+'%，'+(m?'另見功能計算以 '+m[1]+' 計。':'')+'請另繪滿載圖並於左上註「以設計值100%繪製」，重算水質、負荷與單元功能／操作參數。'+(design?'主表 '+q+' ÷ '+ratios[0]+'% 反推 '+short(design)+'，僅供比對，應以核定設計容量為準。':'應另核原設計容量。')+'流向圖則按實際申請量繪製。')
   const sludge=pick(/污泥.{0,6}\d+\.?\d*kg|污泥量|投藥|[藥葯]劑|PAM/i)
   if(sludge.length)rule('B41',ref(nonFull)+'、'+ref(sludge),'平衡頁與主表基準須分開。請依實際申請量 '+q+' 複算藥劑每日添加、污泥日產及扣除資源化後放流量，核對放流欄 '+out+'。保留計算精度並統一表圖小數位，避免向上進位放大許可量。')
  }
 }
 if(rec&&back!==null&&tank===null){
  const vals=t.match(/貯留水量合計.{0,22}回收水量合計.{0,24}委託處理水量合計(\d+(?:\.\d+)?|由核發)/)
  if(vals)rule('B42',main+' 水量合計','貯留未讀得、回收 '+back+'、委託'+(vals[1]==='由核發'?'未讀得':vals[1])+'。請按實際方式分列三項合計，說明免填欄及是否以處理單元貯留，勿把空白直接抵為零。')
 }

 const outletValues=[]
 for(const x of body){
  if(!/質量平衡圖|水質水量平衡|流向示意圖|採樣位置示意圖/.test(x.s)||/變更前/.test(x.s))continue
  const m=x.s.match(/(?:D0[1Il]|DOL)(?:放流|放流口|#).{0,28}?\((\d+(?:\.\d+)?)CMD\)/i)
  if(m)outletValues.push({ref:x.ref,value:+m[1]})
 }
 if(new Set(outletValues.map(x=>x.value)).size>1){
  rule('B43',ref(outletValues),'末端流量在不同圖面為 '+outletValues.map(x=>x.value).join('、')+'，最大差 '+short(Math.max(...outletValues.map(x=>x.value))-Math.min(...outletValues.map(x=>x.value)))+' m³／日。以未修整的中間值重算，勿逕取整或向上進位，修整後數值不得放大實際計算量，統一計算書與圖面小數位數。')
  const drug=pick(/PAM.{0,62}使用量[:為]\d+(?:\.\d+)?公升/i)
  if(drug.length)rule('B44',ref(drug),'另讀得 '+drug[0].s.match(/使用量[:為]\d+(?:\.\d+)?公升/)[0]+' 的藥劑圖示。請區分設計與實際申請工況，依申請水量重算每日藥量、污泥濕重及許可放流值。')
 }

 const drawings=body.filter(x=>/配置圖|平面圖|相關位置圖|位置示意|位置圖|地理位置圖/.test(x.s))
 const viewMaps=sections.filter(x=>classify6(x)?.k===1)
 const baseMaps=viewMaps.length?viewMaps:body.filter(x=>/地圖|衛星圖|經緯度|地理位置|附近相關位置|Google|管線路徑|放流路徑|[12]\d\.\d{4,}[,、]1[012]\d\.\d{3}/i.test(x.s))
 const maps=baseMaps.length?baseMaps:body.filter(x=>x.visual?.green>14&&x.visual.count>74&&!/水[表錶]|告示牌|現況照片/.test(x.s))
 const coord=maps.filter(x=>/TWD.?97|東向座標|北向座標|(?:[12]\d{5})[,;，、]2\d{6}/i.test(x.s))
 const hasRoute=maps.some(x=>/落水|排放路線|放流路徑|管線路徑|放流管線|轉折點/.test(x.s))
 const decimal=maps.map(x=>[x,x.s.match(/(2[0-6]\.\d{4,})[,、](12[0-3]\.\d{4,})/)]).filter(a=>a[1])
 const maincoords=t.match(/放流口座標.{0,80}東向座標:([\d.]+);北向座標:([\d.]+)/)
 const locationSignal=water&&full&&(/ˇ放流口或採樣口/.test(t)||change||extension)
 if(locationSignal){
  const arr=baseMaps.length?baseMaps:[...drawings,...maps]
  const site=pick(/放流口.{0,12}(?:現況|照片|告示牌)|專用水[表錶]|主題:放流|D0[1-9]告示牌|採樣位置|管制編號.{0,35}放流口編號/,images)
  if(arr.length&&(!coord.length||!hasRoute)){
   const entries=decimal.map(([x,m])=>x.ref+' '+m[1]+','+m[2]).slice(0,3)
   const pos=maincoords?'四B只擷取到放流點 '+maincoords[1]+'、'+maincoords[2]+'。':'主表未配對四B放流座標。'
   rule('G40',ref(arr),pos+(entries.length?'底圖讀得經緯度 '+entries.join('；')+'，不可直接當作TWD97平面座標。':'')+(!coord.length?'底圖未讀得完整 TWD97 各點標註。':'')+(!hasRoute?'現有位置圖未辨到連續管線路徑說明。':'')+'請依衛星或地籍底圖描繪放流槽至實際受水體的完整管線與流向，標出場界及起點、轉折、落水口坐標並附定位照片。')
   if(!maps.some(x=>/二公里|2公里|2km/i.test(x.s))&&rec)rule('G41',ref(arr),'位置資料未辨到二公里範圍標示，請另標地形、方位、道路、明顯地標及承受水體流向，附最終排放點實景。')
  }
  if(site.length&&!site.some(x=>/落水口|銜接處|實際排入|放流管末/.test(x.s)))rule('G42',ref(site),'影像頁有採樣、表計或放流口線索，未識別管末與水體的同框銜接圖說。請核場界內外、採樣動線與平台，另檢視管口相對位置、最終落水照片和水流方向。')
  const floor=drawings.filter(x=>(!x.vec||classify6(x)?.k===2)&&/配置圖|平面圖/.test(x.s)&&!/地下水|變更對照表/.test(x.s))
  for(const x of floor.slice(0,2)){
   let features=[['大門',/大門|出入口/],['聯絡道路',/道路|聯外|聯絡道/],['廢水處理區',/厭氣|曝氣|污水處理|廢水處理/],['放流位置',/放流口|D[0oO]\d/],['採樣',/採樣/],['雨排',/雨水|逕流/]]
   const found=features.filter(([,r])=>r.test(x.s)),absent=features.filter(([,r])=>!r.test(x.s))
   if(absent.length&&found.length>=2)rule('G43',x.ref,'配置圖讀到'+found.map(a=>a[0]).join('、')+'。請對照配置圖與位置底圖的道路、作業區、水措單元及落水點相對位置。')
  }
 }
 const pictureCertain=raster.length===sections.length&&full&&raster.length>0
 const eq=pick(/現況照片|放流口告示牌|專用水[表錶]|專用電[表錶]|主題:放流|設施照片/,body).filter(x=>x.visual?.count>=12)
 const sample=pick(/採樣位置示意圖|採樣動線圖/)
 const last=sample.filter(x=>/最終沉澱|終沉池/.test(x.s)&&!/放流池|放流槽/.test(x.s)&&/放流|排放/.test(x.s))
 if(last.length&&/最終沉澱/.test(t)&&!/(?:放流池|放流槽).{0,20}(?:T01|499)/.test(t)){
  rule('S40',ref(last),'採樣圖末段及主表均見終沉單元，未辨識獨立放流池。請檢查放流水標記是否落在最終沉澱池，若是，移到實際放流池或放流口並同步核對座標及代表性。')
 }
 if(pictureCertain&&engineering&&water&&!eq.length){
  const dense=images.filter(x=>!maps.includes(x)&&!form(x))
  rule('S41',main+'、'+(ref(dense)||'所有附件'),'已檢視 '+raster.length+' 頁影像特徵及照片圖說，未配對到設施現況照片組。請確認各單元、水錶、電錶、放流口及告示牌遠近照，含周界、管口及承受水體同框照片。此檢查不能代替目視確認。')
 }
 if(rec&&back>0&&water){
  const figs=balances.filter(x=>/回收|澆灌|灌溉/.test(x.s))
  const reusePt=pick(/回收水.{0,6}(指定)?採樣|回收採樣點/,body)
  const wet=pick(/專用水[表錶]|專用用水[表錶]/,eq)
  if(figs.length&&!reusePt.length&&full)rule('S42',ref(figs),'圖示已有回收或澆灌支線，主表回收 '+back+'，未配對到回收水採樣點標示。請標明採樣點及回收表前後管線；勿把水量計測點直接當成採樣點。')
  if(wet.length)rule('S43',ref(wet),'專用表照片請沿管線核對供水來源、上下游設備及最終去向。查看表井是否有積水，若有，請補充原因及排水方向。影像紋理不能判定積水。')
  const entry=idx.filter(x=>/水流向示意圖/.test(x.s))
  if(full&&entry.length&&figs.length&&!pick(/(?:用水來源|廢\(污\)水|廢水).{0,22}流向示意圖/,body).length)rule('S44',ref(entry)+'、'+ref(figs),'目錄列有水流向示意圖，實頁辨識為平衡資料，未配對到獨立圖。請按申請量繪各水源、各股去向與分流；水質水量平衡圖及功能計算另按設計滿載，兩者應分列。')
 }
 
 for(const x of balances){
  const inlet=x.s.match(/(?:畜牧場廢水|進流量|原廢水)[:為]?(\d+(?:\.\d+)?)CMD/i)
  const share=x.s.match(/設計值(\d+(?:\.\d+)?)%/)
  if(inlet&&share&&+share[1]>0&&+share[1]<100&&+inlet[1]===q){
   const calcPages=pick(/單元流量\(m3\/d\)|設計流量與水質/)
   rule('B45',ref([x,...calcPages]),'平衡圖進流 '+inlet[1]+' 與本次申請量相同，但圖標設計值 '+share[1]+'%。按圖示比例反算滿載約 '+short(q*100/+share[1])+' m³／日，請查核原核定值，據設計量重算各單元操作參數、停留時間與污染負荷；另按申請量畫流向圖。')
  }
  const end=x.s.match(/放流\([^)]+\)\d{0,9}水量(\d+(?:\.\d+)?)CMD/i)
  if(fert&&end&&out!=null&&Number(end[1])!==out&&!/施灌量|資源化水量|農地肥分量/.test(x.s)){
   rule('H43',x.ref+'、F01','圖示放流 '+end[1]+'，申請 '+out+'，相差 '+short(Math.abs(+end[1]-out))+' m³／日。圖面未辨得肥分分流值。請由自產 '+q+' 扣核准資源化年量換算的日量，另列污泥及其他分流，重算並同步修正放流量。')
  }
 }
 const errors=sections.filter(x=>x.visualError||x.numberFailed)
 if(errors.length)caps.push('影像或局部辨識未完成 '+ref(errors))
 if(!full)caps.push('資料不完整或讀取受限，停用依全案缺口推論的規則。')
 caps.push('附件 '+coverage+'；圖像特徵覆核 '+raster.length+' 頁。偵測到圖說或紋理不代表照片已符合要求。')
 caps.push('試算依水污染防治各項許可申請收費標準第2至4條及附表一、二。請核實受理日規定、送件方式與另案收費。')
 return ['【P0.8.5 跨文件核對及試算】',...(list.length?list:['本次沒有新增項目。']),...caps].join('\n')
}


function local5(docs,full,context){
 const out=[],all=docs.slice(1).flatMap(d=>d.pages.map(x=>({...x,s:norm(x.text).replace(/汙/g,'污').replace(/沈/g,'沉'),d})))
 const add=(id,ps,msg)=>out.push('['+id+'] '+[...new Set(ps.map(x=>x.ref))].join('、')+'｜'+msg)
 const index=all.filter(x=>/目錄附件|附件目錄|附件明細表|附件資料附件/.test(x.s))
 const complete=full&&docs.every(d=>d.pages.length&&!d.notes.some(n=>/隔離|失敗|無法|僅讀取前|過長/.test(n)))&&all.every(x=>x.pixel)
 const at=(x)=>'左起 '+(x[0]+x[2]/2).toFixed(1)+'%、上起 '+(x[1]+x[3]/2).toFixed(1)+'%'
 const drawings=all.filter(x=>!index.includes(x)&&!/申請項目|未實質涉及|檢核表|各款情節重大|本表不列|公文回覆|變更前後對照/.test(x.s)&&/廢水流程圖|質量平衡圖|平衡示意圖|措施流向示意圖|流向示意圖|水量平衡圖/.test(x.s))
 for(const x of all){
  if(!x.pixel)continue
  const {marks,panels}=x.pixel
  if(/採樣位置示意圖/.test(x.s)&&/最終沉澱|終沉池/.test(x.s)&&!/放流池|放流槽/.test(x.s)){
   const stars=marks.filter(({box:[a,b,w,h],n})=>w>1&&w<7&&h>1&&h<6&&n>20&&n/(w*h)<17&&w/h>1.05&&w/h<1.95)
   const pair=stars.find(o=>o.box[1]>45&&stars.some(m=>m.box[1]<40&&Math.abs(m.box[0]-o.box[0])<6&&Math.abs(m.n-o.n)<m.n*.25))
   if(pair&&context.includes('[S40]'))add('V50',[x],'找到上下成對的紅色標記，末端標記位於'+at(pair.box)+'。圖文末段為最終沉澱，後接放流管線。請核星號是否仍在終沉池，移至實際放流池或放流口，修正圖示。標記形狀及所在槽框請看原頁。')
  }
  if(!/設施.{0,32}水[錶表]照片/.test(x.s)&&panels.length>=2&&/回收(?:澆灌)?水[錶表]/.test(x.s)&&/放流水[表錶]/.test(x.s)&&context.includes('[I41]')){
    const related=all.filter(y=>y.d===x.d&&y.pixel?.panels.length>=2&&Math.abs(all.indexOf(x)-all.indexOf(y))<=2)
    if(complete&&!related.some(y=>/進流水[錶表]/.test(y.s)))add('V51',[...index,...related],'照片頁實際標有回收及放流水表，表別標註所在的'+x.ref+'辨識出 '+panels.length+' 個密集圖像區塊。目錄另列電表，但照片頁未能配對進流表。請逐表提供電表及進、回、放水表實景，標示編號及管線，已有者對應原頁即可。')
  }
  if(/水質水量平衡示意圖/.test(x.s)&&/原水指定採樣點/.test(x.s)&&/放流水指定採樣點/.test(x.s)&&/回收水[表錶]/.test(x.s)&&context.includes('[S42]')&&complete&&!all.some(y=>/回收水(?:指定)?採樣點/.test(y.s)))add('V52',[x],'同圖標有原水指定採樣點、放流水指定採樣點，回收支線只辨認到回收水錶，缺相應採樣標記。請在獨立採樣位置圖標出回收水採樣點及與表計、分流點之相對位置。')
 }
 const jpg=drawings.filter(x=>/圖片/.test(x.ref)&&/附件[0-9一二三四五六七八九十]+/.test(x.s))
 for(const x of jpg){
  const no=x.s.match(/附件([0-9一二三四五六七八九十]+)/)[1]
  const cat=index.find(y=>y.s.replace(/[.．…]/g,'').includes('水流向示意圖附件'+('一二三四五六七八九'[Number(no)-1]||no)))
  const same=drawings.filter(y=>y.d!==x.d&&/水質水量平衡示意圖/.test(y.s))
  if(!cat||!same.length)continue
  const flow=s=>s.match(/(?:畜牧場廢水:|水量)(\d+(?:\.\d+)?)CMD/i)?.[1]
  const a=flow(x.s),y=same.find(z=>flow(z.s)),b=y&&flow(y.s)
  if(a&&b&&Number(a)!==Number(b)&&context.includes('[C41]'))add('V53',[cat,y,x],'目錄附件'+no+'列作流向圖，PDF 平衡圖水量 '+b+'，另附同號圖檔為 '+a+' m³／日。請核版本、補正附件'+no+'並重新檢附，明確區分申請與設計工況。')
  if(complete&&a&&b&&Number(a)===Number(b)&&context.includes('[S44]'))add('V54',[cat,y,x],'目錄附件'+no+'列廢水流向圖，PDF 與同號單圖均為平衡示意圖，水量均為 '+a+'。請另附各項用水來源、廢水產生、處理及最終去向的獨立流向圖，按實際申請值標示，並修正附件對應。')
 }
 if(complete&&context.includes('[H40]')&&index.length&&!index.some(x=>/肥分使用計畫書|施灌地清冊/.test(x.s))){
  const letters=all.filter(x=>/核定本/.test(x.s)&&/施灌地號|肥分使用者|沼液沼渣施灌量/.test(x.s))
  const first=letters.find(x=>/施灌地號詳如計畫核定本/.test(x.s))
  const end=letters.at(-1),next=end&&end.d.pages[end.d.pages.indexOf(end.d.pages.find(p=>p.ref===end.ref))+1]
  if(first&&(!next||/農田|水利/.test(next.text)))add('V55',[...index,...letters,...(next?[next]:[])],'函註「施灌地號詳如計畫核定本」，'+(next?'後續頁已切換至水利函件':'此函已到該檔末頁')+'，目錄未另列核定本。現有函文無法核對全部施灌地，請指明全本頁次，未另附時補送完整農地肥分使用計畫書及核定附件。')
 }
 if(complete&&context.includes('[S41]')&&index.length&&!index.some(x=>/照片|相片|實景/.test(x.s))){
  const imgs=all.filter(x=>x.pixel.ink>=5&&x.pixel.panels.length)
  if(imgs.length&&imgs.every(x=>/身分證明|主管機關或目的事業主管機關|畜禽飼養登記|附近相關位置圖|衛星圖|核定公文/.test(x.s.slice(0,80))))add('V59',[...index,...imgs],'已逐頁掃描 '+all.length+' 頁，彩色紋理候選 '+imgs.length+' 頁的標題均對應證明文件或位置圖，目錄亦未列現況照。請補各處理單元及水電表、放流口與告示牌遠近照，含場界和落水實景。黑白、小圖及無圖說者仍須核對。')
 }
 const maps=all.filter(x=>x.pixel?.panels[0]?.n>145&&/位置圖|地圖|Google|經緯度|[12]\d\.\d{4,}/i.test(x.s))
 if(maps.length&&context.includes('[G40]'))add('V56',maps,'定位到大範圍圖像區，主要區塊中心為'+at(maps[0].pixel.panels[0].box)+'。請追蹤管線而非圖上定位箭頭，核放流槽、各轉折及落水點的 TWD97 與水流方向。')
 if(complete&&context.includes('[M40]')&&index.length&&drawings.length){
  const water=drawings.filter(x=>/污泥|原水|放流|厭氣|曝氣/.test(x.s))
  if(water.length&&!index.some(x=>/跨介質|空氣|廢棄物|污染流向示意圖/.test(x.s)))add('V57',[...index,...water.slice(0,4)],'目錄與實際水處理圖比對，讀到 '+water.length+' 頁含處理或放流單元的圖說。未配對全場跨介質圖，請另核空氣、水、廢棄物、毒性及關注化學物質各流向及 EMS 上傳。')
 }
 if(complete&&context.includes('[A05]'))for(const x of all)if(/給排水.{0,8}兼作架空管線/.test(x.s)&&/供.{0,10}使用/.test(x.s)&&!all.some(y=>/非屬.{0,12}水利設施|認定函文/.test(y.s)))add('V58',[x],'所附函主旨為給排水路兼作架空管線使用，尚無法對應承受水體之認定。請另附農田水利管理機關認定函，核對渠道、搭排或管線使用範圍。')
 return '【P0.8.5 本機圖面及跨頁比對】\n'+(out.join('\n')||'沒有新增可判斷的差異。')+'\n彩色區塊、標記位置均為自動估計，不證明現場符合。'
}

const actions5={
 R01:'請在衛星或地籍底圖描出放流槽出口至實際受水體落水口的完整管線，逐段標流向，區分定位引線與管線。',
 R02:'請在同一圖上補齊放流槽出口、每一轉折點及最終落水口的 TWD97 平面座標，並核對主表。',
 R03:'請補拍管線末端實際落入最終承受水體的銜接實景，同框顯示管口與水體的相對位置並標水流方向。',
 R04:'請核准確放流口座標，檢附放流口定位照片與承受水體現場照，確認排放位置及銜接。',
 R05:'請補放流口及告示牌各自的近、遠照，標明周界、放流口和承受水體的相對位置，核實場內外。',
 R06:'請補場區配置及座標圖，標出場界、周遭環境與實際放流口，另附現況照確認放流口位在界內或界外。',
 P01:'請整合場區大門、聯絡道路、作業區、水處理設施及實際放流口位置，補足場內與外部位置對應。',
 P02:'請整合場區與處理區配置，標出主要道路、大門、各作業區、採樣口、前處理、處理設施、放流及緊急放流、雨水或逕流出口、貯留、稀釋、污泥貯存及處理位置，不適用者說明。',
 P03:'請以場區為中心補二公里範圍、地形、方位、主要道路、建築與地標、承受水體流向，標出管末位置並附實景。',
 S01:'將放流水採樣標示由最終沉澱池修至實際放流池或放流口，核對實際取樣位置並同步修圖。',
 S02:'請依實際設備編號修正採樣位置示意圖，分列原水、處理後放流水及適用支線的採樣點，勿用平衡圖代替。',
 S03:'請增繪處理後端至放流口、採樣點及相關設施的動線平面圖，標出人員進出道路及平台，補現場照片說明採樣作業的安全可達性。',
 S04:'請在回收分支標出實際回收水採樣點，與計量表及放流水採樣位置分開。',
 M01:'請逐類對應電表與進流、回收及放流水表現場照片，補足未辨明的表別與前後管線。',
 M02:'請補拍專用水表全景，在圖上標明前後端管線、延伸方向、供水用途、連接設備及最終去處。說明表周疑似積水的來源、原因與排水去向，現場確認是否有滲漏。',
 M03:'請附各廢水處理單元現況、水表及電表照片，將表號連結至位置及用途。',
 D01:'請補正並重附該編號附件，統一目錄、圖檔與正文，區分設計值與申請量。',
 D02:'請另繪用水來源及廢水產生、處理、各股分流與最終去向圖，以申請量計，勿僅附平衡圖。',
 D03:'請補足水質水量與各處理單元功能計算，列設計基準、負荷、處理效率及停留時間。',
 D04:'核對施灌地清冊與核定內容，請提供完整核定農地肥分計畫及附件，不能僅以核准函替代。'
}
function manifest5(docs){
 return docs.map(d=>({hash:d.hash,pages:d.pages.map(x=>x.ref)}))
}
function interpret5(docs,payload){
 if(payload.version!=='P0.8.5'||!Array.isArray(payload.items)||payload.items.length>150||JSON.stringify(payload.sources)!==JSON.stringify(manifest5(docs)))throw Error('版本、檔案內容、順序或頁次與本案不符')
 const refs=new Set(docs.slice(1).flatMap(d=>d.pages.map(x=>x.ref)))
 const lines=payload.items.map(x=>{
 if(!Object.hasOwn(actions5,x.code)||typeof x.fact!=='string'||x.fact.length<8||x.fact.length>480||/[\r\n\x00-\x1f]/.test(x.fact)||!Array.isArray(x.refs)||!x.refs.length||!x.refs.every(r=>refs.has(r)))throw Error('請核圖證編號、原頁與觀察內容')
 return '['+({R:'J',P:'K',S:'X',M:'N',D:'Y'}[x.code[0]])+x.code.slice(1)+'] '+x.refs.join('、')+'｜〔'+x.code+'〕'+x.fact+'　'+actions5[x.code]
 })
 return '【P0.8.5 外部讀圖紀錄與規則建議，另列於本機結果之外】\n'+lines.join('\n')
}

const forest6={"labels":["其他","位置底圖","場區或設施平面","水流及平衡圖","設施實景","含表計實景","含告示牌實景","含告示牌與表計"],"trees":[[8,400,[89,57,[119,58,[33,4,[28,7,[117,1,[32,4,[110,22,0,[118,0,[59,378,[73,3,0,[86,0,0,3]],2],3]],[82,48,[86,0,2,0],[59,70,[112,4,0,3],[5,637,0,[125,17,3,0]]]]],[12,4,3,2]],1],[55,117,3,2]],[9,35,[84,1,[104,18,[58,6,0,[57,37,0,3]],[44,280,2,0]],[56,33,[18,0,2,3],3]],0]],[19,69,[21,0,[13,182,[84,4,[131,0,[9,8,0,[8,35,3,0]],3],[51,158,2,3]],0],2],3]],[25,541,[29,130,[94,97,[61,61,4,0],[18,119,4,6]],[128,25,[4,297,[0,260,1,5],1],4]],[103,559,[71,288,[25,690,[12,146,7,[73,210,4,5]],[110,53,[46,24,6,0],[13,1006,[82,139,1,[33,1,[92,337,5,[113,15,5,4]],7]],[126,113,[51,115,4,5],6]]]],[130,110,1,[129,120,4,5]]],1]]],[15,3,[15,1,[28,10,[47,390,[111,0,[61,109,[88,0,[12,0,0,[90,32,[50,138,0,[43,185,3,0]],0]],[109,32,0,2]],[106,1,[61,181,0,[120,1,[82,30,3,0],3]],2]],3],[117,1,[53,285,2,[99,139,[90,57,[119,132,[63,43,[99,52,3,[19,3,0,0]],2],[67,1,3,0]],[29,96,[99,123,0,[3,181,[122,23,0,3],0]],[64,17,0,3]]],0]],[127,12,[10,21,3,0],0]]],1],3],[1,664,[23,21,[44,215,[13,48,3,[24,13,[3,191,2,3],0]],[79,54,2,[2,295,[59,130,0,3],0]]],3],[8,680,[93,66,[81,145,[45,34,1,[3,345,[23,35,0,1],0]],4],[128,33,[65,296,[122,392,[89,79,[93,181,4,1],6],0],[14,572,7,4]],0]],[94,478,[18,138,[73,365,[90,36,0,[73,232,[47,824,[125,126,[10,212,4,7],5],7],[77,3,[76,152,5,4],[89,81,4,7]]]],[15,413,1,4]],[22,109,[89,44,6,[130,94,5,0]],1]],1]]]],[103,101,[33,41,[89,61,[97,9,[35,75,[129,41,[117,2,[49,336,[35,56,[28,63,[108,0,[57,34,0,0],[24,6,2,0]],[86,155,1,0]],[37,317,2,0]],[114,5,[129,18,[61,260,[111,0,0,3],3],2],3]],3],[107,1,[116,3,[106,72,[61,152,[120,139,[90,39,0,0],[74,13,3,0]],[26,4,2,0]],1],[3,181,3,0]],[75,2,2,3]]],[127,14,[84,36,3,1],[32,279,2,0]]],[24,1,[127,2,[53,265,4,0],3],2]],[105,18,[33,4,[131,1,[0,391,[9,17,0,[129,77,[24,9,[49,336,[106,0,0,3],0],[48,121,3,0]],0]],[86,18,0,1]],[5,527,0,3]],3],[56,42,6,4]]],[115,3,0,3]],[103,459,[29,111,[19,109,0,[126,4,4,6]],[73,221,[95,420,[49,227,5,[95,264,[88,132,[69,6,[49,375,4,7],4],7],5]],[100,60,6,1]],[111,23,[128,29,[87,15,5,7],[75,1,5,4]],[64,16,1,4]]]],[36,26,[92,630,4,1],6]]],[17,135,[27,6,[117,18,[117,0,[61,164,[11,22,[126,0,0,[5,463,[92,0,0,3],0]],[100,65,[59,171,[11,57,[67,8,[8,3,3,0],3],0],[61,133,[79,44,0,3],2]],[84,1,[120,127,0,[47,630,3,[110,68,[5,696,3,0],0]]],2]]],[82,48,[129,19,[49,404,0,3],2],[29,121,[90,99,[64,9,0,3],0],3]]],[42,73,[51,90,2,3],0]],2],[2,368,3,[93,92,0,1]]],[72,208,[25,132,[29,8,[102,132,[128,0,3,0],0],[23,21,2,3]],[19,149,[18,1,0,2],1]],[7,912,[93,148,[76,127,0,[18,62,[123,22,1,0],6]],[28,197,[88,62,[0,435,4,[92,562,6,4]],[31,433,[91,99,7,0],4]],1]],[92,753,[90,31,[115,12,[80,62,0,1],6],[43,225,[111,24,4,1],[40,11,[28,219,[118,70,[89,130,[62,103,5,4],4],7],1],[40,15,4,7]]]],[99,159,1,0]]]]],[8,184,[85,2,[20,10,[33,3,[110,19,0,[109,111,[17,119,[74,2,[44,166,[67,15,[57,41,[125,0,0,3],2],3],[117,6,[56,88,[87,1,0,0],[73,19,0,2]],3]],[72,40,2,[20,0,[124,1,[59,491,3,0],2],3]]],[72,73,2,[4,170,[87,6,0,3],1]]],0]],[0,139,[76,2,[11,220,3,2],2],0]],[102,65,2,3]],3],[29,240,[27,18,[95,41,[97,7,[19,161,0,[125,10,0,1]],4],[72,424,[92,510,7,6],[32,110,0,4]]],[19,596,[61,107,[36,16,0,5],[11,696,4,7]],1]],[37,152,[37,86,[68,117,[0,470,[8,762,[114,202,5,0],[130,35,4,6]],1],1],[15,385,4,[119,35,1,5]]],[19,877,[11,359,0,[19,130,[23,36,[123,108,6,4],7],[91,23,4,[124,117,4,5]]]],[122,542,[30,0,5,4],1]]]]],[94,93,[125,2,[35,61,[105,1,[86,237,[61,100,[97,1,[6,6,[38,2,[67,2,[130,19,0,[47,319,0,0]],[60,5,0,2]],3],0],[50,170,2,0]],[5,733,[5,565,[112,82,[108,1,[131,0,[13,75,0,0],3],2],3],[4,120,[57,51,[123,0,0,[116,14,3,2]],2],0]],[122,551,0,[130,204,0,1]]]],5],7],[58,6,[1,357,2,[48,79,[89,39,2,4],0]],[66,4,3,0]]],[8,347,3,[103,178,[123,180,0,[109,45,1,5]],4]]],[1,943,[1,591,[10,6,3,2],0],[103,422,[50,198,[7,929,[43,160,[76,90,0,1],0],[11,483,[122,387,1,6],4]],[53,429,[90,43,0,[9,250,6,7]],[51,156,[76,31,[43,392,5,6],4],[47,814,[63,38,[81,68,5,1],4],[94,287,[44,228,6,5],[18,4,7,4]]]]]],[41,237,[52,9,4,1],[82,419,6,7]]]]],[9,388,[7,731,[97,33,[61,135,[7,100,[33,2,[23,1,[55,157,[15,239,[39,0,[104,55,[91,0,0,2],[19,6,2,0]],3],1],2],[46,49,0,3]],[31,78,2,3]],0],[100,79,[56,54,[5,310,0,[55,40,2,3]],[2,739,[114,20,[112,63,[82,118,2,0],3],2],1]],[51,209,[7,60,[2,316,0,3],[130,58,3,[5,769,0,4]]],[82,118,[84,7,0,3],0]]]],[26,10,3,2]],[25,728,[106,55,[15,387,[101,32,0,4],1],[4,233,1,[8,575,7,4]]],[50,204,[126,29,5,[123,50,0,6]],[100,145,4,[108,3,4,6]]]]],[22,35,[88,0,[41,26,1,4],[95,140,[43,258,[6,278,4,[74,41,7,4]],[32,53,[88,110,5,[71,112,4,7]],4]],[79,57,6,[0,329,7,5]]]],1]],[93,266,[17,444,[17,84,[117,2,[27,37,[78,0,[91,0,[97,2,[110,7,0,[37,27,[90,83,[56,93,0,0],0],[32,0,0,2]]],[67,5,0,3]],2],[20,0,0,3]],1],[46,101,3,0]],[119,64,[2,573,[54,17,[108,0,[85,0,[67,12,0,3],[89,27,2,3]],2],[110,71,2,[4,64,0,3]]],[73,226,[95,103,[106,35,0,[26,211,0,[26,338,1,[18,42,[104,112,4,7],5]]]],6],[43,220,4,[17,358,5,7]]]],[2,413,[79,35,2,[76,32,[72,69,2,3],0]],0]]],[113,37,[1,760,3,[1,980,0,1]],[83,54,0,[109,72,[48,88,0,[45,111,1,6]],[40,20,4,7]]]]],[22,78,[96,574,[47,411,1,[21,182,[43,302,[3,807,[27,36,7,4],4],[7,921,4,5]],[20,749,5,6]]],1],1]],[9,275,[62,78,[87,3,[95,35,[73,179,[130,28,[80,37,[16,38,[97,1,[61,119,[13,48,0,[110,22,0,3]],2],2],1],[32,1,0,[110,79,[50,136,2,0],3]]],[87,0,[100,71,[118,0,[18,5,[129,83,[56,55,3,0],3],1],3],[120,98,0,[120,136,0,[110,66,3,0]]]],[35,4,3,2]]],4],[81,12,[9,152,6,[19,990,4,1]],0]],[45,74,0,[116,1,3,[109,98,[4,54,2,[112,293,4,0]],1]]]],[19,47,[52,106,[13,182,[129,21,[117,2,[55,54,[79,67,3,0],0],3],[5,819,[45,115,[46,41,3,2],3],0]],[72,120,[102,34,0,2],0]],[122,535,0,1]],[41,22,3,[90,54,0,4]]]],[41,82,[94,409,[79,84,[30,0,[8,762,[99,59,5,0],4],[127,2,1,[7,944,4,6]]],5],1],[77,4,[15,563,[100,106,[86,7,[125,9,[92,587,5,0],1],[23,220,4,5]],[19,749,[3,909,7,[6,226,6,4]],5]],6],[47,391,7,4]]]],[15,27,[114,1,[29,119,[61,92,[15,22,[107,1,[63,14,[17,9,0,[89,16,[63,0,0,3],0]],0],[53,226,2,0]],2],[0,75,[130,72,[112,16,[111,0,[55,58,[83,5,0,[57,0,0,[62,103,3,0]]],0],3],[43,181,3,[17,44,[59,235,[67,7,0,2],2],2]]],3],[89,69,[113,9,0,[12,6,3,0]],0]]],[130,81,3,1]],[89,67,[48,78,[92,140,[1,389,[80,51,[65,171,0,2],3],[17,101,3,2]],0],[35,42,0,3]],[79,75,3,0]]],[102,128,[26,27,[81,188,3,4],[59,195,[3,495,0,6],[2,382,2,0]]],[73,205,[25,620,[115,6,[92,193,1,[115,0,0,7]],[130,67,1,[4,785,[17,718,6,4],0]]],[110,28,0,[65,75,[55,133,1,0],[19,851,[90,177,[103,120,[53,679,4,6],4],7],[31,13,5,[94,528,[82,261,6,4],1]]]]]],[41,225,[8,749,5,[94,103,4,[37,222,1,[80,60,1,5]]]],[3,941,[71,211,[38,599,7,4],4],[23,307,5,6]]]]]],[8,540,[97,21,[35,105,[32,1,[61,79,[28,8,[8,431,[83,3,[78,0,[112,21,0,[12,1,0,[82,11,3,0]]],3],0],[55,87,6,0]],1],[35,7,[112,633,[90,45,[86,0,[90,36,[109,43,[50,216,0,3],0],[102,51,2,0]],3],[102,124,[8,81,[2,252,0,[6,7,0,3]],0],0]],1],[87,0,0,[113,3,0,2]]]],[92,88,[19,40,[131,0,[31,124,[111,0,[90,63,2,[59,295,0,2]],3],[80,67,3,0]],3],3],[6,75,[97,15,0,[19,14,0,3]],[38,106,4,7]]]],[87,5,2,[104,90,[74,36,3,0],0]]],[29,101,3,2]],[103,591,[94,482,[25,355,[14,686,[32,46,0,4],6],[120,14,[10,7,[80,103,1,[113,16,0,7]],5],[92,531,[88,160,[125,100,4,5],7],[51,165,[6,206,6,[91,18,[11,680,5,4],5]],[7,957,[127,33,4,5],7]]]]],1],1]],[7,650,[97,104,[87,0,[35,99,[29,478,[59,140,[32,2,[60,7,[54,1,[63,1,0,3],0],[65,178,0,[51,87,3,[79,74,[43,251,0,0],0]]]],[35,25,[8,18,2,0],0]],[43,166,3,[113,92,[90,79,[89,48,[126,0,[55,101,0,0],[26,15,0,3]],[53,529,0,[80,132,0,3]]],[26,61,0,[13,180,3,0]]],1]]],[62,29,1,[117,1,0,4]]],2],[76,8,[112,58,[80,69,[12,13,[14,45,3,[109,98,0,2]],2],[120,23,[97,1,0,[72,154,0,2]],[84,57,3,0]]],[3,124,2,[7,144,3,0]]],0]],3],[88,0,[15,323,[19,60,0,[110,93,1,[53,692,4,0]]],[128,2,1,6]],[4,845,[95,292,[125,119,[95,197,[49,260,[79,80,0,5],[7,967,[111,11,[44,227,[96,136,4,6],7],4],[108,41,[98,27,4,5],[48,100,5,7]]]],6],[116,16,6,5]],[92,738,[27,59,6,5],1]],0]]],[6,95,[19,61,[115,5,[61,94,[96,384,[55,131,[106,4,[99,55,[27,8,[14,95,[129,13,0,[57,12,3,0]],[120,15,2,0]],3],0],[55,62,[65,8,0,2],0]],[35,13,0,2]],1],[44,270,[33,2,[25,137,[120,82,[127,2,[107,14,[51,107,[129,5,0,2],[31,46,0,0]],2],[55,200,3,0]],[5,710,[15,18,3,2],[57,38,0,[31,47,1,3]]]],[19,6,0,[31,52,0,[12,38,3,0]]]],[55,108,3,2]],[24,7,0,[89,74,3,0]]]],3],[1,691,[50,208,0,3],[6,80,[8,522,[73,11,6,0],1],[41,188,1,4]]]],[25,325,[105,165,0,[75,187,6,1]],[111,95,[26,938,[95,243,[72,484,[88,134,[61,68,5,[92,322,5,[88,30,[96,181,4,[67,176,6,4]],[96,89,4,[116,8,7,4]]]]],7],[111,18,[90,182,5,7],[56,33,1,[90,58,5,4]]]],[48,65,[24,93,1,6],5]],[11,720,1,4]],1]]],[93,247,[87,1,[35,70,[25,464,[125,12,[2,351,[39,0,[84,1,[86,0,[62,81,[125,0,[112,151,0,0],[80,86,3,0]],[119,90,[60,27,0,0],[30,1,3,0]]],3],[100,54,[19,6,2,0],[26,33,3,[53,576,0,3]]]],3],[29,388,0,[102,447,0,1]]],[58,9,1,0]],[98,2,[11,331,[53,247,1,0],[59,167,5,4]],[68,84,[91,12,6,[35,24,5,7]],4]]],[85,8,2,4]],[120,50,[53,285,0,[97,0,0,[48,54,[128,0,2,1],[38,226,[7,26,0,3],[88,55,4,7]]]]],[81,1,[53,406,2,3],[30,21,[68,58,4,7],0]]]],[103,531,[94,465,[123,8,[67,251,5,1],[18,87,[6,242,4,[55,111,[95,42,4,5],[123,212,7,5]]],[75,112,6,5]]],1],1]],[83,47,[35,176,[13,41,[17,2,[89,22,[130,13,0,[25,1,0,3]],[89,37,[49,449,[62,84,0,[1,338,2,3]],3],[53,576,[99,88,[103,4,0,[93,9,2,0]],0],[46,86,[104,0,[80,134,0,[130,83,0,3]],3],0]]]],3],[109,99,[120,2,[27,29,0,1],[35,69,[79,32,[110,22,0,[131,7,[14,62,[4,2,3,2],2],1]],[23,16,[87,3,[13,186,[9,5,0,[97,3,3,0]],[89,42,[127,1,0,3],0]],[74,8,3,2]],3]],[29,61,[44,240,3,[104,21,2,0]],2]]],[25,642,0,1]]],[125,2,[113,6,3,[3,147,2,0]],3]],[92,749,[103,84,[83,98,0,[23,261,4,6]],[96,398,[8,935,[122,28,[66,7,5,7],[125,124,[110,28,0,[26,624,[115,181,[82,586,[8,548,7,4],7],6],[61,132,[9,363,6,5],4]]],5]],[113,98,1,6]],1]],[4,739,1,[75,294,0,1]]]],[84,13,[117,0,[39,0,[61,101,[84,5,[87,0,[77,0,[100,49,[84,0,0,[109,14,0,3]],0],2],[110,49,2,0]],[54,2,2,0]],[2,280,[120,73,[57,39,[26,1,[32,6,[62,78,0,[55,64,[92,107,3,0],0]],3],[99,33,[72,91,2,0],3]],[109,58,2,0]],3],[24,23,[30,0,[4,87,[5,603,[56,35,[47,314,0,3],0],3],0],0],1]]],[28,1,3,0]],[59,438,[25,18,3,2],0]],[26,53,[125,1,[95,0,[23,5,[97,0,0,3],4],[18,5,3,0]],[112,199,[103,23,3,0],[6,199,0,6]]],[8,344,[72,113,2,[92,806,0,1]],[93,424,[61,96,[62,63,[37,174,[67,272,[92,390,1,6],[4,784,1,0]],[50,136,0,[12,140,5,7]]],4],[21,428,[32,159,[42,58,4,[91,29,[51,160,5,[126,25,7,[84,290,4,7]]],5]],4],1]],1]]]],[19,24,[96,359,[35,65,[61,147,[16,98,[117,3,[100,39,[109,32,[97,0,[20,0,[119,8,0,[130,24,0,3]],[57,8,0,3]],2],[17,181,[25,98,[100,25,2,0],3],0]],[97,2,[109,65,[130,44,[79,31,[89,26,0,2],0],[102,43,[8,41,3,0],0]],0],[94,7,3,0]]],[79,114,[131,0,2,3],0]],4],[42,89,[82,62,[129,24,[80,60,0,[3,137,3,0]],[27,2,[51,120,2,[124,10,3,2]],3]],[119,38,[119,14,0,3],[130,35,3,0]]],[93,106,0,1]]],[48,80,2,[58,4,0,[71,32,3,0]]]],1],[103,70,[8,200,[104,80,[129,2,0,[25,141,3,2]],0],[8,489,[76,173,0,[56,38,6,0]],[48,22,4,1]]],[21,417,[29,632,[59,91,1,[21,276,[44,176,4,[19,126,[64,13,5,7],[35,1,[114,105,[51,116,4,[103,356,5,4]],[104,278,5,6]],[47,885,[81,0,7,[47,480,7,4]],5]]]],[74,223,6,5]]],1],[43,348,1,0]]]],[9,283,[12,2,[32,1,[106,27,[104,0,[67,4,[65,179,[65,103,0,[73,8,[51,96,2,[123,2,0,3]],0]],[45,80,[92,76,0,3],[57,33,0,[89,42,[92,79,3,[3,120,2,0]],[65,346,[110,79,0,0],0]]]]],2],[25,20,0,[107,0,3,0]]],1],3],[34,4,[58,17,[130,27,[77,145,[28,4,[117,0,[55,41,[60,2,0,2],[85,47,[2,222,[123,4,0,2],0],[103,58,0,6]]],3],1],4],[13,243,[114,20,[55,120,[96,28,[64,0,[49,334,3,0],3],0],2],[47,624,2,[117,4,0,3]]],[9,238,[92,76,[115,0,[9,0,0,[38,20,[46,33,2,3],1]],3],[97,26,[101,57,[18,2,[90,46,0,0],[67,271,3,0]],1],3]],[90,104,4,7]]]],0],3]],[103,545,[71,429,[59,120,1,[21,207,[36,85,[61,87,[39,75,5,7],[10,203,[131,60,[80,65,4,[63,44,[28,1,5,6],4]],0],[67,152,[25,818,7,4],5]]],[99,106,4,[24,74,7,4]]],[129,52,5,6]]],1],1]],[19,63,[96,253,[18,3,[40,5,[95,2,[117,7,[99,86,[65,177,[110,21,0,[37,4,[50,179,[129,44,0,3],[79,35,0,0]],[79,34,2,[92,66,3,0]]]],[90,43,[35,12,[1,326,[17,15,0,3],3],2],[127,1,[96,5,[13,32,0,0],2],[51,126,[97,0,0,2],3]]]],[29,336,[77,6,[106,0,[63,56,[60,20,0,0],[110,43,2,0]],[100,139,0,[2,332,3,0]]],[122,20,0,3]],[114,81,1,0]]],[128,0,[47,574,2,3],0]],[117,4,2,3]],[108,253,[75,0,5,4],7]],3],[122,431,1,0]],[103,55,[1,651,3,[68,99,[80,34,1,0],[90,38,1,4]]],[9,559,[21,546,[112,24,[8,689,6,5],[26,619,[106,225,[123,15,[88,27,4,7],[92,362,5,[83,321,4,7]]],6],[62,117,[15,348,[43,261,4,6],5],4]]],[119,132,1,0]],[78,157,[36,17,1,[73,240,5,6]],[44,165,4,6]]]]],[85,1,[93,139,[85,0,[117,14,[125,34,[117,6,[102,118,[117,0,[118,0,[32,0,[58,8,[129,25,0,0],[55,113,0,2]],[90,23,2,[55,98,0,2]]],[59,350,3,0]],[122,82,3,[129,98,2,0]]],[28,24,0,1]],[27,22,3,[29,204,2,0]]],1],[13,535,2,0]],[83,17,[115,3,[25,482,2,1],3],0]],[104,159,[16,11,0,5],[98,7,[25,982,5,1],[126,9,[86,3,6,5],[122,607,[64,11,[72,482,6,4],4],5]]]]],[7,476,[128,0,3,0],[103,413,[4,640,[37,635,[65,160,[69,41,[109,23,6,0],1],[122,350,[74,202,[20,93,7,4],[51,162,[3,741,7,5],4]],[44,202,5,[10,45,0,6]]]],[108,142,4,[56,55,4,7]]],0],[74,55,[94,191,4,7],1]]]],[6,61,[34,1,[33,8,[55,116,[18,0,[20,0,[97,1,[13,115,[12,1,[31,36,[61,270,[67,1,0,3],3],2],[93,64,3,0]],[55,39,[17,79,2,0],0]],[101,0,[48,22,2,[127,1,0,3]],3]],[51,166,[94,9,3,[92,75,2,0]],0]],[44,140,[12,107,0,1],[49,390,[96,31,3,6],0]]],[0,86,[109,23,0,[62,67,[26,8,0,3],2]],0]],[57,38,3,[2,252,2,0]]],[89,74,3,0]],[94,464,[74,152,[27,34,[29,134,[93,389,0,6],[102,366,1,7]],[75,91,[10,207,[106,329,[124,38,[62,69,5,[48,90,4,[112,211,7,1]]],4],[79,71,0,6]],5],1]],[95,250,[123,37,[4,71,[8,768,[3,604,4,7],1],4],[62,66,5,[33,2,[125,122,[57,22,[50,262,5,4],4],5],7]]],[51,135,6,[71,280,5,1]]]],1]],[93,95,[17,158,[15,4,[129,14,[49,418,[77,1,0,[119,1,0,3]],[3,140,[100,57,0,3],0]],[2,333,[100,59,[120,9,0,[108,2,[92,24,2,[120,21,0,3]],2]],[43,362,[100,184,[37,18,[60,30,[112,126,0,[55,76,0,3]],2],2],3],[56,64,3,0]]],0]],[78,0,[86,1,2,0],[1,428,3,0]]],[3,392,[25,49,[9,32,3,[73,62,0,4]],[18,3,[92,186,[29,259,[67,1,[25,344,2,0],0],0],0],1]],[6,6,1,0]]],[103,536,[25,222,[15,274,[106,8,0,1],[62,43,1,6]],[38,18,[71,180,[53,322,0,[61,82,6,4]],1],[51,163,[42,59,[25,742,[100,100,5,7],[9,197,6,[92,343,5,4]]],[106,327,5,6]],[47,857,[11,470,7,[103,344,4,[15,245,7,4]]],[25,885,5,7]]]]],1]],[6,201,[35,41,[19,71,[105,1,[32,2,[28,14,[32,1,[62,42,[59,34,[65,23,0,[94,1,0,[83,5,3,0]]],0],[8,64,[118,0,[110,43,[46,41,0,3],[9,15,0,0]],[84,8,3,0]],[76,10,0,[9,31,0,3]]]],[93,6,2,0]],[104,9,1,0]],[3,127,[15,0,[82,79,3,0],2],[87,1,[104,7,[7,65,0,3],0],3]]],1],[120,0,[84,112,0,6],[83,105,[119,84,[125,5,3,1],0],[81,8,[106,138,[92,334,5,4],[38,18,6,5]],[7,768,6,7]]]]],[119,16,[7,597,[95,0,0,2],[35,145,4,[46,2,7,1]]],[46,102,[1,645,[46,50,[8,27,3,[110,106,2,[110,126,3,0]]],[27,36,3,0]],[11,492,0,4]],0]]],[92,753,[7,940,[127,26,4,5],[128,8,[90,52,1,5],[21,105,[35,15,4,[114,317,7,5]],6]]],1]],[17,152,[15,6,[29,215,[17,102,[117,2,[108,2,[10,6,[90,61,[123,2,[61,278,[111,0,[103,4,0,0],[5,299,3,0]],3],[49,318,[3,78,2,[103,1,0,0]],[120,124,[32,3,0,3],3]]],[43,366,0,[46,67,0,[46,74,3,0]]]],0],2],[66,0,0,3]],[57,28,0,[47,556,[4,65,2,0],3]]],1],[4,79,[19,1,[99,53,2,0],3],0]],[82,204,[29,51,[26,6,[102,126,3,0],[57,5,2,[107,17,6,3]]],[62,87,[83,0,[99,43,[27,9,1,0],2],[81,39,0,1]],2]],[73,202,[7,788,[26,394,[26,295,0,[43,327,0,7]],[108,4,[3,904,1,[56,79,0,4]],6]],[96,13,[69,114,0,6],[92,717,[93,394,[19,878,4,[66,6,5,4]],[124,110,5,6]],1]]],[98,5,[15,330,5,1],[38,383,[41,110,1,[29,209,[130,106,7,1],[109,38,4,5]]],[71,131,7,4]]]]]],[17,77,[121,2,[110,16,0,[118,0,[41,7,[106,28,[91,0,[84,0,[110,61,[61,84,0,[110,46,[6,15,3,0],0]],[110,106,[60,16,0,[61,146,0,0]],0]],[52,65,3,0]],2],1],2],[92,148,3,0]]],3],[6,182,[93,21,[26,24,[19,35,[94,7,2,[15,10,0,[127,2,2,3]]],3],[1,355,[15,32,[108,0,0,2],2],[99,19,[1,891,0,1],[59,156,0,[3,181,[106,6,2,3],0]]]]],[19,530,[77,58,[103,225,[97,87,[26,250,[100,187,0,[102,171,[52,90,3,0],0]],[110,67,0,[37,357,6,4]]],2],[111,13,[63,65,[60,28,5,4],7],0]],4],[103,201,[83,101,[98,0,0,1],[65,135,6,[119,27,7,[64,5,5,4]]]],4]]],[9,724,[94,534,[90,44,[60,13,1,6],[7,927,[127,30,4,5],[94,171,[101,4,4,[64,20,5,4]],[106,13,[75,1,4,7],[126,86,1,5]]]]],1],1]]],[7,855,[7,818,[35,449,[97,10,[97,5,[103,184,[79,44,[62,123,[73,0,0,[79,34,[97,0,[120,63,0,2],[124,0,3,2]],[5,386,0,[46,22,3,0]]]],2],[6,151,[23,204,[109,12,0,[61,100,[42,42,0,0],[90,64,0,0]]],[90,49,0,4]],6]],[51,201,4,7]],[53,367,0,[122,157,3,0]]],[25,83,[117,1,0,3],[81,5,2,7]]],3],[83,97,1,4]],[36,25,[16,95,[110,83,[77,0,[12,87,0,[49,212,6,[108,17,5,4]]],1],[26,279,[66,6,5,0],4]],[47,872,1,5]],[18,49,[73,61,0,[55,110,[33,0,[38,394,[63,41,5,4],4],7],[51,159,5,[102,471,4,7]]]],6]]],[25,336,[30,10,[117,2,[16,158,[10,160,[105,0,[77,0,[90,51,[126,0,[87,0,[61,185,[120,105,0,0],3],2],[89,27,[51,47,0,3],[49,335,[1,344,0,0],[119,99,3,0]]]],[28,21,[76,7,[37,18,[9,14,0,0],[1,808,0,0]],[8,74,0,3]],1]],[31,27,2,[72,60,3,[107,2,0,[77,5,0,2]]]]],[97,1,[97,0,0,3],2]],6],1],[116,7,[51,113,2,3],[91,80,0,1]]],[11,302,[26,14,[46,54,[61,165,4,0],3],2],0]],[11,392,[8,818,[41,199,[123,367,[85,45,[99,33,[24,82,0,1],0],[78,14,6,0]],1],[60,11,7,4]],1],[111,134,[103,694,[19,143,[50,231,5,[121,3,7,[126,193,[18,1,4,6],1]]],[115,128,[61,76,5,[92,389,5,[127,31,[99,119,[55,132,4,[10,205,4,5]],[111,4,4,5]],5]]],[78,1,6,5]]],1],1]]],[9,98,[62,59,[35,56,[83,102,[86,1,[107,0,[88,0,[104,1,[13,363,0,[8,62,0,3]],[42,19,3,0]],[55,47,2,0]],[59,43,[14,4,0,2],0]],[6,64,[119,12,[86,97,0,1],[128,0,0,[7,349,3,0]]],1]],6],[65,152,3,1]],[97,91,[102,148,[17,167,[59,183,[43,182,3,[111,0,[57,9,[61,179,0,[89,42,3,0]],0],3]],[102,60,[10,0,2,[57,56,3,[122,52,0,2]]],[17,2,[13,1,0,[62,80,0,[52,64,0,3]]],[127,9,[74,4,[124,4,0,[15,4,3,2]],3],[82,43,2,0]]]]],[46,36,2,[118,2,[110,53,0,3],2]]],[7,517,0,1]],[102,86,2,3]]],[22,115,[29,209,[9,409,[5,577,[3,520,4,7],0],[30,11,[125,23,7,6],4]],[37,104,[74,219,[83,218,[95,319,[95,246,4,1],6],5],1],[11,359,0,[13,983,[125,124,[107,3,[113,27,5,4],[75,10,7,4]],5],[93,283,[110,127,[54,17,6,7],4],[118,177,5,4]]]]]],1]],[14,119,[78,0,[91,0,[108,2,[33,2,[85,0,[101,0,[28,3,[38,0,[61,136,[125,0,[108,0,0,0],[80,64,3,0]],[2,162,2,[67,1,0,3]]],[45,238,2,0]],1],[72,83,3,0]],[89,67,3,0]],[121,0,2,3]],2],[71,24,2,3]],[0,94,3,0]],[8,519,[19,52,[72,88,2,[105,0,[2,331,[106,4,[67,2,3,0],2],0],[0,191,3,[13,789,1,0]]]],[83,13,[35,45,0,3],[90,69,[18,65,0,[45,89,0,6]],[72,493,4,7]]]],[23,506,[70,11,[56,44,[3,911,[37,581,[59,87,1,[110,105,[7,871,7,0],5]],4],[128,218,6,0]],[29,71,0,[106,146,[99,110,[75,206,[102,397,[60,16,5,4],[26,276,[109,92,4,7],4]],1],[125,0,5,[90,134,7,4]]],[50,303,[44,247,5,1],4]]]],1],1]]],[103,146,[32,16,[25,622,[123,369,[96,1,[107,1,[32,6,[99,95,[59,297,[125,0,[65,122,[104,1,0,0],[14,11,0,0]],3],[123,12,3,2]],[58,8,0,[64,20,[57,31,[110,83,0,3],[44,282,0,0]],0]]],[87,0,0,3]],[96,0,[75,1,0,3],2]],[2,417,[90,34,[5,398,[31,2,0,2],3],[93,27,0,3]],[56,86,0,1]]],1],[98,0,[48,25,1,0],[123,102,6,4]]],[89,63,[47,447,[67,815,[79,52,[89,26,[104,30,0,2],3],0],4],[29,8,[87,4,[89,30,3,2],3],[2,690,2,[98,5,1,0]]]],[68,43,[85,4,0,3],7]]],[94,385,[8,938,[25,357,0,[8,836,[10,184,[19,122,[80,128,7,4],[37,62,[10,12,6,5],[18,48,4,[79,35,5,4]]]],[25,756,[14,833,7,4],5]],[62,100,5,4]]],[36,21,1,6]],[38,552,1,[93,431,4,6]]]],[15,34,[17,143,[27,3,[33,2,[29,118,[117,1,[61,251,[108,2,[90,64,[91,0,[60,16,[125,0,0,0],[99,64,3,0]],2],[94,0,0,[79,99,0,[106,0,2,3]]]],2],[45,70,3,0]],[121,0,[84,2,0,2],3]],3],2],[20,0,[112,463,0,1],[125,0,3,0]]],[23,3,[80,47,[24,23,2,0],[13,213,[72,872,3,0],0]],3]],[25,370,[1,586,[23,9,[79,56,2,0],3],[105,450,[93,347,[73,217,0,4],6],1]],[81,54,[93,125,[43,213,1,[83,132,0,6]],[125,122,[130,74,[126,109,[80,53,4,[119,4,5,[45,131,[90,164,[116,166,4,4],7],7]]],[6,193,6,[29,547,5,1]]],4],5]],[37,634,1,4]]]],[17,172,[85,3,[15,5,[27,30,[15,2,[89,74,[61,76,[120,22,0,[104,2,0,3]],[79,19,2,[84,0,[61,251,[59,157,[9,9,0,0],[43,170,3,0]],3],[48,41,[61,155,0,2],[102,165,3,0]]]]],[68,0,0,[6,18,3,0]]],2],1],[12,5,3,[102,51,0,[27,1,2,[112,109,3,0]]]]],3],[6,114,[2,375,[19,20,[48,90,[79,46,2,[99,138,0,2]],3],[23,18,2,3]],[30,78,[11,20,[25,676,3,1],[7,686,0,[112,349,[6,62,6,[38,237,1,4]],0]]],3]],[22,77,[92,811,[8,912,[15,748,[8,829,[12,103,[96,69,4,5],[125,156,[71,165,[91,11,[83,321,4,7],[44,197,4,7]],4],5]],[9,472,[59,143,[59,130,6,0],4],[61,167,5,4]]],1],[128,9,1,6]],[116,178,0,1]],1]]],[25,547,[35,41,[19,460,[85,2,[28,21,[125,23,[86,0,[32,10,[99,60,[106,3,[130,70,[119,50,0,2],3],[60,7,2,0]],[9,10,[88,0,0,2],[60,15,0,[56,36,3,0]]]],[59,98,3,[38,0,0,2]]],[24,16,[82,133,[78,0,[82,34,3,[49,419,0,3]],3],0],0]],1],1],3],[118,31,[13,953,[65,258,5,0],1],6]],[3,260,[115,1,[17,185,[117,2,[74,13,0,[79,102,0,2]],[127,18,3,[80,88,2,0]]],[76,1,[48,46,4,3],[24,14,2,0]]],[110,52,2,3]],[71,203,0,[39,91,1,4]]]],[108,9,[11,438,[73,98,[99,21,1,0],[20,779,1,6]],[36,1,1,[108,2,[9,430,4,[92,712,5,1]],5]]],[100,92,[75,26,[115,30,4,5],5],[83,151,4,[87,0,[116,95,[43,266,[97,2,1,7],[111,12,6,4]],[123,173,4,5]],7]]]]],[73,160,[17,249,[97,3,[117,37,[108,1,[97,0,[39,0,[27,29,[129,11,[89,22,0,[61,92,0,[48,61,0,0]]],[84,1,[2,120,2,[53,229,0,0]],[106,1,[50,237,2,0],3]]],[15,7,1,0]],[13,142,3,0]],[130,20,[80,30,2,[131,0,0,3]],[8,32,[82,83,3,0],2]]],[72,49,2,0]],2],[87,0,0,3]],[2,557,[24,2,3,[30,5,0,2]],[7,764,[24,100,0,[112,430,[75,0,4,[62,42,1,6]],0]],[62,52,[64,4,[76,59,1,6],5],[131,57,[114,102,[68,91,7,4],4],[82,322,1,0]]]]]],[21,374,[27,469,[15,570,[8,913,[109,96,[59,280,[21,249,[102,301,[72,410,7,4],4],5],5],[108,113,[128,26,[42,53,1,5],[124,82,0,7]],[15,464,7,4]]],1],6],1],1]],[24,14,[60,12,[25,4,[32,18,0,3],[17,390,[72,54,[5,326,[82,18,3,0],2],[74,161,[33,3,[27,3,[125,0,0,[4,48,0,3]],3],3],4]],[102,76,2,3]]],[44,211,[23,2,[29,41,[117,1,[79,35,2,[55,118,[26,9,[11,154,[90,34,[100,111,3,0],[90,64,0,0]],0],3],[63,35,0,2]]],[79,30,2,3]],[14,106,3,2]],3],[23,1,[89,42,[30,0,[62,78,0,3],2],[50,289,[61,116,[49,338,0,[89,70,[13,24,3,0],0]],[8,67,[6,7,0,3],0]],[96,6,0,[114,1,3,0]]]],[123,15,3,[129,101,[54,11,6,[112,180,3,1]],0]]]]],[94,456,[103,61,[28,50,[107,19,[6,60,0,[24,170,1,0]],1],1],[61,86,[62,44,6,[15,220,5,[49,295,1,7]]],[91,18,[83,512,[100,121,4,[124,136,[60,24,[92,562,5,4],7],[32,22,6,4]]],1],[119,45,[41,35,[14,841,5,1],4],5]]]],[9,145,0,1]]],[6,117,[97,46,[61,118,[84,26,[84,1,[84,0,[53,613,[56,49,0,[4,5,[62,60,0,[47,424,0,3]],0]],[45,203,[120,142,0,[110,58,3,0]],0]],[104,0,0,3]],[104,64,[90,75,[99,35,0,[72,52,[119,14,3,2],3]],0],2]],[3,761,[6,57,[23,13,[1,514,2,0],3],[83,10,1,[41,192,6,4]]],[22,163,[48,22,1,0],1]]],[46,88,[82,61,[46,28,[14,72,[79,36,[92,45,2,0],[123,3,[83,8,[93,14,0,[102,9,0,3]],3],3]],2],[93,13,[58,5,[20,0,3,2],3],2]],[114,2,[10,3,[47,479,0,[99,48,2,0]],[56,62,3,0]],[14,450,[29,120,3,0],0]]],[4,581,0,1]]],[1,286,2,3]],[8,910,[26,139,0,[15,808,[88,80,[50,294,[83,222,[19,815,[22,0,[24,144,4,[78,3,4,6]],5],[112,405,5,[45,83,6,4]]],[85,63,5,[48,67,4,7]]],4],[65,421,[93,299,7,4],4]],1]],[44,208,1,[90,40,[21,417,6,0],1]]]],[17,127,[12,1,[87,0,[84,1,[49,396,[56,47,0,[120,132,[94,0,[51,114,[57,41,[59,157,0,[56,53,3,0]],2],0],3],3]],[109,38,3,[56,38,3,0]]],1],2],[13,112,[54,21,[1,402,3,[46,59,0,3]],[46,49,2,[80,64,0,3]]],[90,50,[15,5,[112,22,0,[7,90,[46,0,2,3],0]],2],0]]],[1,632,[115,0,[2,230,[122,0,0,2],[13,200,3,[77,0,[73,8,2,0],2]]],[79,27,2,3]],[6,93,[123,212,[83,113,[7,829,[47,239,[106,138,0,1],0],1],6],1],[9,606,[13,810,[3,970,[58,4,[37,214,4,5],7],0],[39,1,[38,15,[71,209,[105,91,4,6],1],5],[4,822,[20,791,[7,793,6,[131,72,[116,72,[110,56,4,4],[59,276,4,5]],0]],6],[23,130,0,5]]]],[125,155,1,6]]]]],[73,131,[26,256,[55,107,[14,35,[38,0,[67,1,[93,9,[106,0,[60,13,0,[82,24,[57,21,3,0],0]],[31,5,[3,177,3,0],0]],[93,12,[49,351,0,[116,0,3,0]],[50,264,0,[109,28,3,[51,115,3,0]]]]],[109,34,[120,78,0,2],3]],3],[97,19,[87,2,[21,602,[47,356,[80,57,[96,20,[41,148,2,0],0],0],[13,219,[13,161,[120,55,0,3],0],0]],1],[112,15,0,[30,22,3,0]]],3]],[48,88,[43,275,2,[61,120,0,[99,123,[54,15,0,[94,0,3,2]],0]]],[24,13,[97,6,0,3],[60,42,1,0]]]],[119,53,[63,21,[83,83,[128,15,[55,75,1,0],1],6],[13,851,[113,149,7,5],4]],0]],[9,624,[76,154,[63,43,[124,110,[75,4,[19,15,0,4],[107,0,5,7]],[90,119,6,7]],[10,198,[92,715,4,[80,105,0,1]],[26,425,[48,91,4,7],5]]],[81,32,4,1]],[29,41,6,1]]],[8,547,[87,5,[33,5,[93,227,[99,100,[130,47,[120,86,[120,66,[61,240,[117,2,[57,34,[16,37,0,0],[57,42,0,2]],3],3],[47,374,2,[78,3,0,7]]],[27,7,2,3]],[87,1,[2,301,[90,54,[53,278,0,[87,0,[54,27,3,2],2]],0],[107,0,0,2]],3]],[20,392,[113,102,[80,109,0,[46,98,[100,150,[64,13,0,3],[29,46,0,[3,326,3,0]]],0]],[19,2,1,0]],6]],4],[3,150,2,3]],[130,14,0,[7,263,[0,78,2,[103,22,3,0]],0]]],[37,196,[12,154,[25,658,[27,2,0,1],[110,91,[126,32,5,1],4]],[118,4,[127,1,1,[86,128,6,1]],5]],[50,277,[90,46,[128,100,[72,395,6,1],0],[99,85,[62,98,4,[64,6,4,5]],[64,15,[50,264,5,[5,778,7,6]],[35,13,4,7]]]],4]]],[93,108,[124,5,[56,116,[61,78,[8,304,[14,482,[97,0,[44,132,[120,12,0,[49,168,0,[92,41,3,0]]],0],[92,66,2,0]],1],4],[126,1,[111,0,[79,33,[11,28,0,2],[121,0,[2,356,[15,0,[110,94,[112,54,0,3],0],2],0],3]],3],[1,479,3,0]]],2],[89,55,[7,178,[84,0,[35,68,[120,120,[112,10,0,[42,61,3,0]],[120,194,2,0]],2],[53,347,2,[119,40,[119,27,2,3],3]]],[3,521,[102,129,0,1],0]],[75,1,[43,208,2,[42,101,[100,49,[43,325,0,3],[93,51,0,[78,2,3,0]]],0]],3]]],[41,94,[41,32,[15,314,[65,218,0,[117,1,1,4]],[90,35,6,1]],[23,514,[56,55,[38,29,5,[29,207,6,4]],4],1]],[25,297,[125,33,0,[0,441,6,1]],[83,391,[59,270,[109,111,[63,64,[4,14,7,[106,252,4,6]],7],[76,61,5,[41,524,7,4]]],[73,242,4,5]],7]]]],[24,17,[117,11,[35,38,[93,195,[96,4,[2,403,[32,8,[108,1,[12,14,[96,0,[90,55,[112,95,0,3],[80,90,0,0]],[52,40,[104,4,0,3],3]],2],2],[63,35,[72,40,2,3],0]],0],[87,0,[112,48,0,[20,0,[110,82,0,[8,67,0,3]],3]],2]],6],[119,17,[6,36,[24,10,0,2],4],[87,3,[45,147,[31,95,[30,4,3,2],1],0],[110,171,[57,37,3,[42,71,2,3]],0]]]],[50,339,[79,58,2,[67,182,3,0]],3]],[8,391,[93,5,[82,142,0,1],0],[41,36,[38,8,[71,287,[24,101,1,[0,482,6,0]],1],[66,6,4,5]],[75,159,[125,126,[96,94,[123,12,[105,63,[24,46,6,[78,13,7,4]],5],[47,390,1,[126,60,4,[63,40,5,4]]]],[59,271,[50,308,[88,14,[93,204,4,6],7],4],5]],[7,655,0,5]],[44,178,1,5]]]]],[7,751,[117,34,[129,5,[124,0,[61,229,[109,12,0,[82,67,[101,0,[60,15,0,[99,73,3,0]],3],0]],3],[12,17,0,2]],[35,43,[2,297,[87,0,[78,0,[61,107,[2,191,[43,162,3,0],0],[53,363,2,[110,51,[99,70,3,2],[10,5,0,3]]]],3],[79,32,2,3]],[24,65,[126,32,[2,353,[49,432,[17,7,[120,83,0,[48,132,3,0]],0],[20,0,3,2]],0],[1,840,0,1]],[98,4,[99,9,1,0],[5,917,4,6]]]],[42,96,[110,44,[131,1,2,0],[71,16,[48,48,2,3],0]],0]]],[122,111,3,[97,0,2,0]]],[49,333,[29,116,[16,42,0,6],[69,26,[108,3,[24,99,1,6],[42,49,4,[69,1,5,4]]],[84,141,5,1]]],[20,636,[8,836,[6,76,[83,51,0,6],[42,128,[125,98,[7,949,[130,13,[78,128,7,4],[73,117,[102,460,4,7],4]],[115,4,7,[5,881,5,4]]],5],1]],5],[64,10,[108,25,5,6],[106,16,0,1]]]]],[26,230,[19,63,[22,0,[97,5,[97,1,[117,31,[29,405,[3,266,[96,0,[91,0,[130,88,[123,12,0,0],[82,62,0,0]],[45,94,2,[84,36,3,0]]],[130,24,0,[4,98,[107,0,3,2],0]]],0],1],2],[1,370,[110,88,[15,0,[102,33,0,3],[52,37,2,0]],3],[83,2,[90,116,2,0],0]]],[117,6,[59,342,[54,18,0,2],3],[31,103,3,2]]],3],[82,121,[18,6,3,0],[75,80,[45,100,4,[76,1,6,[6,261,[86,7,5,0],7]]],[75,396,1,0]]]],[83,104,[5,656,[47,489,[83,7,1,0],4],0],[16,240,[73,434,[61,169,[91,21,[19,103,[62,99,[101,42,4,1],7],[56,47,[60,18,[123,134,6,5],4],[16,46,4,[98,42,4,5]]]],[26,638,[27,34,7,4],[76,212,5,1]]],4],1],[11,747,1,[18,38,4,5]]]]],[115,0,[8,706,[105,19,[106,28,[61,81,[74,301,[99,45,[32,4,[27,7,[106,0,0,[35,1,[119,4,0,3],0]],3],[62,34,2,0]],0],4],[90,54,[61,170,[9,49,[119,26,[59,209,[119,20,0,3],2],[25,149,[57,39,[123,8,3,0],[3,203,2,3]],0]],0],[104,14,[56,62,3,0],2]],[62,51,2,[32,6,[106,14,[79,94,0,[130,56,[83,10,0,0],0]],[53,697,3,0]],[72,68,3,[110,40,[49,399,2,0],[93,27,0,[117,2,0,3]]]]]]]],[2,855,[45,113,[51,69,0,2],0],[81,2,[37,128,1,0],[5,777,7,4]]]],[13,853,4,[38,20,0,6]]],[3,646,1,[113,31,5,[0,462,[60,25,4,7],[31,2,[124,250,4,0],5]]]]],[1,631,[116,8,3,[102,214,2,0]],[102,827,[9,76,0,[90,60,[89,40,6,5],[92,701,[75,73,[111,8,7,4],[96,200,5,4]],1]]],[72,611,1,[26,806,0,4]]]]],[113,57,[35,185,[85,1,[35,84,[104,65,[108,2,[119,10,[61,158,[97,1,0,[102,68,0,3]],[61,234,[93,10,0,[120,2,0,3]],3]],[79,32,[90,44,[126,1,[79,26,0,[89,16,3,0]],2],2],[92,104,[20,0,[35,32,[130,40,0,0],[80,82,3,0]],3],[96,2,[60,18,0,[46,66,0,0]],[99,91,3,[15,7,0,0]]]]]],2],[45,36,[2,894,2,1],[72,114,[76,3,1,2],[93,89,0,[10,14,1,5]]]]],[14,332,[47,547,2,3],[52,11,1,0]]],[72,124,3,[80,115,[91,63,[73,146,[79,41,6,0],4],1],7]]],[87,42,[110,23,2,3],0]],[7,757,[63,62,[90,153,[105,11,0,[54,12,0,6]],1],4],[92,716,[95,191,[50,262,[80,62,[105,14,[102,477,5,[75,3,0,4]],4],[95,8,7,5]],[131,68,4,[51,175,6,5]]],[89,46,6,5]],[16,84,[28,2,0,1],1]]]],[15,7,[108,0,[27,37,[15,3,[87,1,[61,281,[25,181,[111,0,[86,13,[130,14,[61,117,0,[47,315,0,0]],[55,24,3,[100,146,0,0]]],[64,22,0,3]],3],0],[102,47,3,0]],[13,202,[73,2,0,[110,50,2,3]],0]],2],1],[89,83,2,0]],[25,292,[3,253,[25,34,[112,25,[50,112,4,2],3],[55,129,[72,43,[102,41,0,2],[25,135,[38,0,0,3],0]],2]],[95,128,0,[85,150,6,[102,932,1,0]]]],[92,649,[102,342,[7,726,0,[85,67,1,[5,374,6,7]]],[50,269,[6,93,0,[42,60,[49,224,6,[120,11,5,[76,231,4,5]]],[94,237,[103,184,4,5],7]]],[106,308,[12,159,[55,79,4,7],4],6]]],[88,6,[97,112,[54,20,1,4],4],[64,13,0,5]]]]],[8,425,[75,2,[82,110,[14,118,[84,1,[30,11,[130,45,[86,0,[58,10,[61,215,[50,292,[61,66,0,0],[62,96,0,0]],[62,100,3,0]],[92,119,0,3]],[63,5,3,0]],[38,3,[120,136,[48,47,[44,146,0,3],[3,112,2,0]],[113,7,0,3]],2]],2],[122,29,[62,68,[79,37,[65,9,0,2],0],[12,5,3,0]],[107,2,[124,1,[90,75,2,3],3],2]]],[92,208,[79,59,[8,2,3,2],0],[92,240,0,3]]],[28,51,0,1]],[65,140,[100,76,0,3],3]],[104,417,[26,73,[14,715,[78,209,0,4],6],[64,3,[63,14,[42,31,1,6],[5,606,[38,108,4,[4,25,7,5]],[7,961,[108,4,0,5],1]]],[55,97,[99,206,[126,136,[84,295,[12,105,[75,2,4,5],4],7],[104,211,5,6]],1],[24,67,[77,1,[124,8,[126,25,0,1],7],4],[59,372,5,4]]]]],[31,592,[39,196,1,[73,227,6,4]],4]]],[8,361,[33,101,[18,0,[35,80,[1,606,[128,1,[84,0,[90,50,[57,38,[83,6,[129,17,0,[61,86,0,0]],[49,348,0,3]],[130,65,2,[93,17,3,0]]],[72,114,[63,34,0,[67,0,0,[7,88,0,3]]],0]],[50,160,[17,67,3,2],[82,77,[103,2,[31,109,2,0],3],[122,29,0,[5,708,[77,3,3,2],0]]]]],2],0],[82,99,[2,290,2,3],0]],[109,48,[53,188,[83,3,0,1],0],[23,12,2,3]]],3],[25,64,[32,134,0,4],[103,554,[38,32,[74,308,[83,104,[54,23,[124,94,0,1],1],[2,1004,5,[68,103,[19,137,5,4],[56,41,6,1]]]],1],[94,93,[93,98,0,[9,348,7,4]],[18,122,[15,300,[37,390,[93,198,6,4],[60,26,5,7]],[26,590,[50,247,7,[63,33,[65,194,7,4],4]],[8,641,[39,10,4,6],5]]],[35,11,6,0]]]],1]]]]}

function classify6(p){
 if(!p.vec||p.vec.length!==132)return null
 const votes=forest6.labels.map(()=>0)
 for(let node of forest6.trees){
  while(Array.isArray(node))node=node[p.vec[node[0]]<=node[1]?2:3]
  votes[node]++
 }
 const ph=votes.slice(4).reduce((s,x)=>s+x,0),isPic=ph>=16&&ph>=Math.max(...votes.slice(0,4)),k=isPic?4+votes.slice(4).indexOf(Math.max(...votes.slice(4))):votes.indexOf(Math.max(...votes)),m=votes[k]
 return {k:isPic||m>=18?k:-1,title:isPic||m>=18?forest6.labels[k]:'類型待核',votes:m}
}
function assess6(docs,full,prior){
 const t=norm(docs[0].pages.map(p=>p.text).join(''))
 const a=docs.slice(1).flatMap(d=>d.pages.map(p=>({...p,s:norm(p.text).replace(/汙/g,'污'),d,ai:classify6(p)})))
 const valid=full&&a.length&&a.every(x=>x.ai)&&docs.every(d=>d.pages.length&&!d.notes.some(n=>/失敗|無法|過長|隔離|僅讀取前/.test(n)))
 const lines=[],select=rg=>a.filter(x=>rg.test(x.s)),refs=xs=>[...new Set(xs.map(x=>x.ref))].join('、')
 const add=(k,x,msg)=>lines.push('['+k+'] '+(refs(x)||'F01')+'｜'+msg)
 const group=(...k)=>a.filter(x=>x.ai&&k.includes(x.ai.k))
 const maps=group(1),plans=group(2),flow=group(3),pics=group(4,5,6,7),meter=group(5,7),sign=group(6,7)
 const idx=select(/目錄附件|附件目錄|附件明細表|附件資料附件/)
 const related=flow.filter(x=>/污泥|水量|原水|放流|厭氣|曝氣/.test(x.s))
 const hits=rg=>rg.test(prior)
 if(valid&&hits(/\[M40\]/)&&idx.length&&related.length&&/依污染流向示意圖檢視/.test(t)){
  const found=select(/(?:全廠|全場|跨介質).{0,22}污染流向|EMS.{0,20}(?:已上傳|完成)|污染流向.{0,16}(?:上傳成功|收件編號)/)
  const other=flow.filter(x=>/空污|廢氣|毒性|關注化學|空氣|廢棄物/.test(x.s))
  if(!found.length&&!other.length){
   const checklist=/涉及其他環保許可證.{0,12}類別:ˇ無/.test(t)
   const branch=['污泥','原水','回收','放流','資源化','澆灌'].filter(w=>related.some(x=>x.s.includes(w)))
   if(branch.length>=2)add('M60',[{ref:'F01'},...idx,...related],(checklist?'主表勾無涉及其他環保許可，這一欄不能替代圖件。':'主表有跨許可檢視欄，須核對實際圖件。')+'逐頁分類 '+a.length+' 頁，對照目錄與 '+related.length+' 張流程或平衡圖，辨得'+branch.join('、')+'。本次圖頁未辨得全場非水介質的來源、處理及去向，無法據其核對跨介質關係。依審查管理辦法第49-1條核全場空氣、水、廢棄物、毒性及關注化學物質污染流向圖，請補附並依本批受理要求上傳 EMS；已上傳者核對圖版與收件紀錄。系統未登入 EMS，未判定未上傳。')
  }
 }
 if(valid&&hits(/\[I40\]/)&&idx.length){
  const irrigation=select(/水桶提至|澆灌方式[:：]|澆灌之面積/)
  const water=irrigation.find(x=>/水桶提至/.test(x.s))
  if(water){
   const info=water.s.match(/澆灌之面積:(\d+(?:\.\d+)?)平方公尺/)
   const basis=(info?info[1]+' 平方公尺，':'')+'圖註用水桶提至澆灌區；現有場區與位置圖不足以證明施灌地權源。'
   if(!select(/土地登記.{0,10}謄本|地籍謄本|所有權部/).length)add('I60',[...idx,...irrigation,...plans,...maps],basis+'目錄及圖頁未對應施灌地的土地登記資料。請附地籍謄本，逐筆列地段地號、所有權人與可用面積，對應澆灌區。')
   if(!select(/合作澆灌|澆灌同意書|土地使用同意|施灌同意/).length)add('I61',[...idx,...irrigation],basis+'未辨得合作契約或土地同意文件。請檢附合作澆灌同意書，核簽署對象、地號、面積及期限；自有者查明權屬及適用性。')
  }
 }
 if(valid&&hits(/\[H40\]/)&&!hits(/\[V55\]/)){
  for(const x of a.filter(x=>/主旨.{0,32}申請變更沼液沼渣農地肥分/.test(x.s)&&/核定本/.test(x.s))){
   const graph=related.find(y=>/資源化澆灌量/.test(y.s))
   if(x.d.pages.at(-1).ref===x.ref&&idx.length&&graph&&!select(/施灌地清冊|施灌地號表|農地肥分使用計畫書目錄/).length)add('H60',[x,graph,...idx],'末頁是肥分變更公函並引用核定本，另附水量圖標示資源化量。檔尾及目錄未見對應施灌地、作物及用量清冊，請另送完整核定計畫及附件或指出全本所在頁次。')
  }
 }
 if(valid&&hits(/\[A06\]/)){
  const dated=select(/水利|農田|灌溉/).find(x=>/(\d{2,3})年(\d{1,2})月(\d{1,2})日.{0,8}發文字號/.test(x.s))
  if(dated){
   const [,y,m,d]=dated.s.match(/(\d{2,3})年(\d{1,2})月(\d{1,2})日.{0,8}發文字號/)
   if(+y*10000+(+m)*100+(+d)<=1091117)add('A60',[dated],'函日期 '+y+'/'+m+'/'+d+' 未晚於本批新竹縣歷史意見所採 109/11/17。請核本案是否沿用此日期條件，適用時補發文日晚於該日的界定函及所需搭排文件。這是本批審查提示，非通用法定失效日。')
  }
 }
 if(hits(/\[E41\]/)){
   const dates=select(/功能試車自/),test=select(/檢測日期:\d+年\d+月日/),title=select(/試車計[劃畫]書\(含功能測試期間\)/)
   const m=dates[0]?.s.match(/功能試車自(\d{3})[年#](\d{1,2})月/),n=test[0]?.s.match(/檢測日期:(\d+)年(\d+)月日/)
   if(m&&n&&m[1]===n[1]&&+n[2]<+m[2])add('E60',[...title,...dates,...test],'採樣規劃檢測日期填 '+n[1]+' 年 '+n[2]+' 月且日欄未明，早於功能試車起月 '+m[2]+' 月。請重查試車計畫、功測期程及採樣日期，至新竹縣環保局下載專區以「廢(污)水處理設施及污泥處理設施試車計畫書」核受理時版型，按核備期程同步修正。未判定表單過期。')
 }
 if(valid&&plans.length&&maps.length&&hits(/\[G40\]|\[L01\]/)){
  const marks=maps.filter(x=>x.pixel.marks.some(o=>o.n>20))
  const coords=maps.filter(x=>/TWD.?97|東向座標|北向座標|[12]\d{5}[:;,、]2\d{6}/i.test(x.s))
  const outlet=plans.filter(x=>/D0[1-9]|放流口|放流池/.test(x.s))
  if(!coords.length&&maps.length>=2)add('G60',[...plans,...maps],'找到 '+plans.length+' 張配置圖、'+maps.length+' 張位置底圖，'+marks.length+' 張有明顯紅標；底圖未配到成組平面座標。'+(outlet.length?'配置圖已有放流設施，須接續核對場外路線。':'請核對放流起點。')+'請以衛星或地籍底圖補放流槽至受水體的管線、流向、起點、各轉折及落水口 TWD97。紅標未必代表管線。')
 }
 if(valid&&sign.length&&hits(/\[G42\]|\[L02\]/)){
  const green=sign.filter(x=>x.vec[18]>60)
  add('G61',sign,'影像分類找到 '+sign.length+' 頁疑似告示牌實景，'+(green.length?'部分畫面綠色紋理密集，請核草木遮蔽。':'')+'告示牌不能單獨證明管末入水，請核牌面與管口遠近照、場界、落水銜接實景及水流方向。')
 }
 if(meter.length&&hits(/\[S43\]/)){
  const wet=meter.filter(x=>!/貯留及回收|貯留原廢/.test(x.s)&&/專用水[表錶]/.test(x.s)&&x.vec[72+20+6]>18&&x.vec[72+30+6]>18)
  if(wet.length)add('S60',wet,'表計頁中段左右兩區均有暗褐色塊。請放大核對表井是否積水，確認前後端管線、用途、積水來源及流向。顏色不足以證明積水。')
 }
 return ['【P0.8.5 影像模型與跨件核對】',...lines,'本機影像分類 '+a.filter(x=>x.ai).length+' 頁；配置 '+plans.length+'、位置 '+maps.length+'、流程 '+flow.length+'、實景 '+pics.length+'。票數只用於定位。'+(!valid?'資料或影像不齊，全案判斷停用。':'')].join('\n')
}

function review7(docs){
 const pages=docs.flatMap(d=>d.pages), main=docs[0].pages
 if(!main.length)throw Error('主表無法讀取或已隔離，請另選申請表。')
 const t=norm(main.map(p=>p.text).join(''))
 if(!/申請項目|畜牧業水污染|簡易排放許可/.test(t))throw Error('未辨識出申請表。請先選擇主表，掃描件可改用加強模式。')
 if(/採土壤處理/.test(t)&&/ˇ土壤處理|ˇ排放於土壤/.test(t))throw Error('請改走土壤處理審查程序。')
 const kind=[/ˇ重新申請/,/ˇ新申請/,/ˇ變更/,/ˇ展延/].map((r,i)=>r.test(t)?['重申','新申請','變更','展延'][i]:'').filter(Boolean)
 const m=t.match(/管制編號:?([A-Z][A-Z0-9]{7})/i)?.[1]||'未辨識'
 const num=(r,s=t)=>{let a=s.match(r);return a?Number(a[1]):null}
 const q=num(/自行產生之總\(污\)水量([\d.]+)/),p=num(/廢\(污\)水自行產生量([\d.]+)/),out=num(/排放水量核准量核准依據([\d.]+)/),back=num(/回收水量合計([\d.]+)/),tank=num(/貯留水量合計([\d.]+)/)
 const herd=t.match(/飼養種類申請量核准量(.*?)三、每日/)?.[1]||''
 const pig=Array.from(herd.matchAll(/豬(\d+)/g)).reduce((a,x)=>a+Number(x[1]),0)
 const flags=new Set(Array.from(document.querySelectorAll('#inputs :checked[type=checkbox]:not(#reuse85)')).map(e=>e.value))
 if(/ˇ回收|ˇ.*?回收澆灌/.test(t.slice(0,500))||back>0)flags.add('澆灌')
 if(/ˇ沼液/.test(t))flags.add('肥分')
 if(/ˇ貯留/.test(t)||tank>0||flags.has('澆灌'))flags.add('貯留')
 if(/ˇ變更/.test(t))flags.add('變更')
 if(/ˇ展延/.test(t))flags.add('檢測')
 if(/ˇ涉及功能測試|ˇ重新申請|ˇ核准量/.test(t))flags.add('工程')
 if(/搭排同意字號.{0,6}\d|渠道名稱:\[[^\]]+\]/.test(t))flags.add('搭排')
 const findings=[],questions=[],add=(b,s)=>{if(b)findings.push(s)},ask=(b,s)=>{if(b)questions.push(s)}
 add(/是否24小時連續排放ˇ是.{0,20}ˇ固定時間排放/.test(t),'放流時段同時勾連續及固定，請確認實際排放與液位控制方式。')
 ask(/□固定時間排放每日共排放\d+小時.*?ˇ非固定時間/.test(t),'非固定排放仍列固定時數，請確認控制條件及欄位。')
 add(pig>0&&pig<2000&&!herd.includes('牛')&&/ˇ豬2000頭以上/.test(t),'飼養量 '+pig+' 頭與勾選達 2,000 頭不符，請核登記及資源化分期。')
 ask(pig>0&&pig<200,'先確認免申請及管理計畫規定，再決定是否續審。')
 add(q!=null&&p!=null&&q>p,'自產 '+q+' 大於本套處理自產 '+p+'，請查其他分流及是否混用放流量。')
 ask(p===null,'處理自產量待讀取，核對各套處理量與餘裕。')
 ask(/SV30:\)/i.test(t),'活性污泥操作參數未讀得，請核實 SV30。')
 ask(/以設計值100(%|\.0+%)/.test(t),'有100%申請欄，請分別以產生、處理、放流申請值除原設計值查核，不逕認錯誤。')
 ask(flags.has('澆灌')&&tank===null,'回收案未辨識貯留合計。核貯留方式、進流水表及分表適用性。')
 ask(back>0&&out!=null&&q!=null&&out+back>q+0.0001,'放流與回收最大量合計 '+ +(out+back).toFixed(5)+' 超過自產量。請區分不同日、外來水、庫存及污泥，補核兩情境圖。')
 ask(flags.has('變更')&&/ˇ每日最大生產或服務規模/.test(t)&&/□二、每日最大飼養量/.test(t),'勾規模變更而未勾飼養量，請釐清申請目的、原許可差異與功測。')
 ask(flags.has('肥分')&&!el('annual').value,'請查核准年量、核定函效期與計算期間後再試算。')
 ask(flags.has('澆灌'),'核正常、雨天無法澆灌之水量上限、地籍與實際可澆灌日數。')
 let a=el('annual').value,d=+el('days').value,calc=''
 if(a!==''&&d>0&&+a>=0&&q>0){
 let v=+a/d,limit=q-v
 calc='自產 '+q+' − 核准年量 '+a+' ÷ '+d+' = '+limit.toFixed(6)+'。資源化 '+(v/q*100).toFixed(3)+'%。歷史案例捨去至小數二位 '+(Math.floor(limit*100+1e-9)/100).toFixed(2)+'，須另核其他分流與適用口徑。'
 ask(out!=null&&out>limit+1e-7,'放流申請量高於扣除年均資源化後之試算量，請查核准量與日數。')
 }
 const att=pages.filter(x=>!main.includes(x)),inventory=[]
 ask(/牧場登記證號或畜禽飼養登記證號3\.同意/.test(t),'基本資料未辨識登記證號，請與登記證交叉核對。')
 ask(flags.has('變更')&&/□核准量/.test(t),'變更案未勾核准量，請對照原證，確認水量、設施、規模改變是否需勾選。')
 ask(flags.has('肥分')&&out!==q&&q>0&&out!=null,'自產與放流差額 '+ +(q-out).toFixed(5)+'，請拆分資源化、其他流向及污泥量。')
 const evidence=[]
 for(const page of att){
  const s=norm(page.text)
  const other=s.match(/管制編號[:|]?([A-Z][0-9A-Z]{7})(?![0-9A-Z])/i)?.[1]
  if(other&&other!==m&&m!=='未辨識'&&(!page.ocr||[...other].filter((ch,i)=>ch!==m[i]).length>2||att.filter(x=>x.text.includes(other)).length>=2))ask(true,page.ref+' 辨識到不同管編 '+other+'，請確認共同案、參考資料或混件。')
  for(const [label,r,base] of [['放流',/(?:D01放流口?|放流口|最大排放水量)(?:水量|流量)?(?:Q)?[:=]?(\d+(?:\.\d+)?)(?:CMD|m3\/[日d])/ig,out],['進流',/(?:原水|畜牧場廢水|WM01)(?:水量)?Q?[:=]?(\d+(?:\.\d+)?)(?:CMD|m3\/[日d])/ig,q],['回收',/(?:回收澆灌|回收水量|回收利用量)(?:\([^)]{1,12}\))?Q?[:=]?(\d+(?:\.\d+)?)(?:CMD|m3\/[日d])/ig,back]]){
  for(const match of s.matchAll(r))if(base!==null&&Math.abs(+match[1]-base)>.00001)evidence.push(page.ref+(page.ocr?'（含OCR）':'')+' '+label+'「'+match[0]+'」與主表 '+base+' 有差異，核實圖名、設計或申請基準及適用情境。')
  }
 }
 questions.push(...new Set(evidence))
 for(let [k,name,r,why] of cards){
 const hit=att.filter(p=>new RegExp(r).test(norm(p.text))),similar=att.filter(p=>p.tag===k&&!hit.includes(p))
 let active=!['肥分','貯留','澆灌','變更','搭排','工程','檢測'].includes(k)||flags.has(k)
 let refs=x=>x.slice(0,5).map(p=>p.ref+(p.weak?'※':'')).join('、')
 inventory.push('【'+k+'】'+(active?'優先核對':'視案情')+' · '+(hit.length?'文字線索 '+refs(hit):'未見附件文字線索')+(similar.length?' · 語意候選 '+refs(similar):'')+'\n'+why)
 }
 const list=arr=>arr.map((s,i)=>i+1+'. '+s).join('\n')||'本次未觸發，仍須複核'
 const disp=x=>x??'待讀'
 const whole5=el('scope').selectedIndex===1,pre5=refine({docs,t,att,q,p,out,tank,back,kind,flags,whole:whole5,days:d}),diag5=diagnose({t,att,docs,flags,kind,q,out,back,tank,whole:el('scope').selectedIndex===1,annual:a,days:d})
 return ['新竹縣畜牧業水污許可｜本機預審 P0.8.5　'+m+'　'+(kind.join('、')||'案別待確認'),(ready?'中文語意模型已載入':'文字模式')+'　主表 F01　'+(el('scope').value)+'　單位 m³/日\n飼養豬 '+(pig||'待讀')+' 頭　自產 '+disp(q)+'　處理自產 '+disp(p)+'　放流 '+disp(out)+'　回收 '+disp(back)+'　貯留 '+disp(tank)+'\n'+calc,pre5,local5(docs,whole5,pre5+"\n"+diag5),diag5,assess6(docs,whole5,pre5+'\n'+diag5),'一、主表差異草案\n'+list(findings),'二、待釐清與試算\n'+list(questions),'三、附件線索與核對要求（18 類）\n未見文字或僅有語意候選均不代表缺件。※ 為低辨識度。主表內的附件未納入此搜尋。\n\n'+inventory.join('\n\n'),'四、現勘與人工複核\n查周界、實際落水點、採樣平台、閥件、水表前後管線、雨污分流及厭氣池沼氣袋。核當期規定、原證、系統繳費與照片。','五、讀取清單\n'+docs.map((x,i)=>x.id+' '+(x.notes.some(n=>n.includes('隔離'))?'隔離':files[i].name)+' · '+x.pages.length+' 頁或段 '+x.notes.join('；')).join('\n')].join('\n\n')
}
function targets7(docs,report){
 const todo=[]
 docs.slice(1).forEach((d,i)=>d.pages.forEach(p=>{
 const s=norm(p.text),k=classify6(p)?.k
 if(!p.vec||/身分證明|身份證|出生年月|統一編號|身分證字號|負責人簽名/.test(s))return
 const push=type=>todo.push({ref:p.ref,i:i+1,no:+(p.ref.match(/第(\d+)頁/)?.[1]||1),type})
 if(k===1)push('map')
 if(k===2&&!/變更前|變更後|施工|現有設施配/.test(s))push('plan')
 if(k===6||k===7||k>=4&&/告示牌/.test(s))push('sign')
 if(k>=4&&/專用水[表錶]/.test(s)&&report.includes('[S60]')&&p.ref===report.match(/\[S60\] (.+?)｜/)?.[1].split('、')[0])push('meter')
 if(report.includes('[V50] '+p.ref+'｜'))push('star')
 }))
 return todo
}
function decision7(docs,base,results,whole){
 const pages=docs.slice(1).flatMap(d=>d.pages).map(p=>({...p,s:norm(p.text),k:classify6(p)?.k}))
 const has=k=>base.includes('['+k+'] '),out=[]
 const ref=k=>base.match(new RegExp('\\['+k+'\\] (.+?)｜'))?.[1]
 function issue(k,arr,msg){const loc=[...new Set(arr.map(a=>a?.ref||a).filter(Boolean))];if(loc.length)out.push('['+k+'] '+loc.join('、')+'｜'+msg)}
 const ready=whole&&docs.every(d=>d.pages.length&&!d.notes.some(n=>/失敗|無法|過長|隔離|僅讀取前/.test(n)))&&pages.every(p=>p.vec)
 const jobs=results.map(x=>({...pages.find(p=>p.ref===x.ref),...x,a:x.answers||[],labels:x.detail?.labels||[],boxes:x.detail?.panels||[]}))
 const get=t=>jobs.filter(x=>x.type===t),plans=get('plan'),maps=get('map'),photos=get('sign')
 const mark=p=>p.pixel?.marks?.[0]?.box
 const pos=([x,y,w,h])=>'左起'+x+'%、上起'+y+'%，寬高占頁面'+w+'% × '+h+'%'
 const labels=p=>[...new Set(p.labels.map(l=>l.term))].join('、')
 const detail=plans.map(p=>{
 const gate=p.labels.find(l=>l.term==='大門')
 const place=gate?.y?'（門字在頁面'+(gate.y>65?'下部':gate.y<35?'上部':'中段')+'）':/大門/.test(p.s)&&!gate?'、大門':!gate&&p.a[0]?'（模型提示可能有門，須核原頁）':''
 return p.ref+(p.labels.some(l=>l.turn)?'轉向後':'')+'可辨'+(labels(p)||'平面輪廓')+place
 }).join('；')
 const safe=ready&&targets7(docs,base).length===jobs.length&&jobs.every(j=>!j.detailError)
 const flow=pages.find(p=>/澆灌之面積/.test(p.s)&&/最終沉澱/.test(p.s))
 const test=pages.find(p=>/水質檢測報告/.test(p.s)&&/流向示意/.test(p.s))
 const load=flow?.s.match(/Q[:=]([\d.]+)CMDBOD[:=]([\d.]+)mg\/l/i)
 if(ready&&has('I42')&&test&&load&&+load[1]>0&&+load[2]>0)issue('I70',[test,flow],'目錄含流向與檢測報告。平衡圖原水 BOD 負荷試算 '+load[1]+' m³/d × '+load[2]+' mg/L ÷ 1000 = '+(+load[1]*+load[2]/1000).toFixed(2)+' kg/d，可核進流水量及濃度，未配對到各槽功能計算。請以設計水量逐列原水池至終沉池的有效容積、停留時間、進出水質、負荷及去除效率，對照檢測值。')
 if(has('U01')&&has('S05')){
 const conflict=base.match(/\[U01\] .+?｜(.+?)。/)
 if(conflict&&/放流池/.test(conflict[1]))issue('S70',[ref('U01'),ref('S05')],conflict[1]+'，僅依平衡圖重號無法唯一定位放流採樣點。請統一槽號，另繪與實際設施相符的採樣位置圖，分列原水、放流、適用回收支線，標明取樣處與流向。')
 }
 for(const t of get('star'))if(has('V50')&&t.findings?.star)issue('S71',[t],t.findings.note+'請查採樣星號是否仍貼在終沉池槽框而非實際放流點，對照放流水錶及下游出口，依實況移至放流池或放流口並修圖。')
 const outlet=plans.find(p=>labels(p).includes('放流口')||/D01|放流口/.test(p.s))
 const sat=maps.find(m=>m.findings?.satellite)
 if(safe&&has('V59')&&has('S41')&&outlet&&sat&&!pages.some(p=>p.k>=4)){
 const y=outlet.labels.find(l=>l.term==='放流口')?.y
 const clue='配置圖有放流口'+(y?'（距頁頂約 '+y+'%）':'')+'，另有空照候選圖。'+pages.length+' 頁附件逐頁分類，現場照片類為 0，與目錄及圖說檢查一致。'
 issue('G70',[outlet,sat,ref('G40')],clue+'請複核主表放流座標，附出口定位照片與管末進入承受水體的銜接實景。')
 issue('V70',[outlet,sat,ref('V59')],clue+'請逐一補各處理單元現況照及進出水錶、電錶照片，對照表號與配置位置。')
 issue('V71',[outlet,sat],clue+'請補放流口、告示牌各自近照與含周界的遠照，標場界、管末和水體的位置。小圖、黑白頁仍須目視核實。')
 }
 if(safe&&plans.length&&maps.length&&has('G40')){
 const pts=maps.map(m=>m.ref+' '+(mark(m)?'最大紅色區塊'+pos(mark(m)):'未分出明顯紅標')+(m.a[1]===1?'，模型提示定位符號':m.a[1]===2?'，疑有圓圈引線':m.a[1]===3?'，疑有箭頭引線':'')).join('；')
 const one=maps.length===1
 if(one&&(has('L04')||has('G43'))&&plans.some(p=>p.labels.length))issue('P70',[...plans,...maps],detail+'。'+pts+'。'+(maps[0].findings?.paper?maps[0].findings.note:'')+'分圖資訊尚無法將場外進場路線對到場內各區。請在以場址為中心的位置圖上對照標出聯絡道路至大門、作業區、廢水設施及放流口，已有標示者註明對照頁次。')
 if(!one&&has('G60')){
 const long=maps.find(p=>mark(p)&&Math.max(...mark(p).slice(2))>20)
 if(long&&!maps.some(p=>p.a[2]===1||/管線路徑|沿線轉折/.test(p.s))){
 issue('G71',[...plans,...maps],pts+'。長紅標不等同排水管，尚未將場內槽端、場外連續線段及入水點三者配對。請以衛星或地籍底圖繪製從放流槽到最終承受水體的完整管線，逐段加流向箭頭並標銜接處。')
 const pairs=maps.map(p=>[...p.s.matchAll(/(?:^|\D)([12]\d{5}(?:\.\d+)?)[,、;:，／/]+(2\d{6}(?:\.\d+)?)(?!\d)/g)].length)
 if(!pairs.some(Boolean)&&!maps.some(p=>/TWD.?97|東向座標|北向座標/i.test(p.s)))issue('G72',maps,(base.match(/\[G40\] .+?｜([^。]+。)/)?.[1]||'')+long.ref+' 的長標區位為'+pos(mark(long))+'。底圖逐頁可擷取的東向六位、北向七位座標對數依序為 '+pairs.join('、')+'。'+(maps.some(p=>p.a[3]===1)?'模型疑見數值，但無成對讀值佐證，請核原圖。':'')+'定位引線或單一放流座標無法核對全線。請在圖上標明放流槽出口、每一轉折點及最終水體落水口 TWD97，逐點列 E、N 並對號。')
 }
 }
 if(has('G41')&&maps.length>1&&!maps.some(p=>p.a[4]===1||/二公里|2公里|2km/i.test(p.s)))issue('P71',maps,pts+'。未能以圖例或比例核出二公里範圍。請以場址為中心界定二公里範圍，在相關位置圖註明地形、方位、建築物名稱、明顯地標、主要道路、承受水體及流向，標出架管後最終排放位置並附實景。')
 if(plans.length>1&&has('L04')&&plans.some(p=>p.labels.some(l=>l.term==='大門'))&&!plans.some(p=>/雨水排放口/.test(p.s)))issue('P72',plans,detail+'。分圖未能以相同點號串接採樣與雨排。請在場區平面圖對照主要道路、大門、場界、作業區、豬舍、水措區、廢水前處理及處理設施、排放管線、地面水體放流口、採樣口及逕流廢水或雨水排放口，另核適用的緊急放流、貯留、稀釋、污泥貯存與處理位置，區分雨污流向。')
 }
 if(safe&&outlet&&has('S01')&&has('S02')&&photos.length&&!plans.some(p=>/採樣平台|採樣動線/.test(p.s))){
 const y=outlet.labels.find(l=>l.term==='放流口')?.y
 issue('S72',[outlet,...photos],detail+'。'+(y?'放流口文字約在頁高 '+y+'%。':'')+'水流線與告示照片不足以查證人員通行，未由圖文配對到平台與進出路線。請另繪採樣平面圖，標出進出道路、步行動線、平台、處理後端採樣點、D01 與相關設施，附放流口及採樣點現照，說明可達性與操作安全。')
 }
 const ph=photos.find(p=>/告示牌/.test(p.s)&&p.boxes.length>=2)
 if(safe&&ph&&has('G42')&&has('G61')){
 const rich=ph.boxes.map((b,i)=>({n:i+1,...b})).sort((a,b)=>b.green-a.green)[0]
 const same=ph.detail.pairs.find(([a,b,n])=>n>=45)
 const clue='告示牌圖說頁分出 '+ph.boxes.length+' 塊影像。'+(rich.green>=30?'第 '+rich.n+' 塊綠色像素約 '+rich.green+'%，需核草木遮擋。':'')+(same?'第 '+same[0]+'、'+same[1]+' 區亮度輪廓接近（相關 '+same[2]/100+'），請核是否同一視角。':'')+(/水[錶表]/.test(ph.s)&&/電[錶表]/.test(ph.s)?'同頁另列水、電表。':'')
 if(!ph.a[3]&&(rich.green>=30||ph.a[2]!==1))issue('V72',[ph],(ph.findings?.sign?ph.findings.note:clue)+(ph.a[2]===1?'模型的同框判讀缺乏獨立佐證，無法確認落水位置或方向。':'未可靠配對管口、水面與流向標示。')+'請指出或補附放流口與告示牌各自近、遠景，含周界、管線末端確實進入最終承受水體的同框實景，標明水流方向。')
 if(same&&outlet&&maps.length&&has('G40')){
 const edge=outlet.pixel.marks.find(m=>m.box[1]>90&&m.box[2]>5)
 issue('G74',[outlet,...maps,ph],clue+'場址標記與局部實景未成對定位。請重新核對主表放流口座標，附可辨實際出口與座標的定位照片，標出管末入水處。')
 issue('G73',[outlet,...maps,ph],clue+(edge?'配置圖下緣有紅標（'+pos(edge.box)+'），須核實是否在場界上。':'')+'場址定位不等於出口定位。請複核主表放流口座標，檢附有定位的出口現況照片、場區配置及座標圖，標出周遭環境、場界和管口，說明位於界內或界外。')
 }
 }
 const m=get('meter')[0]
 if(m&&has('S60')&&m.a[0]===1&&m.a[1]===1&&m.a[3]===2&&m.boxes.filter(p=>p.box[1]>=25&&p.box[3]<75&&p.brown>=15).length>=2)issue('S73',[m],'中排兩側專用水錶照片均有暗褐區，模型在凹槽辨到疑似水面。僅憑局部照不能確認積水或管路終點。請補水表全景和配置圖，標前後端接管位置、供水用途、後端延伸方向、連接設備和最終用排水處，說明積水來源、成因及水流去向。')
 return out.join('\n')
}

function review(docs){
 const base=review7(docs)
 const t=norm(docs[0].pages.map(p=>p.text).join(''))
 const pages=docs.slice(1).flatMap(d=>d.pages).map(p=>({...p,s:norm(p.text)}))
 const whole=el('scope').selectedIndex===1
 const find=r=>whole?pages.find(p=>r.test(p.s)):undefined
 const addr=t.match(/座落位置地址(.{1,80}?)\(二B\)座落位置地號(.{1,110}?)\(三A\)/)
 const same=addr&&addr[1].replace(/^\d+/,'')===addr[2].replace(/^\d+/,'')
 const cert=find(/畜牧場登記證書|畜禽飼養登記證書/)
 const after=find(/固液分離機後水[表錶]/)
 const ir=t.match(/03澆灌植物[^\d]{0,17}([\d.]+)由核發/)
 const v=base.match(/自產 ([0-9.]+)　處理自產 \S+　放流 ([0-9.]+)　回收 ([0-9.]+)/)
 const exact=t.match(/自行產生之總\(污\)水量([\d.]+)/)
 const plan=find(/試車計[劃畫]書/)
 const foot=pages.filter(p=>p.ref.split(' ')[0]===plan?.ref.split(' ')[0]&&/試車|檢測|採樣/.test(p.s))
 const job=(whole?pages:[]).filter(p=>/變更前|變更後/.test(p.s))
 const tray=new Set(['L04','G43','S02','S01','S05','S43','C42','F40','A06','H40','M40','G40','G41','G42','D06','L02','L03','A01','R02','W03','A03','C09','I61','E60'])
 return base.split('\n').map(l=>{
 const k=l.match(/^\[([A-Z]\d\d)\] /)?.[1]
 const suffix=s=>l+'　'+s
 if(k==='A01'&&addr)return suffix(same?'二A 與二B 去除郵遞區號後完全相同，確認有無正式門牌前，勿逕認地址錯誤。':'二A 與二B 地籍文字不一致，請核重測前後地號及實際場址。')
 if(k==='I61')return suffix((addr&&addr[1]!==addr[2]?'場址二A 與二B 文字不同，須分別核對場址與澆灌地。':'')+'請以施灌地號串接所有人、申請人及同意書。權源未明時不推定合作，既有文件可另指頁次。')
 if(k==='E60')return suffix('試車相關頁可定位 '+foot.length+' 頁。'+(foot.some(p=>/版次|修訂版|\d{3}[.年]\d{1,2}月?版/.test(p.s))?'有版次線索，請比對當時公告。':'未可靠擷取版次，須補受理日與當時下載版，勿套用目前表單。'))
 if(k==='D06'&&after&&l.includes('進流表'))return l.split('｜')[0]+'｜'+after.ref+' 有固液分離機後水錶圖說，請依流向及表號核對是否即進流水表。未對號前不列缺件。'
 if(k==='C42')return l.replace('請補完整對照','先核原圖及跨頁表格，確認有缺再補完整對照')+(job.some(p=>p.weak)?' 含低信度頁。':'')
 if(k==='W03'){
 const n=l.match(/年量 ([\d.]+)/)?.[1]
 const m=n&&find(new RegExp('每年'+n.replace('.','\\.')+'公噸'))
 return suffix((m?'核定文字候選 '+m.ref+' 含每年 '+n+' 公噸。':'')+'分流試算尚未扣除污泥含水及其他去向，不能僅按差額要求變更。')
 }
 if(k==='S43'&&!base.includes('[S60]'))return l.split('｜')[0]+'｜表計用途核對。先區分供水、貯留、回收表，確認前後端及終點。未取得積水的交叉證據，不列積水疑點。'
 if(k==='A06')return suffix('請分開記錄發文日、有效期限及本次受理日。')
 if(k==='G41')return l.replace('請另標','請先依圖例及比例尺查核，確認不足才另標')
 if(k==='G40')return l.replace('請依衛星','如原圖無法追溯，請依衛星')
 if(k==='M40'||k==='H40'||k==='F40')return suffix('〔外部待核〕另案上傳、核定本或繳費狀態請查收件紀錄，未連線確認。')
 if(k==='S02'||k==='S01'||k==='S05')return suffix('〔原件待核〕可由既有圖件指明頁次及點號，先核圖再判斷是否需補。')
 if(k==='L04'||k==='G43')return suffix('〔索引〕僅供對圖，無缺件判定。')
 if(k==='A03')return suffix('〔現勘待核〕未勾選不等於現場未裝設。')
 if(k==='R02')return suffix('若申請值為雨天上限，應另列正常日及無法回收日水量，勿直接改寫原值。')
 if(k&&tray.has(k))return l
 if(/^\d+\. 基本資料未辨識登記證號/.test(l)&&cert)return suffix('主表第2欄後直接接第3欄，另有 '+cert.ref+' 登記證書。請核證號回填，勿將發文字號視為證號。')
 if(/^\d+\. 處理自產量待讀取/.test(l)&&exact&&/自行產生量由核發機關填寫/.test(t))return suffix('主表總自產為 '+exact[1]+'，處理分項數字未讀到，需核原欄，不能以總量直接代填。')
 if(/^\d+\. 核正常、雨天/.test(l)&&v&&ir&&+v[3]===+ir[1])return suffix('主表自產 '+v[1]+'，澆灌 '+v[3]+'，申請放流 '+v[2]+'。僅扣澆灌之正常日 '+(+v[1]-v[3]).toFixed(2)+'、停灌日 '+v[1]+' m³/d，另核貯留、污泥與其他去向。')
 if(/^\d+\. 變更案未勾核准量/.test(l))return suffix('〔原證待核〕未確認核准量異動前，保留為條件提醒。')
 return l
 }).join('\n')
}

const categories82={sat:'空照或衛星影像',road:'道路或紙本地圖',plan:'平面配置',flow:'流程圖',document:'文字表單',sign:'牌面或文字標籤',watermeter:'水錶或儀表',electric:'電表或配電盤',outlet:'管口或水道',tank:'池槽或溝渠',grass:'植被',wet:'潮濕地表',dry:'土壤或混凝土',other:'其他'}
function label82(r){
 if(!r?.top)return 'unknown'
 const [[k,a],[,b]]=r.top
 return a>=250&&a-b>=12?k:'unknown'
}
function summarize82(j,p){
 const regions=j.vision?.regions||[],k=label82(regions[0]),txt=norm(p.text)
 const r=regions[0],marks=j.vision?.marks||[]
 const f={tags:regions.map(z=>categories82[label82(z)]||'待核')}
 if(j.type==='map'){
 f.satellite=k==='sat'&&r.mono<85&&r.top[0][1]-r.top[1][1]>=18
 f.paper=k==='road'&&r.mono>=90
 if(f.paper)f.note='地圖類別與近灰階像素（'+r.mono+'%）相符，僅作紙本底圖線索，不推算比例尺。'
 if(f.satellite)f.note='圖種分類與彩色區域支持空照底圖，未確認地名、標線及座標。'
 }
 if(j.type==='star'&&k==='flow'){
 const corners=marks.filter(m=>m.fill>.20&&m.fill<.55&&m.line>.06)
 const bottom=corners.slice().sort((a,b)=>b.y-a.y)[0]
 const meter=bottom&&marks.find(m=>m.fill>.65&&m.y>bottom.y&&m.y-bottom.y<18&&Math.abs(m.x-bottom.x)<14)
 if(corners.some(m=>m.y+15<bottom.y)&&meter&&/最終沉澱/.test(txt)&&/D0?1/.test(txt)){
 f.star=true;f.note='下方疑似星號中心在左起 '+bottom.x+'%、上起 '+bottom.y+'%，紅色填充率約 '+Math.round(100*bottom.fill)+'%，緊鄰水平框線；其下方 '+meter.y+'% 處另有圓形紅標。'
 }
 }
 if(j.type==='sign'&&regions.length===6&&/告示牌/.test(txt)&&/水[錶表]/.test(txt)&&/電[錶表]/.test(txt)){
 const first=txt.indexOf('告示牌'),wa=txt.search(/水[錶表]/),el=txt.search(/電[錶表]/)
 const idx=first<wa&&wa<el?0:wa<el&&el<first?2:-1
 const rows=[0,1,2].map(i=>regions.slice(2*i,2*i+2))
 const paired=rows.every(([l,r],i)=>Math.abs(l.box[1]-r.box[1])<=5&&l.box[2]<=r.box[0]+3&&(!i||l.box[1]>rows[i-1][0].box[3]-3))
 if(paired&&idx>=0&&rows[idx].some(r=>label82(r)==='sign')&&rows[idx].some(r=>label82(r)==='tank')&&rows[idx===0?2:1].some(r=>label82(r)==='electric')){
 f.sign=true;f.note='照片分為三排六區。第 '+(idx+1)+' 排同時有牌面及池槽或溝渠候選影像，另一排可辨電表類設備，與水電表及告示圖說順序相符。無法由此確認管末實際入水。'
 }
 }
 return f
}
function review82(docs,base,jobs,whole){
 const pages=docs.slice(1).flatMap(d=>d.pages)
 const notes=[]
 for(const j of jobs){
 if(!j.vision)continue
 const f=j.findings=summarize82(j,pages.find(p=>p.ref===j.ref))
 notes.push(j.ref+'　'+({sign:'照片',plan:'配置',map:'底圖',star:'採樣',meter:'表計'}[j.type])+'　'+f.tags.join('、')+(f.note?'。'+f.note:''))
 }
 const extra=decision7(docs,base,jobs,whole)
 return extra+(notes.length?'\n\n圖面辨識紀錄｜下列為候選類別，非缺件意見。多區依上至下、左至右排列。\n'+notes.join('\n'):'')
}

let files=[]
function invalidate(){el('sheet84').hidden=true;cancel6();active5=[];base5='';
 resetView()
 report='';el('result').textContent='';el('save').disabled=true
 el('msg').textContent='資料已變更，請重新預審。'
}
let bundle=[]
const drop=el('drop'),pick=el('pick'),mainOK=f=>/\.(docx?|txt|pdf)$/i.test(f.name)
const rank=f=>!mainOK(f)?-1: /附件|檢測|圖說|照片/.test(f.name)?0:/主表|申請表/.test(f.name)?5:/申請書|許可文件/.test(f.name)?4:/\.docx?$/i.test(f.name)?3:1
function refresh83(){
 invalidate()
 const ready=bundle.length&&mainOK(bundle[0])
 el('go').disabled=!ready
 el('list83').replaceChildren()
 bundle.forEach((f,i)=>{
  const row=document.createElement('div'),name=document.createElement('span')
  name.textContent=(i||!ready?'附件　':'主表　')+f.name
  row.append(name)
  function action(text,fn){
   const b=document.createElement('button');b.textContent=text;b.onclick=()=>{if(!el('go').dataset.busy){fn();refresh83()}};row.append(b)
  }
  if(i&&mainOK(f))action('設為主表',()=>bundle.unshift(...bundle.splice(i,1)))
  action('移除',()=>{bundle.splice(i,1);if(!i)bundle.sort((a,b)=>rank(b)-rank(a))})
  el('list83').append(row)
 })
 el('msg').textContent=ready?'已加入 '+bundle.length+' 份文件。請確認主表，按「審查」後可先預覽審查意見。':'請加入申請主表（Word、PDF 或 TXT）。'
}
function add83(items){
 if(el('go').dataset.busy)return
 const incoming=Array.from(items), bad=incoming.filter(f=>!f.size||!(/\.(docx?|pdf|png|jpe?g|webp|txt|xlsx)$/i.test(f.name)))
 const say=s=>el('msg').textContent=s
 if(!incoming.length||bad.length)return say('本批未加入。請解壓縮後拖入支援的非空白檔案。'+bad.map(f=>f.name).join('、'))
 const next=bundle.slice()
 for(const f of incoming){
  const match=next.findIndex(x=>x.name===f.name&&!incoming.some(y=>y!==f&&y.name===f.name)&&!bundle.some(y=>y!==x&&y.name===x.name))
  if(match>=0)next[match]=f
  else next.push(f)
 }
 if(next.length>25||next.reduce((n,f)=>n+f.size,0)>100000000)return say('本批未加入。每案最多 25 份、合計 100 MB。')
 if(!bundle.length||!mainOK(bundle[0]))next.sort((a,b)=>rank(b)-rank(a))
 bundle=next;refresh83()
}
pick.onchange=()=>{add83(pick.files);pick.value=''}
drop.onclick=()=>pick.click()
for(const type of ['dragover','drop'])window.addEventListener(type,e=>e.preventDefault())
drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')}
drop.ondragleave=()=>drop.classList.remove('over')
drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');add83(e.dataTransfer.files)}
el('go').disabled=true


el('inputs').addEventListener('input',e=>{if(e.target!==pick)invalidate()})
el('go').onclick=async()=>{
 el('sheet84').hidden=true;resetView();let go=el('go'),status=s=>el('msg').textContent=s
 report='';el('result').textContent='';el('save').disabled=true
 files=bundle.slice()
 if(!files.length||!mainOK(files[0])||files.length>25||files.reduce((n,f)=>n+f.size,0)>100000000)return status('請指定主表，合計最多25份、100 MB。')
 go.dataset.busy=1;drop.disabled=true;go.disabled=true;document.querySelectorAll('#inputs input,#inputs select').forEach(x=>x.disabled=true)
 const tick=performance.now()
 const timer=setInterval(()=>el('elapsed85').textContent='已用 '+Math.floor((performance.now()-tick)/1000)+' 秒',500)
 el('elapsed85').textContent='準備中'
 try{status('準備本機模型…');if(!ready)try{await prepare();ready=true}catch{ready=false}
 const reuse=el('reuse85').checked
 if(!reuse)vision85.clear()
 const {docs,count}=await read85(files,el('mode').value,status,reuse)
 report='【P0.8.5 獨立網頁版｜免安裝瀏覽器分析，請核對末段辨識狀態】\n'+review(docs);present5(docs);el('result').textContent=report;await localRun(docs,status);if(docs===active5){report+='\n本次預審耗時 '+((performance.now()-tick)/1000).toFixed(1)+' 秒';el('result').textContent=report;el('save').disabled=false
 const info='沿用 '+count+' / '+files.length+' 份辨識資料。'+el('notice5').textContent
 fill84(docs);el('scope84').textContent='本次耗時 '+((performance.now()-tick)/1000).toFixed(1)+' 秒，沿用 '+count+' / '+files.length+' 份辨識資料。'+el('scope84').textContent;status('審查完成，請先預覽意見，再按「輸出成 Word」。 '+info)}
 }catch(e){status(e.message)}finally{clearInterval(timer);el('elapsed85').textContent='本次耗時 '+((performance.now()-tick)/1000).toFixed(1)+' 秒';delete go.dataset.busy;drop.disabled=false;go.disabled=false;document.querySelectorAll('#inputs input,#inputs select').forEach(x=>x.disabled=false)}
}
const title84='新竹縣政府環境保護局水污染防治措施暨許可申請文件審查表', head84='不認可項目／原因說明及須補正之資料、數據、文件',end84='新竹縣政府環境保護局審查結果及意見'
function draft84(docs,report){
 const t=norm(docs[0].pages.map(p=>p.text).join(' '))
 const id=t.match(/管制編號:?([A-Z][A-Z0-9]{7})/i)?.[1]||'待確認'
 const name=t.match(/(?:申請單位名稱|事業單位名稱):?(.{1,60}?)(?:壹、|頁次:|一、聯絡)/)?.[1]||t.match(/\(一A\)名稱(.{1,60}?)\(一B\)/)?.[1]||'待確認'
 const addr=(t.match(/座落位置地址(.{1,85}?)\(二B\)/)?.[1]||t.match(/座落位置地號(.{1,95}?)\(三A\)/)?.[1]||'待確認').replace(/^\d{3,6}(?=.{2}[縣市])/,'')
 const kind=['展延','變更','重新申請','新申請'].filter(k=>t.includes('ˇ'+k)).join('暨')
 const groups=['申請項目','基本資料','水污染防治措施資料／用水、廢（污）水產生、處理及排放資料','附件資料'].map(name=>({name,items:new Set()}))
 const add=(i,s)=>{const text=s.split(/〔[^〕]{0,12}待核〕/)[0].replace(/含低信度頁。|勿直接改寫原值。|不逕認錯誤。/g,'').replace(/，$/,'。').trim();if(text)groups[i].items.add(text)}
 const coded=[...report.matchAll(/^\[([A-Z]\d\d)\] (.+?)｜(.+)$/gm)]
 const codes=new Set(coded.map(m=>m[1]))
 for(let [,k,ref,v] of coded){
 if(/〔索引〕|僅供定位|僅供對圖/.test(v)||/^Q|^(G6[01]|V59|L04|L05)$/.test(k))continue
 const clean=v.split(/〔外部待核〕|〔原證待核〕|請查原件、圖像或系統紀錄/)[0].replace(/F\d\d(?: 第\d+頁| 圖片)?※?/g,m=>{const n=Number(m.slice(1,3));return n===1?'申請表':'附件'+(n-1)+m.slice(3).replace('※','')}).trim()
 if(k==='A04'){add(2,'5.承受水體\n'+clean.split('。')[0]+'。請核對搭排同意期限與本次申請展延期間，如已更新，請檢附最新有效之搭排同意文件並修正表列日期。');continue}
 if(k==='A06'&&codes.has('A04'))continue
 if(k==='R02'&&/正常回收後/.test(clean)){
 const m=clean.match(/正常回收後\s*([\d.]+) − ([\d.]+) = ([\d.]+)/)
 if(m){add(2,'8.每天最大排放水量（立方公尺／日）\n如每日放流水量 '+m[1]+' CMD 尚未扣除回收水量 '+m[2]+' CMD，且其餘流向不變，正常回收時放流水量試算為 '+m[3]+' CMD。請分別說明正常回收及無法回收時之每日最大排放水量，並核對申請表與水量平衡圖。');continue}
 }
 if(k==='R02'){add(2,'8.每天最大排放水量（立方公尺／日）\n'+clean.replace('請分繪兩情境','請分別繪製正常回收及無法回收時之水量平衡圖').replace('核污泥及庫存後再採認。','並說明污泥及貯留水量變化。'));continue}
 if(k==='F40'||k==='D01'){add(3,'審查費影本\n請確認本案審查費繳納情形及收據金額，如已繳費，請確認已檢附或上傳收據影本。');continue}
 if(k==='D02'||k==='M40'){add(3,'污染流向示意圖\n請確認是否已另行上傳全場各類污染流向示意圖，並核對空氣、水、廢棄物、毒性及關注化學物質之流向。');continue}
 if(k==='L01'&&codes.has('G40'))continue
 if(k==='G40'){add(3,'放流管線位置圖\n請核對放流槽至實際落水口之管線路徑，於底圖標明場界、流向及起點、轉折點與落水口之 TWD97 坐標，並檢附定位照片。');continue}
 if(k==='G41'){add(3,'地理位置圖\n請確認圖面是否已標示二公里範圍、地形、方位、道路、明顯地標及承受水體流向，倘有缺漏請補正。');continue}
 if(k==='L02'){add(3,'實際落水口照片\n請確認照片可辨識放流管末與承受水體之銜接情形、流向及相對於場界之位置。');continue}
 if(k==='L03'){add(3,'放流口告示牌\n請核對放流口及告示牌之遠、近照，確認告示牌所列水量與申請表一致。');continue}
 if(k==='D06'&&/^未能/.test(clean)){add(3,'計量設施照片\n請確認'+clean.split('確認').slice(1).join('確認').split('。')[0]+'照片可辨識設備全景、裝設位置及用途。');continue}
 const group=/^C/.test(k)?0:k==='A01'?1:/^(A|B|W|R)/.test(k)?2:3
 if(clean)add(group,(/請|應|須/.test(clean)?clean:'請核對下列事項。'+clean))
 }
 for(const [,v] of (report.split('三、附件線索')[0]).matchAll(/^\d+\. (.+)$/gm)){
 if(/本次未觸發|待讀取|未辨識|未讀到|^核正常|^請查核准|^先確認/.test(v)||codes.has('R02')&&v.includes('放流與回收')||codes.has('C01')&&v.includes('變更案未勾'))continue
 add(/變更|申請目的/.test(v)?0:/登記|頭/.test(v)?1:2,v.includes('請')?v:'請核對下列事項。'+v)
 }
 let n=0,lines=[]
 for(const g of groups)if(g.items.size){lines.push(++n+'. '+g.name);let j=0;for(const x of g.items)lines.push('    ('+(++j)+') '+x.replaceAll('\n','\n         '))}
 if(n)lines.push(++n+'. 修正時，請製作並檢附歷次審查意見回覆說明對照表，列表說明補正內容概要及其所在頁次。請注意整份文件內容之一致性、合理性及完整性。')
 else lines.push('本次未產生具體補正意見，請核對文件讀取範圍及原件後再行確認。')
 return {id,name,addr,desc:'本案於〔申請日期待確認〕向本局提出水污染防治措施'+(kind||'〔申請類別待確認〕')+'。',body:lines.join('\n')}
}
function fill84(docs){
 const data=draft84(docs,report)
 el('sheet84').hidden=false
 for(const k of ['id','name','addr','desc','body','intro','contact'])el(k+'84').value=data[k]||''
 el('scope84').textContent=el('scope').value+'。'+(report.includes('[Q00]')?'附件完整性未經確認。':'')+'請核對日期、次數、補正日數及待查項目。下方原頁註記不會自動寫入意見。'
 el('out84').textContent=''
 size84()
 el('sheet84').scrollIntoView({block:'start'})
}
function size84(){for(const a of el('sheet84').querySelectorAll('textarea')){a.style.height='auto';a.style.height=(a.scrollHeight+6)+'px'}}
el('sheet84').oninput=size84
window.addEventListener('resize',()=>{if(!el('sheet84').hidden)size84()})
el('save').onclick=async()=>{
 if(el('sheet84').hidden||!el('body84').value.trim()){el('out84').textContent='請先填寫審查意見。';return}
 el('save').disabled=true
 try{await word84();el('out84').textContent='已送出 Word 下載。'}catch{el('out84').textContent='匯出失敗，請再試一次。'}finally{el('save').disabled=false}
}

async function word84(){
 const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',w='http://schemas.openxmlformats.org/wordprocessingml/2006/main',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships/',z=new JSZip()
 const put=(s,x)=>z.file(s,xml+x)
 const escape=s=>s.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu,'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
 const links=arr=>'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+arr.map(([t,f],i)=>'<Relationship Id="rId'+(i+1)+'" Type="'+rel+t+'" Target="'+f+'"/>').join('')+'</Relationships>'
 put('_rels/.rels',links([['officeDocument','word/document.xml']]))
 put('word/_rels/document.xml.rels',links([['styles','styles.xml'],['footer','footer1.xml']]))
 put('[Content_Types].xml','<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+['document','styles','footer1'].map((f,i)=>'<Override PartName="/word/'+f+'.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.'+['document.main','styles','footer'][i]+'+xml"/>').join('')+'</Types>')
 put('word/footer1.xml','<w:ftr xmlns:w="'+w+'"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:fldSimple w:instr="PAGE"/></w:p></w:ftr>')
 put('word/styles.xml','<w:styles xmlns:w="'+w+'">'+['Normal','Title','Heading1'].map((id,i)=>'<w:style w:type="paragraph" w:styleId="'+id+'" '+(!i?'w:default="1"':'')+'><w:name w:val="'+(i===2?'heading 1':id)+'"/>'+(i?'<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>':'')+'<w:pPr>'+(i?'<w:keepNext/><w:keepLines/>':'')+'<w:widowControl/><w:spacing w:line="280" w:lineRule="auto" w:before="'+(i===2?240:0)+'" w:after="120"/>'+(i===2?'<w:outlineLvl w:val="0"/>':'')+'</w:pPr><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="標楷體"/>'+(i?'<w:b/>':'')+'<w:sz w:val="'+[24,36,30][i]+'"/><w:lang w:eastAsia="zh-TW"/></w:rPr></w:style>').join('')+'</w:styles>')
 const val=k=>el(k+'84').value.trim()
 const run=(s,{bold=false,color='000000',size=24,u=false}={})=>'<w:r><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:eastAsia="標楷體"/>'+(bold?'<w:b/>':'')+'<w:color w:val="'+color+'"/><w:sz w:val="'+size+'"/>'+(u?'<w:u w:val="single"/>':'')+'<w:lang w:eastAsia="zh-TW"/></w:rPr><w:t xml:space="preserve">'+escape(s)+'</w:t></w:r>'
 const para=(runs,align='left',indent=0,keep=false)=>'<w:p><w:pPr>'+(keep?'<w:keepNext/>':'')+'<w:widowControl/><w:snapToGrid w:val="0"/><w:spacing w:after="0" w:line="250" w:lineRule="auto"/><w:ind w:left="'+indent+'"/><w:jc w:val="'+align+'"/></w:pPr>'+runs+'</w:p>'
 const lines=s=>s.split(/\r?\n/).map(l=>row(para(run(l.trim()),'both',/^\s*\(\d+\)/.test(l)?330:/^\s/.test(l)?790:0,/^\d+\.\s|^\s*\(\d+\).{1,23}$/.test(l)),false,true)).join('')
 const row=(content,h=false,inside=false)=>'<w:tr><w:trPr>'+(h?'<w:tblHeader/>':'')+'</w:trPr><w:tc><w:tcPr><w:tcW w:w="9014" w:type="dxa"/>'+(inside?'<w:tcBorders><w:top w:val="nil"/><w:bottom w:val="nil"/></w:tcBorders><w:tcMar><w:top w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/></w:tcMar>':'')+'</w:tcPr>'+content+'</w:tc></w:tr>'
 const cell=s=>para(run(s),'center')
 let body=para(run(title84,{size:28,bold:true,color:'002060'}),'center',0,true)+para(run('管制編號： '+val('id')+'　　　　事業單位名稱：')+run(val('name'),{u:true}))+para(run('事業地址：'+val('addr')))+para(run('本次申請內容：'))+para(run(val('desc'),{color:'CC0000'}))
 body+='<w:tbl><w:tblPr><w:tblW w:w="9014" w:type="dxa"/><w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="6" w:color="000000"/>').join('')+'</w:tblBorders><w:tblCellMar><w:top w:w="55" w:type="dxa"/><w:left w:w="105" w:type="dxa"/><w:bottom w:w="55" w:type="dxa"/><w:right w:w="105" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="9014"/></w:tblGrid>'+row(cell(head84),true)+(val('intro')?lines(val('intro')):'')+lines(val('body'))+row(para(run(end84),'center',0,true))+row(cell('協審單位：'+(val('contact')||'　　　　　　　　　　電話：　　　　　　　')))+'</w:tbl><w:p><w:pPr><w:spacing w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>'
 const name=(val('name')||'案件').replace(/[\\/:*?"<>|]/g,'_')

 put('word/document.xml','<w:document xmlns:w="'+w+'" xmlns:r="'+rel.slice(0,-1)+'"><w:body>'+body+'<w:sectPr><w:footerReference w:type="default" r:id="rId2"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="851" w:right="1474" w:bottom="1220" w:left="1418" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>')
 const blob=await z.generateAsync({type:'blob',compression:'DEFLATE',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'})
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name.replace(/\.[^.]+$/,'').slice(0,85)+'_審查意見草案.docx';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
let viewed=[],seq=0
function resetView(){
 seq++;viewed=[];el('proof').hidden=true;el('ref').replaceChildren();el('preview').replaceChildren()
 el('records').replaceChildren()
}
function attachView(docs){
 resetView()
 viewed=docs.flatMap((d,i)=>d.pages.filter(p=>/^(pdf|png|jpg|jpeg|webp)$/.test(d.ext)).map(p=>[p,i]))
 el('proof').hidden=false;gallery6(docs)
 for(const [index,[p]] of viewed.entries())el('ref').add(new Option(p.ref+(p.weak?' · 低信度':''),String(index)))
 el('ref').selectedIndex=-1
 const seen=new Set()
 for(const line of report.split('\n')){
  const match=line.match(/^\[([A-Z]\d\d)\] (.+?)｜(.*)$/)
  if(!match||seen.has(match[1]+match[2]))continue
  seen.add(match[1]+match[2])
  const row=document.createElement('div');row.className='rbox';row.dataset.queue=/外部待核|原證待核|發文日|核備日|試車計畫書|EMS/.test(line)?'外部紀錄':/〔索引〕/.test(line)?'圖面索引':/表計|圖說|採樣|顏色|照片|管線|頁面|影像|圖面|原圖|定位/.test(line)?'圖像核對':'欄位及計算'
  row.dataset.title=match[1]+' '+match[2]
  const label=document.createElement('div');label.textContent=line;row.append(label)
  for(const [idx,[page]] of viewed.entries()){
   if(!match[2].replaceAll('※','').split('、').includes(page.ref))continue
   const btn=document.createElement('button');btn.textContent=page.ref;btn.onclick=()=>{el('ref').value=String(idx);renderPage();el('proof').scrollIntoView({block:'start'})}
   row.append(btn)
  }
  const state=document.createElement('select');state.setAttribute('aria-label','複核狀態 '+match[1])
  for(const tag of ['待核','已確認差異','已附或符合','不適用','須查外部紀錄'])state.add(new Option(tag))
  const note=document.createElement('input');note.placeholder='原頁、系統紀錄或判斷理由';note.setAttribute('aria-label','註記 '+match[1]);row.append(state,note)
  el('records').append(row);row.hidden=!!el('queue8').value&&el('queue8').value!==row.dataset.queue
 }
}
async function renderPage(){
 const item=viewed[el('ref').selectedIndex]
 if(!item)return
 const order=++seq,root=el('preview'),can=document.createElement('canvas')
 root.textContent='載入原頁中…'
 try{await preview(files[item[1]],Number(item[0].ref.match(/第(\d+)頁/)?.[1]||1),can)
 if(order!==seq)return
 can.onclick=()=>can.classList.toggle('actual')
 boxes5(can,item[0]);root.replaceChildren(can)
 }catch{if(order===seq)root.textContent='無法預覽，請開啟原檔確認。'}
}
el('ref').onchange=renderPage
for(const [id,step] of [['prev',-1],['next',1]])el(id).onclick=()=>{
 const s=el('ref')
 if(s.options.length){s.selectedIndex=Math.max(0,Math.min(s.options.length-1,s.selectedIndex+step));renderPage()}
}
function notes(){
 const rows=[...el('records').children].filter(x=>x.querySelector('select').selectedIndex||x.querySelector('input').value.trim())
 return rows.length?'\n\n【另列人工複核，不改寫自動判讀】\n'+rows.map(x=>x.dataset.title+'　'+x.querySelector('select').value+'　'+x.querySelector('input').value).join('\n'):''
}


let active5=[],base5=''
function present5(docs){
 active5=docs;base5=report;el('observations').value='';el('notice5').textContent='本次僅本機分析。'
 attachView(docs)
 for(const [k,[p]] of viewed.entries())if(p.pixel){
  const o=el('ref').options[k]
  o.textContent+=' · 圖塊 '+p.pixel.panels.length+' / 紅標 '+p.pixel.marks.length
 }
}
el('guide5').onclick=()=>{
 const z=new JSZip()
 const manifest={version:'P0.8.5',sources:manifest5(active5),items:[]}
 z.file('圖證.json',JSON.stringify(manifest,null,2))
 z.file('讀圖指引.txt','只看申請原件，不看審查意見。逐頁辨識符號落在哪個槽框、連線起訖及水流方向，區分定位線和管線，對照照片遠近、周界、水表、設備及積水。以可見物、所在區域、遮蔽和缺乏的關係為事實。不得猜測現場或未檢附。每一差異在 items 陣列新增 {"code":"R01","refs":["F02 第1頁"],"fact":"原頁區域、可見事實及判讀限制"}。僅用下列適用代碼，不更改 sources 或 version。若無差異保持空白陣列。僅輸出 JSON。\n'+Object.entries(actions5).map(([k,v])=>k+' '+v).join('\n'))
 z.file('頁面索引.txt',active5.slice(1).flatMap(d=>d.pages.map(x=>x.ref+' '+JSON.stringify(x.pixel||{}))).join('\n'))
 z.generateAsync({type:'blob'}).then(blob=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='讀圖資料格式.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)})
}
el('observations').onchange=async e=>{
 const f=e.target.files[0];if(!f)return
 const a=active5
 try{
 if(f.size>500000)throw Error('圖證檔過大')
 const data=JSON.parse((await f.text()).replace(/^\uFEFF/,''))
 if(a!==active5||!base5)return
 const supplement=interpret5(a,data)
 const prior=new Map([...el('records').children].map(x=>[x.dataset.title,[x.querySelector('select').selectedIndex,x.querySelector('input').value]]))
 report=base5+'\n\n'+supplement;attachView(a);el('out84').textContent='已更新圖證紀錄。請核對新資料後手動修訂草稿。'
 for(const row of el('records').children){
  const state=prior.get(row.dataset.title)
  if(state&&!/^([JKXNY]0\d) /.test(row.dataset.title)){row.querySelector('select').selectedIndex=state[0];row.querySelector('input').value=state[1]}
 }
 el('result').textContent=report;el('notice5').textContent='已另列 '+data.items.length+' 筆讀圖紀錄，請逐頁查核來源。'
 }catch(err){el('notice5').textContent='匯入未生效，保留前次結果。'+err.message}
 e.target.value=''
}
el('overlay5').onchange=renderPage
function boxes5(can,p){
 if(!p.pixel||!el('overlay5').checked)return
 const g=can.getContext('2d')
 for(const [items,color] of [[p.pixel.panels,'#009eae'],[p.pixel.marks,'#ee8d00']]){
  g.strokeStyle=color;g.lineWidth=3
  for(const {box:[x,y,w,h]} of items)g.strokeRect(x*can.width/100-3,y*can.height/100-3,w*can.width/100+6,h*can.height/100+6)
 }
}

let stop6
function cancel6(){stop6?.abort()}
function gallery6(docs){
 const root=el('gallery6');root.replaceChildren()
 const h=document.createElement('p');h.textContent='影像索引 · 點選檢視原頁。數字為 48 棵樹的支持票數，並非判讀正確率。';root.append(h)
 const pages=docs.flatMap(x=>x.pages)
 for(const title of forest6.labels.slice(1).concat('類型待核')){
 const sub=pages.filter(p=>classify6(p)?.title===title)
 if(!sub.length)continue
 const row=document.createElement('div');row.textContent=title+'　'
 for(const p of sub){
 const btn=document.createElement('button')
 btn.textContent=p.ref+' · '+classify6(p).votes
 btn.onclick=()=>{el('ref').selectedIndex=viewed.findIndex(([x])=>x===p);renderPage();el('preview').scrollIntoView({block:'nearest'})}
 row.append(btn)
 }
 root.append(row)
 }
}
el('queue8').onchange=()=>{for(const r of el('records').children)r.hidden=!!el('queue8').value&&el('queue8').value!==r.dataset.queue}

let vision85=new Map()
async function localRun(docs,status){
 const next85=new Map()
 const remember=el('reuse85').checked
 const targets=targets7(docs,base5),jobs=[],controller=stop6=new AbortController()
 let engine=false,skip='';const done=new Map()
 const btn=document.createElement('button')
 btn.textContent='停止圖面複核';btn.onclick=cancel6;el('notice5').after(btn)
 el('records').inert=true;el('observations').disabled=true;el('save').disabled=true
 try{
 if(targets.length){
 status('正在準備瀏覽器視覺模型，首次載入約 89 MB…')
 try{await init82();engine=true}catch{skip='視覺模型載入失敗，已保留標準圖面及文字核對。'}
 }
 for(const t of targets){
 if(controller.signal.aborted)break
 const j={...t}
 const vk=[docs[t.i].hash,docs[t.i].ext,t.no,t.type,el('mode').value].join('|')
 if(remember&&vision85.has(vk)){
  const prior=vision85.get(vk);next85.set(vk,prior)
  jobs.push({...j,...structuredClone(prior)});continue
 }
 if(['plan','sign','meter'].includes(t.type)){
 status('瀏覽器圖面複核 '+(jobs.length+1)+' / '+targets.length+'　'+t.ref)
 try{j.detail=await detail7(files[t.i],t)}catch{j.detailError=true}
 }
 if(engine&&!controller.signal.aborted){
 status('視覺辨識 '+(jobs.length+1)+' / '+targets.length+'　'+t.ref)
 const key=t.ref+'|'+(['sign','meter'].includes(t.type)?'photo':t.type)
 try{
 if(done.has(key))j.vision=done.get(key)
 else{
 const raw=docs[t.i].pages.find(q=>q.ref===t.ref)
 j.vision=await inspect82(files[t.i],t,raw,j.detail,controller.signal)
 done.set(key,j.vision)
 }
 }catch{j.visualError=true}
 }
 if(remember&&j.vision&&!j.detailError&&!j.visualError)next85.set(vk,structuredClone({detail:j.detail,vision:j.vision}))
 jobs.push(j)
 }
 vision85=next85
 }finally{btn.remove();el('records').inert=false;el('observations').disabled=false;el('save').disabled=false}
 if(docs!==active5)return
 const note=targets.length?'瀏覽器視覺辨識 '+jobs.filter(j=>j.vision).length+' / '+targets.length+' 筆。'+skip+(jobs.length<targets.length||jobs.some(j=>j.detailError||j.visualError)||controller.signal.aborted?'部分未完成，請另核原件。':''):'無符合加強判讀條件的圖頁，請確認已選齊附件。'
 report=base5+'\n\n'+note+'\n'+review82(docs,base5,jobs,el('scope').selectedIndex===1)
 base5=report
 attachView(docs);el('result').textContent=report;el('notice5').textContent=note;status(note)
}
const tell=s=>el('offline').textContent=s
navigator.serviceWorker?.addEventListener('message',e=>{
 if(e.data?.kind==='p82')tell('正在下載離線資源 '+e.data.percent+'% · 完成後可離線預審')
})
if('serviceWorker'in navigator&&window.isSecureContext){
 const previous85=navigator.serviceWorker.controller
 navigator.serviceWorker.addEventListener('controllerchange',()=>{if(previous85)tell('網站已更新，請先儲存草稿，再重新整理以套用新版。')})
 navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(reg=>{
 const w=reg.installing
 if(w)w.addEventListener('statechange',()=>{if(w.state==='redundant')tell('離線快取失敗，請連網後重新整理')})
 navigator.serviceWorker.ready.then(()=>tell('離線資源已就緒 · 文件僅在此裝置處理'))
 }).catch(()=>tell('無法安裝快取，請保持連線'))
}else tell('離線模式需要 HTTPS 及支援快取的瀏覽器')


el('printNow').onclick=()=>window.print();el('clearNow').onclick=()=>location.reload()
