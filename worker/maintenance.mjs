// Fixed, credential-free operational events. Optional integrations are off without bindings.
const INTERVAL=900000;
const safeCount=n=>Number.isSafeInteger(n)&&n>=0&&n<=8?n:0;
const bucketNow=()=>Math.floor(Date.now()/INTERVAL)*INTERVAL;
export async function operatorAuthorized(req,env){
 const expected=env.OPERATOR_TOKEN,provided=req.headers.get("Authorization")?.match(/^Bearer ([a-fA-F0-9]{64})$/)?.[1];
 if(typeof expected!=="string"||! /^[a-fA-F0-9]{64}$/.test(expected)||!provided)return false;
 const enc=new TextEncoder(),a=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(expected))),b=new Uint8Array(await crypto.subtle.digest("SHA-256",enc.encode(provided)));let diff=0;for(let i=0;i<a.length;i++)diff|=a[i]^b[i];return diff===0;
}
export function integrationStatus(env){return {analyticsEngine:!!env.OPERATIONS_ANALYTICS,kv:!!env.OPERATIONS_KV,d1:!!env.OPERATIONS_DB,queue:!!env.OPERATIONS_QUEUE,workflow:!!env.OPERATIONS_WORKFLOW,logging:env.OPERATIONS_LOGS==="true"};}
export async function performMaintenance(env,bucket=bucketNow()){
 if(!Number.isSafeInteger(bucket)||bucket%INTERVAL!==0||bucket<bucketNow()-86400000||bucket>bucketNow())throw Error("Invalid maintenance bucket");
 const stub=env.DROPS.get(env.DROPS.idFromName("zerodrop-storage-v1")),r=await stub.fetch("https://internal.invalid/storage-reconcile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({bucket})});if(!r.ok)throw Error("Reconciliation unavailable");const summary=await r.json();if(summary.busy)throw Error("Reconciliation busy");if(summary.skipped)return {skipped:true};
 let probeOk=null;if(env.TEMPDROP_PAUSED!=="true")try{const probe=await env.DROPS.get(env.DROPS.idFromName("tempdrop-status-v1")).fetch("https://internal.invalid/probe");probeOk=probe.ok;await probe.arrayBuffer();}catch{probeOk=false;}
 const event={event:"maintenance",bucket,checked:safeCount(summary.checked),failed:safeCount(summary.failed),probeOk};
 if(env.OPERATIONS_LOGS==="true")console.log(JSON.stringify(event));
 try{env.OPERATIONS_ANALYTICS?.writeDataPoint({indexes:["maintenance"],blobs:[probeOk===null?"paused":probeOk?"ok":"failed"],doubles:[event.checked,event.failed]});}catch{}
 // Cache only a public-safe summary, not access keys or object IDs.
 if(env.OPERATIONS_KV)try{await env.OPERATIONS_KV.put("last-maintenance",JSON.stringify(event),{expirationTtl:86400});}catch{}
 if(env.OPERATIONS_DB)try{await env.OPERATIONS_DB.prepare("INSERT OR IGNORE INTO maintenance_runs(bucket,checked,failed,probe_ok) VALUES(?,?,?,?)").bind(bucket,event.checked,event.failed,probeOk===null?null:Number(probeOk)).run();if(bucket%86400000===0)await env.OPERATIONS_DB.prepare("DELETE FROM maintenance_runs WHERE bucket<?").bind(bucket-7*86400000).run();}catch{}
 return event;
}
export async function runMaintenance(env){const bucket=bucketNow();try{if(env.OPERATIONS_QUEUE){await env.OPERATIONS_QUEUE.send({bucket});return;}if(env.OPERATIONS_WORKFLOW){await env.OPERATIONS_WORKFLOW.create({id:"maintenance-"+bucket,params:{bucket}});return;}}catch{/* limited fallback, no user content */}try{await performMaintenance(env,bucket);}catch{if(env.OPERATIONS_LOGS==="true")console.log('{"event":"maintenance_unavailable"}');}}
export async function consumeMaintenance(batch,env){for(const message of batch.messages){const bucket=message.body?.bucket;if(!Number.isSafeInteger(bucket)||bucket%INTERVAL!==0||bucket<bucketNow()-86400000||bucket>bucketNow()){message.ack();continue;}try{await performMaintenance(env,bucket);message.ack();}catch{message.retry({delaySeconds:60});}}}

export async function maintenanceHistory(env){
 const result={cached:null,database:null};const valid=(x,retention=86400000)=>x&&x.event==="maintenance"&&Number.isSafeInteger(x.bucket)&&x.bucket>=bucketNow()-retention&&x.bucket<=bucketNow()&&Number.isSafeInteger(x.checked)&&x.checked>=0&&x.checked<=8&&Number.isSafeInteger(x.failed)&&x.failed>=0&&x.failed<=8&&[true,false,null].includes(x.probeOk);
 if(env.OPERATIONS_KV)try{const x=await env.OPERATIONS_KV.get("last-maintenance",{type:"json",cacheTtl:60});if(valid(x))result.cached={bucket:x.bucket,checked:x.checked,failed:x.failed,probeOk:x.probeOk};}catch{}
 if(env.OPERATIONS_DB)try{const r=await env.OPERATIONS_DB.prepare("SELECT bucket,checked,failed,probe_ok FROM maintenance_runs WHERE bucket>=? ORDER BY bucket DESC LIMIT 96").bind(bucketNow()-7*86400000).all();result.database=(r.results||[]).map(x=>({event:"maintenance",bucket:x.bucket,checked:x.checked,failed:x.failed,probeOk:x.probe_ok===null?null:x.probe_ok===1})).filter(x=>valid(x,7*86400000)).map(({bucket,checked,failed,probeOk})=>({bucket,checked,failed,probeOk}));}catch{}
 return result;
}
