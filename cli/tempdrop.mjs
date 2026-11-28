#!/usr/bin/env node
// Node 22+. Tokens go in the environment, never command-line URLs.
import {readFile,writeFile} from "node:fs/promises";import {basename} from "node:path";
const base=new URL(process.env.TEMPDROP_URL||"https://tempdrop.om-khalane-dev.workers.dev");
if(base.protocol!=="https:"&&!(base.protocol==="http:"&&["localhost","127.0.0.1"].includes(base.hostname)))throw Error("Use HTTPS or local development");
const [cmd,arg,destination]=process.argv.slice(2),password=process.env.TEMPDROP_PASSWORD||"",token=process.env.TEMPDROP_ADMIN_TOKEN||"";
const code=/^[A-F0-9]{16}$/;
async function request(path,opts={}){const r=await fetch(new URL(path,base),{...opts,redirect:"error",signal:AbortSignal.timeout(60000)});if(!r.ok)throw Error("HTTP "+r.status+" "+(await r.text()).slice(0,300));return r;}
try{
 if(cmd==="send"&&arg){const data=await readFile(arg);if(!data.length||data.length>8388608)throw Error("Choose a file within 8 MiB");const f=new FormData();f.append("file",new Blob([data]),basename(arg));f.append("expiration","3600");if(password)f.append("password",password);const r=await request("/api/upload",{method:"POST",body:f});console.log(JSON.stringify(await r.json(),null,2));}
 else if(cmd==="receive"&&code.test(arg||"")&&destination){const opts=password?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})}:{};const meta=await (await request("/api/metadata/"+arg,opts)).json();if(meta.sealed||meta.isEncrypted)throw Error("Use the web client for encrypted content");if(meta.files.length!==1)throw Error("CLI receive supports a single file");const r=await request("/api/download/"+arg,opts);await writeFile(destination,Buffer.from(await r.arrayBuffer()),{flag:"wx"});console.log("Saved "+destination);}
 else if(cmd==="revoke"&&code.test(arg||"")&&token){await request("/api/transfer/"+arg,{method:"DELETE",headers:{Authorization:"Bearer "+token}});console.log("Revoked");}
 else if(cmd==="status")console.log(JSON.stringify(await (await request("/api/status")).json(),null,2));
 else throw Error("Usage: node cli/tempdrop.mjs send FILE | receive CODE OUTPUT | revoke CODE | status");
}catch(e){console.error(e.message);process.exitCode=1;}
