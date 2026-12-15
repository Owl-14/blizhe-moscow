const fs=require('node:fs')
function project(data){
 const boards={avito:new Map(),cian:new Map()}
 for(const home of data.rows){
 for(const ad of [home,...home.also||[]]){
 const out=ad.src==='Авито'?boards.avito:ad.src==='Циан'?boards.cian:null
 if(!out)continue
 let x={url:ad.url,source:ad.src,priceSource:ad.via?'Мир квартир':ad.src,mirror:ad.via||null,observed:new Date(ad.seen||data.time).toISOString(),updated:ad.date||null,price:ad.price??home.price,address:home.addr,area:home.area,rooms:home.rooms,floor:home.floor}
 if(!home.unlocated)Object.assign(x,{lat:home.lat,lon:home.lon,metro:home.station,metroMeters:home.m,centerKm:home.km})
 out.set(x.url,x)
 }}
 return {avito:[...boards.avito.values()],cian:[...boards.cian.values()],auctions:data.lots||[]}
}
function coverage(data){
 const sources=new Map(),time=Date.parse(data.time)
 let resale=0
 for(const x of data.rows){
  if(x.n)continue
  resale++
  const counted=new Set()
  for(const ad of [x,...x.also||[]]){
   const key=ad.src
   if(!sources.has(key))sources.set(key,{source:key,homes:0,links:0,mirrored:0,observed24h:0,lastSeen:null})
   const r=sources.get(key)
   if(!counted.has(key))r.homes++
   counted.add(key)
   r.links++
   if(ad.via)r.mirrored++
   if(ad.seen&&time-ad.seen<=86400000)r.observed24h++
   if(ad.seen&&(!r.lastSeen||ad.seen>Date.parse(r.lastSeen)))r.lastSeen=new Date(ad.seen).toISOString()
  }
 }
 return {snapshot:data.time,coverage:'partial',resale,quality:data.quality,queue:data.boardIndex?.queue?.length,
 sources:[...sources.values()].map(s=>({...s,direct:s.links-s.mirrored})).sort((a,b)=>b.homes-a.homes)}
}
function save(data){
 const api=project(data)
 fs.mkdirSync('docs/api',{recursive:true})
 fs.writeFileSync('docs/api/coverage.json',JSON.stringify(coverage(data),null,2))
 for(const [key,items] of Object.entries(api)){
 const h={version:1,snapshot:data.time,coverage:'partial',count:items.length,items}
 if(key==='auctions')h.attribution='© OpenStreetMap contributors, ODbL https://www.openstreetmap.org/copyright'
 fs.writeFileSync('docs/api/'+key+'.json',JSON.stringify(h,null,1))
 }
}
module.exports={save,project,coverage}
