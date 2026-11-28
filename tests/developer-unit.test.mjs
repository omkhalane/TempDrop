import {test} from "node:test";
import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
test("read-only MCP advertises four bounded tools",()=>{const input=[{jsonrpc:"2.0",id:1,method:"initialize",params:{protocolVersion:"2025-03-26"}},{jsonrpc:"2.0",id:2,method:"tools/list"}].map(x=>JSON.stringify(x)).join("\n")+"\n";const p=spawnSync(process.execPath,["mcp/server.mjs"],{input,encoding:"utf8",timeout:5000});assert.equal(p.status,0,p.stderr);const rows=p.stdout.trim().split("\n").map(JSON.parse);assert.equal(rows[1].result.tools.length,4);assert.ok(rows[1].result.tools.every(t=>t.annotations.readOnlyHint));});
