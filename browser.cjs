const parse=require('./cards.js')
const sites={
 avito:'https://www.avito.ru/moskva/kvartiry/prodam/vtorichka-ASgBAgICAkSSA8YQ5geMUg',
 cian:'https://www.cian.ru/kupit-kvartiru-vtorichka/',
 ya:'https://realty.yandex.ru/moskva/kupit/kvartira/vtorichniy-rynok/'
}
module.exports=async(d)=>{
 const {chromium}=require('playwright-core')
 const b=await chromium.launch({channel:process.platform==='win32'?'msedge':'chrome'})
 try{
 await Promise.all(Object.entries(sites).map(async([k,url])=>{
 let p=await b.newPage()
 try{
 const deadline=Date.now()+(k==='ya'?50000:240000),visited=new Set()
 let nextUrl=url
 for(let i=1;Date.now()<deadline;i++){
 if(!nextUrl||visited.has(nextUrl))break
 visited.add(nextUrl)
 {let r=await p.goto(nextUrl,{timeout:35000,waitUntil:'domcontentloaded'})
 if(!r.ok())throw Error(String(r.status()))
 if(new URL(p.url()).origin!==new URL(url).origin||/captcha|challenge/i.test(new URL(p.url()).pathname))throw Error('verification required')
 await p.waitForTimeout(3000)}
 let rows=await p.evaluate('('+parse.toString()+')(document)')
 if(!rows.length)throw Error('no public cards')
 let n=d.rows.length
 for(let x of rows)if(!d.rows.some(y=>y.url===x.url))d.rows.push(x)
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
 }catch(e){d.errors.push(k+' '+e.message.slice(0,80))}finally{await p.close()}
 }))
 }finally{await b.close()}
}
