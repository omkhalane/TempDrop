// Optional verification. Master keys never enter a response or a browser bundle.
const encoder=new TextEncoder();
const hex=a=>Array.from(new Uint8Array(a),x=>x.toString(16).padStart(2,"0")).join("");
const constant=(a,b)=>{if(a.length!==b.length)return false;let x=0;for(let i=0;i<a.length;i++)x|=a.charCodeAt(i)^b.charCodeAt(i);return x===0;};
const COOKIE="zd_verified",TTL=600000;
export function verificationState(env){const site=typeof env.TURNSTILE_SITE_KEY==="string"&&env.TURNSTILE_SITE_KEY.length>0;const secret=typeof env.TURNSTILE_SECRET_KEY==="string"&&env.TURNSTILE_SECRET_KEY.length>0;return site&&secret?"enabled":site||secret?"incomplete":"disabled";}
async function mac(secret,message){const k=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return hex(await crypto.subtle.sign("HMAC",k,encoder.encode("zerodrop-verification-v1:"+message)));}
export async function issueGrant(secret,ip,now=Date.now()){const id=hex(crypto.getRandomValues(new Uint8Array(16))),expires=now+TTL,body=id+"."+expires;return body+"."+await mac(secret,body+":"+ip);}
export async function validGrant(value,secret,ip,now=Date.now()){const m=typeof value==="string"?value.match(/^([a-f0-9]{32})\.(\d{13})\.([a-f0-9]{64})$/):null;if(!m||Number(m[2])<=now||Number(m[2])>now+TTL)return false;return constant(m[3],await mac(secret,m[1]+"."+m[2]+":"+ip));}
export function grantCookie(req){return (req.headers.get("Cookie")||"").match(/(?:^|;\s*)zd_verified=([^;]+)/)?.[1]||"";}
export function grantHeader(value,secure){return COOKIE+"="+value+"; Path=/; Max-Age=600; HttpOnly; SameSite=Strict"+(secure?"; Secure":"");}
export async function verifyChallenge(token,secret,ip,hostname,fetcher=fetch){
 if(typeof token!=="string"||!token.length||token.length>2048)return {ok:false,status:400};
 try{const res=await fetcher("https://challenges.cloudflare.com/turnstile/v0/siteverify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({secret,response:token,remoteip:ip==="local"?undefined:ip}),signal:AbortSignal.timeout(5000),redirect:"manual"});if(!res.ok)return {ok:false,status:503};const data=await res.json();return data.success===true&&data.hostname===hostname&&data.action==="zerodrop_create"?{ok:true,status:200}:{ok:false,status:403};}catch{return {ok:false,status:503};}
}
export async function readChallenge(req){if(!req.headers.get("content-type")?.toLowerCase().startsWith("application/json")||Number(req.headers.get("content-length"))>4096)return null;const reader=req.body?.getReader();if(!reader)return null;let size=0;const chunks=[];try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>4096){await reader.cancel();return null;}chunks.push(value);}const data=JSON.parse(await new Blob(chunks).text());return typeof data.token==="string"?data.token:null;}catch{return null;}finally{reader.releaseLock();}}
