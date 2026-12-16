const {accept}=require('./agencies.cjs')
const path='/moskva/kvartiry/prodam/vtorichka-ASgBAgICAkSSA8YQ5geMUg'
const root='https://www.avito.ru'+path
function parse(h){
 const rows=[],visible=new Set([...h.matchAll(/data-item-id="(\d+)"/g)].map(t=>t[1]))
 for(const [,raw] of h.matchAll(/<script[^>]*data-mfe-state="true"[^>]*>([\s\S]*?)<\/script>/g)){
  let page
  try{page=JSON.parse(raw)?.loaderData?.data}catch{continue}
  if(page?.url?.split('?')[0]!==path||!Array.isArray(page?.catalog?.items))continue
  for(const x of page.catalog.items){
   if(x?.type!=='item'||x.isReserved||!visible.has(String(x.id)))continue
   const m=x.title?.replace(/\s+/g,' ').match(/^(\d+)-к\. квартира, ([\d.,]+) м², (\d+\/\d+) эт/)
   const addr=x.coords?.address_user,u=x.urlPath?.split('?')[0]
   if(!m||!addr?.startsWith('Москва, ')||!/^\/moskva\/kvartiry\/[\w.-]+_\d+$/.test(u)||!u.endsWith('_'+x.id))continue
   accept(rows,'Авито','https://www.avito.ru'+u,addr.slice(8),x.priceDetailed?.value,m[1],m[2].replace(',','.'),m[3],x.coords.lat,x.coords.lng,(x.images||[]).map(t=>t['636x636']||t['416x416']||t['318x318']),x.title)
  }
 }
 return rows
}
function next(h,n){
 const href=h.match(/<a[^>]*data-marker="pagination-button\/nextPage"[^>]*href="([^"]+)"/)?.[1]?.replaceAll('&amp;','&')
 if(!href)return
 try{
  const u=new URL(href,root)
  if(u.origin==='https://www.avito.ru'&&!u.username&&!u.password&&u.pathname===path&&u.searchParams.get('p')===String(n))return u.href
 }catch{}
}
async function scan(d,read=async url=>{
 const r=await fetch(url,{signal:AbortSignal.timeout(20000),redirect:'manual'})
 if(!r.ok)throw Error('HTTP '+r.status)
 return r.text()
},pause=4000){
 let url=root,seen=new Set(),deadline=Date.now()+240000
 for(let page=1;url&&Date.now()<deadline;page++){
  try{
   if(page>1)await new Promise(r=>setTimeout(r,pause))
   const html=await read(url),items=parse(html)
   if(!items.length){d.errors.push('Авито: нет доступных карточек на странице '+page);break}
   const added=items.filter(x=>!seen.has(x.url))
   if(!added.length)break
   for(const t of added){seen.add(t.url);d.rows.push(t)}
   url=next(html,page+1)
  }catch(e){d.errors.push('Авито '+(/^HTTP \d+$/.test(e.message)?e.message:'недоступно')+' · стр. '+page);break}
 }
 return seen.size
}
module.exports={root,parse,next,scan}
