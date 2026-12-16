// Local read-only MCP over stdio. The only input file is this checkout's generated snapshot.
const fs=require('node:fs'),readline=require('node:readline')
const offerFor=require('./offers.cjs'),{coverage}=require('./public-api.cjs')
const versions=['2025-11-25','2025-06-18','2025-03-26','2024-11-05']
const sources=['boards','Авито','Циан','agencies','all']
const definitions=[
 {name:'search_flats',description:'Поиск вторичных квартир Москвы в локальном снимке. boards объединяет Авито и Циан. Расстояния по прямой. Цены предложений в рублях. Доступность оригиналов проверяйте у продавца.',inputSchema:{type:'object',additionalProperties:false,properties:{
  source:{type:'string',enum:sources,default:'boards'},maxPriceRub:{type:'integer',minimum:1},minRooms:{type:'integer',minimum:1},
  maxMetroM:{type:'number',minimum:0},maxCenterKm:{type:'number',minimum:0},limit:{type:'integer',minimum:1,maximum:50,default:10}
 }},annotations:{readOnlyHint:true}},
 {name:'coverage',description:'Охват вторички по источникам, время снимка и статусы прямых проверок. Время в directPoll указано в миллисекундах Unix.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true}}
]
function query(data,args,now=Date.now()){
 const {source='boards',maxPriceRub=Infinity,minRooms=1,maxMetroM=Infinity,maxCenterKm=Infinity,limit=10}=args
 const hits=[]
 for(const home of data.rows){
  if(home.n)continue
  const x=offerFor(home,source,now)
  if(!x||!['boards','all','agencies'].includes(source)&&x.src!==source)continue
  if(x.price>maxPriceRub||x.rooms<minRooms||x.m>maxMetroM||x.km>maxCenterKm)continue
  if(x.unlocated&&(maxMetroM!==Infinity||maxCenterKm!==Infinity))continue
  hits.push({address:x.addr,priceRub:x.price,area:x.area,rooms:x.rooms,floor:x.floor,
   metro:x.unlocated?null:x.station,metroM:x.unlocated?null:x.m,centerKm:x.unlocated?null:x.km,
   source:x.src,priceSource:x.via?'Мир квартир':x.src,url:x.url,mirror:x.via||null,observed:new Date(x.seen||data.time).toISOString()})
 }
 return {snapshot:data.time,coverage:'partial',total:hits.length,items:hits.sort((a,b)=>a.priceRub-b.priceRub||a.url.localeCompare(b.url)).slice(0,limit)}
}
function valid(def,args){
 if(!args||typeof args!=='object'||Array.isArray(args))return false
 return Object.entries(args).every(([k,v])=>{
  const p=def.inputSchema.properties
  if(!Object.hasOwn(p,k))return false
  const rule=p[k]
  if(rule.enum)return rule.enum.includes(v)
  return Number.isFinite(v)&&(rule.type!=='integer'||Number.isSafeInteger(v))&&v>=rule.minimum&&v<=(rule.maximum??Infinity)
 })
}
function answer(m){
 const id=m?.id??null
 const fail=(code,message)=>({jsonrpc:'2.0',id,error:{code,message}})
 if(m?.jsonrpc!=='2.0'||typeof m.method!=='string')return fail(-32600,'Invalid request')
 if(m.id===undefined)return
 let result
 switch(m.method){
 case 'initialize':
  result={protocolVersion:versions.includes(m.params?.protocolVersion)?m.params.protocolVersion:versions[0],capabilities:{tools:{}},serverInfo:{name:'blizhe-moscow',version:'1.0.0'}};break
 case 'ping':result={};break
 case 'tools/list':result={tools:definitions};break
 case 'tools/call':{
  const def=definitions.find(t=>t.name===m.params?.name),args=m.params?.arguments??{}
  if(!def||!valid(def,args))return fail(-32602,'Unknown tool or invalid filter')
  try{
   const data=JSON.parse(fs.readFileSync(__dirname+'/data.json','utf8'))
   const out=def.name==='coverage'?coverage(data):query(data,args)
   result={content:[{type:'text',text:JSON.stringify(out)}],structuredContent:out}
  }catch{result={isError:true,content:[{type:'text',text:'Снимок недоступен. Проверьте data.json.'}]}}
  break
 }
 default:return fail(-32601,'Method not found')
 }
 return {jsonrpc:'2.0',id,result}
}
if(require.main===module)readline.createInterface({input:process.stdin,crlfDelay:Infinity}).on('line',line=>{
 let response
 try{response=answer(JSON.parse(line))}catch{response={jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}}}
 if(response)process.stdout.write(JSON.stringify(response)+'\n')
})
module.exports={query,answer}
