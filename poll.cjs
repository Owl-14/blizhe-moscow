// Per-site state persists in data.json between scheduled jobs. No credentials or response bodies.
const hour=3600000
function due(d,site,now=Date.now()){
 return !(d.directPoll?.[site]?.nextAt>now)
}
function record(d,site,status,count=0,retryAfter=null,now=Date.now()){
 const previous=d.directPoll?.[site]
 const failures=status==='ok'?0:Math.min(6,(previous?.failures||0)+1)
 const hours=status==='ok'?1:/^(403|439|verification)$/.test(status)?24:Math.min(24,2**failures)
 const wait=retryAfter&&(/^\d+$/.test(retryAfter)?now+Number(retryAfter)*1000:Date.parse(retryAfter))
 const nextAt=Math.max(now+hours*hour,Number.isFinite(wait)?wait:0)
 const entry={status,failures,count,checkedAt:now,nextAt}
 ;(d.directPoll??={})[site]=entry
 return entry
}
module.exports={due,record}
