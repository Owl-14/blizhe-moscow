const fs=require('fs'),http=require('http'),feed=require('./feed.cjs')
process.chdir(__dirname)
function save(){
const html=fs.readFileSync('template.html','utf8').replace('/*STYLE*/',()=>fs.readFileSync('leaflet.css','utf8')).replace('/*LEAF*/',()=>fs.readFileSync('leaflet.js','utf8')).replace('/*DATA*/',()=>fs.readFileSync('data.json','utf8').replaceAll('<','\\u003c'))
fs.writeFileSync('Moscow.html',html)
fs.mkdirSync('docs',{recursive:true})
fs.writeFileSync('docs/index.html',html)
}
save()
if(process.argv.includes('--build'))process.exit()
let active=false,last=0
http.createServer(async(req,res)=>{
if(req.headers.host!=='127.0.0.1:48229'){res.writeHead(403);return res.end()}
res.setHeader('Cache-Control','no-store')
if(req.url.split('?')[0]==='/'&&req.method==='GET'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(fs.readFileSync('Moscow.html'))}
if(req.url==='/refresh'&&req.method==='POST'&&req.headers.origin==='http://127.0.0.1:48229'&&req.headers['x-local']==='yes'){
if(active||Date.now()-last<120000){res.writeHead(429);return res.end()}
active=true
try{let d=await feed.more(await feed())
if(d.ok<d.total*.65||!d.rows.some(x=>x.n)||!d.rows.some(x=>!x.n)||d.rows.length<40)throw Error('Insufficient data')
fs.writeFileSync('data.json',JSON.stringify(d));save();last=Date.now();res.end('ok')
}catch(e){console.error(e);res.writeHead(502);res.end()}finally{active=false}
return}
res.writeHead(404);res.end()
}).listen(48229,'127.0.0.1',()=>console.log('http://127.0.0.1:48229'))


