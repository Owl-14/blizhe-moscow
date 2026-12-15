const DAY=86400000
function clean(h){return h.replace(/<(style|script)[^>]*>[\s\S]*?<\/\1>/gi,'').replace(/<[^>]+>/g,' ').replace(/&nbsp;|&#160;/g,' ').replace(/&quot;/g,'"').replace(/\s+/g,' ').trim()}
function ms(s){if(!s)return 0;let [d,t]=s.split(' ');return Date.parse(d.split('.').reverse().join('-')+'T'+t+':00+03:00')}
const number=x=>Number((x||'').replace(/\s/g,'').replace(',','.'))
function link(key){
 if(/^mets-\d+-\d+$/.test(key))return 'https://m-ets.ru/'+key.slice(5)
 if(/^cdt-\d+$/.test(key))return 'https://torgi.cdtrf.ru/trades/'+key.slice(4)
}
function parse(key,h,now=Date.now()){
 const url=link(key),mets=key.startsWith('mets-'),s=clean(h)
 if(!url)return
 let desc,price,step,deposit,opens,ends,auction,area,rooms,lat,lon
 if(mets){
 let id=key.slice(5).replace('-','-МЭТС-')
 if(!s.includes('Реализуемое имущество продается целиком Да')||!s.startsWith('Купить Квартира в Москве,')||!s.slice(0,155).includes('Лот: '+id)||!s.includes('Идентификационный номер: '+id+' '))return
 desc=s.split(/Проверено модератором/i)[1]?.split(/[CС]ведения о наличии/)[0]||''
 area=number(s.match(/в Москве, ([\d.,]+) кв/)?.[1])
 rooms=+s.slice(0,125).match(/(\d+) комн/)?.[1]||undefined
 price=number(s.match(/Начальная цена продажи имущества, руб\. ([\d ,]+) руб/)?.[1])
 step=number(s.match(/Величина повышения начальной цены ([\d ,]+) руб/)?.[1])
 deposit=number(s.match(/Размер задатка ([\d ,]+) руб/)?.[1])
 opens=ms(s.match(/Начало предоставления заявок на участие (\S+ \d\d:\d\d)/)?.[1])
 ends=ms(s.match(/Окончание приема заявок: (\S+ \d\d:\d\d)/)?.[1])
 auction=ms(s.match(/Начало подачи предложений о цене имущества (\S+ \d\d:\d\d)/)?.[1])
 const g=h.match(/data-regionId="77" data-initData="\[(55\.\d+),(37\.\d+)\]/)
 if(g){lat=+g[1];lon=+g[2]}
 if(!s.includes('Торги в стадии приема заявок')&&!s.includes('Объявленные торги'))return
 }else{
 if(!s.includes('Код торгов: '+key.slice(4)+' Банкротные торги')||!s.includes('Шаг аукциона:')||!s.includes('Прием заявок Участники могут'))return
 desc=s.split(/просмотр[а-я]* (?:\(\+\d+ сегодня\) )?/)[1]?.split(/Категория имущества| Прием заявок/)[0]||''
 area=number(desc.match(/(\d{2,3}(?:[.,]\s?\d{1,2})?)\s*(?:\([^)]{1,90}\) )?(?:кв\.\s?м|м²|кв м)/i)?.[1])
 price=number(s.match(/Начальная цена ([\d ,]+) ₽/)?.[1])
 step=number(s.match(/Шаг аукциона: ([\d ,]+) ₽/)?.[1])
 const m=s.match(/Период приема заявок: с (\S+ \d\d:\d\d) по (\S+ \d\d:\d\d)/)
 opens=ms(m?.[1]);ends=ms(m?.[2])
 auction=ms(s.match(/Дата и время торгов: (\S+ \d\d:\d\d)/)?.[1])
 let p=s.match(/(?:Задаток Задаток|Размер задатка)[^\d]{0,60}(\d{1,2})\s*%/i)?.[1]
 deposit=p?Math.round(price*p)/100:number(s.match(/Задаток Задаток в размере ([\d ,]+) руб/)?.[1])
 }
 const cad=desc.match(/\d\d:\d\d:\d{5,}:\d+/g)
 if(!cad||cad.length!==1||!cad[0].startsWith('77:')||!desc.includes('Москва')||!/квартир[аы]/i.test(desc)||/дол[яиею]|комнат[ауые]\s|машино|нежил|прав[оа] требован|апартамент|студи[яию]|\d+\/\d+ (?:част|прав)|аренд[аы] земельн/i.test(desc))return
 if(!(area>=24&&price>0&&step>0&&ends>now&&opens>0&&auction>=ends))return
 let addr=desc.split('Москва').at(-1).replace(/^.{0,12}?(?:муниципальный округ|муниципальный район) [^,]+,/i,'').replace(/^[ .,]+/,'').split(/,?\s+(?:кв\.?\s*\d|квартира\s*\d|кадастр|площад|этаж|общей|назначен|кад\.|помещен)/i)[0].replace(/[,. ]+$/,'').replace(/^.*?муниципальный округ [^,]+,\s*/i,'')
 if(!/\d/.test(addr)||addr.length>145||/телефон|паспорт|собственник|инн |@/i.test(addr))return
 let osm
 if(!lat){const g=require('./auction-geo.json')[cad[0]]
 if(g){lat=g.lat;lon=g.lon;osm=g.osm}}
 const details=mets?(s.split(/Проверено модератором/i)[1]||'').split('Реализуемое имущество продается целиком')[0]:desc
 return {key,url,osm,whole:mets,restrictions:/обременения имеются|сведения об обременениях снимаемых|арест №|запрет на регистрац/i.test(details),...(lat?require('./feed.cjs').enrich({lat,lon}):{}),src:mets?'МЭТС':'ЦДТ',addr,price,area,rooms,step,deposit,opens,ends,auction,lat,lon,checked:now,cad:cad[0],noVisit:/показа квартиры отсутствует|осмотр невозможен/i.test(desc),registered:/зарегистрирован в квартир|прописан в квартир/i.test(desc),pledge:/залог|ипотек/i.test(details.replace(/Конкурсный кредитор по обязательствам, обеспеченным залогом данного имущества должника (?:Нет|—|-)/gi,""))}
}
async function scan(previous=[],read=download,now=Date.now()){
 let keys=new Set(previous.map(t=>t.key)),errors=[],lots=[],pages=1
 for(let i=1;i<=Math.min(pages,40);i++){
 try{
 const h=await read('https://torggid.ru/torgi/moskva/bankrotstvo/'+(i===1?'':'page/'+i+'/'),i===1?'tg':'tg'+i)
 if(!h.includes('/torgi/lot/'))throw Error('catalog')
 if(i===1)pages=Math.max(1,...Array.from(h.matchAll(/bankrotstvo\/page\/(\d+)\//g),m=>+m[1]))
 for(let [,key,t] of h.matchAll(/<a class="lot" href="\/torgi\/lot\/([\w-]+)\/">([\s\S]*?)<\/a>/g)){
 if(link(key)&&/квартир/i.test(t)&&!/дол[яию]|подмосков|Московск(ая|ой) обл|обл Московск/i.test(t))keys.add(key)
 }
 }catch{errors.push('Каталог торгов недоступен');break}
 }
 await Promise.all(['mets','cdt'].map(async name=>{
 let failed=0
 for(let key of keys){
 if(!key.startsWith(name+'-'))continue
 try{
 let html=await read(link(key),'o'+key)
 if(!html.includes(name==='mets'?'МЭТС':'ЦДТ'))throw Error('format')
 let row=parse(key,html,now)
 if(row)lots.push(row)
 failed=0
 }catch(e){if(++failed>=3||[403,429].includes(e.status)){errors.push(name+' недоступен');break}}
 }
 }))
 const seen=new Set()
 return {errors,lots:[...lots,...previous.filter(x=>x.ends>now&&now-x.checked<DAY&&!lots.some(t=>t.key===x.key)&&errors.length)].filter(x=>!seen.has(x.cad)&&seen.add(x.cad)).sort((a,b)=>a.ends-b.ends)}
}
async function download(url){
 await new Promise(r=>setTimeout(r,1050))
 let r=await fetch(url,{signal:AbortSignal.timeout(14500)})
 if(!r.ok)throw Object.assign(Error('http'),{status:r.status})
 return r.text()
}
// Use a known house only if the street type and number also match and coordinates agree.
const canon=s=>s.toLowerCase().replaceAll('ё','е').replace(/[,.\s]+/g,' ').replace(/(^| )(?:дом|д) *(?=\d)/g,' ').replace(/(?:корпус|корп| к)\s*(?=\d)/g,' к').replace(/\s*(к\d+)\s*$/,'$1').replace(/(^| )улица /,' ул ').replace(/(^| )проспект /,' пр-кт ').replace(/(^| )бульвар /,' б-р ').replace(/(^| )шоссе /,' ш ').trim().replace(/^(ул|пр-кт|б-р|ш|проезд|переулок) (.+) (\d\S*)$/,'$2 $1 $3')
function locate(lots,rows){
 if(lots.every(x=>x.lat&&x.lon))return lots

 let houses=new Map()
 for(let x of rows){
 if(x.n||!x.lat||!x.lon||!/\d/.test(x.addr))continue
 let key=canon(x.addr),a=houses.get(key)
 if(a===null)continue
 if(a&&Math.hypot((x.lat-a.lat)*111,(x.lon-a.lon)*62)>.12)houses.set(key,null)
 else houses.set(key,x)
 }
 for(let x of lots)if(!x.lat){
 let y=houses.get(canon(x.addr))
 if(y){x.lat=y.lat;x.lon=y.lon;x.byAddress=true;require('./feed.cjs').enrich(x)}
 }
 return lots
}
module.exports={parse,scan,locate,canon}

