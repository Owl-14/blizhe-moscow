function extractCards(doc){
 const out=[]
 const clean=s=>(s||'').replace(/\s+/g,' ').replace(/ ,/g,',').trim()
 const defs=[
 ['Авито','[data-marker="item"]','[data-marker="item-title"]','[data-marker="item-price-value"]','[data-marker="item-location"] p','https://www.avito.ru',/^\/moskva\/kvartiry\/[\w.-]+_\d+\/?$/],
 ['Яндекс Недвижимость','[data-test="OffersSerpItem"]','[data-test="OffersSerpItemLinkTitle"]','.Price','[class*="AddressWithGeoLinks__addressContainer"]','https://realty.yandex.ru',/^\/offer\/\d+\/?$/],
 ['Циан','[data-name="CardComponent"],[data-name="LinkArea"]','[data-mark="OfferTitle"],[data-name="Title"]','[data-mark="MainPrice"],[data-name="Price"]','[data-name="Geo"]','https://www.cian.ru',/^\/sale\/flat\/\d+\/?$/]
 ]
 for(let [src,card,title,price,addr,host,pattern] of defs){
 for(let el of doc.querySelectorAll(card)){
 const get=s=>clean(el.querySelector(s)?.textContent)
 const l=el.querySelector(src==='Циан'?'a[href*="/sale/flat/"]':title)
 if(!l)continue
 let path;try{path=new URL(l.getAttribute('href'),host).pathname}catch{continue}
 if(!pattern.test(path))continue
 let t=get(title),a=get(addr).split('·')[0].trim(),p=Number(get(price).split('₽')[0].replace(/[^\d]/g,''))
 if(src==='Циан'){
 let links=[...el.querySelectorAll('[data-name="GeoLabel"]')].map(e=>clean(e.textContent))
 if(!links.includes('Москва')&&!a.includes('Москва'))continue
 if(links.length)a=links.slice(-2).join(', ')
 }
 const rooms=+t.match(/(\d+)\s*[-–]?\s*к/i)?.[1],area=+(t.match(/([\d.,]+)\s*м²/)?.[1]||'').replace(',','.'),b=t.match(/(\d+)\s*(?:\/|этаж из)\s*(\d+)/)
 if(!a||!rooms||area<24||!area||rooms>20||!b||!(p>=4500000&&p<1e10)||/студи|доля|апартам|аукцион|торги|комната в/i.test(t)||/доля в квартир|прода[её]тся доля|на торгах/i.test(clean(el.textContent)))continue
 let url=host+path
 if(out.some(x=>x.url===url))continue
 let images=[...el.querySelectorAll('img')].map(e=>e.getAttribute('src')).filter(u=>/^https:\/\/[\w.-]+\.(?:avito\.st|yandex\.net|yandex\.ru|cian\.ru|cdn-cian\.ru)\//.test(u)).slice(0,3)
 out.push({url,src,addr:a.slice(0,160),price:p,area,rooms,floor:b[1]+'/'+b[2],images,n:false,info:'',unlocated:true})
 }
 }
 return out
}
if(typeof module!=='undefined')module.exports=extractCards
