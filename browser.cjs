const parse=require('./cards.js')
const poll=require('./poll.cjs')
const sites={
 cian:'https://www.cian.ru/kupit-kvartiru-vtorichka/',
 ya:'https://realty.yandex.ru/moskva/kupit/kvartira/vtorichniy-rynok/'
}
module.exports=async(d)=>{
 const {chromium}=require('playwright-core')
 const b=await chromium.launch({channel:process.platform==='win32'?'msedge':'chrome'})
 try{
 await Promise.all(Object.entries(sites).map(async([k,url])=>{
 if(k==='cian'&&!poll.due(d,k))return
 let status='ok',count=0,retryAfter
 let p=await b.newPage()
 try{
 const deadline=Date.now()+(k==='ya'?50000:240000),visited=new Set()
 const resume=k==='cian'?d.directPoll?.cian?.page:null
 let i=Number.isSafeInteger(resume)&&resume>1?resume:1
 let nextUrl=i===1?url:url+'?p='+i
 for(;Date.now()<deadline;i++){
 if(!nextUrl||visited.has(nextUrl))break
 if(k==='cian'&&count){
  if(Date.now()+90000>=deadline){status='resume:'+i;break}
  await p.waitForTimeout(90000)
 }
 visited.add(nextUrl)
 {let r=await p.goto(nextUrl,{timeout:35000,waitUntil:'domcontentloaded'})
 if(!r.ok()){retryAfter=r.headers()['retry-after'];throw Error(String(r.status()))}
 if(new URL(p.url()).origin!==new URL(url).origin||/captcha|challenge/i.test(new URL(p.url()).pathname))throw Error('verification required')
 await p.waitForTimeout(3000)}
 let rows=await p.evaluate('('+parse.toString()+')(document)')
 if(!rows.length){
  if(/captcha|проверка|вы не робот/i.test(await p.title()))throw Error('verification required')
  throw Error('no public cards')
 }
 let n=d.rows.length
 for(let x of rows)if(!d.rows.some(y=>y.url===x.url))d.rows.push(x)
 count+=d.rows.length-n
 console.log(k,i,d.rows.length-n)
 if(n===d.rows.length)break
 const hrefs=await p.locator('a[rel="next"],a[data-marker="pagination-button/nextPage"],a[aria-label*="Следующая"],a[data-name="PaginationNext"],a[href*="p="],a[href*="page="]').evaluateAll(links=>links.map(a=>a.href))
 nextUrl=hrefs.find(href=>{
  try{
   const u=new URL(href),root=new URL(url)
   return u.origin===root.origin&&!u.username&&!u.password&&u.pathname===root.pathname&&u.searchParams.get(k==='ya'?'page':'p')===String(i+1)
  }catch{return false}
 })
 }
 }catch(e){
  status=/^\d{3}$/.test(e.message)?e.message:e.message==='verification required'?'verification':e.message==='no public cards'?'empty':'network'
  d.errors.push(k+' '+status)
 }finally{
  if(k==='cian'){
   const resume=status.startsWith('resume:')
   const entry=poll.record(d,k,resume?'ok':status,count,retryAfter)
   if(resume)entry.page=Number(status.slice(7))
  }
  await p.close()
 }
 }))
 }finally{await b.close()}
}
