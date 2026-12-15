// Optional ADS-API feed. No raw responses, contacts or credential-bearing URLs are persisted.
const {enrich}=require('./feed.cjs')
const day=86400000
function stamp(t){return new Date(t+10800000).toISOString().slice(0,19).replace('T',' ')}
function normal(x){
 const site=Number(x.source_id),addr=String(x.address||'').trim()
 if(![1,4].includes(site)||+x.cat2_id!==2||+x.nedvigimost_type_id!==1||+x.is_actual===0||!addr)return
 if((x.city1||x.city||'').split(',').at(-1).trim()!=='Москва'||x.param_1957==='Новостройка')return
 let url
 try{url=new URL(x.url)}catch{return}
 if(url.username||url.password||url.port||!['https:','http:'].includes(url.protocol))return
 if(site===1?!/^(www\.)?avito\.ru$/.test(url.hostname)||!/^\/moskva\/kvartiry\/[\w.-]+_\d+\/?$/.test(url.pathname):!/^(www\.)?cian\.ru$/.test(url.hostname)||!/^\/sale\/flat\/\d+\/?$/.test(url.pathname))return
 const rooms=Number(x.param_1945||x.params?.['Количество комнат']),area=parseFloat(String(x.param_2313||x.params?.['Площадь']).replace(',','.')),price=Number(x.price)
 if(!(rooms>=1&&rooms<=30&&area>=24&&area<3000&&price>=4500000&&price<1e11)||/дол[яюи]|студи|апартамент|комната в|аукцион|торгах/i.test(x.title)||/прода[её]тся доля|продаю долю|на торгах/i.test(x.description))return
 let floor=+x.param_2113||+x.params?.['Этаж'],floors=+x.param_2213||+x.params?.['Этажей в доме']
 let row={src:site===1?'Авито':'Циан',url:'https://www.'+(site===1?'avito':'cian')+'.ru'+url.pathname,addr:addr.slice(0,160),price,rooms,area,floor:floor?String(floor)+(floors?'/'+floors:''):'',n:false,info:'Через ADS-API',images:(Array.isArray(x.images)?x.images:[]).map(t=>t?.imgurl).filter(u=>/^https:\/\/[\w.-]+\.(?:avito\.st|cian\.ru|cdn-cian\.ru)\//.test(u)).slice(0,3)}
 const lat=+x.coords?.lat,lon=+x.coords?.lng
 return lat>55.1&&lat<56.1&&lon>36.7&&lon<38.1?enrich({...row,lat,lon}):{...row,unlocated:true}
}
async function request(args){
 let u=new URL('https://ads-api.ru/main/api')
 u.search=new URLSearchParams({...args,user:process.env.ADS_API_USER,token:process.env.ADS_API_TOKEN})
 let r=await fetch(u,{redirect:'error',signal:AbortSignal.timeout(35000)})
 if(!r.ok)throw Error('HTTP '+r.status)
 const result=await r.json()
 if(!Array.isArray(result.data)||result.code&&+result.code!==200)throw Error('API')
 return result.data
}
async function scan(prev={},read=request,now=Date.now(),pause=()=>new Promise(r=>setTimeout(r,5600))){
 const top=Math.floor((now-30*60000)/1000)*1000,low=top-90*day
 let until=top,seen=new Map(),cursor=prev.until,complete=false,latest=true
 let boundary=prev.top?Math.max(low,Math.min(top-3600000,prev.top-600000)):low
 for(let i=0;i<12;i++){
 if(i)await pause()
 const a=await read({source:'1,4',city:'Москва',category_id:2,nedvigimost_type:1,withphone:0,is_actual:'11,1',sort:'desc',limit:1000,date1:stamp(boundary),date2:stamp(until)})
 if(a.length&&a.every(x=>!+x.price))throw Error('NO_PRICES')
 for(let x of a){let y=normal(x);if(y&&!seen.has(y.url))seen.set(y.url,y)}
 if(a.length<1000){
 if(latest&&prev.top&&boundary>low){until=Math.max(low,Math.min(cursor||boundary,boundary));latest=false;boundary=low;if(until>low)continue}
 complete=true;break
 }
 let earliest=Date.parse(a.at(-1).time.replace(' ','T')+'+03:00')
 if(!earliest||earliest+1000>=until)throw Error('PAGINATION')
 until=earliest+1000
 }
 return {rows:[...seen.values()],state:{top:complete||!latest?top:prev.top||top,until:complete?0:until,checked:now,count:seen.size}}
}
module.exports={normal,scan,stamp}

