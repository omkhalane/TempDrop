import {test} from "node:test";
import assert from "node:assert/strict";
const base=process.env.TEST_URL || "http://127.0.0.1:8787";
const request=(path,options={})=>fetch(base+path,options);
const form=(values)=>{const f=new FormData();for(const [k,v] of Object.entries(values))f.append(k,v);return f;};
const auth=(token)=>({Authorization:"Bearer "+token});
const body=async(res,status)=>{assert.equal(res.status,status,await res.clone().text());return res.json();};
test("health, password protected multi-file transfer, download and invalid code",async()=>{
  await body(await request("/api/health"),200);
  const status=await body(await request("/api/status"),200);assert.equal(status.ok,true);assert.equal(status.checks.storageWrite,true);for(const key of ["upload","download","expiry","room","chat","attachment","alarm"])assert.equal(status.checks[key],true,key);assert.equal(status.limits.transferBytes,8388608);
  const upload=form({password:"example secret",expiration:"300",maxDownloads:"1",title:"Project test"});
  upload.append("file",new Blob(["hello"]), "a.txt");upload.append("file",new Blob(["world"]), "b.txt");
  const {code,adminToken}=await body(await request("/api/upload",{method:"POST",body:upload}),201);
  assert.match(code,/^[A-F0-9]{16}$/);
  await body(await request("/api/metadata/"+code),401);
  const unlock=(password)=>({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})});
  await body(await request("/api/metadata/"+code,unlock("wrong")),401);
  const meta=await body(await request("/api/metadata/"+code,unlock("example secret")),200);
  assert.deepEqual(meta.files.map(f=>f.filename),["a.txt","b.txt"]);
  const download=await request("/api/download/"+code+"?index=1",unlock("example secret"));
  assert.equal(download.status,200);assert.equal(await download.text(),"world");await body(await request("/api/download/"+code+"?index=1",unlock("example secret")),410);await body(await request("/api/transfer/"+code),403);const usage=await body(await request("/api/transfer/"+code,{headers:auth(adminToken)}),200);assert.equal(usage.files[1].downloads,1);assert.equal(usage.title,"Project test");
  await body(await request("/api/download/"+code+"?index=2",unlock("example secret")),404);
  await body(await request("/api/metadata/invalid"),400);
});
test("room access, two users, replies, read receipts, files and destruction",async()=>{
  const {code,adminToken}=await body(await request("/api/room",{method:"POST",body:form({duration:"60",password:"room-pass"})}),201);
  const path="/api/room/"+code;
  const guest=await body(await request(path),200);assert.equal(guest.authenticated,false);assert.equal(guest.messages,undefined);
  await body(await request(path+"/join",{method:"POST",body:form({username:"Alice",avatar:"😎",password:"wrong"})}),401);
  const join=async username=>(await body(await request(path+"/join",{method:"POST",body:form({username,avatar:"😎",password:"room-pass"})}),201)).token;
  const a=await join("Alice"),b=await join("Bob");
  const post=(suffix,token,values)=>request(path+suffix,{method:"POST",headers:auth(token),body:form(values)});
  await body(await post("/message",a,{type:"text",content:"Hello Bob"}),201);
  const snap=await body(await request(path,{headers:auth(b)}),200);assert.equal(snap.messages[0].content,"Hello Bob");
  await body(await post("/message",b,{type:"text",content:"Hi",replyTo:snap.messages[0].id}),201);
  await body(await post("/read",b,{}),200);
  await body(await post("/typing",b,{isTyping:"true"}),200);
  const after=await body(await request(path,{headers:auth(a)}),200);assert.equal(after.messages[1].replyTo,snap.messages[0].id);assert.ok(after.messages[0].seenBy.includes("Bob"));assert.ok(after.typingUsers.Bob);
  await body(await request(path+"/message/"+snap.messages[0].id,{method:"DELETE",headers:auth(b)}),403);
  await body(await request(path+"/message/"+snap.messages[0].id,{method:"PATCH",headers:auth(b),body:form({content:"forbidden"})}),403);
  await body(await request(path+"/message/"+snap.messages[0].id,{method:"PATCH",headers:auth(a),body:form({content:"Edited hello"})}),200);
  const edited=await body(await request(path,{headers:auth(b)}),200);assert.equal(edited.messages[0].content,"Edited hello");assert.ok(edited.messages[0].editedAt);
  const attachment=form({});attachment.append("file",new Blob(["attachment"]),"note.txt");
  const file=await body(await request("/api/upload",{method:"POST",headers:{...auth(a),"X-Room-Code":code},body:attachment}),201);
  await body(await post("/message",a,{type:"file",content:JSON.stringify({code:file.code})}),201);
  await body(await request("/api/download/"+file.code),401);
  const download=await request("/api/download/"+file.code,{headers:auth(b)});assert.equal(await download.text(),"attachment");
  const voice=form({});voice.append("file",new Blob(["voice"],{type:"audio/webm"}),"voice.webm");
  const audio=await body(await request("/api/upload",{method:"POST",headers:{...auth(a),"X-Room-Code":code},body:voice}),201);
  await body(await post("/message",a,{type:"voice",content:audio.code}),201);
  const audioResponse=await request("/api/download/"+audio.code+"?inline=1",{headers:auth(b)});assert.equal(audioResponse.headers.get("content-type"),"audio/webm");
  await body(await post("/reaction/"+snap.messages[0].id,b,{emoji:"👍"}),200);await body(await post("/admin",b,{operation:"lock",value:"true"}),403);await body(await post("/admin",adminToken,{operation:"pin",value:snap.messages[0].id}),200);await body(await post("/admin",adminToken,{operation:"lock",value:"true"}),200);const modified=await body(await request(path,{headers:auth(b)}),200);assert.equal(modified.locked,true);assert.equal(modified.pinned,snap.messages[0].id);assert.deepEqual(modified.messages[0].reactions["👍"],["Bob"]);
  await body(await request(path+"/leave",{method:"POST",headers:auth(b)}),200);await body(await request("/api/download/"+file.code,{headers:auth(b)}),401);
  await body(await request(path,{method:"DELETE",headers:auth(a)}),403);
  await body(await request(path,{method:"DELETE",headers:auth(adminToken)}),200);
  await body(await request(path),404);await body(await request("/api/download/"+file.code),404);
});

test("empty uploads are rejected",async()=>{const missing=form({expiration:"300"});await body(await request("/api/upload",{method:"POST",body:missing}),413);});

test("sender can revoke a transfer and guests cannot",async()=>{const f=form({expiration:"300",noteIndex:"1"});f.append("file",new Blob(["revoke me"]),"revoke.txt");f.append("file",new Blob(["note"],{type:"text/plain"}),"message.txt");const {code,adminToken}=await body(await request("/api/upload",{method:"POST",body:f}),201);const meta=await body(await request("/api/metadata/"+code),200);assert.equal(meta.noteIndex,1);assert.equal(meta.files.length,2);await body(await request("/api/transfer/"+code,{method:"DELETE"}),403);await body(await request("/api/transfer/"+code,{method:"DELETE",headers:auth(adminToken)}),200);await body(await request("/api/metadata/"+code),404);});

// Small deterministic malformed-input corpus against the isolated local Worker.
test("malformed transfer identifiers fail closed",async()=>{
 for(const code of ["0","invalid","A".repeat(15),"A".repeat(17),"G".repeat(16),"a".repeat(16),"%00","%E2%98%83"]){const r=await request("/api/metadata/"+code);assert.ok(r.status>=400&&r.status<500,"unexpected status "+r.status+" for "+code);assert.equal((await r.text()).includes("adminToken"),false);}
});
