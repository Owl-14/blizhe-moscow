// Shared by the browser and the alert runner. Keep price, URL and history together.
function offerFor(x,src,now=Date.now()){
 const active=t=>!t.seen||now-t.seen<(t.via?2:3)*86400000
 if(src==='agencies'||src==='boards'){
  if(x.n)return null
  const allowed=src==='boards'?['Авито','Циан']:['ИНКОМ','НДВ','Владис','Самолёт Плюс','CENTURY 21']
  const chosen=[x,...x.also||[]].find(t=>allowed.includes(t.src)&&active(t))
  if(!chosen)return null
  src=chosen.src
 }
 if(x.n)return x
 if(src==='Домклик'){
  const {also,...primary}=x
  const matches=[primary,...also||[]].filter(active)
  const t=matches.find(t=>t.src==='Мир квартир'&&/^\d+$/.test(t.dc)&&/^https:\/\/www\.mirkvartir\.ru\/\d+\/$/.test(t.url))
  if(!t)return null
  const row={...primary,checked:false,date:null,verified:null,...t,src,url:'https://domclick.ru/card/sale__flat__'+t.dc,
   via:t.url,info:'Цена и статус по «Миру квартир». Домклик может запросить авторизацию.',also:matches.filter(a=>a!==t)}
  delete row.dc
  if(row.price!==x.price){delete row.saving;delete row.sample}
  if(!row.images?.length)row.images=x.images
  return row
 }
 if(!x.also?.length)return active(x)?x:null
 const {also,...primary}=x
 const live=[primary,...also].filter(active)
 const pick=live.find(t=>t.src===src)||live[0]
 if(!pick)return null
 if(pick===primary&&live.length===also.length+1)return x
 let row={...primary,checked:false,via:null,verified:null,dc:null,platforms:null,date:null,info:'',...pick,also:live.filter(t=>t!==pick)}
 if(row.price!==x.price){delete row.saving;delete row.sample}
 if(!row.images?.length)row.images=x.images
 return row
}
module.exports=offerFor
