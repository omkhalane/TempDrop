import {verificationState,validGrant,grantCookie,grantHeader,issueGrant,verifyChallenge,readChallenge} from "./security.mjs";
import {analyticsState,ProviderCache,ResourceCache} from "./analytics.mjs";
import {operatorAuthorized,runMaintenance,consumeMaintenance,integrationStatus,maintenanceHistory} from "./maintenance.mjs";
import {StorageBudget,ProbeHistory} from "./operations.mjs";
import {QuotaLedger,operationCost,quotaCookie,cookieHeader,quotaHeaders} from "./quota.mjs";
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_ROOM_BYTES = 16 * 1024 * 1024;
const LIMITS = {transferBytes:MAX_BYTES,filesPerTransfer:10,roomBytes:MAX_ROOM_BYTES,roomAttachments:20,roomMembers:12,roomMessages:100,messageCharacters:2000,textCharacters:100000,passwordCharacters:128,transferSeconds:[300,600,1800,3600,43200,86400],roomMinutes:[60,360,1440],createPerMinute:6,apiPerMinute:100,workerRequestsPerDay:100000};
const CODE = /^[A-F0-9]{16}$/;
const random = (n = 8) => Array.from(crypto.getRandomValues(new Uint8Array(n)), b => b.toString(16).padStart(2, "0")).join("").toUpperCase();
const json = (data, status = 200) => Response.json(data, {status, headers: {"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const fail = (error, status = 400, extra = {}) => json({error, ...extra}, status);
const token = req => req.headers.get("Authorization")?.match(/^Bearer ([A-F0-9]{48})$/)?.[1];
const str = (form, key) => typeof form.get(key) === "string" ? form.get(key) : "";
const digest = async (password, salt) => {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({name:"PBKDF2",salt:new TextEncoder().encode(salt),iterations:100000,hash:"SHA-256"},key,256);
  return Array.from(new Uint8Array(bits), b=>b.toString(16).padStart(2,"0")).join("");
};
async function protection(password) {
  if (!password) return null;
  const salt = random(16);
  return {salt, hash:await digest(password,salt)};
}
async function matches(password, p) {
  if (!p) return true;
  if (typeof password !== "string" || !password || password.length > 128) return false;
  const hash = await digest(password,p.salt);
  let diff = 0;
  for (let i=0;i<hash.length;i++) diff |= hash.charCodeAt(i)^p.hash.charCodeAt(i);
  return diff===0;
}
async function boundedForm(req) {
  const max = MAX_BYTES + 128 * 1024;
  if (Number(req.headers.get("content-length")) > max) throw new Error("Upload exceeds 8 MiB limit");
  const reader = req.body?.getReader();
  if (!reader) throw new Error("Missing form body");
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const {done,value} = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) { await reader.cancel(); throw new Error("Upload exceeds 8 MiB limit"); }
      chunks.push(value);
    }
    return await new Response(new Blob(chunks), {headers:{"content-type":req.headers.get("content-type") || ""}}).formData();
  } finally { reader.releaseLock(); }
}
const asFiles = form => form.getAll("file").filter(f=>f instanceof File);
export default {
  async scheduled(_event,env){await runMaintenance(env);},
  async queue(batch,env){await consumeMaintenance(batch,env);},
  async fetch(req, env) {
    const url = new URL(req.url), path = url.pathname.split("/").filter(Boolean);
    if (url.pathname === "/receive" || url.pathname === "/receive/") return Response.redirect(new URL("/?"+url.searchParams,url),302);
    if (path[0] === "room" && CODE.test(path[1] || "")) return Response.redirect(new URL("/room/session?code="+path[1],url),302);
    if(url.pathname==="/share-target"&&req.method==="POST")return Response.redirect(new URL("/guide/?share=unavailable",url),303);
    if (path[0] !== "api") return env.ASSETS.fetch(req);
    if (req.headers.has("origin") && req.headers.get("origin") !== url.origin) return fail("Cross-origin request blocked",403);
    if (path[1] === "health" && req.method === "GET") return json({ok:true,storage:"durable-objects",maxBytes:MAX_BYTES});
    if(path[1]==="operator"&&path.length===2){if(req.method!=="GET")return fail("Method not allowed",405);try{if(!(await env.API_LIMIT.limit({key:"operator:"+(req.headers.get("CF-Connecting-IP")||"local")})).success)return fail("Too many requests",429);if(!await operatorAuthorized(req,env))return fail("Operator access unavailable",403);const r=await env.DROPS.get(env.DROPS.idFromName("zerodrop-storage-v1")).fetch("https://internal.invalid/storage-budget");return json({maintenance:env.TEMPDROP_PAUSED==="true",integrations:integrationStatus(env),storage:r.ok?await r.json():null,history:await maintenanceHistory(env)});}catch{return fail("Operator data unavailable",503);}}
    try {
      const ip = req.headers.get("CF-Connecting-IP") || "local";
      const viewing=req.method==="GET"&&path.length===2&&["status","quota","security","provider","operations","resources"].includes(path[1]);
      const requestWrite=req.method==="POST"&&path[1]==="request"&&(path.length===2||path[3]==="submit");
      const creating=req.method==="POST"&&(path[1]==="upload"||(path[1]==="room"&&path.length===2)||(path[1]==="direct"&&path.length===2)||requestWrite);
      const verifying=req.method==="POST"&&path.length===2&&path[1]==="security";
      const bucket=viewing?"status":verifying?"verify":requestWrite?"request":creating?"create":"api";
      if(!(await (creating||verifying?env.CREATE_LIMIT:env.API_LIMIT).limit({key:bucket+":"+ip})).success)return Response.json({error:"Too many requests. Retry in one minute.",scope:"burst",retryAfter:60},{status:429,headers:{"Cache-Control":"no-store","Retry-After":"60","X-RateLimit-Scope":"burst"}});
      const security=verificationState(env),verified=security==="enabled"&&await validGrant(grantCookie(req),env.TURNSTILE_SECRET_KEY,ip);
      const needsVerification=creating&&security==="enabled"&&!verified;
      const ledger=await env.DROPS.get(env.DROPS.idFromName("tempdrop-quota-v1")).fetch(new Request(new URL("/quota",url),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({ip,cookie:quotaCookie(req),cost:viewing||env.TEMPDROP_PAUSED==="true"?0:needsVerification?1:operationCost(path,req.method)})}));
      if(!ledger.ok)throw Error("Quota ledger unavailable");
      const {view,issued}=await ledger.json();if(!view||typeof view.allowed!=="boolean")throw Error("Quota ledger unavailable");
      const finish=response=>{if(response.status===101)return response;const headers=new Headers(response.headers);for(const [k,v] of Object.entries(quotaHeaders(view)))headers.set(k,v);if(issued)headers.append("Set-Cookie",cookieHeader(issued,url.protocol==="https:"));headers.set("Cache-Control","no-store");return new Response(response.body,{status:response.status,statusText:response.statusText,headers});};
      const maintenance=env.TEMPDROP_PAUSED==="true";
      if(viewing&&path[1]==="quota")return finish(json({quota:view,maintenance}));
      if(viewing&&path[1]==="security")return finish(json({state:security,verified,siteKey:security==="enabled"?env.TURNSTILE_SITE_KEY:null}));
      if(viewing&&path[1]==="operations"){try{const [storage,history]=await Promise.all([env.DROPS.get(env.DROPS.idFromName("zerodrop-storage-v1")).fetch("https://internal.invalid/storage-budget"),env.DROPS.get(env.DROPS.idFromName("tempdrop-status-v1")).fetch("https://internal.invalid/probe-history")]);return finish(json({storage:storage.ok?await storage.json():null,history:history.ok?await history.json():null}));}catch{return finish(json({storage:null,history:null},503));}}
      if(viewing&&path[1]==="resources"){if(analyticsState(env)!=="enabled")return finish(json({state:analyticsState(env)}));try{const res=await env.DROPS.get(env.DROPS.idFromName("tempdrop-provider-v1")).fetch("https://internal.invalid/provider-resources");return finish(json(await res.json(),res.status));}catch{return finish(json({state:"unavailable"},503));}}
       if(viewing&&path[1]==="provider"){
        const state=analyticsState(env);if(state!=="enabled")return finish(json({state}));
        try{const res=await env.DROPS.get(env.DROPS.idFromName("tempdrop-provider-v1")).fetch(new Request(new URL("/provider-usage",url)));return finish(json(await res.json(),res.status));}catch{return finish(json({state:"unavailable"},503));}
      }
      if(maintenance){if(viewing&&path[1]==="status")return finish(json({ok:false,paused:true,maintenance:true,quota:view,apiCheckedAt:Date.now(),checks:{api:true,rateLimit:true},limits:LIMITS},503));return finish(Response.json({error:"ZeroDrop is temporarily paused by its operator.",scope:"maintenance"},{status:503,headers:{"Retry-After":"300"}}));}
      if(!view.allowed){const retryAfter=Math.max(1,Math.ceil((view.resetAt-Date.now())/1000));return finish(Response.json({error:view.scope==="system"?"ZeroDrop system quota exhausted. Services are paused until the reset.":"Your anonymous device or network quota is exhausted. Try again after the reset.",scope:view.scope,retryAfter,resetAt:view.resetAt,quota:view},{status:429,headers:{"Retry-After":String(retryAfter)}}));}
      if(verifying){
        if(security!=="enabled")return finish(fail("Verification is not configured",409));
        const challenge=await readChallenge(req);const result=await verifyChallenge(challenge,env.TURNSTILE_SECRET_KEY,ip,url.hostname);
        if(!result.ok)return finish(fail(result.status===503?"Verification provider unavailable; retry later":"Verification failed; complete a fresh challenge",result.status));
        const headers=new Headers({"Cache-Control":"no-store","Content-Type":"application/json","Set-Cookie":grantHeader(await issueGrant(env.TURNSTILE_SECRET_KEY,ip),url.protocol==="https:")});
        return finish(new Response(JSON.stringify({verified:true,expiresIn:600}),{headers}));
      }
      if(needsVerification)return finish(fail("Verify access in a separate tab at /verify.html, then retry this operation.",403,{verificationRequired:true,verificationUrl:"/verify.html"}));
      if (path[1] === "status" && path.length === 2 && req.method === "GET") {
        const start=Date.now();
        if(view.systemPaused)return finish(json({ok:false,paused:true,quota:view,apiCheckedAt:Date.now(),checks:{api:true,rateLimit:true},limits:LIMITS},503));
        try {
          const response=await env.DROPS.get(env.DROPS.idFromName("tempdrop-status-v1")).fetch(new Request(new URL("/probe",url)));
          const probe=await response.json();
          return finish(json({ok:response.ok&&probe.ok,quota:view,checkedAt:probe.checkedAt,apiCheckedAt:Date.now(),latencyMs:Date.now()-start,checks:{api:true,rateLimit:true,...probe.checks},limits:LIMITS},response.ok&&probe.ok?200:503));
        } catch { return finish(json({ok:false,quota:view,apiCheckedAt:Date.now(),latencyMs:Date.now()-start,checks:{api:true,rateLimit:true,storageRead:false,storageWrite:false,alarm:null},limits:LIMITS},503)); }
      }
      let code, action;
      if (path[1] === "transfer" && path.length === 3 && ["GET","DELETE","PATCH"].includes(req.method)) {code=path[2];action=req.method==="GET"?"/transfer-info":req.method==="PATCH"?"/update-transfer":"/revoke-transfer";}
      else if(path[1]==="request"&&path.length===2&&req.method==="POST"){code=random();action="/create-request";}
      else if(path[1]==="request"&&path.length>=3&&path.length<=5){code=path[2];action="/request"+(path.length>3?"/"+path.slice(3).join("/"):"");}
      else if(path[1]==="direct"&&path.length===2&&req.method==="POST"){code=random();action="/create-direct";}
      else if(path[1]==="direct"&&path.length===3){code=path[2];action="/direct";}
      else if (path[1] === "upload" && path.length === 2 && req.method === "POST") {
        const room = req.headers.get("X-Room-Code");
        if (room) {code=room;action="/attachment";}
        else {code=random();action="/create-transfer";}
      } else if (path[1] === "room" && path.length === 2 && req.method === "POST") {
        code=random();action="/create-room";
      } else if (path[1] === "room" && path.length >= 3 && path.length <= 5) {
        code=path[2];action="/room"+(path.length>3?"/"+path.slice(3).join("/"):"");
      } else if (["metadata","download"].includes(path[1]) && path.length === 3) {
        const parts=path[2].split(".");
        if (parts.length>2 || !parts.every(p=>CODE.test(p))) return fail("Invalid code",400);
        code=parts[0];action="/"+path[1]+(parts[1]?"/"+parts[1]:"");
      } else return fail("Not found",404);
      if (!CODE.test(code || "")) return fail("Invalid code",400);
      const target=new URL(action,url);
      target.search=url.search;
      target.searchParams.set("objectCode",code);
      return finish(await env.DROPS.get(env.DROPS.idFromName(code)).fetch(new Request(target,req)));
    } catch { return fail("Service temporarily unavailable or free quota reached",503); }
  }
};
export class Drop {
  constructor(ctx,env) {
    this.ctx=ctx;this.env=env;
    this.sql=ctx.storage.sql;
    this.sql.exec("CREATE TABLE IF NOT EXISTS state (id INTEGER PRIMARY KEY, data TEXT NOT NULL)");
    this.sql.exec("CREATE TABLE IF NOT EXISTS chunks (file TEXT NOT NULL, part INTEGER NOT NULL, data BLOB NOT NULL, PRIMARY KEY(file,part))");
  }
  load() { const row=this.sql.exec("SELECT data FROM state WHERE id=1").toArray()[0]; return row?JSON.parse(row.data):null; }
  save(s) { this.sql.exec("INSERT OR REPLACE INTO state VALUES(1,?)",JSON.stringify(s)); }
  clear(kind="removed") {const state=this.load(),hasFiles=!!(state?.files?.length||state?.attachments?.length);this.ctx.storage.transactionSync(()=>{this.sql.exec("DELETE FROM chunks");this.sql.exec("DELETE FROM state");});if(hasFiles&&this.ctx.id.toString()!==this.env.DROPS.idFromName("tempdrop-status-v1").toString()){try{this.ctx.waitUntil(this.env.DROPS.get(this.env.DROPS.idFromName("zerodrop-storage-v1")).fetch("https://internal.invalid/storage-cleanup",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({objectId:this.ctx.id.toString(),kind})}).then(r=>r.arrayBuffer()).catch(()=>{}));}catch{}} }
  nextExpiry(s){return s.kind==="room"?s.messages.reduce((at,m)=>m.expiresAt&&m.expiresAt<at?m.expiresAt:at,s.expiresAt):s.expiresAt;}
  pruneRoomMessages(s,now=Date.now()){if(s.kind!=="room")return false;const previous=s.messages.length;s.messages=s.messages.filter(m=>!m.expiresAt||m.expiresAt>now);if(s.pinned&&!s.messages.some(m=>m.id===s.pinned))s.pinned=null;if(s.messages.length===previous)return false;this.save(s);return true;}
  async alarm() { const s=this.load(),now=Date.now();if(s&&s.expiresAt>now){const changed=this.pruneRoomMessages(s,now);if(changed)this.notifyRoom();await this.ctx.storage.setAlarm(this.nextExpiry(s));}else{this.clear("expired");this.notifyRoom();} }
  notifyRoom(){const s=this.load();for(const ws of this.ctx.getWebSockets()){const t=ws.deserializeAttachment()?.token;if(!s||s.kind!=="room"||s.expiresAt<=Date.now()||!s.users.some(u=>u.token===t)){try{ws.close(1008,"Membership ended");}catch{}continue;}try{ws.send(JSON.stringify({type:"changed"}));}catch{}}}
  webSocketMessage(ws){ws.close(1008,"Use authenticated HTTP for room operations");}
  webSocketClose(ws){try{ws.close(1000,"Closed");}catch{}this.notifyRoom();}
  webSocketError(ws){try{ws.close(1011,"Connection error");}catch{}this.notifyRoom();}
  async fetch(req) {
    try { const internalPath=new URL(req.url).pathname;if(internalPath==="/storage-sample"&&req.method==="GET"){const s=this.load(),payload=Number(this.sql.exec("SELECT COALESCE(SUM(length(data)),0) AS bytes FROM chunks").toArray()[0].bytes),size=this.sql.databaseSize;return json({payload,physical:Number.isSafeInteger(size)&&size>=0?size:null,expired:!!s&&s.expiresAt<=Date.now()});}if(internalPath==="/storage-cleanup"&&req.method==="POST"){this.storageBudget??=new StorageBudget(this.ctx,this.env);return this.storageBudget.recordCleanup(req);}if(internalPath==="/storage-reconcile"&&req.method==="POST"){this.storageBudget??=new StorageBudget(this.ctx,this.env);const {bucket}=await req.json();return json(await this.storageBudget.reconcile(bucket));}if(internalPath==="/provider-resources"&&req.method==="GET"){this.resources??=new ResourceCache(this.ctx.storage,this.env);return json(await this.resources.get());}if(internalPath==="/storage-budget"){this.storageBudget??=new StorageBudget(this.ctx,this.env);return await this.storageBudget.handle(req);}if(internalPath==="/probe-history"&&req.method==="GET"){this.history??=new ProbeHistory(this.sql);return json(this.history.view());} if(new URL(req.url).pathname==="/provider-usage"&&req.method==="GET"){this.provider??=new ProviderCache(this.ctx.storage,this.env);return json(await this.provider.get());} if(new URL(req.url).pathname==="/quota"&&req.method==="POST"){this.quota??=new QuotaLedger(this.ctx,this.env);return await this.quota.handle(req);} const response=await this.handle(req);const path=new URL(req.url).pathname;if(response.ok&&req.method!=="GET"&&(path.startsWith("/room")||path==="/attachment"))this.notifyRoom();return response; } catch(e) {
      if (e instanceof Error && /Upload exceeds|Missing form body/.test(e.message)) return fail(e.message,413);
      if(e instanceof SyntaxError || e instanceof TypeError || (e instanceof Error && /Invalid encryption metadata/.test(e.message)))return fail("Invalid request or encryption metadata",400);
      return fail("Request could not be completed",500);
    }
  }
  async writeFiles(files, form, encrypted) {
    if (!files.length || files.length>10 || files.some(f=>f.size===0) || files.reduce((n,f)=>n+f.size,0)>MAX_BYTES) throw new Error("Upload exceeds 8 MiB limit (maximum 10 files)");
    const encryption=form.getAll("encryption");
    if (encrypted && encryption.length!==files.length) throw new Error("Invalid encryption metadata");
    const entries=[];
    for (let i=0;i<files.length;i++) {
      const f=files[i], id=random(), data=await f.arrayBuffer();
      const meta=encrypted?JSON.parse(encryption[i]):{};
      if(encrypted && (!/^[A-Za-z0-9+/]{22}==$/.test(meta.salt)||!/^[A-Za-z0-9+/]{16}$/.test(meta.iv))) throw new Error("Invalid encryption metadata");
      entries.push({id,filename:(f.name.replace(/[\\/\x00-\x1f\x7f]/g,"_").trim()||"file").slice(0,180),size:f.size,type:f.type.slice(0,100),salt:meta.salt,iv:meta.iv,data});
    }
    return entries;
  }
  async reserveStorage(entries){if(!entries.length||this.ctx.id.toString()===this.env.DROPS.idFromName("tempdrop-status-v1").toString())return null;try{const r=await this.env.DROPS.get(this.env.DROPS.idFromName("zerodrop-storage-v1")).fetch("https://internal.invalid/storage-budget",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id:random(),objectId:this.ctx.id.toString(),bytes:entries.reduce((n,e)=>n+e.size,0)})});if(r.status===429)return fail("Temporary upload storage budget reached. Try again later or use Direct Drop.",429,{scope:"storage"});if(!r.ok)return fail("Storage budget unavailable",503);return null;}catch{return fail("Storage budget unavailable",503);}}
  storeFiles(entries) {
    return entries.map(({data,...f})=>{
      for(let i=0,p=0;i<data.byteLength;i+=262144,p++) this.sql.exec("INSERT INTO chunks VALUES(?,?,?)",f.id,p,data.slice(i,i+262144));
      return f;
    });
  }
  download(f, inline=false) {
    if(!f) return fail("File not found",404);
    const rows=this.sql.exec("SELECT data FROM chunks WHERE file=? ORDER BY part",f.id).toArray();
    const safeAudio=inline && /^audio\/(webm|ogg|mp4|mpeg|wav|x-wav)(;.*)?$/i.test(f.type);
    const name=encodeURIComponent(f.filename.replace(/[\r\n]/g,"")).replace(/['()*]/g,c=>"%"+c.charCodeAt(0).toString(16));
    return new Response(new Blob(rows.map(r=>r.data)),{headers:{
      "Content-Type":safeAudio?f.type:"application/octet-stream","Content-Disposition":(safeAudio?"inline":"attachment")+"; filename*=UTF-8''"+name,
      "Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'","Content-Length":String(f.size)
    }});
  }
  async runProbe(){
    // Only reachable via the dedicated, non-public status object. Never touches user rooms.
    const checks={storageRead:false,storageWrite:false,alarm:null,upload:null,download:null,expiry:null,room:null,chat:null,attachment:null};
    const code=random();
    const call=async(path,method="GET",fields=null,auth=null)=>{
      const target=new URL("https://internal.invalid/"+path);target.searchParams.set("objectCode",code);
      const headers=auth?{Authorization:"Bearer "+auth}:{};
      let body;
      if(fields){body=new FormData();for(const [key,value] of Object.entries(fields)){if(value instanceof Blob)body.append(key,value,"probe.txt");else body.append(key,value);}}
      return this.handle(new Request(target,{method,headers,body}));
    };
    try{
      this.clear();await this.ctx.storage.deleteAlarm();
      checks.storageRead=this.sql.exec("SELECT 1 AS ok").toArray()[0].ok===1;
      this.sql.exec("CREATE TABLE IF NOT EXISTS health_probe (id INTEGER PRIMARY KEY, data TEXT)");
      this.ctx.storage.transactionSync(()=>{
        const value=random();this.sql.exec("INSERT OR REPLACE INTO health_probe VALUES(1,?)",value);
        checks.storageWrite=this.sql.exec("SELECT data FROM health_probe WHERE id=1").toArray()[0].data===value;this.sql.exec("DELETE FROM health_probe");
      });
      checks.upload=false;
      const upload=await call("create-transfer","POST",{file:new Blob(["tempdrop-health"]),expiration:"300"});
      checks.upload=upload.status===201;
      if(checks.upload){
        checks.alarm=(await this.ctx.storage.getAlarm())!==null;
        checks.download=false;const meta=await call("metadata");const download=await call("download");
        checks.download=meta.ok&&download.ok&&(await download.text())==="tempdrop-health";
        checks.expiry=false;const state=this.load();state.expiresAt=Date.now()-1;this.save(state);
        checks.expiry=(await call("metadata")).status===404;
      }
      this.clear();await this.ctx.storage.deleteAlarm();
      checks.room=false;
      const created=await call("create-room","POST",{duration:"60"});
      if(created.ok){
        const admin=(await created.json()).adminToken;
        const join=await call("room/join","POST",{username:"Probe",avatar:"🤖"});
        checks.room=join.status===201;
        if(join.ok){
          const member=(await join.json()).token;
          checks.chat=false;const message=await call("room/message","POST",{type:"text",content:"probe"},member);
          const snapshot=await call("room","GET",null,member);
          checks.chat=message.status===201&&snapshot.ok&&(await snapshot.json()).messages[0]?.content==="probe";
          checks.attachment=false;const attachment=await call("attachment","POST",{file:new Blob(["probe"])},member);
          if(attachment.ok){
            const id=(await attachment.json()).code.split(".")[1];
            const denied=await call("download/"+id);
            const allowed=await call("download/"+id,"GET",null,member);
            checks.attachment=denied.status===401&&allowed.ok&&(await allowed.text())==="probe";
          }
        }
        checks.room=checks.room&&(await call("room","DELETE",null,admin)).ok;
      }
    }catch{}finally{try{this.clear();await this.ctx.storage.deleteAlarm();}catch{checks.storageWrite=false;}}
    this.probe={ok:Object.values(checks).every(v=>v===true),checks,checkedAt:Date.now()};try{this.history??=new ProbeHistory(this.sql);this.history.record(this.probe);}catch{}return this.probe;
  }
  async handle(req) {
    const url=new URL(req.url), code=url.searchParams.get("objectCode"), parts=url.pathname.split("/").filter(Boolean), action=parts[0], method=req.method;
    if(action==="probe" && method==="GET"){
      if(this.probe && Date.now()-this.probe.checkedAt<300000)return json(this.probe,this.probe.ok?200:503);
      if(!this.probePending)this.probePending=this.runProbe().finally(()=>{this.probePending=null;});
      const result=await this.probePending;
      return json(result,result.ok?200:503);
    }
    let s=this.load();
    if(s && s.expiresAt<=Date.now()){this.clear("expired");s=null;}
    if(action==="create-request"&&method==="POST"){
      if(s)return fail("Code collision",409);
      const f=await boundedForm(req),title=str(f,"title").trim(),description=str(f,"description").trim(),duration=Number(str(f,"expiration")||3600);
      if(!title||title.length>80||description.length>500||![300,600,1800,3600,43200,86400].includes(duration))return fail("Invalid request details");
      const expiresAt=Date.now()+duration*1000,adminToken=random(24);
      await this.ctx.storage.setAlarm(expiresAt);if(this.load())return fail("Code collision",409);
      this.save({kind:"request",title,description,expiresAt,adminToken,files:[],closed:false});return json({code,adminToken,expiresAt},201);
    }
    if(action==="request"){
      if(!s||s.kind!=="request")return fail("Request expired or not found",404);
      const owner=token(req)===s.adminToken,op=parts[1]||"";
      if(method==="GET"&&!op)return json({title:s.title,description:s.description,expiresAt:s.expiresAt,closed:s.closed,remainingBytes:MAX_BYTES-s.files.reduce((n,f)=>n+f.size,0),remainingFiles:10-s.files.length,...(owner?{files:s.files.map(({id,filename,size,type})=>({id,filename,size,type}))}:{})});
      if(method==="POST"&&op==="submit"&&parts.length===2){
        if(s.closed)return fail("Request is closed",409);
        const form=await boundedForm(req),entries=await this.writeFiles(asFiles(form),form,false);
        s=this.load();if(!s||s.kind!=="request"||s.expiresAt<=Date.now())return fail("Request expired",404);
        if(s.closed)return fail("Request is closed",409);
        if(s.files.length+entries.length>10||[...s.files,...entries].reduce((n,f)=>n+f.size,0)>MAX_BYTES)return fail("Request storage limit reached",413);
        const blocked=await this.reserveStorage(entries);if(blocked)return blocked;s=this.load();if(!s||s.kind!=="request"||s.expiresAt<=Date.now())return fail("Request expired",404);if(s.closed)return fail("Request is closed",409);if(s.files.length+entries.length>10||[...s.files,...entries].reduce((n,f)=>n+f.size,0)>MAX_BYTES)return fail("Request storage limit reached",413);
        this.ctx.storage.transactionSync(()=>{s.files.push(...this.storeFiles(entries));this.save(s);});return json({accepted:entries.length},201);
      }
      if(!owner)return fail("Owner authorization required",403);
      if(method==="GET"&&op==="download"&&parts.length===3&&CODE.test(parts[2]))return this.download(s.files.find(f=>f.id===parts[2]));
      if(method==="POST"&&op==="close"&&parts.length===2){s.closed=true;this.save(s);return json({ok:true});}
      if(method==="DELETE"&&!op){this.clear();await this.ctx.storage.deleteAlarm();return json({ok:true});}
      return fail("Not found",404);
    }
    if(action==="create-direct"&&method==="POST"){
      if(s)return fail("Code collision",409);
      const expiresAt=Date.now()+900000, sender=random(24), receiver=random(24);
      await this.ctx.storage.setAlarm(expiresAt);
      if(this.load())return fail("Code collision",409);
      this.save({kind:"direct",expiresAt,sender,receiver,offer:null,answer:null});
      return json({code,sender,receiver,expiresAt},201);
    }
    if(action==="direct"){
      if(!s||s.kind!=="direct")return fail("Session expired",404);
      const role=token(req)===s.sender?"sender":token(req)===s.receiver?"receiver":null;
      if(!role)return fail("Invalid pairing invitation",401);
      if(method==="GET")return json({expiresAt:s.expiresAt,offer:s.offer,answer:s.answer});
      if(method==="DELETE"){this.clear();await this.ctx.storage.deleteAlarm();return json({ok:true});}
      if(method!=="POST")return fail("Method not allowed",405);
      const reader=req.body?.getReader();if(!reader)return fail("Missing signal");let size=0,raw="";const decoder=new TextDecoder();
      try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>65536){await reader.cancel();return fail("Signal too large",413);}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}
      const signal=JSON.parse(raw),field=role==="sender"?"offer":"answer";
      if(signal?.type!==field||typeof signal.sdp!=="string"||!signal.sdp.startsWith("v=0")||signal.sdp.length>60000)return fail("Invalid signal");
      s=this.load();if(!s||s.kind!=="direct"||s.expiresAt<=Date.now()||token(req)!==s[role])return fail("Session expired",404);
      if(s[field])return fail("Signal already submitted",409);
      if(role==="receiver"&&!s.offer)return fail("Waiting for sender",409);
      s[field]={type:field,sdp:signal.sdp};this.save(s);return json({ok:true});
    }
    if (action==="create-transfer" || action==="create-room") {
      if(method!=="POST") return fail("Method not allowed",405);
      if(s) return fail("Code collision, please retry",409);
      const form=await boundedForm(req), password=str(form,"password");
      if(password.length>128) return fail("Password too long");
      if(password && password.length<8) return fail("Password must contain at least 8 characters");
      const p=await protection(password);
      const transfer=action==="create-transfer";
      const roomMode=transfer?"ordinary":str(form,"roomMode")||"ordinary";if(!["ordinary","encrypted","mesh"].includes(roomMode)||roomMode!=="ordinary"&&!password)return fail("Special rooms require an access password");
      const duration=Number(str(form,transfer?"expiration":"duration") || (transfer?300:1440));
      if(!Number.isInteger(duration)|| !(transfer?[300,600,1800,3600,43200,86400]:[60,360,1440]).includes(duration)) return fail("Invalid expiration");
      const expiresAt=Date.now()+duration*(transfer?1000:60000);
      const encrypted=str(form,"isEncrypted")==="true";
      if(encrypted&&!password) return fail("Encryption requires a password");
      const inputFiles=asFiles(form);
      const maxRaw=str(form,"maxDownloads"),maxDownloads=maxRaw===""?0:Number(maxRaw),sealed=str(form,"sealed")==="true",sealedKind=str(form,"sealedKind")||"text";
      if(transfer&&(![0,1,3,5,10].includes(maxDownloads)))return fail("Invalid download limit");
      if(transfer&&sealed&&(!["text","file"].includes(sealedKind)||inputFiles.length!==1||!password||encrypted||str(form,"textContent")==="true"||form.has("noteIndex")||inputFiles[0].size>(sealedKind==="file"?MAX_BYTES:400032)||str(form,"title").trim()))return fail("Invalid sealed payload");
      const title=str(form,"title").trim();if(title.length>80)return fail("Title too long");
      if(transfer && str(form,"textContent")==="true"){
        if(inputFiles.length!==1||inputFiles[0].size>400016) return fail("Text limit: 100,000 characters",413);
        if(!encrypted && (await inputFiles[0].text()).length>100000) return fail("Text limit: 100,000 characters",413);
      }
      const noteRaw=str(form,"noteIndex");
      const noteIndex=noteRaw===""?null:Number(noteRaw);
      if(transfer && noteIndex!==null){
        if(!Number.isInteger(noteIndex)||noteIndex<0||noteIndex>=inputFiles.length||inputFiles[noteIndex].size>400016) return fail("Invalid note or text limit exceeded",413);
        if(!encrypted && (await inputFiles[noteIndex].text()).length>100000) return fail("Text limit: 100,000 characters",413);
      }
      const entries=transfer?await this.writeFiles(sealed?inputFiles.map(f=>new File([f],sealedKind==="file"?"private.bin":"secret.bin",{type:"application/octet-stream"})):inputFiles,form,encrypted):[];
      if(this.load()) return fail("Code collision, please retry",409);
      const blocked=await this.reserveStorage(entries);if(blocked)return blocked;if(this.load())return fail("Code collision, please retry",409);
      await this.ctx.storage.setAlarm(expiresAt);
      if(this.load()) return fail("Code collision, please retry",409);
      const adminToken=random(24);
      this.ctx.storage.transactionSync(()=>{
        this.save(transfer?{kind:"transfer",createdAt:Date.now(),expiresAt,p,encrypted,adminToken,noteIndex,maxDownloads,downloads:[],sealed,sealedKind:sealed?sealedKind:null,title,textContent:str(form,"textContent")==="true",files:this.storeFiles(entries)}:
          {kind:"room",roomMode,expiresAt,p,adminToken,users:[],messages:[],typingUsers:{},files:[],attachments:[],...(roomMode==="mesh"?{signals:[]}: {})});
      });
      return json({code,adminToken,expiresAt},201);
    }
    if(!s) return fail("Not found or expired",404);
    if(action==="transfer-info"&&method==="GET"){
      if(s.kind!=="transfer")return fail("Not found",404);
      if(!s.adminToken||token(req)!==s.adminToken)return fail("Sender authorization required",403);
      return json({expiresAt:s.expiresAt,createdAt:s.createdAt||null,storedPayloadBytes:Number(this.sql.exec("SELECT COALESCE(SUM(length(data)),0) AS bytes FROM chunks").toArray()[0].bytes),databaseSizeBytes:Number.isSafeInteger(this.sql.databaseSize)?this.sql.databaseSize:null,title:s.title||"",sealed:!!s.sealed,encrypted:!!s.encrypted,passwordProtected:!!s.p,canExtend:!!s.createdAt&&s.createdAt+86400000>s.expiresAt,maxDownloads:s.maxDownloads||0,files:s.files.map((f,i)=>({filename:f.filename,size:f.size,downloads:s.downloads?.[i]||0}))});
    }
    if(action==="update-transfer"&&method==="PATCH"){
      if(s.kind!=="transfer")return fail("Not found",404);
      if(!s.adminToken||token(req)!==s.adminToken)return fail("Sender authorization required",403);
      const form=await boundedForm(req),operation=str(form,"operation"),value=str(form,"value");
      if(operation==="password"){
        if(s.encrypted||s.sealed)return fail("Changing this password would invalidate encrypted content or its invitation",409);
        if(value.length>128||(value&&value.length<8))return fail("Use at least 8 and at most 128 characters");
        const next=await protection(value);s=this.load();
        if(!s||s.kind!=="transfer"||s.expiresAt<=Date.now()||token(req)!==s.adminToken)return fail("Not found or expired",404);
        if(s.encrypted||s.sealed)return fail("Encrypted transfers cannot change password",409);
        s.p=next;this.save(s);return json({ok:true,expiresAt:s.expiresAt,passwordProtected:!!s.p});
      }
      if(operation==="extend"){
        if(![300,600,1800,3600,43200,86400].includes(Number(value)))return fail("Invalid extension");
        s=this.load();if(!s||s.kind!=="transfer"||s.expiresAt<=Date.now()||token(req)!==s.adminToken)return fail("Not found or expired",404);
        if(!s.createdAt)return fail("Legacy transfer cannot be extended",409);
        const expiresAt=Math.min(Date.now()+Number(value)*1000,s.createdAt+86400000);
        if(expiresAt<=s.expiresAt)return fail("Choose a later expiration within 24 hours of creation",409);
        // Save the latest state before yielding to the storage alarm operation.
        s.expiresAt=expiresAt;this.save(s);await this.ctx.storage.setAlarm(expiresAt);
        return json({ok:true,expiresAt,passwordProtected:!!s.p});
      }
      return fail("Unknown transfer update");
    }
    if(action==="revoke-transfer" && method==="DELETE"){
      if(s.kind!=="transfer")return fail("Not found",404);
      if(!s.adminToken||token(req)!==s.adminToken)return fail("Sender authorization required",403);
      this.clear();await this.ctx.storage.deleteAlarm();return json({ok:true});
    }
    if(action==="metadata" || action==="download") {
      if(!["GET","POST"].includes(method)) return fail("Method not allowed",405);
      if(s.kind==="room") {
        if(action!=="download" || !parts[1]) return fail("Not found",404);
        if(!s.users.some(u=>u.token===token(req))) return fail("Room membership required",401);
        return this.download(s.attachments.find(f=>f.id===parts[1]),url.searchParams.get("inline")==="1");
      }
      if(s.kind!=="transfer")return fail("Not found",404);
      let password="";
      if(method==="POST") {
        if(Number(req.headers.get("content-length"))>1024) return fail("Invalid password");
        const reader=req.body?.getReader();let raw="";let length=0;const decoder=new TextDecoder();
        if(reader){try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>1024){await reader.cancel();return fail("Invalid password");}raw+=decoder.decode(value,{stream:true});}raw+=decoder.decode();}finally{reader.releaseLock();}}
        if(raw.length>1024) return fail("Invalid password");
        try{password=JSON.parse(raw).password;}catch{return fail("Invalid password");}
      }
      const checkedProtection=JSON.stringify(s.p??null);if(!await matches(password,s.p)) return fail("Password required or incorrect",401,{requiresPassword:true});
      const current=this.load();if(!current||current.kind!=="transfer"||current.expiresAt<=Date.now())return fail("Not found or expired",404);if(JSON.stringify(current.p??null)!==checkedProtection)return fail("Password changed; authenticate again",401,{requiresPassword:true});s=current;
      if(action==="metadata") return json({expiresAt:s.expiresAt,isEncrypted:s.encrypted,sealed:!!s.sealed,sealedKind:s.sealed?(s.sealedKind||"text"):null,title:s.title||"",maxDownloads:s.maxDownloads||0,textContent:s.textContent,noteIndex:s.noteIndex??(s.textContent?0:null),files:s.files.map(({id,...f},i)=>({...f,downloads:s.downloads?.[i]||0}))});
      const index=Number(url.searchParams.get("index")||0);
      if(!Number.isSafeInteger(index)||index<0) return fail("Invalid file index");
      if(!s.files[index])return fail("File not found",404);
      s.downloads??=[];const used=s.downloads[index]||0;if(s.maxDownloads&&used>=s.maxDownloads)return fail("Download limit reached",410);
      const response=this.download(s.files[index]);if(response.ok){s.downloads[index]=used+1;if(s.sealed&&s.maxDownloads===1){this.clear();}else this.save(s);}return response;
    }
    if(s.kind!=="room") return fail("Not found",404);
    const user=()=>s.users.find(u=>u.token===token(req));
    const roomMode=s.roomMode||"ordinary";
    this.pruneRoomMessages(s);
    if(action==="room"&&parts[1]==="live"&&parts.length===2&&method==="GET"){
      if(req.headers.get("Upgrade")?.toLowerCase()!=="websocket")return fail("WebSocket upgrade required",426);
      const protocols=(req.headers.get("Sec-WebSocket-Protocol")||"").split(",").map(x=>x.trim());const t=protocols.find(x=>/^[A-F0-9]{48}$/.test(x));
      if(!protocols.includes("tempdrop.v1")||!t||!s.users.some(u=>u.token===t))return fail("Room membership required",401);
      if(this.ctx.getWebSockets().length>=24||this.ctx.getWebSockets(t).length>=3)return fail("Connection limit reached",429);
      const pair=new WebSocketPair();const [client,server]=Object.values(pair);this.ctx.acceptWebSocket(server,[t]);server.serializeAttachment({token:t});this.notifyRoom();
      return new Response(null,{status:101,webSocket:client,headers:{"Sec-WebSocket-Protocol":"tempdrop.v1"}});
    }
    if(action==="room" && parts.length===1 && method==="GET") {
      const me=user();
      if(!me) return json({roomMode,password:!!s.p,expiresAt:s.expiresAt,authenticated:false});
      return json({roomMode,password:!!s.p,expiresAt:s.expiresAt,authenticated:true,username:me.username,
        ...(roomMode==="mesh"?{signals:(s.signals||[]).filter(x=>x.from===me.username||x.to===me.username)}:{}),
        locked:!!s.locked,pinned:s.pinned||null,users:s.users.map(({username,avatar,token})=>({username,avatar,online:this.ctx.getWebSockets(token).some(ws=>ws.readyState===1)})),messages:s.messages,files:s.files,usage:{attachments:s.attachments.length,bytes:s.attachments.reduce((n,f)=>n+f.size,0)},
        typingUsers:Object.fromEntries(Object.entries(s.typingUsers).filter(([,t])=>Date.now()-t<5000))});
    }
    if(action==="room" && parts[1]==="join" && method==="POST") {
      const form=await boundedForm(req);
      if(!await matches(str(form,"password"),s.p)) return fail("Incorrect room password",401);
      s=this.load();
      if(!s||s.kind!=="room"||s.expiresAt<=Date.now()) return fail("Room expired",404);
      if((s.roomMode||"ordinary")!=="ordinary"&&str(form,"roomMode")!==s.roomMode)return fail("Open the matching private room invitation",409);
      const username=str(form,"username").trim(), avatar=str(form,"avatar");
      if(!username||username.length>24||["__proto__","constructor","prototype"].includes(username.toLowerCase())||!["😎","🤖","👻","👽","🦊"].includes(avatar)) return fail("Invalid identity");
      if(s.locked)return fail("Room is locked",403);
      if((s.bannedNames||[]).includes(username.toLowerCase()))return fail("Name unavailable",403);
      if(s.users.length>=(roomMode==="mesh"?4:12)) return fail("Room is full",409);
      if(s.users.some(u=>u.username.toLowerCase()===username.toLowerCase()) || s.messages.some(m=>m.sender.toLowerCase()===username.toLowerCase()) || s.attachments.some(f=>f.owner.toLowerCase()===username.toLowerCase())) return fail("Username already taken",409);
      const t=random(24);s.users.push({username,avatar,token:t});this.save(s);return json({token:t,username},201);
    }
    if(action==="room" && parts.length===1 && method==="DELETE") {
      if(token(req)!==s.adminToken) return fail("Admin access required",403);
      this.clear(); await this.ctx.storage.deleteAlarm();return json({ok:true});
    }
    if(action==="room"&&parts[1]==="admin"&&parts.length===2&&method==="POST"){
      if(token(req)!==s.adminToken)return fail("Admin access required",403);
      const form=await boundedForm(req);s=this.load();if(!s||s.kind!=="room"||s.expiresAt<=Date.now()||token(req)!==s.adminToken)return fail("Room expired or unauthorized",401);
      const operation=str(form,"operation"),value=str(form,"value");
      if(operation==="lock"){s.locked=value==="true";}
      else if(operation==="pin"){if(value&&!s.messages.some(m=>m.id===value&&!m.deleted))return fail("Message not found",404);s.pinned=value||null;}
      else if(operation==="kick"){if(!s.users.some(u=>u.username===value))return fail("Member not found",404);s.users=s.users.filter(u=>u.username!==value);if(s.signals)s.signals=s.signals.filter(x=>x.from!==value&&x.to!==value);delete s.typingUsers[value];s.bannedNames??=[];if(s.bannedNames.length<100)s.bannedNames.push(value.toLowerCase());}
      else return fail("Unknown admin action");
      this.save(s);return json({ok:true});
    }
    if(!user()) return fail("Join the room first",401);
    if(action==="room" && parts[1]==="leave" && parts.length===2 && method==="POST"){
      const me=user();s.users=s.users.filter(u=>u.token!==me.token);if(s.signals)s.signals=s.signals.filter(x=>x.from!==me.username&&x.to!==me.username);delete s.typingUsers[me.username];this.save(s);return json({ok:true});
    }
    if(roomMode==="mesh"&&action==="room"&&parts[1]==="signal"&&parts.length===2&&method==="POST"){
      const form=await boundedForm(req);s=this.load();if(!s||s.kind!=="room"||s.roomMode!=="mesh"||s.expiresAt<=Date.now()||!user())return fail("Call expired or unauthorized",401);
      const from=user().username,to=str(form,"to"),kind=str(form,"kind"),sdp=str(form,"sdp");
      if(!s.users.some(u=>u.username===to)||from===to||!["offer","answer"].includes(kind)||!sdp.startsWith("v=0")||sdp.length>60000||((from<to)!==(kind==="offer")))return fail("Invalid pair signal");
      s.signals??=[];if(s.signals.some(x=>x.from===from&&x.to===to&&x.kind===kind))return fail("Signal already submitted",409);
      if(kind==="answer"&&!s.signals.some(x=>x.from===to&&x.to===from&&x.kind==="offer"))return fail("Offer required",409);
      if(s.signals.length>=12)return fail("Signal limit reached",409);s.signals.push({from,to,kind,sdp});this.save(s);return json({ok:true},201);
    }
    if(roomMode==="mesh")return fail("This room is for peer call signaling only",409);
    if(action==="attachment" && method==="POST") {
      if(roomMode==="encrypted")return fail("Encrypted text rooms do not accept attachments",409);
      const form=await boundedForm(req), entries=await this.writeFiles(asFiles(form),form,false);
      if(entries.length!==1) return fail("One attachment at a time");
      s=this.load();if(!s||s.expiresAt<=Date.now()) return fail("Room expired",404);
      if(!user()) return fail("Join the room first",401);
      if(s.attachments.length>=20||s.attachments.reduce((n,f)=>n+f.size,0)+entries[0].size>MAX_ROOM_BYTES) return fail("Room attachment quota reached",413);
      const blocked=await this.reserveStorage(entries);if(blocked)return blocked;s=this.load();if(!s||s.kind!=="room"||s.expiresAt<=Date.now())return fail("Room expired",404);if(!user())return fail("Join the room first",401);if(s.attachments.length>=20||s.attachments.reduce((n,f)=>n+f.size,0)+entries[0].size>MAX_ROOM_BYTES)return fail("Room attachment quota reached",413);
      let f;this.ctx.storage.transactionSync(()=>{[f]=this.storeFiles(entries);s.attachments.push({...f,owner:user().username});this.save(s);});
      return json({code:code+"."+f.id},201);
    }
    if(action!=="room") return fail("Not found",404);
    if(parts[1]==="message" && parts.length===2 && method==="POST") {
      const form=await boundedForm(req);
      s=this.load();if(!s||s.expiresAt<=Date.now())return fail("Room expired",404);
      const me=user();if(!me)return fail("Join the room first",401);
      const type=str(form,"type"), content=str(form,"content"), replyTo=str(form,"replyTo");
      if(!["text","voice","file"].includes(type)||!content.trim()||content.length>2000) return fail("Invalid message (maximum 2,000 characters)");
      if(roomMode==="encrypted"&&(type!=="text"||!/^zd1:[a-f0-9]{24}:[A-Za-z0-9_-]{22,1960}$/.test(content)))return fail("Encrypted envelope required",400);
      const ttl=Number(str(form,"ttl")||0);if(ttl!==0&&(![60,300,900].includes(ttl)||type!=="text"))return fail("Invalid message expiry");
      let finalContent=content;
      if(type!=="text"){
        let fileCode;try{fileCode=type==="voice"?content:JSON.parse(content).code;}catch{return fail("Invalid attachment");}
        const f=s.attachments.find(x=>code+"."+x.id===fileCode&&x.owner===me.username);
        if(!f)return fail("Unknown attachment");
        if(s.messages.some(m=>!m.deleted&&((m.type==="voice"&&m.content===fileCode)||(m.type==="file"&&JSON.parse(m.content).code===fileCode))))return fail("Attachment already shared",409);
        if(type==="voice"&&!/^audio\//.test(f.type))return fail("Invalid audio");
        if(type==="file"){finalContent=JSON.stringify({code:fileCode,name:f.filename,type:f.type});if(!s.files.some(x=>x.code===fileCode))s.files.push({code:fileCode,name:f.filename});}
      }
      s.messages.push({id:random(),createdAt:Date.now(),type,content:finalContent,sender:me.username,avatar:me.avatar,replyTo:s.messages.some(m=>m.id===replyTo)?replyTo:null,seenBy:[me.username],...(ttl?{expiresAt:Math.min(s.expiresAt,Date.now()+ttl*1000)}:{})});
      s.messages=s.messages.slice(-100);if(s.pinned&&!s.messages.some(m=>m.id===s.pinned))s.pinned=null;delete s.typingUsers[me.username];this.save(s);if(ttl)await this.ctx.storage.setAlarm(this.nextExpiry(s));return json({ok:true},201);
    }
    if(parts[1]==="reaction"&&parts.length===3&&method==="POST"){
      const form=await boundedForm(req);s=this.load();if(!s||s.expiresAt<=Date.now()||!user())return fail("Room expired or unauthorized",401);
      const m=s.messages.find(m=>m.id===parts[2]&&!m.deleted),emoji=str(form,"emoji"),name=user().username;
      if(!m||!["👍","❤️","😂","🎉","😮","✅"].includes(emoji))return fail("Invalid reaction");
      m.reactions??={};const names=m.reactions[emoji]||[];m.reactions[emoji]=names.includes(name)?names.filter(n=>n!==name):[...names,name].slice(0,12);
      this.save(s);return json({ok:true});
    }
    if(parts[1]==="message" && parts.length===3 && method==="PATCH"){
      const form=await boundedForm(req);s=this.load();if(!s||s.expiresAt<=Date.now()||!user())return fail("Room expired or unauthorized",401);
      const m=s.messages.find(m=>m.id===parts[2]);if(!m)return fail("Message not found",404);
      if(m.sender!==user().username)return fail("Forbidden",403);
      const content=str(form,"content");if(m.type!=="text"||m.deleted||!content.trim()||content.length>2000)return fail("Invalid text message");
      if(roomMode==="encrypted"&&!/^zd1:[a-f0-9]{24}:[A-Za-z0-9_-]{22,1960}$/.test(content))return fail("Encrypted envelope required");
      m.content=content;m.editedAt=Date.now();m.seenBy=[user().username];this.save(s);return json({ok:true});
    }
    if(parts[1]==="message" && parts.length===3 && method==="DELETE") {
      const m=s.messages.find(m=>m.id===parts[2]);if(!m)return fail("Message not found",404);
      if(m.sender!==user().username)return fail("Forbidden",403);
      if(s.pinned===m.id)s.pinned=null;
      if(m.type!=="text"&&!m.deleted){
        const id=(m.type==="voice"?m.content:JSON.parse(m.content).code).split(".")[1];
        this.ctx.storage.transactionSync(()=>{this.sql.exec("DELETE FROM chunks WHERE file=?",id);s.attachments=s.attachments.filter(f=>f.id!==id);s.files=s.files.filter(f=>f.code!==code+"."+id);m.deleted=true;m.content="Message deleted";this.save(s);});
      }else{m.deleted=true;m.content="Message deleted";this.save(s);}
      return json({ok:true});
    }
    if(parts[1]==="typing" && method==="POST"){
      const form=await boundedForm(req);
      s=this.load();if(!s||s.expiresAt<=Date.now()||!user())return fail("Room expired or unauthorized",401);
      if(str(form,"isTyping")==="true")s.typingUsers[user().username]=Date.now();else delete s.typingUsers[user().username];
      this.save(s);return json({ok:true});
    }
    if(parts[1]==="read" && method==="POST"){
      const name=user().username;let changed=false;
      for(const m of s.messages)if(!m.seenBy.includes(name)){m.seenBy.push(name);changed=true;}
      if(changed)this.save(s);return json({ok:true});
    }
    return fail("Not found",404);
  }
}
