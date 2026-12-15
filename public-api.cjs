const fs=require('node:fs')
function project(data){
 const boards={avito:new Map(),cian:new Map()}
 for(const home of data.rows){
 for(const ad of [home,...home.also||[]]){
 const out=ad.src==='Авито'?boards.avito:ad.src==='Циан'?boards.cian:null
 if(!out)continue
 let x={url:ad.url,source:ad.src,priceSource:ad.via?'Мир квартир':ad.src,mirror:ad.via||null,observed:new Date(ad.seen||data.time).toISOString(),updated:ad.date||null,price:home.price,address:home.addr,area:home.area,rooms:home.rooms,floor:home.floor}
 if(!home.unlocated)Object.assign(x,{lat:home.lat,lon:home.lon,metro:home.station,metroMeters:home.m,centerKm:home.km})
 out.set(x.url,x)
 }}
 return {avito:[...boards.avito.values()],cian:[...boards.cian.values()],auctions:data.lots||[]}
}
function save(data){
 const api=project(data)
 fs.mkdirSync('docs/api',{recursive:true})
 for(const [key,items] of Object.entries(api)){
 const h={version:1,snapshot:data.time,coverage:'partial',count:items.length,items}
 if(key==='auctions')h.attribution='© OpenStreetMap contributors, ODbL https://www.openstreetmap.org/copyright'
 fs.writeFileSync('docs/api/'+key+'.json',JSON.stringify(h,null,1))
 }
}
module.exports={save,project}
