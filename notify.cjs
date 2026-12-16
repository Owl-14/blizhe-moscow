const fs=require('fs')
const {TELEGRAM_BOT_TOKEN:token,TELEGRAM_CHAT_ID:chat_id,SEARCH_URL}=process.env
function prepare(prev,next,url){
 const q=new URL(url||'https://owl-14.github.io/blizhe-moscow/?walk=1000&center=12').searchParams
 const offerFor=require('./offers.cjs'),source=q.get('src'),time=Date.parse(next.time)||Date.now()
 const old=new Map(prev.rows.flatMap(x=>[x,...x.also||[]].map(t=>[t.url,t.price??x.price]))),num=(key,d)=>+(q.get(key)||d)
 if(source==='Домклик')for(const x of prev.rows){
  const t=offerFor(x,source,Date.parse(prev.time))
  if(t?.src===source)old.set(t.url,t.price)
 }
 const matches=next.rows.map(x=>offerFor(x,source,time)).filter(Boolean).filter(x=>{
 let drop=old.get(x.url)>x.price,fresh=!old.has(x.url)&&!x.initial
 return (drop||fresh)&&(!q.get('type')||+x.n===num('type',0))&&x.price<=num('limit',22)*1e6&&x.price>=num('minPrice',0)*1e6&&x.rooms>=num('rooms',1)&&x.area>=num('area',24)&&x.km<=num('center',100)&&x.m<=num('walk',99999)&&(!source||source==='agencies'||source==='boards'||x.src===source)&&[x.addr,x.station,x.src,x.info].join(' ').toLowerCase().includes((q.get('query')||'').toLowerCase())&&(!q.get('event')||(q.get('event')==='hot'?x.saving>=10&&x.m<=1200:q.get('event')==='cut'?drop:fresh))
 }).sort((a,b)=>(b.saving||0)-(a.saving||0)||a.m-b.m)
 if(!matches.length)return ''
 return 'Ближе · новых предложений и снижений цены — '+matches.length+'\n'+matches.slice(0,5).map(x=>'\n'+(old.has(x.url)?'Снижение на '+(old.get(x.url)-x.price).toLocaleString('ru')+' ₽':'Впервые в подборке')+'\n'+x.addr+' · '+x.area+' м² · '+x.price.toLocaleString('ru')+' ₽\n'+x.url).join('\n')
}
module.exports=prepare
if(require.main===module&&token&&chat_id){
 const text=prepare(JSON.parse(fs.readFileSync(process.argv[2])),require('./data.json'),SEARCH_URL)
 if(text)fetch('https://api.telegram.org/bot'+token+'/sendMessage',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({chat_id,text,link_preview_options:{is_disabled:true}})}).then(r=>{if(!r.ok)throw Error()}).catch(()=>{console.error('Telegram delivery failed');process.exitCode=1})
}
