const fs=require('fs')
async function load(url){
 await new Promise(r=>setTimeout(r,850))
 let r=await fetch(url,{signal:AbortSignal.timeout(13000)})
 if(!r.ok)throw Error(String(r.status))
 return r.text()
}
function entries(html,m){
 if(m)return html.split(/data-id="\d{8,}">\s*<div class="search-item__viewport">/).slice(1).map(s=>{
 let path=s.match(/href=['"](\/objects\/[\w-]+\/)['"]/)?.[1]
 let hist=[]
 try{hist=JSON.parse(s.match(/price-history-wrapper :history='([^']+)'/)?.[1]||'[]').map(t=>[Date.parse(t.date),+t.price]).filter(t=>t[0]>0&&t[0]<=Date.now()&&t[1]>0).reverse()}catch{}
 return path&&{url:'https://move.ru'+path,hist}
 }).filter(Boolean)
 return html.split('<div data-id="').slice(1).map(s=>{
 let id=s.match(/^(\d+)"/)?.[1],a=s.match(/aria-label="(\d+)-комн квартира, (.+?), ([\d.,]+) м², (\d+\/\d+) эт\."/),p=s.match(/class="sri__price">([\s\d]+)₽/)
 if(!id||!a||!p||!s.includes('/area/moscow/')||/апартамент|торгах|доля в/i.test(s))return
 return {url:'https://www.restate.ru/base/'+id+'.html',rooms:+a[1],addr:a[2].replace(/\s+/g,' '),area:+a[3].replace(',','.'),floor:a[4],price:+p[1].replace(/\s/g,''),images:[...s.matchAll(/src="(\/attachment\/[^"]+)"/g)].slice(0,4).map(t=>'https://www.restate.ru'+t[1])}
 }).filter(Boolean)
}
function invalid(s){return /дол[яюи]\s+(?:в|квартир)|\d\s*\/\s*\d+\s*дол|прода[её]тся (?:доля|комната)|продаю (?:долю|комнату)|аукцион|на торгах|апартамент|по договору ренты/i.test(s)}

function detail(x,h,m){
 if(m){
 let d=JSON.parse(h.split('card:objects":{"object":')[1].split(',"meta":{"relations"')[0])
 let addr=h.match(/"streetAddress":"([^"]+)"/)?.[1]
 if(invalid(d.description)||!addr||![1,2].includes(d.status)||!/<title>[^<]+квартир/i.test(h)||/объявление (?:снято|в архиве)/i.test(h)||d.region_code!==77||!x.url.endsWith(d.id+'/')||/апартамент|доля в|аукцион|торгах|прода[её]тся доля/i.test(d.description))return
 Object.assign(x,{src:'Move.ru',price:+d.price.total,lat:d.point.lat,lon:d.point.lng,addr,area:d.area.total,rooms:d.place.rooms,floor:d.place.floor+'/'+d.place.floors,date:d.updated_at?.slice(0,10),images:d.media.filter(t=>t.type==='image').slice(0,5).map(t=>t.url)})
 if(x.hist?.at(-1)?.[1]!==x.price||x.hist.length<2)delete x.hist
 }else{
 let g=h.match(/data-lat="(55\.\d+)" data-lng="(37\.\d+)"/)
 if(invalid(h.split('class="base__descr">')[1]?.split('</div>')[0]||"")||!g||!/<title>[^<]+на вторичном рынке/i.test(h)||/объявление (?:снято|в архиве)/i.test(h))return
 Object.assign(x,{src:'Restate',lat:+g[1],lon:+g[2]})
 }
 x.n=false;x.info=''
 if(x.lat>55.35&&x.lat<56&&x.lon>37&&x.lon<38&&x.price>=4500000&&x.area>=24&&x.rooms>=1)return x
}
module.exports=async(d,enrich,old=[],cap=40)=>{
 let known=new Map(old.map(x=>[x.url,x]))
 await Promise.all([true,false].map(async m=>{
 let found=new Map(),errors=0,count=0
 try{
 for(let p=1;p<=12;p++){
 let url=(m?'https://move.ru/kvartiry/vtorichnaya/?page=':'https://msk.restate.ru/choice/moscow/'+(p%2?'owners_flats_sale':'kupit-kvartiru-na-vtorichke-ryadom-s-metro')+'?o=3&page=')+(m?p:Math.ceil(p/2))
 let a=entries(await load(url),m)
 if(!a.length)throw Error('empty')
 for(let x of a)found.set(x.url,x)
 }
 }catch(e){d.errors.push((m?'Move':'Restate')+' '+e.message)}
 for(let x of [...found.values()].sort((a,b)=>(known.get(a.url)?.seen||0)-(known.get(b.url)?.seen||0)).slice(0,cap)){
 try{let row=detail(x,await load(x.url),m);errors=0;if(row){d.rows.push(enrich(row));count++}}
 catch(e){if(['404','410'].includes(e.message)){(d.removed??=[]).push(x.url);continue}if(++errors>=3||['403','429'].includes(e.message)){d.errors.push((m?'Move':'Restate')+' '+e.message);break}}
 }
 console.log(m?'Move':'Restate',found.size,count)
 }))
}


module.exports.invalid=invalid
