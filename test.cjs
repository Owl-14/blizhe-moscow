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


const ads=require('./ads.cjs'),lots=require('./auctions.cjs')
const ad={cat2_id:2,nedvigimost_type_id:1,city1:'Москва',source_id:4,url:'https://www.cian.ru/sale/flat/1234/?utm=ignored',price:14500000,param_1945:1,param_2313:'38,5',param_2113:3,param_2213:10,address:'Тестовая ул., 1',coords:{lat:55.7,lng:37.5},is_actual:1,phone:'private'}
test('only residential sale data and original clean URLs',()=>{
 let x=ads.normal(ad)
 assert.equal(x.floor,'3/10');assert.equal(x.area,38.5);assert(!('phone' in x));assert(!x.url.includes('?'))
 assert.equal(ads.normal({...ad,source_id:1,url:'https://www.avito.ru/moskva/kvartiry/1-k._kvartira_12345'}).src,'Авито')
 for(let f of [{is_actual:0},{city1:'Химки'},{url:'https://example.com'},{price:0},{title:'Доля'}])assert(!ads.normal({...ad,...f}))
})
test('overlapping windows keep each URL once',async()=>{
 let pages=0
 let t=await ads.scan({},async opts=>{
 assert.equal(opts.withphone,0)
 return pages++===0?Array(1000).fill({...ad,time:ads.stamp(now-3600000)}):[ad]
 },now,async()=>{})
 assert.equal(pages,2);assert.equal(t.rows.length,1);assert.equal(t.state.until,0)
 await assert.rejects(ads.scan({},async()=>[{price:0}]),/NO_PRICES/)
})
test('auction verifies item, time, cadastral region and excludes shares',()=>{
 let card='ЦДТ Код торгов: 123 Банкротные торги 11 просмотров (+2 сегодня) Квартира 41 кв.м., г. Москва, ул. Тестовая, д. 5, кв. 6, 77:11:1234567:98 Категория имущества Прием заявок Участники могут Начальная цена 10 000 000,00 ₽ Шаг аукциона: 500 000,00 ₽ Период приема заявок: с 01.01.2027 10:00 по 01.02.2027 10:00 Дата и время торгов: 02.02.2027 12:00 Задаток Задаток: 5%'
 let time=Date.parse('2027-01-10'),get=h=>lots.parse('cdt-123',h,time)
 assert.equal(get(card).deposit,500000);assert.equal(get(card).addr,'ул. Тестовая, д. 5')
 for(let h of [card.replace('Квартира','доля квартиры'),card.replace('77:','50:'),card.replace('123 ','124 ')])assert(!get(h))
 assert(!lots.parse('cdt-123',card,Date.parse('2027-02-02')))
 assert(!lots.parse('mets-222-2','Купить Kia Spectra. Лот: 222-МЭТС-2 Квартира в Москве 45 кв.м.'))
})


test('fallback dispatches once only for a late and idle workflow',async()=>{
 const backup=require('./backup.cjs')
 const runs=[{created_at:new Date(Date.now()-3600000),status:'completed'}]
 let calls=0
 const exec=async(_,args)=>{if(args[0]==='workflow')calls++;return {stdout:JSON.stringify({workflow_runs:runs})}}
 await backup.check(exec)
 assert.equal(calls,1)
 runs[0].status='in_progress'
 await backup.check(exec)
 runs[0]={created_at:new Date(),status:'completed'}
 await backup.check(exec)
 assert.equal(calls,1)
})


const boards=require('./boards.cjs')
test('source links must belong to the exact active Moscow listing',()=>{
 const url='https://www.mirkvartir.ru/123/',item={'@type':'Product',url,sku:'123',name:'Продажа квартиры',description:'обновлено 01.01.2027',offers:{url,availability:'https://schema.org/InStock',priceCurrency:'RUB',price:17000000,availableAtOrFrom:{address:{addressLocality:'Москва',streetAddress:'Тестовая ул., 1'},geo:{latitude:55.74,longitude:37.62}}},additionalProperty:[{name:'area',value:'40 м²'},{name:'floor',value:'4/7'},{name:'rooms',value:'1'}]}
 const html='<script type="application/ld+json">'+JSON.stringify(item)+'</script>https://www.mirkvartir.ru/Goto/R/?url='+encodeURIComponent('https://www.cian.ru/sale/flat/765/?ad=1')+'&h=0'
 const run=h=>boards.parse(h,'123',Date.parse('2027-01-03'))
 const x=run(html)
 assert.equal(x.url,'https://www.cian.ru/sale/flat/765/')
 assert.equal(x.via,url)
 assert.equal(x.price,item.offers.price)
 for(let bad of ['cian.ru.evil.com','cian.ru@other.ru','example.com'])assert(!run(html.replace('www.cian.ru',bad)))
 assert(!run(html.replace('InStock','SoldOut')))
 assert(!run(html.replace('01.01.2027','01.01.2026')))
 assert(!run(html.replace('Москва','Химки')))
 assert.equal(boards.target(encodeURIComponent('https://www.avito.ru/moskva/kvartiry/2-k._kvartira_12345?context=a')).url,'https://www.avito.ru/moskva/kvartiry/2-k._kvartira_12345')
})
test('links and backup URLs survive deduplication and another scan',()=>{
 const c={...flat(),src:'Циан',url:'https://www.cian.ru/sale/flat/123/',via:'https://www.mirkvartir.ru/123/'}
 const d=scan(initial,[flat(),c])
 let after=scan(d,[flat()],now+1000)
 const r=require('./public-api.cjs').project(after)
 assert.equal(r.cian[0].mirror,c.via)
 assert.equal(r.cian[0].priceSource,'Мир квартир')
 assert.equal(after.rows.length,1)
})


test('board discovery skips delisted links, blocks repeats and stops on rate limit', async()=>{
 let base={...flat(),src:'Мир квартир',url:'https://www.mirkvartir.ru/123/',refs:['345','456','567']}
 let data={rows:[],errors:[]},calls=[]
 let refs=boards.related('sites/cian.svg"><a href="https://www.mirkvartir.ru/456/">Обновлено</a><a href="https://www.mirkvartir.ru/567/">Снято</a></details>')
 assert.deepEqual(refs,['456'])
 let {state}=await boards.scan({rows:[base]},data,async id=>{
  calls.push(id)
  if(id==='456')throw Object.assign(Error('limited'),{status:429})
  return 'mirkvartir.ru'
 })
 assert.deepEqual(calls,['345','456'])
 assert.deepEqual(state.queue,['456','567'])
 assert.equal(data.errors.length,1)
})
test('auction coordinates survive rescans via the cadastral number',()=>{
 let h='ЦДТ Код торгов: 123 Банкротные торги 11 просмотров (+2 сегодня) Квартира 36,9 кв.м., г. Москва, Бескудниковский б-р, д. 16, к. 2, кв. 6, 77:09:0002027:1279 Категория имущества Прием заявок Участники могут Начальная цена 12 792 500,00 ₽ Шаг аукциона: 639 625,00 ₽ Период приема заявок: с 01.01.2027 10:00 по 01.02.2027 10:00 Дата и время торгов: 02.02.2027 12:00 Задаток Задаток: 5%'
 let x=lots.parse('cdt-123',h,Date.parse('2027-01-08'))
 assert.equal(x.station,'Селигерская')
 assert(x.m>600&&x.m<900&&x.km>12&&x.km<14)
})


test('only an unambiguous exact house may fill auction coordinates',()=>{
 const lot={addr:'улица Тестовая, дом 1'}
 assert(!lots.locate([{...lot}],[flat(2)])[0].lat)
 assert(!lots.locate([{...lot}],[flat(1),{...flat(1),lat:55.5}])[0].lat)
 assert(lots.locate([{...lot}],[flat(1)])[0].station)
})

const offerFor=require('./offers.cjs')
const boardOffer=(price=18000000)=>({...flat(1,price),url:'https://www.cian.ru/sale/flat/765/',src:'Циан',via:'https://www.mirkvartir.ru/765/',same:['123']})
const parentOffer=()=>({...flat(),url:'https://www.mirkvartir.ru/123/',src:'Мир квартир'})
test('linked prices remain independent in filters, history, alerts and API',()=>{
 const d=scan({rows:[]},[parentOffer(),boardOffer()])
 assert.equal(d.rows.length,1)
 assert.equal(d.rows[0].price,17000000)
 assert.equal(offerFor(d.rows[0],'Циан',now).price,18000000)
 assert.equal(require('./public-api.cjs').project(d).cian[0].price,18000000)
 const after=scan(d,[boardOffer(17600000)],now+1000)
 assert.equal(after.rows[0].also[0].hist.length,2)
 assert.match(notify(d,after,'https://example.org/?src=Циан'),/Снижение/)
 assert.equal(notify(d,after,'https://example.org/?src=Циан&limit=17'),'')
 const survivor=scan(after,[],now+2000,[parentOffer().url])
 assert.equal(survivor.rows[0].price,17600000)
 assert.equal(survivor.quality.withdrawn,1)
 assert.equal(notify(after,survivor),'')
})
test('same dimensions without evidence, excessive spread or remote house stay separate',()=>{
 for(const b of [{...boardOffer(),same:[]},boardOffer(22000000),{...boardOffer(17000000),lat:55.5}]){
  assert.equal(scan({rows:[]},[parentOffer(),b]).rows.length,2)
 }
})
test('changed Avito slug keeps a single price history, including removal by ID',()=>{
 const ad=(slug,price)=>({...flat(1,price),src:'Авито',url:'https://www.avito.ru/moskva/kvartiry/'+slug+'_234'})
 const d=scan({rows:[]},[ad('one',18000000)])
 const e=scan(d,[ad('two',17000000)],now+100)
 assert.equal(e.rows.length,1)
 assert.equal(e.rows[0].hist.length,2)
 assert.equal(scan(e,[],now+200,[ad('one').url]).rows.length,0)
})
test('mirror expiry leaves an active direct listing and preserves its price',()=>{
 let d=scan({rows:[]},[boardOffer(16500000),parentOffer()])
 assert.equal(offerFor(d.rows[0],'',now+2*day).price,17000000)
 const e=scan(d,[],now+2*day)
 assert.equal(e.quality.expired,1)
 assert.equal(e.rows[0].src,'Мир квартир')
})
test('an archive signal must match the listing, not a neighbouring ad or a challenge',()=>{
 const url=boardOffer().via
 const h='<script type="application/ld+json">'+JSON.stringify({'@type':'Product',url,sku:'765',offers:{url,availability:'https://schema.org/SoldOut'}})+'</script>'
 assert(boards.withdrawn(h,'765'))
 assert(!boards.withdrawn(h,'123'))
 assert(!boards.withdrawn('captcha','765'))
 const archived='<meta property="og:url" content="'+url+'"/>{"events":[{"pageType":"card"},{"isArchived":1}]}'
 assert(boards.withdrawn(archived,'765'))
 assert(!boards.withdrawn(archived,'123'))
 assert(!boards.withdrawn(h.replace('SoldOut','InStock')+'Снято','765'))
})
test('coverage distinguishes grouped homes, original listings and mirrors',()=>{
 const d=scan({rows:[]},[parentOffer(),boardOffer()])
 const report=require('./public-api.cjs').coverage(d)
 assert.equal(report.resale,1)
 assert.equal(report.sources.length,2)
 assert.equal(report.sources.find(t=>t.source==='Циан').direct,0)
 assert.equal(report.sources.find(t=>t.source==='Циан').mirrored,1)
 assert.equal(report.quality.grouped,1)
})

const agency=require('./incom.cjs')
const snippet='<a href="/kupit-kvartiru/444/" target="_blank" class="about__title">2-комнатная квартира, <span>54.1 м²,</span> этаж 3/7</a><div class="about__address">Москва, улица Тестовая,&nbsp;5</div><span class="about__price-current-value">17 100 000</span><div class="about__text">Продажа</div>'
const catalogue='<div class="catalog-f__item c-i" data-object_id="444">'+snippet+'<a href="/kupit-kvartiru/vtorichnaya/page-12/">12</a>'
test('agency accepts only the Moscow apartment, correct ID, price and map',()=>{
 const [x]=agency.page(catalogue)
 assert.equal(x.price,17100000)
 assert.equal(x.addr,'улица Тестовая, 5')
 for(const bad of [catalogue.replace('Москва','Московская область'),catalogue.replace('Продажа','продаётся доля'),catalogue.replace('/444/','/123/'),catalogue.replace('54.1','18.3')])assert.deepEqual(agency.page(bad),[])
 const detail='<link rel="canonical" href="'+x.url+'"/><h2 class="title title_b price__title">17 100 000 <span>₽</span></h2>new ymaps.Map("Ymap", { center: [55.712, 37.6001],'
 assert(!agency.locate(x,detail.replace('17 100','17 200')))
 assert(!agency.locate(x,detail.replace('/444/','/555/')))
 assert(agency.locate(x,detail))
 assert(x.station&&!x.unlocated)
})
test('catalogue follows its cursor, keeps pending listings and stops on a rate limit',async()=>{
 let data={rows:[],errors:[]},calls=[]
 const state=await agency.scan({rows:[]},data,async u=>{
  calls.push(u)
  if(calls.length===1)return catalogue
  throw Object.assign(Error('limited'),{status:429})
 })
 assert.deepEqual(calls,[agency.urlFor(1),agency.urlFor(2)])
 assert.deepEqual(state,{page:2,pages:12})
 assert.equal(data.rows.length,1)
 assert(data.rows[0].unlocated)
})
test('Domclick filter uses the mirror price and does not add a flat or notify twice',()=>{
 const d=scan({rows:[]},[{...parentOffer(),dc:'1234'},boardOffer(16500000)])
 assert.equal(d.rows.length,1)
 const x=offerFor(d.rows[0],'Домклик',now)
 assert.equal(x.url,'https://domclick.ru/card/sale__flat__1234')
 assert.equal(x.price,17000000)
 assert.equal(x.via,parentOffer().url)
 const api=require('./public-api.cjs').project(d)
 assert.equal(api.domclick[0].priceSource,'Мир квартир')
 assert.equal(api.domclick[0].price,x.price)
 assert.equal(notify(d,d,'https://example.org/?src=Домклик'),'')
 assert(!offerFor({...parentOffer(),dc:'1234?a'},'Домклик',now))
})
test('street type and ambiguous map points prevent accidental matches',()=>{
 const pending={...flat(),src:'ИНКОМ',url:'https://www.incom.ru/kupit-kvartiru/444/',unlocated:true,lat:undefined,lon:undefined}
 const lane={...pending,addr:'Тестовая переулок, 1'}
 const result=scan(initial,[lane])
 assert.equal(result.rows.length,2)
 assert(result.rows.find(x=>x.src==='ИНКОМ').unlocated)
 const known=scan(initial,[{...pending,addr:'улица Тестовая, дом 1',price:18100000}])
 const located=known.rows.find(x=>x.src==='ИНКОМ')
 assert(located.byAddress&&!located.unlocated)
 const conflict=scan(initial,[{...pending},{...flat(2),addr:flat().addr,lat:55.5}])
 assert(!conflict.rows.some(x=>x.byAddress))
})
const sales=require('./public-sales.cjs'),agencies=require('./agencies.cjs')
test('Avito public HTML requires a visible, matching Moscow ad, and stops at 429',async()=>{
 const item={id:123,type:'item',title:'2-к. квартира, 52,4 м², 4/7 эт.',coords:{lat:55.74,lng:37.62,address_user:'Москва, ул. Тестовая, 1'},priceDetailed:{value:18000000},urlPath:'/moskva/kvartiry/2-k._kvartira_123?context=hidden'}
 const path=new URL(sales.root).pathname
 const h='<div data-item-id="123"></div><script data-mfe-state="true">'+JSON.stringify({loaderData:{data:{url:path,catalog:{items:[item]}}}})+'</script><a data-marker="pagination-button/nextPage" href="'+path+'?p=2">'
 const x=sales.parse(h)[0]
 assert.equal(x.area,52.4)
 assert.equal(x.url,'https://www.avito.ru/moskva/kvartiry/2-k._kvartira_123')
 for(const bad of [h.replace('data-item-id','hidden'),h.replace('Москва,','Балашиха,'),h.replace('_123?','_234?'),h.replace('квартира','апартаменты')])assert.equal(sales.parse(bad).length,0)
 assert(!sales.next(h.replace('href="/','href="https://elsewhere.ru/'),2))
 let d={rows:[],errors:[]},calls=[]
 await sales.scan(d,async u=>{calls.push(u);if(calls.length===1)return h;throw Error('HTTP 429')},0)
 assert.deepEqual(calls,[sales.root,sales.root+'?p=2'])
 assert.deepEqual(d.rows,[x])
 assert.match(d.errors[0],/429/)
})
test('agency rotation resumes, observes rate limits and uses the advertised Vladis tags',async()=>{
 let d={rows:[],errors:[]},calls=[]
 const state=await agencies.scan({agencies:{sam:14}},d,async u=>{
  calls.push(u)
  if(u.includes('century21'))throw Object.assign(Error('limited'),{status:429})
  if(u.includes('vladis'))return '<a href="https://vladis.ru/kupit-kvartiru-vtorichnoe-metro-park"></a>'
  return ''
 })
 assert.equal(calls.filter(u=>u.includes('century21')).length,1)
 assert(calls.some(u=>u.endsWith('vtorichnoe-metro-park')))
 assert(calls.includes('https://samoletplus.ru/msk/flats/?page=14&property_subtype=resale'))
 assert.equal(state.sam,26)
})
test('same floor without floor count merges only with close coordinates and equal price',()=>{
 const b={...flat(),src:'Самолёт Плюс',url:'https://samoletplus.ru/flats-id/123/',addr:'Первый район, Тестовая ул., д.1',floor:'4'}
 const d=scan(initial,[b])
 assert.equal(d.rows.length,1)
 assert.equal(require('./public-api.cjs').project(d).agencies.length,1)
 assert.equal(scan(initial,[{...b,price:16000000}]).rows.length,2)
 assert.equal(scan(initial,[{...b,lat:55.741}]).rows.length,2)
})
test('group search uses a price from that group and never counts a house twice',()=>{
 const y={...parentOffer(),src:'ИНКОМ',url:'https://www.incom.ru/kupit-kvartiru/444/'}
 const d=scan({rows:[]},[parentOffer(),boardOffer(),y])
 assert.equal(d.rows.length,1)
 const home=d.rows[0]
 assert.equal(offerFor(home,'agencies',now).url,y.url)
 assert.equal(offerFor(home,'boards',now).price,18000000)
 assert(!offerFor(home,'boards',now+2*day))
 assert(!offerFor({...home,n:true},'agencies',now))
 assert.equal(notify({rows:[]},d,'https://example.org/?src=boards&limit=17'),'')
})
test('polling honours site cooldown across runs, resets after recovery and respects Retry-After',async()=>{
 const poll=require('./poll.cjs'),d={rows:[],errors:[]}
 const t=poll.record(d,'avito','429',2,'12000',now)
 assert.equal(t.nextAt,now+12000000)
 assert.equal(poll.due(d,'avito',t.nextAt-1),false)
 assert(poll.due(d,'cian',now))
 let requests=0
 await sales.scan(JSON.parse(JSON.stringify(d)),async()=>{requests++;return ''})
 assert.equal(requests,0)
 assert.equal(poll.record(d,'avito','429',0,null,t.nextAt).nextAt,t.nextAt+14400000)
 assert.equal(poll.record(d,'avito','ok',3,null,now).failures,0)
 assert.equal(poll.record(d,'cian','verification',0,null,now).nextAt,now+day)
})
test('MCP exposes the filtered price without local file or network actions',()=>{
 const m=require('./mcp.cjs'),d=scan({rows:[]},[parentOffer(),boardOffer()])
 assert.equal(m.query(d,{maxPriceRub:17000000},now).total,0)
 assert.equal(m.query(d,{maxPriceRub:18000000},now).items[0].source,'Циан')
 assert.equal(m.query(d,{},now+day*2).total,0)
 assert.equal(m.answer({jsonrpc:'2.0',id:1,method:'tools/list'}).result.tools.length,2)
 assert.equal(m.answer({jsonrpc:'2.0',id:2,method:'tools/call',params:{name:'search_flats',arguments:{url:'file:///tmp/other'}}}).error.code,-32602)
})
