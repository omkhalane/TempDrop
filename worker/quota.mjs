// Central, serialized application budget; NOT Cloudflare billing telemetry.
// All public service admissions pass through this ledger. No raw IP or UA retained.
export const DEFAULT_LIMITS={system:{day:10000,month:150000},device:{day:600,month:6000},network:{day:1800,month:18000}};
const hex=a=>Array.from(a,b=>b.toString(16).padStart(2,"0")).join("");
const random=n=>hex(crypto.getRandomValues(new Uint8Array(n)));
const enc=new TextEncoder();
export function periods(now){const d=new Date(now);return {day:d.toISOString().slice(0,10),month:d.toISOString().slice(0,7),dayReset:Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+1),monthReset:Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1)};}
export function limits(env={}){return Object.fromEntries(Object.entries(DEFAULT_LIMITS).map(([scope,v])=>[scope,Object.fromEntries(Object.entries(v).map(([window,max])=>{const x=Number(env["QUOTA_"+scope.toUpperCase()+"_"+window.toUpperCase()]);return [window,Number.isSafeInteger(x)&&x>0?Math.min(x,max):max];}))]));}
export function evaluate(rows,cap,p,cost){
 const view={};for(const scope of ["system","device","network"]){const row=rows[scope]||{};view[scope]={};for(const window of ["day","month"]){const used=row[window]===p[window]?Number(row[window+"Used"]||0):0;const limit=cap[scope][window];view[scope][window]={limit,used,remaining:Math.max(0,limit-used),resetAt:p[window+"Reset"]};}}
 const blocked=[];for(const scope of ["system","device","network"])for(const window of ["day","month"])if(view[scope][window].remaining<Math.max(1,cost))blocked.push({scope,window,resetAt:view[scope][window].resetAt});
 const scope=blocked.some(x=>x.scope==="system")?"system":blocked.length?"user":null;
 return {...view,blocked:!!scope,scope,resetAt:blocked.length?Math.max(...blocked.map(x=>x.resetAt)):null,systemPaused:["day","month"].some(k=>view.system[k].remaining===0),userPaused:["day","month"].some(k=>Math.min(view.device[k].remaining,view.network[k].remaining)===0)};
}
export function operationCost(path,method){if(method==="POST"&&(path[1]==="upload"||path[1]==="request"&&path[3]==="submit"))return 64;if(method==="POST"&&path.length===2&&["room","request","direct"].includes(path[1]))return 8;return 1;}
const same=(a,b)=>{if(a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0;};
export class QuotaLedger{
 constructor(ctx,env){this.ctx=ctx;this.sql=ctx.storage.sql;this.cap=limits(env);this.sql.exec("CREATE TABLE IF NOT EXISTS quota (id TEXT PRIMARY KEY, day TEXT NOT NULL, month TEXT NOT NULL, dayUsed INTEGER NOT NULL, monthUsed INTEGER NOT NULL)");this.sql.exec("CREATE TABLE IF NOT EXISTS quota_settings (id INTEGER PRIMARY KEY, secret TEXT NOT NULL)");let row=this.sql.exec("SELECT secret FROM quota_settings WHERE id=1").toArray()[0];if(!row){const secret=random(32);this.sql.exec("INSERT OR IGNORE INTO quota_settings VALUES(1,?)",secret);row=this.sql.exec("SELECT secret FROM quota_settings WHERE id=1").toArray()[0];}this.key=crypto.subtle.importKey("raw",enc.encode(row.secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);}
 async mac(value){return hex(new Uint8Array(await crypto.subtle.sign("HMAC",await this.key,enc.encode(value))));}
 async handle(req){
  const {ip,cookie,cost}=await req.json();if(typeof ip!=="string"||ip.length>128||!Number.isSafeInteger(cost)||cost<0||cost>64)return Response.json({error:"Invalid quota request"},{status:400});
  let id,issued=null;const match=typeof cookie==="string"?cookie.match(/^([0-9a-f]{32})\.([0-9a-f]{64})$/):null;
  if(match&&same(await this.mac("cookie:"+match[1]),match[2]))id=match[1];else{id=random(16);issued=id+"."+await this.mac("cookie:"+id);}
  const ids={system:"global",device:"device:"+await this.mac("device:"+id),network:"network:"+await this.mac("ip:"+ip)};
  const result=this.ctx.storage.transactionSync(()=>{
   const p=periods(Date.now());const rows=Object.fromEntries(Object.entries(ids).map(([scope,k])=>[scope,this.sql.exec("SELECT day,month,dayUsed,monthUsed FROM quota WHERE id=?",k).toArray()[0]]));
   let view=evaluate(rows,this.cap,p,cost);if(cost>0&&!view.blocked){
    // Bounded cleanup of stale anonymous identifiers at UTC day rollover.
    if(rows.system?.day!==p.day)this.sql.exec("DELETE FROM quota WHERE id IN (SELECT id FROM quota WHERE id!='global' AND month<? LIMIT 10000)",p.month);
    for(const [scope,k] of Object.entries(ids)){const v=view[scope];this.sql.exec("INSERT INTO quota VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET day=excluded.day,month=excluded.month,dayUsed=excluded.dayUsed,monthUsed=excluded.monthUsed",k,p.day,p.month,v.day.used+cost,v.month.used+cost);rows[scope]={day:p.day,month:p.month,dayUsed:v.day.used+cost,monthUsed:v.month.used+cost};}
    view={...evaluate(rows,this.cap,p,0),allowed:true};
   }else view={...view,allowed:cost===0||!view.blocked};
   return view;
  });
  return Response.json({view:result,issued});
 }
}
export function quotaCookie(req){return (req.headers.get("Cookie")||"").match(/(?:^|;\s*)td_device=([^;]+)/)?.[1]||"";}
export function cookieHeader(value,secure){return "td_device="+value+"; Path=/; Max-Age=2678400; HttpOnly; SameSite=Lax"+(secure?"; Secure":"");}
export function quotaHeaders(view){const remaining=Math.min(...["system","device","network"].flatMap(s=>["day","month"].map(k=>view[s][k].remaining)));return {"X-RateLimit-Remaining":String(remaining),"X-RateLimit-Unit":"credit",...(view.scope?{"X-RateLimit-Scope":view.scope}:{}),...(view.resetAt?{"X-RateLimit-Reset":String(Math.ceil(view.resetAt/1000))}:{})};}
