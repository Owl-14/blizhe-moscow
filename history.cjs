const {enrich}=require('./feed.cjs'),day=86400000
const canon=require('./auctions.cjs').canon
function address(s){
 return canon(s.replace(/^Москва,\s*/i,'').replace(/^[^,]+ район,\s*/i,'').replace(/(\d[а-яА-Я]?),\s*к\.?\s*(\d+)/g,'$1к$2').replace(/пр-т(?=[,.\s])/gi,'пр-кт'))
}
function identity(u){
 const m=u.match(/^https:\/\/(?:www\.)?avito\.ru\/moskva\/kvartiry\/[\w.-]+_(\d+)\/?(?:\?.*)?$/)
 if(m)return 'avito:'+m[1]
 const c=u.match(/^https:\/\/(?:www\.)?cian\.ru\/sale\/flat\/(\d+)\/?(?:\?.*)?$/)
 return c?'cian:'+c[1]:u
}
function key(x){return !x.n&&/\d/.test(x.addr)&&/^\d+(\/\d+)?$/.test(x.floor)?[address(x.addr),x.rooms,x.area,String(x.floor).split('/')[0]].join('|'):x.url}
function sameFlat(a,b){
 if(a.floor!==b.floor){
  if([a,b].every(x=>String(x.floor).includes('/'))||a.unlocated||b.unlocated||a.price!==b.price)return false
  if(!(Math.hypot((a.lat-b.lat)*111,(a.lon-b.lon)*62)<.07))return false
 }
 if(!a.unlocated&&!b.unlocated&&Math.hypot((a.lat-b.lat)*111,(a.lon-b.lon)*62)>.15)return false
 if(a.price===b.price)return true
 if(Math.max(a.price,b.price)>1.15*Math.min(a.price,b.price))return false
 const id=x=>(x.via||x.url).match(/^https:\/\/www\.mirkvartir\.ru\/(\d+)\/$/)?.[1]
 const links=(x,y)=>id(y)&&(id(x)===id(y)||x.same?.includes(id(y))||x.refs?.includes(id(y)))
 return links(a,b)||links(b,a)
}
function separate(x){
 const {also,...main}=x
 return [main,...(also||[]).map(t=>({...main,via:undefined,refs:undefined,same:undefined,platforms:undefined,info:"",date:undefined,dc:undefined,checked:undefined,verified:undefined,...t}))]
}
function alternative(x){
 const {url,src,price,first,seen,initial,hist,via,info,date,refs,same,platforms,dc,verified,checked,images}=x
 return {url,src,price,first,seen,initial,hist,via,info,date,refs,same,platforms,dc,verified,checked,images,floor:x.floor}
}
function merge(prev,d,now=Date.now(),seed=false){
 let before=new Map()
 for(const x of prev.rows.flatMap(separate)){
  let id=identity(x.url)
  if(!before.has(id)||before.get(id).seen<x.seen)before.set(id,x)
 }
 let removed=new Set((d.removed||[]).map(identity)),oldTime=Date.parse(prev.time),archive={...prev.archive}
 let found=new Map(),seenSources=new Set()
 const unplaced=d.rows.filter(x=>x.unlocated&&!x.n)
 if(unplaced.length)require('./auctions.cjs').locate(unplaced,[...prev.rows,...d.rows].filter(x=>!x.byAddress&&!x.unlocated))
 for(let x of d.rows){
 let id=identity(x.url)
 if(!removed.has(id)&&x.price>=4500000&&x.rooms>=1&&x.area>=24&&(!x.via||!found.has(id)))found.set(id,x)
 }
 const out=[]
 for(let x of found.values()){
 let y=before.get(identity(x.url))
 delete x.also
 if(y?.same&&!x.same&&x.via===y.via)x.same=y.same
 if(y?.refs&&!x.refs)x.refs=y.refs
 if(y?.verified&&!x.verified)x.verified=y.verified
 if(x.unlocated){
 if(x.byAddress&&x.lat&&x.lon){delete x.unlocated;enrich(x)}
 else Object.assign(x,{km:100,m:99999,station:'Адрес без координат'})
 }
 if(y?.images?.length&&!x.images?.length&&x.area===y.area)x.images=y.images
 if(!x.platforms&&y?.platforms?.length&&x.price===y.price)x.platforms=y.platforms
 x.seen=now;x.first=y?.first||(y?oldTime:now)
 if((seed&&!y)||y?.initial||archive[x.url])x.initial=true
 delete archive[x.url]
 let a=y?.hist||x.hist||(y?[[oldTime,y.price]]:[])
 if(!a.length||a.at(-1)[1]!==x.price)a=[...a,[now,x.price]]
 x.hist=a.slice(-90)
 out.push(x);seenSources.add(x.src)
 }
 for(let y of before.values()){
 if(found.has(identity(y.url)))continue
 let last=y.seen||oldTime
 if(!removed.has(identity(y.url))&&now-last<(y.via?2:3)*day&&(!y.date||y.n||!Number.isFinite(Date.parse(y.date))||now-Date.parse(y.date)<=31*day)){
 let z={...y,seen:last,first:y.first||oldTime,hist:y.hist||[[oldTime,y.price]]}
 if(!y.first)z.initial=true
 delete z.also
 out.push(z)
 }else archive[y.url]=now
 }
 for(let u in archive)if(now-archive[u]>30*day)delete archive[u]
 let rows=[],unique=new Map()
 for(const x of out.sort((a,b)=>Number(now-a.seen>day)-Number(now-b.seen>day)||a.price-b.price||Number(!!a.unlocated)-Number(!!b.unlocated)||b.seen-a.seen)){
  const k=key(x),bucket=unique.get(k)||[]
  const y=bucket.find(t=>sameFlat(t,x))
  if(y){(y.also??=[]).push(alternative(x));continue}
  bucket.push(x);unique.set(k,bucket);rows.push(x)
 }
 const groups=new Map()
 for(let x of rows){
 delete x.saving;delete x.sample
 if(x.unlocated||now-x.seen>day)continue
 let k=[x.station,x.rooms,+x.n].join('|')
 if(!groups.has(k))groups.set(k,[])
 groups.get(k).push(x)
 }
 for(let group of groups.values())for(let x of group){
 let ps=group.filter(y=>x!==y&&Math.abs(y.area/x.area-1)<=.2&&Math.hypot((y.lat-x.lat)*111,(y.lon-x.lon)*62)<=2).map(y=>y.price/y.area).sort((a,b)=>a-b)
 if(ps.length>=5){
 let med=(ps[Math.floor(ps.length/2)]+ps[Math.floor((ps.length-1)/2)])/2
 x.saving=Math.round(100*(1-x.price/x.area/med));x.sample=ps.length
 }
 }
 const outIds=new Set(out.map(x=>identity(x.url)))
 return {quality:{observations:out.filter(x=>!x.n).length,grouped:out.length-rows.length,expired:[...before.keys()].filter(k=>!found.has(k)&&!removed.has(k)&&!outIds.has(k)).length,withdrawn:[...removed].filter(k=>before.has(k)).length},time:new Date(now),rows:rows.sort((a,b)=>a.url.localeCompare(b.url,'en')),archive,ok:d.ok,total:d.total,errors:d.errors.map(s=>s.slice(0,120)),sources:[...seenSources]}
}
module.exports=merge
module.exports.separate=separate
