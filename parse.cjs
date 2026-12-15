function parse(m){let o={};for(let line of [...m.matchAll(/self\.__next_f\.push\((\[1,.*?\])\)<\/script>/g)].map(x=>JSON.parse(x[1])[1]).join('').split('\n')){let i=line.indexOf(':');try{o['$'+line.slice(0,i)]=JSON.parse(line.slice(i+1))}catch{}}return o}
module.exports=parse
