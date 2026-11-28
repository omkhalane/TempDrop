import readline from "node:readline";
import {ZeroDrop} from "../sdk/zerodrop.mjs";
const client=new ZeroDrop();
const names=["status","quota","operations","provider"];
const list=names.map(n=>({name:"zerodrop_"+n,description:"Read ZeroDrop "+n,inputSchema:{type:"object",properties:{},additionalProperties:false},annotations:{readOnlyHint:true}}));
const out=x=>process.stdout.write(JSON.stringify(x)+"\n");
for await(const line of readline.createInterface({input:process.stdin,crlfDelay:Infinity})){let q;try{q=JSON.parse(line);}catch{continue;}if(q.id===undefined)continue;const reply=result=>out({jsonrpc:"2.0",id:q.id,result});const error=(code,message)=>out({jsonrpc:"2.0",id:q.id,error:{code,message}});try{if(q.method==="initialize"){reply({protocolVersion:"2025-03-26",capabilities:{tools:{}},serverInfo:{name:"zerodrop-readonly",version:"1.0.0"}});}else if(q.method==="ping"){reply({});}else if(q.method==="tools/list"){reply({tools:list});}else if(q.method==="tools/call"){const name=String(q.params?.name||"");const n=names.find(x=>"zerodrop_"+x===name);if(!n||Object.keys(q.params?.arguments||{}).length)throw Error("Unknown tool or arguments");reply({content:[{type:"text",text:JSON.stringify(await client[n]())}]});}else error(-32601,"Method not found");}catch{error(-32603,"Request unavailable");}}
