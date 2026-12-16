// Public "Источник" links on individual listings. No inferred IDs or prices from similar listings.
const day=86400000
function mirror(id){return 'https://www.mirkvartir.ru/'+id+'/'}
function idOf(u){return u?.match(/^https:\/\/www\.mirkvartir\.ru\/(\d+)\/$/)?.[1]}
function target(raw){
 try{
 const u=new URL(decodeURIComponent(raw))
 if(u.protocol!=='https:'||u.port||u.username||u.password)return
 if(/^(www\.)?cian\.ru$/.test(u.hostname)&&/^\/sale\/flat\/\d+\/?$/.test(u.pathname))return {src:'Циан',url:'https://www.cian.ru'+u.pathname.replace(/\/?$/,'/')}
 if(/^(www\.)?avito\.ru$/.test(u.hostname)&&/^\/moskva\/kvartiry\/[\w.-]+_\d+\/?$/.test(u.pathname))return {src:'Авито',url:'https://www.avito.ru'+u.pathname.replace(/\/$/,'')}
 }catch{}
}
function related(h,all=false){
 let keys=new Set()
 for(let [,site,s] of h.matchAll(/sites\/(avito|cian|domclick)\.svg"([\s\S]{1,40000}?)<\/details>/gi)){
 if(!all&&site==="domclick")continue
 for(let [,id,html] of s.matchAll(/href="https:\/\/www\.mirkvartir\.ru\/(\d+)\/">([\s\S]*?)<\/a>/g)){
 if(html.includes('Обновлено')&&!html.includes('Снято'))keys.add(id)
 }}
 return [...keys]
}
function parse(h,id,now=Date.now()){
 let row
 for(let [,v] of h.matchAll(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/g)){
  try{const x=JSON.parse(v);if(x['@type']==='Product'&&x.url===mirror(id)&&String(x.sku)===id){row=x;break}}catch{}
 }
 const o=row?.offers,l=o?.availableAtOrFrom,addr=l?.address?.streetAddress
 if(!row||o?.availability!=='https://schema.org/InStock'||o.url!==row.url||o.priceCurrency!=='RUB'||l?.address?.addressLocality!=='Москва'||!addr)return
 const dt=row.description?.match(/обновлено (\d\d\.\d\d\.\d{4})/i)?.[1]?.split('.').reverse().join('-')
 if(!dt||!Number.isFinite(Date.parse(dt))||now-Date.parse(dt)>31*day||Date.parse(dt)>now+day)return
 const links=[...h.matchAll(/(?:www\.)?mirkvartir\.ru\/Goto\/R\/\?url=([^"\\&\s]+)/gi)].map(m=>target(m[1])).filter(Boolean)
 if(!links.length||links.some(t=>t.url!==links[0].url))return
 const source=h.match(/чник<!-- -->: <span role="link"[^>]+>(.*?)<\/span>/)?.[1]?.toLowerCase()
 if(source&&source!==(links[0].src==='Циан'?'cian.ru':'avito.ru'))return
 const props=Object.fromEntries((row.additionalProperty||[]).map(t=>[t.name,t.value]))
 const rooms=Number(props.rooms),area=parseFloat(String(props.area).replace(',','.')),floor=String(props.floor||''),price=Number(o.price)
 const lat=+l.geo?.latitude,lon=+l.geo?.longitude
 if(!(rooms>=1&&rooms<=30&&area>=24&&area<3000&&price>=4500000&&price<1e11&&lat>55.1&&lat<56.1&&lon>36.7&&lon<38.1))return
 const main=h.replace(/<script[\s\S]*?<\/script>/gi,'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').slice(0,3900)
 if(!/квартир/i.test(row.name)||/студи|доля|апартам|комната в /i.test(row.name)||/объявление (?:в архиве|снято)|аукцион|на торгах|прода[её]тся доля|долю в квартир|продаю долю|объект реализуется|снят[оа] с продажи/i.test(main))return
 const address=row.description.match(/по адресу: Москва, (.+?)\. Объявление о продаже/i)?.[1]||addr
 return require('./feed.cjs').enrich({...links[0],via:row.url,same:related(h,true).filter(k=>k!==id),n:false,addr:address,lat,lon,rooms,area,price,floor,date:dt,info:'Карточка и цена из «Мира квартир». Доступность оригинала уточните на площадке.',images:(Array.isArray(row.image)?row.image:[]).filter(s=>/^https:\/\/media\.mirkvartir\.me\//.test(s)).slice(0,4)})
}
function withdrawn(h,id){
 if(h==='')return true
 const page=h.match(/<meta property="og:url" content="([^"]+)"/)?.[1]
 if(page===mirror(id)&&!h.includes('schema.org/InStock')){
  const card=h.replaceAll('\\"','"').match(/"events":\[\{"pageType":"card"\}[^\]]{0,5000}\]/g)
  if(card?.length===1&&card[0].includes('{"isArchived":1}'))return true
 }
 for(const [,raw] of h.matchAll(/<script type="application\/ld\+json">([\s\S]+?)<\/script>/g)){
  try{
   const p=JSON.parse(raw)
   if(p['@type']==='Product'&&p.url===mirror(id)&&p.offers?.url===p.url&&String(p.sku)===id)
    return /^https:\/\/schema.org\/(OutOfStock|Discontinued|SoldOut)$/.test(p.offers.availability)
  }catch{}
 }
 return false
}
async function scan(prev,data,read=download,now=Date.now()){
 const old=prev.boardIndex||{},checked={...old.checked},parents={...old.parents},queue=new Set(old.queue||[])
 const known=new Map()
 for(let x of [...prev.rows,...data.rows]){
 if(x.n)continue
 for(let t of [x,...x.also||[]]){
 if(t.via&&idOf(t.via))known.set(idOf(t.via),t)
 for(let id of t.refs||[])if(/^\d+$/.test(id))queue.add(id)
 for(let p of t.platforms||[]){const id=idOf(p.link);if(id)queue.add(id)}
 }}
 for(let k of Object.keys(checked))if(now-checked[k]>7*day)delete checked[k]
 for(let k of Object.keys(parents))if(now-parents[k]>7*day)delete parents[k]
 const visited=new Set()
 let failures=0,stop=false,source=[],removed=[],deadline=Date.now()+720000
 async function run(id,parent=false){
 if(!/^\d+$/.test(id)||visited.has(id)||stop||Date.now()>deadline||visited.size>=320)return
 visited.add(id)
 let h
 try{h=await read(id)}
 catch(e){if(++failures>=3||[429,403].includes(e.status))stop=true;return}
 if(h&&!h.includes('mirkvartir.ru')&&!h.includes('МирКвартир')){if(++failures>=3)stop=true;return}
 failures=0
 if(parent)parents[id]=now
 else{checked[id]=now;queue.delete(id)}
 for(let k of related(h))if(!checked[k]||now-checked[k]>day)queue.add(k)
 if(withdrawn(h,id)){
  if(known.has(id))removed.push(known.get(id).url)
  removed.push(mirror(id));return
 }
 if(parent)return
 let x=parse(h,id,now)
 if(x)source.push(x)

 }
 let base=prev.rows.flatMap(x=>[x,...(x.also||[])]).filter(x=>!x.n&&idOf(x.url)&&x.src==='Мир квартир').sort((a,b)=>(parents[idOf(a.url)]||0)-(parents[idOf(b.url)]||0)||+!!b.initial-+!!a.initial||(a.km??100)-(b.km??100))
 let fresh=[...queue].filter(k=>!checked[k]||now-checked[k]>day)
 let stale=[...known.keys()].filter(k=>!checked[k]||now-checked[k]>day).sort((a,b)=>(checked[a]||0)-(checked[b]||0))
 // Reserve room for discovery even when the daily recheck queue fills up.
 for(let k of stale.slice(0,110))await run(k)
 for(let k of fresh.filter(k=>!known.has(k)).slice(0,50))await run(k)
 for(let i=0;i<base.length&&i<175&&!stop&&visited.size<320&&Date.now()<deadline;i+=12){
  for(let x of base.slice(i,Math.min(i+12,175)))await run(idOf(x.url),true)
  for(let k of [...queue].filter(k=>!visited.has(k)&&!known.has(k)&&(!checked[k]||now-checked[k]>day)).slice(0,18))await run(k)
 }
 for(let k of [...queue].filter(k=>!visited.has(k)&&(!checked[k]||now-checked[k]>day)))await run(k)
 if(stop)data.errors.push('Поиск ссылок через «Мир квартир» приостановлен площадкой')
 console.log('Board links',source.length)
 return {source,removed,state:{queue:[...queue].filter(k=>!checked[k]||now-checked[k]>day),checked,parents}}
}
async function download(id){
 await new Promise(r=>setTimeout(r,1050))
 let r=await fetch(mirror(id),{signal:AbortSignal.timeout(13000),redirect:'manual'})
 if([404,410].includes(r.status))return ''
 if(!r.ok)throw Object.assign(Error('http'),{status:r.status})
 const html=await r.text()
 if(!html.trim())throw Error('empty')
 return html
}
module.exports={target,related,parse,scan,withdrawn}

