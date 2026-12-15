const fs=require('fs'),feed=require('./feed.cjs'),merge=require('./history.cjs')
async function update(full=false){
 let prev=JSON.parse(fs.readFileSync(__dirname+'/data.json','utf8')),extra={rows:[],errors:[]}
 full=full||Date.now()-Date.parse(prev.lastFull||prev.time)>6*3600000
 const enabled=!!(process.env.ADS_API_USER&&process.env.ADS_API_TOKEN)
 const checkLots=full||!prev.auctionTime||Date.now()-Date.parse(prev.auctionTime)>3*3600000
 let [d,auctions,ads]=await Promise.all([
 feed(!full),
 checkLots?require('./auctions.cjs').scan(prev.lots):null,
 enabled?require('./ads.cjs').scan(prev.ads).catch(e=>{extra.errors.push(e.message==='NO_PRICES'?'ADS-API не вернул цены':'ADS-API не обновился');return null}):null,
 require('./resale.cjs')(extra,feed.enrich,prev.rows,full?55:16),
 require('./browser.cjs')(extra).catch(()=>extra.errors.push('browser unavailable')),
 full?require('./extra.cjs')(extra,feed.enrich):null])
 if(full)await feed.more(d)
 else {
 let a=prev.rows.filter(x=>x.src==='Мир квартир'&&!x.n).sort((a,b)=>(a.verified||0)-(b.verified||0))
 d.removed=[]
 let failed=0
 for(let y of a.slice(0,30)){
 let x={...y};delete x.checked;delete x.also;delete x.hist
 try{
 if(!await feed.check(x))d.removed.push(x.url)
 else if(x.checked){x.verified=Date.now();d.rows.push(x)}
 failed=0
 }catch{if(++failed>=3)break}
 await new Promise(r=>setTimeout(r,700))
 }
 }
 if(ads)extra.rows.unshift(...ads.rows)
 d.rows.push(...extra.rows)
 d.removed=[...(d.removed||[]),...(extra.removed||[])]
 d.errors.push(...extra.errors)
 console.log('Fetched',d.rows.length,'errors',d.errors.slice(-5))
 if(d.rows.length<8)throw Error('Insufficient data, keeping previous snapshot')
 let next=merge(prev,d)
 next.ads=ads?.state||prev.ads
 next.lots=(auctions?.lots||prev.lots||[]).filter(t=>t.ends>Date.now()&&Date.now()-t.checked<86400000)
 next.auctionTime=auctions?next.time:prev.auctionTime
 if(auctions?.errors?.length)next.errors.push(...auctions.errors)
 console.log('Lots:',next.lots.length,'ADS-API:',ads?.rows.length??'off')
 next.lastFull=full&&d.rows.some(x=>x.n)?next.time:prev.lastFull||prev.time
 if(next.rows.length<prev.rows.length*.65)throw Error('Coverage drop, keeping previous snapshot')
 let dest=__dirname+'/data.json'
 fs.writeFileSync(dest+'.tmp',JSON.stringify(next).replaceAll('},{"url":','},\n{"url":').replace(/},\{(?="(?:images|plan|src|dc|lat|n|rooms)")/g,'},\n{'))
 fs.renameSync(dest+'.tmp',dest)
 console.log('Total',next.rows.length,next.sources)
 return next
}
module.exports=update
if(require.main===module)update(process.argv.includes('--full')).catch(e=>{console.error(e.message);process.exitCode=1})
