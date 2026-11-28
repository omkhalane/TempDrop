// Read-only provider metrics. Never use delayed or sampled analytics as admission counters.
export function analyticsState(env){return env.CLOUDFLARE_ANALYTICS_TOKEN&&/^[a-f0-9]{32}$/i.test(env.CLOUDFLARE_ACCOUNT_ID||"")?"enabled":env.CLOUDFLARE_ANALYTICS_TOKEN||env.CLOUDFLARE_ACCOUNT_ID?"incomplete":"disabled";}
const finite=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0?Math.round(n):null;
const sum=(rows,key)=>Array.isArray(rows)&&rows.length===1?finite(rows[0]?.sum?.[key]):null;
export function utcRange(now){const d=new Date(now);return {day:new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate())).toISOString(),month:new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)).toISOString(),end:d.toISOString()};}
export async function readProviderUsage(env,fetcher=fetch,now=Date.now()){
 const state=analyticsState(env);if(state!=="enabled")return {state,checkedAt:now};
 const range=utcRange(now);
 // Worker request counts are scoped to this deployed script. DO request counts are account-wide aggregates.
 const query=`query ZeroDropUsage($accountTag: string, $startDay: string, $startMonth: string, $end: string) {
 viewer { accounts(filter: {accountTag: $accountTag}) {
 workerDay: workersInvocationsAdaptive(limit:1,filter:{scriptName:"tempdrop",datetime_geq:$startDay,datetime_leq:$end}) { sum { requests } }
 workerMonth: workersInvocationsAdaptive(limit:1,filter:{scriptName:"tempdrop",datetime_geq:$startMonth,datetime_leq:$end}) { sum { requests } }
 accountDay: workersInvocationsAdaptive(limit:1,filter:{datetime_geq:$startDay,datetime_leq:$end}) { sum { requests } }
 accountMonth: workersInvocationsAdaptive(limit:1,filter:{datetime_geq:$startMonth,datetime_leq:$end}) { sum { requests } }
 } } }`;
 const call=async(q,variables)=>{const r=await fetcher("https://api.cloudflare.com/client/v4/graphql",{method:"POST",headers:{Authorization:"Bearer "+env.CLOUDFLARE_ANALYTICS_TOKEN,"Content-Type":"application/json"},body:JSON.stringify({query:q,variables}),signal:AbortSignal.timeout(4500),redirect:"error"});if(!r.ok)throw Error("Provider unavailable");const result=await r.json();return result.data?.viewer?.accounts?.[0]||null;};
 try{const [workers,objects]=await Promise.allSettled([call(query,{accountTag:env.CLOUDFLARE_ACCOUNT_ID,startDay:range.day,startMonth:range.month,end:range.end}),call(`query ZeroDropObjects($accountTag: string) { viewer { accounts(filter:{accountTag:$accountTag}) { objectDay: durableObjectsInvocationsAdaptiveGroups(limit:1,filter:{date_geq:"${range.day.slice(0,10)}",date_leq:"${range.end.slice(0,10)}"}) { sum { requests } } objectMonth: durableObjectsInvocationsAdaptiveGroups(limit:1,filter:{date_geq:"${range.month.slice(0,10)}",date_leq:"${range.end.slice(0,10)}"}) { sum { requests } } } } }`,{accountTag:env.CLOUDFLARE_ACCOUNT_ID})]);const a=workers.status==="fulfilled"?workers.value:null,b=objects.status==="fulfilled"?objects.value:null;const metrics={workerDay:sum(a?.workerDay,"requests"),workerMonth:sum(a?.workerMonth,"requests"),accountDay:sum(a?.accountDay,"requests"),accountMonth:sum(a?.accountMonth,"requests"),objectDay:sum(b?.objectDay,"requests"),objectMonth:sum(b?.objectMonth,"requests")};const present=Object.values(metrics).filter(v=>v!==null).length;return {state:present===6?"available":present?"partial":"unavailable",checkedAt:now,day:range.day.slice(0,10),month:range.month.slice(0,7),metrics};}catch{return {state:"unavailable",checkedAt:now};}
}
export class ProviderCache{
 constructor(storage,env){this.storage=storage;this.env=env;}
 async get(){const state=analyticsState(this.env);if(state!=="enabled")return {state};const now=Date.now(),cached=await this.storage.get("provider-usage-v1");if(cached&&now-cached.checkedAt<(cached.state==="unavailable"?120000:600000)&&cached.day===utcRange(now).day.slice(0,10))return cached;
 if(!this.pending)this.pending=(async()=>{const value=await readProviderUsage(this.env);const snapshot={...value,day:value.day||utcRange(now).day.slice(0,10)};await this.storage.put("provider-usage-v1",snapshot);return snapshot;})().finally(()=>{this.pending=null;});return this.pending;}
}
