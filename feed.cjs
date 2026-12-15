const fs=require('fs'),parse=require('./parse.cjs')
const metro=JSON.parse(fs.readFileSync(__dirname+'/metro.json'))
function dist(a,b,c,d){return Math.hypot((a-c)*111.2,(b-d)*62.6)}
function enrich(x){
 x.km=+dist(x.lat,x.lon,55.75393,37.620795).toFixed(2)
 let best=100
 for(let [n,a,b] of metro){let d=dist(x.lat,x.lon,a,b);if(d<best){best=d;x.station=n}}
 x.m=Math.round(best*1000);return x
}
const base='https://www.mirkvartir.ru/Москва/'
const jobs=[]
for(let t of ['Вторичное+жилье','Новостройки']){
 for(let i=1;i<=(t[0]=="В"?400:5);i++)jobs.push([base+t+'/'+(i===1?'':'?p='+i),t[0]=='Н'])
 for(let s of (t[0]=='В'?'Пролетарская Красносельская Рижская Белорусская Шаболовская Павелецкая Дубровка Автозаводская Сокольники Алексеевская Динамо Тульская Марьина+Роща Краснопресненская Площадь+Ильича Серпуховская Спортивная Фрунзенская Аэропорт Электрозаводская': 'Дубровка Автозаводская Тульская Алексеевская Римская').split(' '))for(let page=1;page<=(t[0]=="В"?(s==="Дубровка"?3:5):1);page++)jobs.push([base+"метро+"+s+"/"+t+"/"+(page>1?"?p="+page:""),t[0]=="Н"])
}
const byMetro=[],skips=new Set(require('./metro-skips.json'))
for(let name of new Set(metro.map(t=>t[0]))){
 if(skips.has(name))continue
 const url=base+'метро+'+name.replaceAll(' ','+')+'/Вторичное+жилье/'
 if(!jobs.some(j=>j[0]===url))byMetro.push([url,false])
}
jobs.push(...byMetro)
for(let id of [161,411,481,477,1165,1421,1874,1124,1688,1129,1131,530,518,1108,1580,118,1200])jobs.push(['https://api.pik.ru/v2/flat?block_id='+id,true,id])
async function get([url,n,id]){
 let r=await fetch(url,{signal:AbortSignal.timeout(16000)})
 if(!r.ok)throw Error(r.status)
 let list=[]
 if(id){
 let p=await r.json()
 for(let x of p.flats){
 let b=p.bulks.find(y=>y.id==x.bulk_id)||p.block
 if(x.type_id!=1||x.is_studio||x.status!='free'||x.isAuction||!(x.rooms>=1))continue
 let deal=x.benefits?.mortgage?.find(y=>/на весь срок/i.test(y.name)&&!/семейн/i.test(y.name))
 list.push({plan:true,images:[x.layout?.flat_plan_svg||x.layout?.flat_plan_png].filter(Boolean),url:'https://www.pik.ru/flat/'+x.id,n,src:'ПИК',lat:+b.latitude,lon:+b.longitude,addr:p.block.name+' · '+b.name+' · кв. '+x.number,rooms:+x.rooms,area:+x.area,price:+x.price,floor:x.floor+'',info:(b.settlement_date?'Заселение '+b.settlement_date:'')+(x.finish?.isFinish?' · с отделкой':''),deal:deal?.description?.replace(/<br.*?>/g,' ').replaceAll('&nbsp;',' ').replaceAll('&mdash;','—').replace(/<[^>]*>/g,'').slice(0,350)})
 }
 }else{
 let o=parse(await r.text()),a=Object.values(o).filter(x=>x?.parametersShort)
 if(!a.length)throw Error('empty')
 for(let x of a){
 let l=o[x.locationInfo],g=o[l?.coordinate],h=o[x.houseComplexInfo],s=x.parametersShort
 if(!g||l.regionId!=77||x.isArchived||x.isAdMixin||!/^[1-9]\d* комнат/.test(s)||/студи|апартам|долю|доля|доли |торги|аукцион|ренты|комната в /i.test(x.title+' '+x.description))continue
 let addr=o[l.addresses].map(k=>o[k]?.name).filter(y=>y&&y!='Москва').join(', ')
 let dc=o[x.listingOfferContact]?.linkAsPhone?.match(/domclick\.ru%2fcard%2fsale__flat__(\d+)/i)?.[1]
 list.push({images:(o[x.photos]||[]).filter(s=>/^https:\/\/media\.mirkvartir\.me\//.test(s)).slice(0,5),dc,n,src:'Мир квартир',url:x.url,lat:g.lat,lon:g.lon,addr:addr||h?.name||x.title,rooms:parseInt(s),area:+(x.price/x.pricePerArea).toFixed(1),price:x.price,floor:s.match(/(\d+\/\d+) этаж/)?.[1]||'',info:[h?.name,h?.deliveryDate,x.developerName].filter(Boolean).join(' · '),date:x.updateTime?.slice(0,10)})
 }}
 return list.filter(x=>x.price>=4500000&&x.area>=24&&x.lat>55.35&&x.lat<56&&x.lon>37&&x.lon<38&&/^https:\/\/www\.(pik|mirkvartir)\.ru\//.test(x.url)&&(!x.date||Date.now()-Date.parse(x.date)<31*86400000)).map(enrich)
}
async function refresh(quick=false,stationsOnly=false,backfill=false){
const slot=Math.floor(Date.now()/1800000)
const batch=backfill?jobs.slice(125,400):stationsOnly?byMetro:quick?jobs.filter(([url,n],j)=>!n&&(j<6||j%12===slot%12)):jobs
let rows=new Map(),i=0,ok=0,errors=[],failed=0,stopped=false
async function worker(){while(!stopped&&i<batch.length){let job=batch[i++];try{let a=await get(job);failed=0;ok++;for(let x of a)rows.set(x.url,x)}catch(e){errors.push(job[0]+' '+e.message);if(['429','403'].includes(e.message))stopped=true;if(e.message!=='404'&&++failed>=5){i=batch.length;break}}await new Promise(r=>setTimeout(r,backfill?1050:650))}}
if(backfill)await worker();else await Promise.all([worker(),worker()])
if(!stopped){
 for(const msg of errors.filter(e=>/timeout|fetch failed/i.test(e)).slice(0,4)){
  const job=batch.find(([url])=>msg.startsWith(url+' '))
  if(!job)continue
  await new Promise(r=>setTimeout(r,1200))
  try{
   const retry=await get(job)
   for(const x of retry)rows.set(x.url,x)
   ok++;errors.splice(errors.indexOf(msg),1)
  }catch(e){if(['429','403'].includes(e.message))break}
 }
}
let data={rows:[...rows.values()],time:new Date(),ok,total:batch.length,errors}
console.log(ok,rows.size,errors.length)
return data
}
module.exports=refresh

async function check(x){
 let r=await fetch(x.url,{signal:AbortSignal.timeout(11000)})
 if([404,410].includes(r.status))return false
 if(!r.ok)throw Error('HTTP '+r.status)
 let h=await r.text(),t=h.match(/<title>(.*?)<\/title>/i)?.[1]||'',price=t.match(/за (\d+) руб/)?.[1]
 let s=h.replace(/<script[\s\S]*?<\/script>/g,'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').slice(0,3200)
 if(/Департамент города Москвы по к|объявление (?:в архиве|снято)|аукцион|на торгах|торги по|объект реализуется|снят[оа] с продажи/i.test(s)||/студи|апартам|доля/i.test(t))return false
 if(require("./boards.cjs").withdrawn(h,x.url.split('/')[3]))return false
 x.refs=require("./boards.cjs").related(h)
 x.platforms=[]
 for(let a of h.matchAll(/sites\/(avito|cian)\.svg"([\s\S]{1,14000}?)<\/details>/gi)){
 let range=a[2].match(/<strong>(.*?)<\/strong>/)?.[1]?.replace(/<[^>]+>/g,'').trim()
 let link=a[2].match(/href="(https:\/\/www\.mirkvartir\.ru\/\d+\/)"/)?.[1]
 if(link&&range&&range.length<60)x.platforms.push({name:a[1]=='cian'?'Циан':'Авито',range,link})
 }
 if(price){x.price=+price;x.checked=true}
 return x.price>=4500000
}
function targets(data){let a=data.rows.filter(x=>!x.n&&!x.checked).sort((x,y)=>x.km-y.km);return [...a.filter(x=>x.price<=22e6).slice(0,200),...a.filter(x=>x.price>22e6).slice(0,100)]}
module.exports.targets=targets
module.exports.check=check
async function more(data,skipChecks=false){
 let a=skipChecks?[]:targets(data).filter(x=>x.src==="Мир квартир").slice(0,40),removed=new Set(),i=0
 async function worker(){while(i<a.length){let x=a[i++];try{if(!await check(x))removed.add(x.url)}catch{}await new Promise(r=>setTimeout(r,500))}}
 async function addA101(data){
 let json=async url=>(await fetch('https://a101.ru/api/'+url,{signal:AbortSignal.timeout(14000)})).json()
 let pool=[]
 for(let offset=0;offset<5000;offset+=100){
 let d=await json('flats/?limit=100&ordering=price&offset='+offset).catch(()=>null)
 if(!d){data.errors.push('А101 '+offset);break}
 pool.push(...d.results)
 if(offset+100>=d.count||!d.results.length)break
 await new Promise(r=>setTimeout(r,450))
 }
 let flats=pool.filter(x=>!x.studio&&x.room>=1&&x.status==1&&x.actual_price>=4500000&&x.area>=24)
 for(let slug of new Set(flats.map(x=>x.project_slug))){
 if(!['holm','desnarechie','prokshino','dzen-kvartaly','skandinaviya','yujnie-sadi','dom-na-dzhalilya'].includes(slug))continue
 try{let p=await json('projects/'+slug+'/'),[lat,lon]=p.coords.split(',').map(Number)
 if(!(lat>55.35&&lat<56&&lon>37&&lon<38))continue
 for(let x of flats.filter(y=>y.project_slug==slug))data.rows.push(enrich({plan:true,images:[x.big_layout_png||x.big_layout].filter(Boolean),n:true,src:'А101',lat,lon,addr:x.project+' · '+x.building+' · № '+x.id,rooms:x.room,area:+x.area,price:+x.actual_price,floor:x.floor+'/'+x.max_floor,info:'Ключи по плану · '+(x.stage_key_transfer_date||x.stage),url:'https://a101.ru/kvartiry/'+x.id+'/'}))
 }catch{data.errors.push('А101 '+slug)}}
 }
 await Promise.all([worker(),worker(),require("./developers.cjs")(data,enrich),addA101(data).catch(()=>data.errors.push('А101'))])
 let seen=new Set()
 data.rows=data.rows.filter(x=>{let k=x.src=='Мир квартир'?[x.addr.toLowerCase().replaceAll('ё','е'),x.floor,x.area,x.rooms,x.price].join('|'):x.url;if(/Красноказарменная.*16б|Ленинградский пр-кт, 33а|Южнопортовый.*26стрА/i.test(x.addr)||removed.has(x.url)||seen.has(k))return false;seen.add(k);return true})
 data.removed=[...removed,...(data.removed||[])];data.time=new Date()
 return data
}
module.exports.more=more

module.exports.enrich=enrich



