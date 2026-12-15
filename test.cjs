const test=require('node:test'),assert=require('node:assert/strict')
const merge=require('./history.cjs'),notify=require('./notify.cjs'),{invalid}=require('./resale.cjs')
const now=Date.now(),day=86400000
function flat(id=1,price=17000000){return {src:'Restate',url:'https://www.restate.ru/base/'+id+'.html',rooms:1,area:40,price,addr:'Тестовая ул., '+id,floor:'4/7',n:false,m:500,km:5,lat:55.74,lon:37.62,station:'Тест'}}
function scan(before,rows,t=now,removed=[]){return merge(before,{rows,removed,errors:[]},t)}
const initial=merge({rows:[],time:new Date(now-day)},{rows:[flat()],errors:[]},now,true)
test('no alert on backfill, first observation and later cuts are separate',()=>{
 assert.equal(notify({rows:[]},initial),'')
 const next=scan(initial,[flat(),flat(2)],now+1000)
 assert.match(notify(initial,next),/Впервые/)
 const cut=scan(next,[flat(1,15900000)],now+2000)
 assert.equal(cut.rows[0].hist.length,2)
 assert.match(notify(next,cut),/Снижение/)
 assert.equal(notify(next,cut,'https://example.org/?limit=12'),'')
 assert.equal(notify(cut,scan(cut,[flat(1,15900000)],now+3000)),'')
})
test('grace period and explicit removal',()=>{
 assert.equal(scan(initial,[],now+day).rows.length,1)
 assert.equal(scan(initial,[],now+4*day).rows.length,0)
 assert.equal(scan(initial,[],now+1,[flat().url]).rows.length,0)
})
test('match address aliases and compute comparable median',()=>{
 let b={...flat(),addr:'ул. Тестовая, д. 1',url:'https://move.ru/objects/1/',src:'Move.ru'}
 let next=scan(initial,[flat(),b,...[2,3,4,5,6].map(i=>flat(i,20000000))])
 assert.equal(next.rows.length,6)
 let x=next.rows.find(x=>x.also)
 assert.equal(x.sample,5);assert.equal(x.saving,15)
 assert(invalid('Продаю 1/3 долю в трехкомнатной квартире'))
})
