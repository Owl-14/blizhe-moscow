const pause=ms=>new Promise(r=>setTimeout(r,ms))
async function get(url,body){
 await pause(650)
 let r=await fetch(url,{signal:AbortSignal.timeout(24000),...body&&{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}})
 if(!r.ok)throw Error('HTTP '+r.status)
 return r
}
async function donor(add){
 const host='https://donstroy.moscow',coords={}
 for(let page=1;page<=200;page++){
 let {flats,total_flats}=await (await get(host+'/api/v1/flatssearch/choose_params_api_flats/',{page})).json()
 for(let x of flats){
 if(x.rooms<1||x.price_request||!x.link?.startsWith('/objects/'))continue
 let path=x.link.split('/').slice(0,3).join('/')+'/'
 if(!(path in coords)){
 let h=await (await get(host+path)).text()
 coords[path]=h.match(/coords&quot;:\[(55\.\d+),\s*(37\.\d+)\]/)?.slice(1).map(Number)||[]
 }
 let [lat,lon]=coords[path]
 add({src:'Донстрой',n:true,plan:true,lat,lon,addr:x.project+' · '+(x.quarter||'')+' · корпус '+x.building+' · кв. '+x.number,rooms:+x.rooms,area:+x.area,price:+x.price,floor:x.floor+'/'+x.floors_total,info:x.discount?'Уточните срок акции и совместимость с ипотекой.':'',url:host+x.link,images:x.plan?[host+x.plan]:[]})
 }
 if(flats.length<12||page*12>=total_flats)break
 }
}
async function abs(add){
 let after=null
 for(let i=0;i<35;i++){
 const r=await (await get('https://www.absrealty.ru/graphql/',{query:'query offers($after:String){allFlats(first:100,after:$after){pageInfo{endCursor hasNextPage} edges{node{offerId number rooms area price planPng plan isApartment project{name address coords} building{number} floor{number}}}}}',variables:{after}})).json()
 const {edges,pageInfo}=r.data.allFlats
 for(let {node:x} of edges){
 if(!x.offerId||x.isApartment||!/Москва\b|Москва,|г\. Москва|Московский,|Новая Москва|^Москва$/i.test(x.project.address)||/обл/i.test(x.project.address))continue
 let [lat,lon]=(x.project.coords||'').split(',').map(Number)
 add({src:'Абсолют',n:true,plan:true,lat,lon,addr:x.project.name+' · корпус '+x.building?.number+' · кв. '+x.number,rooms:+x.rooms,area:+x.area,price:Math.round(x.price),floor:String(x.floor?.number||''),info:x.project.address,url:'https://www.absrealty.ru/flats/?id='+encodeURIComponent(x.offerId),images:[x.planPng||x.plan].filter(Boolean)})
 }
 if(!pageInfo.hasNextPage)break
 after=pageInfo.endCursor
 }
}
module.exports=async(d,enrich)=>{
 let seen=new Set()
 function add(x){if(!seen.has(x.url)&&x.lat>55.35&&x.lat<56&&x.lon>37&&x.lon<38&&x.price>=4500000&&x.area>=24&&x.rooms>=1){seen.add(x.url);d.rows.push(enrich(x))}}
 await Promise.all([abs,donor].map(fn=>fn(add).catch(e=>d.errors.push(fn.name+' '+e.message))))
}
