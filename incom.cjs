// Public resale catalogue. Listing pages supply prices; detail pages provide the map pin.
const root='https://www.incom.ru/kupit-kvartiru/vtorichnaya/'
const urlFor=p=>p===1?root:root+'page-'+p+'/'
const clean=s=>s.replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/\s+/g,' ').trim()
function page(html){
 const rows=[]
 for(const s of html.split(/<div class="catalog-f__item c-i" data-object_id="/).slice(1)){
  const id=s.match(/^(\d+)"/)?.[1],title=s.match(/href="\/kupit-kvartiru\/(\d+)\/"[^>]*class="about__title">([\s\S]{1,550}?)<\/a>/)
  if(!id||title?.[1]!==id)continue
  const t=clean(title[2]).match(/^(\d+)-комнатная квартира,\s*([\d.,]+) м²,\s*этаж (\d+)\/(\d+)$/i)
  const addr=clean(s.match(/class="about__address">([^<]+)/)?.[1]||'')
  const price=Number((s.match(/class="about__price-current-value">([^<]+)/)?.[1]||'').replace(/[\s\u00a0]/g,''))
  const desc=clean(s.split('class="about__text"')[1]?.slice(0,3200)||'')
  if(!t||!/^Москва, /.test(addr)||/апартамент|студия|долю|доля|прода[её]тся комната|торгах|аукцион|ренты|доли в квартир/i.test(desc))continue
  const rooms=+t[1],area=Number(t[2].replace(',','.'))
  if(!(price>=4500000&&price<1e11&&area>=24&&area<=2000&&rooms>=1&&rooms<=30&&+t[3]>0&&+t[3]<=+t[4]))continue
  const images=[...new Set([...s.matchAll(/(?:data-)?src="(\/images\/CreateImagesResize\/SecondaryFlatSell\/\d+x\d+\/\d+\.jpg)"/g)].map(m=>'https://www.incom.ru'+m[1]))].slice(0,5)
  rows.push({src:'ИНКОМ',url:'https://www.incom.ru/kupit-kvartiru/'+id+'/',addr:addr.slice(8),price,rooms,area,floor:t[3]+'/'+t[4],images,n:false,unlocated:true,info:'Каталог вторичного жилья ИНКОМ'})
 }
 return rows
}
function locate(row,h){
 if(!h.includes('rel="canonical" href="'+row.url+'"'))return false
 const p=h.match(/class="title title_b price__title">([\d\s]+)</)
 const map=h.match(/new ymaps\.Map\("Ymap",\s*\{\s*center:\s*\[(55\.\d+),\s*(3[678]\.\d+)\]/)
 if(!map||!p||Number(p[1].replace(/\s/g,''))!==row.price)return false
 if(+map[1]<55.1||+map[2]<36.7||+map[2]>38.1)return false
 Object.assign(row,{lat:+map[1],lon:+map[2]})
 delete row.unlocated
 delete row.byAddress
 require('./feed.cjs').enrich(row)
 return true
}
async function download(url){
 await new Promise(r=>setTimeout(r,1400))
 const r=await fetch(url,{signal:AbortSignal.timeout(14000),redirect:'manual'})
 if(!r.ok)throw Object.assign(Error(String(r.status)),{status:r.status})
 return r.text()
}
async function scan(prev,data,read=download,cap=8,details=38){
 const known=new Map(prev.rows.filter(x=>x.src==='ИНКОМ'||x.also?.some(t=>t.src==='ИНКОМ')).flatMap(require('./history.cjs').separate).filter(x=>x.src==='ИНКОМ').map(x=>[x.url,x]))
 const found=new Map(),index={page:prev.incom?.page||1,pages:prev.incom?.pages||112}
 let stopped=false,errors=0
 function failure(e){
  if([403,429].includes(e.status)||++errors>=2)stopped=true
  data.errors.push('ИНКОМ '+(e.status||'ошибка загрузки'))
 }
 for(let i=0;i<cap&&!stopped;i++){
  try{
   const html=await read(urlFor(index.page)),items=page(html)
   if(!html.includes('catalog-f__item c-i'))throw Error('catalogue')
   const pages=[...html.matchAll(/href="\/kupit-kvartiru\/vtorichnaya\/page-(\d+)\/"/g)].map(m=>Number(m[1]))
   if(index.page===1&&pages.length)index.pages=Math.min(500,Math.max(...pages))
   for(const x of items)found.set(x.url,x)
   index.page=index.page%index.pages+1
   errors=0
  }catch(e){failure(e);break}
 }
 const pending=[]
 for(const row of found.values()){
  const last=known.get(row.url)
  if(last?.lat&&last.lon&&!last.byAddress&&last.addr===row.addr){
   Object.assign(row,{lat:last.lat,lon:last.lon});delete row.unlocated
   require('./feed.cjs').enrich(row)
  }else pending.push(row)
 }
 for(const x of known.values())if((x.unlocated||x.byAddress)&&!found.has(x.url))pending.push({...x})
 pending.sort((a,b)=>Number(!!a.byAddress)-Number(!!b.byAddress)||(known.get(a.url)?.seen||0)-(known.get(b.url)?.seen||0)||a.price-b.price)
 for(const x of pending.slice(0,details)){
  if(stopped)break
  try{
   const html=await read(x.url)
   if(locate(x,html))found.set(x.url,x)
   errors=0
  }catch(e){
   if([404,410].includes(e.status)){(data.removed??=[]).push(x.url);found.delete(x.url)}
   else failure(e)
  }
 }
 data.rows.push(...found.values())
 return index
}
module.exports={page,locate,scan,urlFor,download}
