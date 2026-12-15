const {enrich}=require('./feed.cjs'),day=86400000
function address(s){return s.toLowerCase().replaceAll('ё','е').replace(/(^|[\s,])(москва|улица|ул|д|дом|проспект|пр-т|пр-кт|пер|переулок|бульвар|б-р|шоссе|ш)(?=[.,\s])/g,'').replace(/корпус|корп\./g,'к').replace(/[.,\s-]/g,'')}
function key(x){return !x.n&&/\d/.test(x.addr)&&x.floor.includes('/')?[address(x.addr),x.rooms,x.area,x.floor,x.price].join('|'):x.url}
function merge(prev,d,now=Date.now(),seed=false){
 let before=new Map(prev.rows.flatMap(x=>[x,...(x.also||[]).map(t=>({...x,via:undefined,refs:undefined,platforms:undefined,info:"",date:undefined,dc:undefined,checked:undefined,...t,also:[]}))]).map(x=>[x.url,x]))
 let removed=new Set(d.removed),oldTime=Date.parse(prev.time),archive={...prev.archive}
 let found=new Map(),houses=new Map(),seenSources=new Set()
 for(let x of prev.rows)if(!x.unlocated&&!x.n&&x.lat)houses.set(address(x.addr),x)
 for(let x of d.rows){
 if(!x.unlocated&&!x.n&&x.lat)houses.set(address(x.addr),x)
 if(!removed.has(x.url)&&x.price>=4500000&&x.rooms>=1&&x.area>=24)found.set(x.url,x)
 }
 const out=[]
 for(let x of found.values()){
 let y=before.get(x.url)
 delete x.also
 if(y?.refs&&!x.refs)x.refs=y.refs
 if(y?.verified&&!x.verified)x.verified=y.verified
 if(x.unlocated){
 let h=houses.get(address(x.addr))
 if(h&&/\d/.test(x.addr)){x.lat=h.lat;x.lon=h.lon;delete x.unlocated;enrich(x)}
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
 if(found.has(y.url))continue
 let last=y.seen||oldTime
 if(!removed.has(y.url)&&now-last<3*day){
 let z={...y,seen:last,first:y.first||oldTime,hist:y.hist||[[oldTime,y.price]]}
 if(!y.first)z.initial=true
 delete z.also
 out.push(z)
 }else archive[y.url]=now
 }
 for(let u in archive)if(now-archive[u]>30*day)delete archive[u]
 let unique=new Map()
 for(let x of out.sort((a,b)=>a.seen===b.seen?Number(!!a.unlocated)-Number(!!b.unlocated):b.seen-a.seen)){
 let k=key(x),y=unique.get(k)
 if(y){if(x.url!==y.url)(y.also??=[]).push({url:x.url,src:x.src,first:x.first,seen:x.seen,initial:x.initial,hist:x.hist,via:x.via,info:x.info,date:x.date,refs:x.refs,platforms:x.platforms,dc:x.dc,verified:x.verified});continue}
 unique.set(k,x)
 }
 let rows=[...unique.values()]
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
 return {time:new Date(now),rows:rows.sort((a,b)=>a.url.localeCompare(b.url,'en')),archive,ok:d.ok,total:d.total,errors:d.errors.map(s=>s.slice(0,120)),sources:[...seenSources]}
}
module.exports=merge
