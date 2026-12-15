// Shared by the browser and the alert runner. Keep price, URL and history together.
function offerFor(x,src,now=Date.now()){
 if(x.n)return x
 const active=t=>!t.seen||now-t.seen<(t.via?2:3)*86400000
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
