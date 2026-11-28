// Conservative rolling upload admission budget. It is NOT physical SQLite storage or provider billing.
export const MAX_RESERVED_BYTES=256*1048576, WINDOW_MS=48*3600000;
export function storageLimit(env){const n=Number(env.STORAGE_RESERVATION_BYTES);return Number.isSafeInteger(n)&&n>0?Math.min(n,MAX_RESERVED_BYTES):MAX_RESERVED_BYTES;}
export class StorageBudget{
 constructor(ctx,env){this.ctx=ctx;this.sql=ctx.storage.sql;this.limit=storageLimit(env);this.sql.exec("CREATE TABLE IF NOT EXISTS storage_reservations (id TEXT PRIMARY KEY, bytes INTEGER NOT NULL, until_ms INTEGER NOT NULL)");this.sql.exec("CREATE INDEX IF NOT EXISTS storage_reservations_expiry ON storage_reservations(until_ms)");}
 snapshot(now){const row=this.sql.exec("SELECT COALESCE(SUM(bytes),0) AS reserved,MIN(until_ms) AS nextExpiry FROM storage_reservations WHERE until_ms>?",now).toArray()[0];return {reservedBytes:row.reserved,limitBytes:this.limit,remainingBytes:Math.max(0,this.limit-row.reserved),nextExpiry:row.nextExpiry??null,windowHours:48};}
 async handle(req){const now=Date.now();if(req.method==="GET")return Response.json(this.snapshot(now));if(req.method!=="POST")return new Response(null,{status:405});const {id,bytes}=await req.json();if(!/^[A-F0-9]{16}$/.test(id)||!Number.isSafeInteger(bytes)||bytes<1||bytes>8388608)return new Response(null,{status:400});
 const result=this.ctx.storage.transactionSync(()=>{this.sql.exec("DELETE FROM storage_reservations WHERE until_ms<=?",now);const old=this.sql.exec("SELECT bytes FROM storage_reservations WHERE id=?",id).toArray()[0];if(old)return {allowed:old.bytes===bytes,...this.snapshot(now)};const view=this.snapshot(now);if(bytes>view.remainingBytes)return {allowed:false,...view};this.sql.exec("INSERT INTO storage_reservations VALUES(?,?,?)",id,bytes,now+WINDOW_MS);return {allowed:true,...this.snapshot(now)};});return Response.json(result,{status:result.allowed?200:429});}
}
export const SAMPLE_MS=900000, HISTORY_MS=7*86400000;
export class ProbeHistory{
 constructor(sql){this.sql=sql;this.sql.exec("CREATE TABLE IF NOT EXISTS probe_history (bucket INTEGER PRIMARY KEY, checked_at INTEGER NOT NULL, ok INTEGER NOT NULL)");}
 record(probe){const at=probe.checkedAt,bucket=Math.floor(at/SAMPLE_MS)*SAMPLE_MS;this.sql.exec("INSERT OR IGNORE INTO probe_history VALUES(?,?,?)",bucket,at,probe.ok?1:0);this.sql.exec("DELETE FROM probe_history WHERE bucket<?",bucket-HISTORY_MS+SAMPLE_MS);}
 view(now=Date.now()){const first=Math.floor((now-HISTORY_MS)/SAMPLE_MS)*SAMPLE_MS+SAMPLE_MS;const samples=this.sql.exec("SELECT bucket,checked_at,ok FROM probe_history WHERE bucket>=? ORDER BY bucket",first).toArray().map(r=>({bucket:r.bucket,checkedAt:r.checked_at,ok:r.ok===1}));return {samples,intervalMinutes:15,days:7,passed:samples.filter(s=>s.ok).length,observed:samples.length};}
}
