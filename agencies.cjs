// Public sale catalogues. Only visible listing attributes, URLs and map positions.
const {enrich}=require('./feed.cjs')
const clean=s=>(s||'').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&amp;/g,'&').replace(/\s+/g,' ').trim()
const digits=s=>Number(clean(s).replace(/[^\d]/g,''))
const reject=s=>/апартамент|студи[яю]|прода[её]тся (?:комната|доля)|прода[её]м долю|продаю долю|дол[яюи] (?:в|квартир)|на торгах|аукцион|договор ренты|переуступк|продажа доли/i.test(s)
function accept(rows,src,url,addr,price,rooms,area,floor,lat,lon,images,description){
 if(!addr||!url||reject(description)||!(price>=4500000&&price<1e11&&rooms>=1&&rooms<=30&&area>=24&&area<=2000))return
 if(!/^[1-9]\d*(\/[1-9]\d*)?$/.test(floor)||+floor.split('/')[0]>+floor.split('/')[1])return
 const x={src,url,addr:clean(addr),n:false,price:+price,area:+area,rooms:+rooms,floor,images:[...new Set(images.filter(t=>/^https:\/\/[\w.-]+(?:\.selcdn\.net|\.avito\.st|\.rcloud\.ru|\.samoletplus\.ru|\.ndv\.ru)\//.test(t)))].slice(0,4),info:''}
 if(lat==null||lon==null)x.unlocated=true
 else if(+lat>55.1&&+lat<56.1&&+lon>36.7&&+lon<38.1)enrich(Object.assign(x,{lat:+lat,lon:+lon}))
 else return
 rows.push(x)
}
function vladis(h){
 const rows=[],o=JSON.parse(h.match(/<script id="__NEXT_DATA__" type="application\/json">(.*?)<\/script>/s)?.[1]||'{}')
 for(const t of o.props?.pageProps?.initialData?.realties||[]){
  const addr=t.address?.full_address_text,m=clean(t.title).match(/^(\d+)-комн\. квартира, ([\d.,]+) м², (\d+\/\d+) эт/)
  if(!m||!addr?.startsWith('Россия, Москва, ')||t.isNewBuilding!==false||t.isFromDeveloper||t.dealType!==1||!Number.isInteger(t.id)||t.seoUri!=='kupit-kvartiru/'+t.id)continue
  accept(rows,'Владис','https://vladis.ru/'+t.seoUri,addr.slice('Россия, Москва, '.length),t.price,m[1],m[2].replace(',','.'),m[3],t.address.lat,t.address.lon,(t.photos||[]).map(u=>u.base_url),t.description)
 }
 return rows
}
function tags(h){
 return [...new Set([...h.matchAll(/href="(?:https:\/\/vladis.ru)?\/(kupit-[a-z0-9-]*vtorichnoe[a-z0-9-]*)"/g)].map(t=>t[1]).filter(x=>!/studiu|apartam|planirovk/.test(x)))]
}
function ndv(h){
 const rows=[],images=new Map()
 for(const [,path,block] of h.matchAll(/class="item__images" href="(\/kupit-kvartiru\/view\/\d+)"[^>]*>([\s\S]{1,14000}?)<\/a>/g)){
  images.set('https://www.ndv.ru'+path,[...block.matchAll(/src="(https:\/\/omut\.ndv\.ru\/file\/[^"]+)"/g)].map(t=>t[1]))
 }
 for(const [,s] of h.matchAll(/<script[^>]*application\/ld\+json[^>]*>(.*?)<\/script>/gs)){
 let o
 try{o=JSON.parse(s)}catch{continue}
 for(const list of o['@graph']||[])for(const {item:t} of list.itemListElement||[]){
  const a=t?.about,p=t?.offers
  if(!/^https:\/\/www\.ndv\.ru\/kupit-kvartiru\/view\/\d+$/.test(t?.url)||t.url!==p?.url||p?.availability!=='https://schema.org/InStock'||p.priceCurrency!=='RUB'||a?.address?.addressRegion!=='Москва город'||!/\bквартира|, квартира/i.test(t.name))continue
  const props=Object.fromEntries((a.additionalProperty||[]).map(t=>[t.name,t.value]))
  accept(rows,'НДВ',t.url,a.address.streetAddress,p.price,a.numberOfRooms,a.floorSize?.value,props['Этаж']+'/'+props['Этажей в доме'],a.geo?.latitude,a.geo?.longitude,images.get(t.url)||t.image||[],t.name+' '+t.description)
 }}
 return rows
}
function sam(h){
 const rows=[],points=new Map()
 // Nuxt reuses coordinate literals via parameter names. Read just the literal list, never execute page scripts.
 const state=h.split('window.__NUXT__=')[1]?.split('</script>')[0]||''
 const names=state.match(/^\(function\(([\w$,]+)\)/)?.[1]?.split(',')||[]
 const params=new Map()
 try{
  const raw=state.slice(state.lastIndexOf('}(')+2).replace(/\)\);?\s*$/,'')
  const values=JSON.parse('['+raw.replace(/"(?:[^"\\]|\\.)*"|(^|,)\.(\d+)/g,(s,p,n)=>n?p+'0.'+n:s)+']')
  if(names.length===values.length)names.forEach((s,i)=>params.set(s,values[i]))
 }catch{}
 const coord=s=>params.has(s)?params.get(s):Number(s)
 for(const [,id,lat,lon] of h.matchAll(/friendly_id:(\d+),slug_prefix:[\s\S]{1,950}?,latitude:([\w$.]+),longitude:([\w$.]+)/g)){
  if(coord(lat)>55&&coord(lat)<56.1&&coord(lon)>36.7&&coord(lon)<38.1)points.set(id,[coord(lat),coord(lon)])
 }
 for(const [card] of h.matchAll(/<article class="LotCardMain_[\s\S]*?<\/article>/g)){
  const link=card.match(/href="(\/flats-id\/(?:[a-z0-9-]+-)?(\d+)\/)"/)
  const addr=clean(card.match(/class="LotCardMainAddressLot_[^"]+">([^<]+)/)?.[1])
  const p=digits(card.match(/class="LotCardPriceTotal_[^"]+">([^<]+)/)?.[1])
  const t=clean(card.match(/class="LotCardMainTitle [^"]+">([^<]+)/)?.[1]).match(/^(\d+)-к\. квартира, ([\d.,]+) м², (\d+) этаж/)
  if(!link||!addr.startsWith('Москва, ')||!t||!card.includes('Вторичка'))continue
  const [lat,lon]=points.get(link[2])||[]
  accept(rows,'Самолёт Плюс','https://samoletplus.ru'+link[1],addr.slice(8),p,t[1],t[2].replace(',','.'),t[3],lat,lon,[...card.matchAll(/<img src="(https:\/\/img\.samoletplus\.ru\/[^"]+)"/g)].map(m=>m[1]),clean(card))
 }
 return rows
}
function century(h){
 const rows=[],points=new Map()
 const meta=h.replace(/\\?&quot;/g,'"')
 for(const [,lat,lon,hash] of meta.matchAll(/"Latitude";d:(55\.\d+);s:9:"Longitude";d:(3[678]\.\d+);(?:(?!"Latitude")[\s\S]){1,110000}?"hash";s:32:"([a-f0-9]{32})"/g))points.set(hash,[lat,lon])
 for(const c of h.split('<div wire:key="offer_').slice(1)){
  const id=c.slice(0,32),url=c.match(/window\.openurl\(event,'(https:\/\/www\.century21\.ru\/nedvizhimost\/[\w-]*prodaza-[\w-]+)'/)?.[1]
  const addr=clean(c.match(/class="real-estate-card__address">([^<]+)/)?.[1])
  const price=digits(c.match(/class="real-estate-card__price">([^<]+)/)?.[1])
  const t=clean(c.match(/class="real-estate-card__title">([^<]+)/)?.[1]).match(/^([\d.,]+)\s*м², (\d+)-комн\. квартира, (\d+\/\d+) этаж/)
  if(!url||!addr.startsWith('Москва, ')||!t)continue
  const [lat,lon]=points.get(id)||[]
  accept(rows,'CENTURY 21',url,addr.slice(8).replace(/^([^,]+), \1, /,''),price,t[2],t[1].replace(',','.'),t[3],lat,lon,[...c.matchAll(/src="(https:\/\/[\w.-]+\.rcloud\.ru\/[^"]+)"/g)].map(m=>m[1]),clean(c.split('real-estate-card__description')[0].slice(0,22000)))
 }
 return rows
}
const ndvPaths=['r-moskva','room-1','room-2','room-3','room-4-plus','o-novomoskovskij']
const config={
 sam:{parse:sam,cap:13,pages:186,name:'Самолёт Плюс',url:p=>'https://samoletplus.ru/msk/flats/?'+(p===1?'':'page='+p+'&')+'property_subtype=resale'},
 century:{parse:century,cap:17,pages:260,name:'CENTURY 21',url:p=>'https://www.century21.ru/nedvizhimost/kupit-kvartiru'+(p===1?'':'?page='+p)},
 ndv:{parse:ndv,cap:6,pages:ndvPaths.length,name:'НДВ',url:p=>'https://www.ndv.ru/kupit-kvartiru/flats/'+ndvPaths[p-1]},
 vladis:{parse:vladis,cap:18,pages:1,name:'Владис',url:(p,links)=>'https://vladis.ru/'+(links[p-1]||'kupit-kvartiru-vtorichnoe')}
}
async function download(url){
 await new Promise(r=>setTimeout(r,1750))
 const r=await fetch(url,{signal:AbortSignal.timeout(16000),redirect:'manual'})
 if(!r.ok)throw Object.assign(Error('http'),{status:r.status})
 return r.text()
}
async function scan(prev,data,read=download){
 const state={...prev.agencies}
 await Promise.all(Object.entries(config).map(async([key,cfg])=>{
  let pages=cfg.pages,links=[],cursor=Math.max(2,Number(state[key])||2),fail=0
  const found=new Map(),visited=new Set()
  for(let i=0;i<cfg.cap;i++){
   const page=i===0?1:cursor>pages?2:cursor
   if(page>pages||visited.has(page))break
   visited.add(page)
   try{
    const h=await read(cfg.url(page,links))
    if(/<title[^>]*>[^<]*(?:captcha|доступ ограничен|вы не робот)/i.test(h))throw Object.assign(Error('verification'),{status:403})
    if(key==='vladis'&&page===1){
     links=['kupit-kvartiru-vtorichnoe',...tags(h).filter(t=>t!=='kupit-kvartiru-vtorichnoe')]
     pages=links.length
    }
    if(key==='sam'&&page===1){
     const numbers=[...h.matchAll(/\/msk\/flats\/\?page=(\d+)&(?:amp;)?property_subtype=resale/g)].map(t=>+t[1])
     if(numbers.length)pages=Math.min(500,Math.max(...numbers))
    }
    if(key==='century'&&page===1){
     const numbers=[...h.matchAll(/gotoPage\((\d+)\)/g)].map(t=>+t[1])
     if(numbers.length)pages=Math.min(500,Math.max(...numbers))
    }
    for(const x of cfg.parse(h))found.set(x.url,x)
    fail=0
   }catch(e){
    data.errors.push(cfg.name+' · '+(e.status||'загрузка')+' · '+page)
    if([403,429].includes(e.status)||++fail>=2||page===1)break
   }
   if(page>1)cursor=page===pages?2:page+1
  }
  if(!found.size)data.errors.push(cfg.name+' · нет доступных карточек')
  state[key]=cursor
  data.rows.push(...found.values())
 }))
 return state
}
module.exports={accept,vladis,tags,ndv,sam,century,scan}
