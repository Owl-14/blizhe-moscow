module.exports=async function developers(data,enrich){
 async function get(url){
  await new Promise(r=>setTimeout(r,400))
  const res=await fetch(url,{signal:AbortSignal.timeout(30000)})
  if(!res.ok)throw Error('HTTP '+res.status)
  return res.json()
 }
 async function run(name,fn){try{await fn()}catch(e){data.errors.push(name+' · '+e.message)}}
 function add(src,lat,lon,addr,price,area,rooms,floor,url,info='',image){
  if(!(price>=4500000&&area>=24&&rooms>=1&&lat>55.35&&lat<56&&lon>37&&lon<38&&/^https:\/\/(fsk\.ru|granelle\.ru|moskva\.brusnika\.ru)\//.test(url)))return
  data.rows.push(enrich({images:[image].filter(Boolean),plan:true,src,n:true,lat:+lat,lon:+lon,addr,price:Math.round(price),area:+area,rooms:+rooms,floor:String(floor),url,info}))
 }
 async function pages(url,cb){
  for(let offset=0;offset<2000;){
   const page=await get(url+'limit=100&offset='+offset)
   page.results.forEach(cb)
   offset+=page.results.length
   if(!page.results.length||offset>=page.count)break
  }
 }
 async function fsk(){
  const projects=await get('https://fsk.ru/api/complex/')
  for(const p of projects.filter(p=>['skygarden','amber-city','simonovskij-val','sydney-city','rotterdam','the-lake','arhitektor','rezhiser'].includes(p.slug)&&p.price_from>0)){
   await run('ФСК '+p.slug,async()=>{
    const flats=await get('https://fsk.ru/api/v3/flats/all?complex_slug='+p.slug+'&limit=5000')
    for(const x of flats)if(x.status===0&&x.complex?.slug===p.slug&&x.rooms>0)
     add('ФСК',p.lat,p.lng,p.title+' · корпус '+(x.corpus?.number||'—')+' · кв. '+x.number,x.price,x.areaTotal,x.rooms,x.floorNumber,'https://fsk.ru/'+p.slug+'/flats?id='+encodeURIComponent(x.externalId||x._id),p.post_address,x.planFurniture||x.plan)
   })
  }
 }
 async function granel(){
  const projects=await get('https://granelle.ru/api/projects/?limit=100')
  for(const p of projects.filter(p=>['danilovskij','mnevniki','nizhegorodskaya','paveletskaya','dubrovka','triniti','beluck-kolomenskoe','basmanny','moskvichka','1-ya-frezernaya-21','zvenigorodskaya'].includes(p.slug)&&p.flat_min_price>0)){
   await run('Гранель '+p.slug,async()=>{
    const [lat,lon]=p.coords.split(',')
    await pages('https://granelle.ru/api/flats/?project='+p.slug+'&',x=>{
     if(x.project_slug===p.slug&&x.status===1&&x.type==='flat'&&x.rooms>0)
      add('Гранель',lat,lon,p.name+' · корпус '+x.building+' · кв. '+x.number,+x.current_price||x.price,x.area,x.rooms,x.floor+'/'+x.floor_count,'https://granelle.ru/flats/'+p.slug+'/'+x.id,+x.current_price>0&&+x.current_price<x.price?'Цена по акции, без скидки '+Math.round(x.price).toLocaleString('ru-RU')+' ₽. Уточните совместимость с ипотекой.':'',x.plan_png||x.plan)
    })
   })
  }
 }
 async function brusnika(){
  let projects=await get('https://moskva.brusnika.ru/api/projects/')
  await pages('https://moskva.brusnika.ru/api/filter/flats/?',x=>{
   const p=projects.find(p=>p.id===x.complex&&['izdanie','metronom','gertzena','mons','dom-a'].includes(p.slug))
   if(!p||x.is_booked||x.rooms<1)return
   add('Брусника',p.latitude,p.longitude,p.name+' · '+x.building_name+' · № '+x.flat_id,x.price,x.square,x.rooms,x.floor+'/'+x.building_floors_count,x.page_url,x.delivery_title||'',x.main_flat_image)
  })
 }
 await Promise.all([run('ФСК',fsk),run('Брусника',brusnika),run('Гранель',granel)])
}
