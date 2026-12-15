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
 const deadline=Date.now()+(k==='ya'?50000:240000)
 for(let i=1;Date.now()<deadline;i++){
 {let r=await p.goto(url+(i===1?'':k==='ya'?'?page='+i:'?p='+i),{timeout:35000,waitUntil:'domcontentloaded'})
 if(!r.ok())throw Error(String(r.status()))
 await p.waitForTimeout(5000)}
 let rows=await p.evaluate('('+parse.toString()+')(document)')
 if(!rows.length)throw Error('no public cards')
 let n=d.rows.length
 for(let x of rows)if(!d.rows.some(y=>y.url===x.url))d.rows.push(x)
 console.log(k,i,d.rows.length-n)
 if(n===d.rows.length)break
 const next=await p.locator('a[rel="next"],a[data-marker="pagination-button/nextPage"],a[aria-label*="Следующая"],a[data-name="PaginationNext"],a[href*="?p='+(i+1)+'"],a[href*="page='+(i+1)+'"]').count()
 if(!next&&i>1)break
 }
 }catch(e){d.errors.push(k+' '+e.message.slice(0,80))}finally{await p.close()}
 }))
 }finally{await b.close()}
}
