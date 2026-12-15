// Optional backup for the repository owner when a scheduled run is delayed.
const {execFile}=require('node:child_process'),run=require('node:util').promisify(execFile)
const repo='Owl-14/blizhe-moscow'
function due(runs,now=Date.now()){
 return runs.length>0&&runs.every(x=>x.status==='completed'&&now-Date.parse(x.created_at)>35*60000)
}
async function check(exec=run){
 const options={windowsHide:true,timeout:25000}
 const {stdout}=await exec('gh',['api','repos/'+repo+'/actions/workflows/scan.yml/runs?per_page=5'],options)
 const runs=JSON.parse(stdout).workflow_runs
 if(!due(runs))return 'No action needed'
 await exec('gh',['workflow','run','scan.yml','-R',repo,'--ref','main'],options)
 return 'Requested listing refresh'
}
function start(){
 let pending=false
 async function poll(){
 if(pending)return
 pending=true
 try{console.log(await check())}catch{console.warn('Unable to check workflow status')}
 finally{pending=false}
 }
 poll()
 setInterval(poll,5*60000).unref()
}
module.exports={check,start,due}

