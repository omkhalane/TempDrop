import {test} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
test("read-only MCP advertises four bounded tools",()=>{const input=[{jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-03-26"}},{jsonrpc:"2.0",id:2,method:"tools/list"}].map(x=>JSON.stringify(x)).join("\n")+"\n";const p=spawnSync(process.execPath,["mcp/server.mjs"],{input,encoding:"utf8",timeout:5000});assert.equal(p.status,0,p.stderr);const rows=p.stdout.trim().split("\n").map(JSON.parse);assert.equal(rows[1].result.tools.length,4);assert.ok(rows[1].result.tools.every(t=>t.annotations.readOnlyHint));});

import {ZeroDrop} from "../sdk/zerodrop.mjs";
test("SDK rejects unsafe origins and paths before sending credentials",async()=>{
 const seen=[];const z=new ZeroDrop("https://example.com",async (url,opts)=>{seen.push([String(url),opts]);return new Response("{}");});
 for(const base of ["https://user:pass@example.com","https://example.com/path","https://example.com/?x=1","https://example.com/#key"])assert.throws(()=>new ZeroDrop(base));
 for(const path of ["https://evil.example/api/x","//evil.example/api/x","/api/../private","/api/x#secret","/api/%2e%2e/private"])await assert.rejects(z.call(path,{headers:{Authorization:"Bearer secret"}}));
 assert.equal(seen.length,0);await z.status();assert.equal(seen[0][0],"https://example.com/api/status");assert.equal(seen[0][1].redirect,"error");
});
