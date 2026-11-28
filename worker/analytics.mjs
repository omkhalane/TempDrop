// Read-only provider metrics. Never use delayed or sampled analytics as admission counters.
export function analyticsState(env){const token=typeof env.CLOUDFLARE_ANALYTICS_TOKEN==="string"&&env.CLOUDFLARE_ANALYTICS_TOKEN.trim();const account=typeof env.CLOUDFLARE_ACCOUNT_ID==="string"&&env.CLOUDFLARE_ACCOUNT_ID.trim();return token&&/^[a-f0-9]{32}$/i.test(account||"")?"enabled":token||account?"incomplete":"disabled";}
export function utcRange(now){const d=new Date(now);return {day:new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())).toISOString(),month:new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)).toISOString(),end:d.toISOString()};}
// Only fixed diagnostic identifiers may leave this module. Never expose raw upstream messages, account IDs, or token values.
export function classifyProviderError(status,messages=[]){const msg=messages.filter(m=>typeof m==="string").join(" ").toLowerCase();
 if(status===401||/unauthenticated|\bunauthorized\b|invalid (api |bearer )?token|expired token|authentication failed/.test(msg))return "authentication";
 if(/not authorized for|not authorised for|not authorized to access account|account.*not (authorized|accessible)|permission denied|insufficient permission/.test(msg))return "permissions";
 if(/does not have access to the path|dataset.*(disabled|not available)|not available.*plan/.test(msg))return "dataset_access";
 if(/cannot request data older|query time range|time range.*(large|long)|maximum.*(duration|range)|maxduration/.test(msg))return "range_limit";
 if(status===429||/rate limit|budget depleted|too many nodes|excessive resources/.test(msg))return "rate_limit";
 if(status===403)return "permissions";
 if(status>=500||/unable to execute query|too many queries in progress|internal server error/.test(msg))return "provider_error";
 if(status===400||messages.length)return "query_error";
 return "provider_error";
}
export function metricQuery(key,range,accountTag){const object=key.startsWith("object"),script=key.startsWith("worker"),start=key.endsWith("Day")?range.day:range.month;
 const node=object?"durableObjectsInvocationsAdaptiveGroups":"workersInvocationsAdaptive";
 // Keep each metric and period in its own documented, unaliased query. A rejected monthly range must not discard valid daily data.
 const filter=object?"date_geq:$start,date_leq:$end":(script?'scriptName:"tempdrop",':"")+"datetime_geq:$start,datetime_leq:$end";
 const query="query ZeroDropMetric($accountTag: string, $start: string, $end: string) { viewer { accounts(filter: {accountTag: $accountTag}) { "+node+"(limit: 1, filter: {"+filter+"}) { sum { requests } } } } }";
 return {node,query,variables:{accountTag,start:object?start.slice(0,10):start,end:object?range.end.slice(0,10):range.end}};
}
async function metric(env,key,range,fetcher){const {node,query,variables}=metricQuery(key,range,env.CLOUDFLARE_ACCOUNT_ID.trim());
 try{const response=await fetcher("https://api.cloudflare.com/client/v4/graphql",{method:"POST",headers:{Authorization:"Bearer "+env.CLOUDFLARE_ANALYTICS_TOKEN.trim(),Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(5000),redirect:"manual"});
 if(response.status>=300&&response.status<400)return {value:null,diagnostic:"unexpected_redirect"};
 let data;try{data=await response.json();}catch{return {value:null,diagnostic:response.ok?"invalid_response":classifyProviderError(response.status)};}
 const errors=Array.isArray(data?.errors)?data.errors:[];
 if(!response.ok||errors.length)return {value:null,diagnostic:classifyProviderError(response.status,errors.map(e=>e?.message))};
 const account=data?.data?.viewer?.accounts?.[0];if(!account)return {value:null,diagnostic:"account_unavailable"};
 const rows=account[node];if(Array.isArray(rows)&&rows.length===0)return {value:null,diagnostic:"no_data"};
 const n=Array.isArray(rows)&&rows.length===1?rows[0]?.sum?.requests:null;
 if(typeof n!=="number"||!Number.isFinite(n)||n<0)return {value:null,diagnostic:"invalid_response"};
 return {value:Math.round(n),diagnostic:null};
 }catch(e){return {value:null,diagnostic:e?.name==="TimeoutError"||e?.name==="AbortError"?"timeout":"network_error"};}
}
export async function readProviderUsage(env,fetcher=fetch,now=Date.now()){
 const state=analyticsState(env);if(state!=="enabled")return {state,checkedAt:now};
 const range=utcRange(now),keys=["workerDay","workerMonth","accountDay","accountMonth","objectDay","objectMonth"];
 const rows=await Promise.all(keys.map(key=>metric(env,key,range,fetcher)));
 const metrics=Object.fromEntries(keys.map((key,i)=>[key,rows[i].value]));
 const diagnostics=Object.fromEntries(keys.filter((_,i)=>rows[i].diagnostic).map(key=>[key,rows[keys.indexOf(key)].diagnostic]));
 const present=rows.filter(row=>row.value!==null).length;
 return {state:present===keys.length?"available":present?"partial":"unavailable",checkedAt:now,day:range.day.slice(0,10),month:range.month.slice(0,7),metrics,diagnostics};
}
export class ProviderCache{
 constructor(storage,env){this.storage=storage;this.env=env;}
 async get(){const state=analyticsState(this.env);if(state!=="enabled")return {state};const now=Date.now(),cached=await this.storage.get("provider-usage-v3");if(cached&&now>=cached.checkedAt&&now-cached.checkedAt<(cached.state==="available"?600000:120000)&&cached.day===utcRange(now).day.slice(0,10))return cached;
 if(!this.pending)this.pending=(async()=>{const value=await readProviderUsage(this.env);await this.storage.put("provider-usage-v3",value);return value;})().finally(()=>{this.pending=null;});return this.pending;}
}

// Independent, account-level resource queries. Missing data remains null; peaks are not total storage.
const RESOURCE_FIELDS={
 cpuMicroseconds:["durableObjectsPeriodicGroups","sum","cpuTime"],
 durationGbSeconds:["durableObjectsPeriodicGroups","sum","duration"],
 sqlRowsRead:["durableObjectsPeriodicGroups","sum","rowsRead"],
 sqlRowsWritten:["durableObjectsPeriodicGroups","sum","rowsWritten"],
 storagePeakBytes:["durableObjectsStorageGroups","max","storedBytes"],
 kvOperations:["kvOperationsAdaptiveGroups","sum","requests"],
 kvPeakBytes:["kvStorageAdaptiveGroups","max","byteCount"],
 d1RowsRead:["d1AnalyticsAdaptiveGroups","sum","rowsRead"],
 d1RowsWritten:["d1AnalyticsAdaptiveGroups","sum","rowsWritten"],
 d1PeakBytes:["d1StorageAdaptiveGroups","max","databaseSizeBytes"]
};
export async function readProviderResources(env,fetcher=fetch,now=Date.now()){
 const state=analyticsState(env);if(state!=="enabled")return {state,checkedAt:now};
 const day=utcRange(now).day.slice(0,10);
 const results=await Promise.all(Object.entries(RESOURCE_FIELDS).map(async ([key,[node,agg,field]])=>{
  try{const query="query ZeroDropResource($accountTag: string!, $day: Date!) { viewer { accounts(filter: {accountTag: $accountTag}) { "+node+"(limit: 1, filter: {date_geq: $day,date_leq: $day}) { "+agg+" { "+field+" } } } } }";
   const r=await fetcher("https://api.cloudflare.com/client/v4/graphql",{method:"POST",headers:{Authorization:"Bearer "+env.CLOUDFLARE_ANALYTICS_TOKEN.trim(),"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({query,variables:{accountTag:env.CLOUDFLARE_ACCOUNT_ID.trim(),day}}),signal:AbortSignal.timeout(5000),redirect:"manual"});
   if(r.status>=300&&r.status<400)return [key,null,"unexpected_redirect"];const d=await r.json().catch(()=>null);const errors=Array.isArray(d?.errors)?d.errors:[];if(!r.ok||errors.length)return [key,null,classifyProviderError(r.status,errors.map(e=>e?.message))];
   const rows=d?.data?.viewer?.accounts?.[0]?.[node];if(Array.isArray(rows)&&!rows.length)return [key,null,"no_data"];const n=rows?.length===1?rows[0]?.[agg]?.[field]:null;return typeof n==="number"&&Number.isFinite(n)&&n>=0?[key,n,null]:[key,null,"invalid_response"];
  }catch(e){return [key,null,e?.name==="TimeoutError"||e?.name==="AbortError"?"timeout":"network_error"];}
 }));
 const metrics=Object.fromEntries(results.map(([k,v])=>[k,v])),diagnostics=Object.fromEntries(results.filter(x=>x[2]).map(([k,_,e])=>[k,e]));const available=results.filter(x=>x[1]!==null).length;
 return {state:available===results.length?"available":available?"partial":"unavailable",day,checkedAt:now,metrics,diagnostics};
}
export class ResourceCache{
 constructor(storage,env){this.storage=storage;this.env=env;}
 async get(){const state=analyticsState(this.env);if(state!=="enabled")return {state};const now=Date.now(),cached=await this.storage.get("provider-resources-v1");if(cached&&cached.day===utcRange(now).day.slice(0,10)&&now>=cached.checkedAt&&now-cached.checkedAt<900000)return cached;
 if(!this.pending)this.pending=(async()=>{const value=await readProviderResources(this.env);await this.storage.put("provider-resources-v1",value);return value;})().finally(()=>{this.pending=null;});return this.pending;}
}
