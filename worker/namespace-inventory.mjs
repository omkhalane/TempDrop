// Optional read-only namespace enumeration. Never expose cursor, account, namespace, object IDs or credentials.
const validId=x=>typeof x==="string"&&/^[a-f0-9]{32}$/i.test(x);
const validObject=x=>typeof x==="string"&&/^[a-f0-9]{64}$/.test(x);
const MAX_PAGES=500;
export function namespaceInventoryState(env){const enabled=typeof env.CLOUDFLARE_INVENTORY_TOKEN==="string"&&env.CLOUDFLARE_INVENTORY_TOKEN.trim()&&validId(env.CLOUDFLARE_ACCOUNT_ID)&&validId(env.CLOUDFLARE_DROPS_NAMESPACE_ID);return enabled?"enabled":env.CLOUDFLARE_INVENTORY_TOKEN||env.CLOUDFLARE_DROPS_NAMESPACE_ID?"incomplete":"disabled";}
export async function listPage(env,cursor,fetcher=fetch){
 if(namespaceInventoryState(env)!=="enabled")throw Error("Inventory unavailable");
 const url=new URL("https://api.cloudflare.com/client/v4/accounts/"+env.CLOUDFLARE_ACCOUNT_ID+"/workers/durable_objects/namespaces/"+env.CLOUDFLARE_DROPS_NAMESPACE_ID+"/objects");url.searchParams.set("limit","10");if(cursor)url.searchParams.set("cursor",cursor);
 const response=await fetcher(url,{headers:{Authorization:"Bearer "+env.CLOUDFLARE_INVENTORY_TOKEN.trim(),Accept:"application/json"},redirect:"error",signal:AbortSignal.timeout(5000)});if(!response.ok)throw Error("Inventory unavailable");
 const data=await response.json();if(data.success!==true||!Array.isArray(data.result)||data.result.length>10||data.result.some(x=>!validObject(x?.id)||typeof x.hasStoredData!=="boolean"))throw Error("Invalid inventory page");const next=data.result_info?.cursor??"";if(typeof next!=="string"||next.length>4096||next&&next===cursor)throw Error("Invalid inventory cursor");return {objects:data.result.filter(x=>x.hasStoredData).map(x=>x.id),next};
}
const initial=()=>({startedAt:Date.now(),pages:0,listed:0,measured:0,failed:0,physical:0,payload:0,cursor:""});
export class NamespaceInventory {
 constructor(ctx,env){this.ctx=ctx;this.env=env;}
 async view(){const state=namespaceInventoryState(this.env);if(state!=="enabled")return {state};const scan=await this.ctx.storage.get("namespace-scan-v1"),last=await this.ctx.storage.get("namespace-scan-complete-v1");const safe=x=>x?{startedAt:x.startedAt,checkedAt:x.checkedAt??null,pages:x.pages,listed:x.listed,measured:x.measured,failed:x.failed,physical:x.measured?x.physical:null,payload:x.measured?x.payload:null,complete:x.complete===true&&x.failed===0}:null;return {state,scan:safe(scan),last:safe(last)};}
 async scan(){if(namespaceInventoryState(this.env)!=="enabled")return;const storage=this.ctx.storage;let current=await storage.get("namespace-scan-v1")||initial();if(current.pages>=MAX_PAGES||current.startedAt<Date.now()-7*86400000){await storage.put("namespace-scan-v1",initial());return;}
 const last=await storage.get("namespace-scan-complete-v1");if(!current.pages&&last?.checkedAt>Date.now()-(last.failed?3600000:86400000))return;
 const page=await listPage(this.env,current.cursor);for(let i=0;i<page.objects.length;i+=4){const rows=await Promise.all(page.objects.slice(i,i+4).map(async id=>{try{if(id===this.ctx.id.toString()){const physical=storage.sql.databaseSize;return Number.isSafeInteger(physical)?{physical,payload:0}:null;}const r=await this.env.DROPS.get(this.env.DROPS.idFromString(id)).fetch("https://internal.invalid/storage-sample",{signal:AbortSignal.timeout(5000)});if(!r.ok)return null;const data=await r.json();return Number.isSafeInteger(data.physical)&&data.physical>=0&&Number.isSafeInteger(data.payload)&&data.payload>=0?data:null;}catch{return null;}}));for(const row of rows){current.listed++;if(!row){current.failed++;continue;}current.measured++;current.physical+=row.physical;current.payload+=row.payload;}}
 current.pages++;current.checkedAt=Date.now();current.cursor=page.next;current.complete=!page.next&&current.failed===0;if(!page.next){await storage.put("namespace-scan-complete-v1",current);await storage.put("namespace-scan-v1",initial());}else await storage.put("namespace-scan-v1",current);
 }
}
