import {test} from "node:test";
import assert from "node:assert/strict";
import {DatabaseSync} from "node:sqlite";
import {StorageBudget} from "../worker/operations.mjs";
import {readProviderResources,ResourceCache} from "../worker/analytics.mjs";
import {operatorAuthorized,performMaintenance,consumeMaintenance,runMaintenance,maintenanceHistory} from "../worker/maintenance.mjs";
const nowBucket=()=>Math.floor(Date.now()/900000)*900000;
test("inventory reconciles bounded private samples, deduplicates and never releases reservations",async()=>{
 const db=new DatabaseSync(":memory:"),kv=new Map(),calls=[];
 const ctx={storage:{sql:{exec:(query,...args)=>({toArray:()=>db.prepare(query).all(...args)})},transactionSync(fn){db.exec("BEGIN");try{const r=fn();db.exec("COMMIT");return r;}catch(e){db.exec("ROLLBACK");throw e;}},get:async k=>kv.get(k),put:async(k,v)=>kv.set(k,v)}};
 // Execute write queries eagerly, matching the Cloudflare cursor contract.
 ctx.storage.sql.exec=(query,...args)=>{const rows=db.prepare(query).all(...args);return {toArray:()=>rows};};
 const env={DROPS:{idFromString:id=>id,get:id=>({fetch:async path=>{calls.push([id,path]);return Response.json({payload:0,physical:4096,expired:false});}})}};
 const budget=new StorageBudget(ctx,env);
 const add=async i=>budget.handle(new Request("https://internal.invalid/storage-budget",{method:"POST",body:JSON.stringify({id:i.toString(16).padStart(16,"0").toUpperCase(),bytes:10,objectId:i.toString(16).padStart(64,"0")})}));
 for(let i=1;i<=10;i++)assert.equal((await add(i)).status,200);
 assert.equal(budget.inventory(Date.now()).tracked,10);
 assert.deepEqual(await budget.reconcile(nowBucket()),{checked:8,failed:0});
 assert.equal(calls.length,8);assert.equal(calls[0][1],"https://internal.invalid/storage-sample");
 assert.deepEqual(await budget.reconcile(nowBucket()),{skipped:true});
 const inventory=budget.inventory(Date.now());assert.equal(inventory.recent,8);assert.equal(inventory.physical,32768);assert.equal(inventory.empty,8);assert.equal(budget.snapshot(Date.now()).reservedBytes,100);const cleanup=await budget.recordCleanup(new Request("https://internal.invalid/storage-cleanup",{method:"POST",body:JSON.stringify({objectId:calls[0][0],kind:"expired"})}));assert.equal(cleanup.status,200);assert.equal(budget.inventory(Date.now()).expiryCleanups,1);const retry=await budget.recordCleanup(new Request("https://internal.invalid/storage-cleanup",{method:"POST",body:JSON.stringify({objectId:calls[0][0],kind:"removed"})}));assert.equal((await retry.json()).recorded,false);assert.deepEqual(budget.inventory(Date.now()).cleanupHistory.map(({expired,removed})=>({expired,removed})),[{expired:1,removed:0}]);assert.equal(budget.inventory(Date.now()).overheadBytes,32768);assert.equal(budget.inventory(Date.now()).physicalSamples,8);db.prepare("DELETE FROM storage_inventory").run();assert.equal(budget.inventory(Date.now()).tracked,0);assert.equal(budget.inventory(Date.now()).cleanupHistory[0].expired,1);assert.equal(budget.snapshot(Date.now()).reservedBytes,100);assert.ok(!JSON.stringify(inventory).includes(calls[0][0]));db.close();
});
test("resource metrics fail independently and distinguish zero from missing",async()=>{
 const env={CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),CLOUDFLARE_ANALYTICS_TOKEN:"secret"};
 const mock=async(_url,opts)=>{assert.equal(opts.redirect,"manual");const {query}=JSON.parse(opts.body);const m=query.match(/(\w+Groups)\(limit: 1, filter: .*?\) \{ (sum|max) \{ (\w+) \}/);assert.ok(m);const [,node,agg,field]=m;if(field==="rowsWritten")return Response.json({errors:[{message:"permission denied private secret"}]},{status:403});return Response.json({data:{viewer:{accounts:[{[node]:[{[agg]:{[field]:field==="cpuTime"?0:42}}]}]}}});};
 const result=await readProviderResources(env,mock);assert.equal(result.state,"partial");assert.equal(result.metrics.cpuMicroseconds,0);assert.equal(result.metrics.durationGbSeconds,42);assert.equal(result.metrics.sqlRowsWritten,null);assert.equal(result.diagnostics.sqlRowsWritten,"permissions");assert.ok(!JSON.stringify(result).includes("secret"));
 const cache=new ResourceCache({get:async()=>result},env);assert.deepEqual(await cache.get(),result);
 assert.equal((await readProviderResources({},mock)).state,"disabled");
});
test("operator access fails closed and accepts only exact configured bearer",async()=>{
 const t="a".repeat(64),req=value=>new Request("https://example.test/api/operator",{headers:value?{Authorization:value}:{}});
 assert.equal(await operatorAuthorized(req("Bearer "+t),{}),false);
 assert.equal(await operatorAuthorized(req("Bearer "+t),{OPERATOR_TOKEN:t}),true);
 assert.equal(await operatorAuthorized(req("Bearer "+"b".repeat(64)),{OPERATOR_TOKEN:t}),false);
 assert.equal(await operatorAuthorized(req("Bearer short"),{OPERATOR_TOKEN:t}),false);
});
test("optional dispatch, fixed operational events, and malformed queue handling",async()=>{
 const bucket=nowBucket(),events=[],writes=[];
 const env={DROPS:{idFromName:n=>n,get:n=>({fetch:async()=>n==="zerodrop-storage-v1"?Response.json({checked:2,failed:1}):Response.json({ok:true})})},OPERATIONS_ANALYTICS:{writeDataPoint:x=>events.push(x)},OPERATIONS_KV:{put:async(...a)=>writes.push(a)}};
 const data=await performMaintenance(env,bucket);assert.equal(data.checked,2);assert.equal(data.probeOk,true);assert.equal(events.length,1);assert.equal(writes[0][0],"last-maintenance");assert.deepEqual(await maintenanceHistory({OPERATIONS_KV:{get:async()=>({...data,secret:"hidden"})}}),{cached:{bucket,checked:2,failed:1,probeOk:true},database:null});
 let dispatched;await runMaintenance({OPERATIONS_QUEUE:{send:async x=>dispatched=x}});assert.deepEqual(dispatched,{bucket});
 let ack=0,retry=0;await consumeMaintenance({messages:[{body:{bucket:"bad"},ack:()=>ack++,retry:()=>retry++}]},{});assert.equal(ack,1);assert.equal(retry,0);
});

import {listPage,NamespaceInventory} from "../worker/namespace-inventory.mjs";
test("namespace inventory uses bounded pages and never exposes object identifiers",async()=>{const env={CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),CLOUDFLARE_DROPS_NAMESPACE_ID:"b".repeat(32),CLOUDFLARE_INVENTORY_TOKEN:"secret-token"},id="c".repeat(64);const page=await listPage(env,"prior",async(url,opts)=>{assert.equal(url.searchParams.get("limit"),"10");assert.equal(url.searchParams.get("cursor"),"prior");assert.equal(opts.redirect,"error");return Response.json({success:true,result:[{id,hasStoredData:true},{id:"d".repeat(64),hasStoredData:false}],result_info:{cursor:"next"}});});assert.deepEqual(page,{objects:[id],next:"next"});const inventory=new NamespaceInventory({storage:{get:async k=>k==="namespace-scan-v1"?{startedAt:1,pages:1,listed:1,measured:1,failed:0,physical:100,payload:20,cursor:"private-cursor",objectId:id}:null}},env);const view=await inventory.view();assert.equal(view.scan.physical,100);assert.ok(!JSON.stringify(view).includes("private-cursor"));assert.ok(!JSON.stringify(view).includes(id));await assert.rejects(listPage(env,"same",async()=>Response.json({success:true,result:[],result_info:{cursor:"same"}})));});

test("namespace scans with failed measurements are not complete",async()=>{const env={CLOUDFLARE_ACCOUNT_ID:"a".repeat(32),CLOUDFLARE_DROPS_NAMESPACE_ID:"b".repeat(32),CLOUDFLARE_INVENTORY_TOKEN:"test"};const inventory=new NamespaceInventory({storage:{get:async k=>k==="namespace-scan-complete-v1"?{startedAt:1,checkedAt:2,pages:1,listed:2,measured:1,failed:1,physical:10,payload:2,complete:true}:null}},env);const view=await inventory.view();assert.equal(view.last.complete,false);assert.equal(view.last.failed,1);assert.equal(view.last.measured,1);});
