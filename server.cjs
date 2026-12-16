const fs=require('fs'),http=require('http'),feed=require('./feed.cjs')
process.chdir(__dirname)
function save(){
const html=fs.readFileSync('template.html','utf8').replace('/*OFFERS*/',()=>require('./offers.cjs').toString()).replace('/*CARDS*/',()=>fs.readFileSync('cards.js','utf8')).replace('/*STYLE*/',()=>fs.readFileSync('leaflet.css','utf8')).replace('/*LEAF*/',()=>fs.readFileSync('leaflet.js','utf8')).replace('/*DATA*/',()=>fs.readFileSync('data.json','utf8').replaceAll('<','\\u003c'))
fs.writeFileSync('Moscow.html',html)
fs.mkdirSync('docs',{recursive:true})
fs.writeFileSync('docs/index.html',html)
require('./public-api.cjs').save(JSON.parse(fs.readFileSync('data.json','utf8')))
}
save()
if(process.argv.includes('--build'))process.exit()
let active=false,last=0
http.createServer(async(req,res)=>{
if(req.headers.host!=='127.0.0.1:48229'){res.writeHead(403);return res.end()}
res.setHeader('Cache-Control','no-store')
let path=req.url.split('?')[0]
if(req.method==='GET'&&/^\/api\/(avito|cian|auctions|coverage|domclick|incom|agencies)\.json$/.test(path)){res.setHeader('Content-Type','application/json; charset=utf-8');return res.end(fs.readFileSync('docs'+path))}
if(req.url.split('?')[0]==='/'&&req.method==='GET'){res.setHeader('Content-Type','text/html;charset=utf-8');return res.end(fs.readFileSync('Moscow.html'))}
if(req.url==='/refresh'&&req.method==='POST'&&req.headers.origin==='http://127.0.0.1:48229'&&req.headers['x-local']==='yes'){
if(active||Date.now()-last<120000){res.writeHead(429);return res.end()}
active=true
try{await require("./update.cjs")(true);save();last=Date.now();res.end('ok')
}catch(e){console.error(e);res.writeHead(502);res.end()}finally{active=false}
return}
res.writeHead(404);res.end()
}).listen(48229,'127.0.0.1',()=>{console.log('http://127.0.0.1:48229');if(process.argv.includes('--watch-pages'))require('./backup.cjs').start()})


