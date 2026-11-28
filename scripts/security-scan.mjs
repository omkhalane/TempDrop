// Narrow, high-confidence tracked-file scan. Never prints detected secret values.
import {execFileSync} from "node:child_process";
import {readFileSync,lstatSync} from "node:fs";
const patterns=[["private key",/-----BEGIN (?:RSA |EC |OPENSSH |DSA |ENCRYPTED )?PRIVATE KEY-----/g],["GitHub token",/\b(?:gh[pousr]_[A-Za-z0-9]{36,255}|github_pat_[A-Za-z0-9_]{40,255})\b/g],["AWS access key",/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g],["live Stripe secret",/\bsk_live_[A-Za-z0-9]{20,}\b/g],["OpenAI secret",/\bsk-(?:proj-|svcacct-)[A-Za-z0-9_-]{40,}\b/g]];
const names=execFileSync("git",["ls-files","-z"],{encoding:"utf8",maxBuffer:8*1048576}).split("\0").filter(Boolean);
let findings=0,scanned=0;
for(const name of names){if(name==="scripts/security-scan.mjs"||name.endsWith(".lock")||name==="package-lock.json"||/\.(png|jpg|jpeg|webp|gif|ico|woff2?|ttf|pdf|zip|mp4|webm)$/i.test(name))continue;
 if(/(^|\/)(\.env(?:\.[^/]+)?|\.dev\.vars)(?:$)/.test(name)&&!/(?:example|sample|template)$/.test(name)){console.error("Unexpected tracked environment file:",JSON.stringify(name));findings++;continue;}
 let stat;try{stat=lstatSync(name);}catch{continue;}if(!stat.isFile()||stat.size>2*1048576)continue;const data=readFileSync(name);if(data.includes(0))continue;const text=data.toString("utf8");scanned++;
 for(const [label,re] of patterns){re.lastIndex=0;for(const match of text.matchAll(re)){const line=text.slice(0,match.index).split("\n").length;console.error("Potential "+label+" in "+JSON.stringify(name)+":"+line+" (value redacted)");findings++;}}
}
console.log("Scanned "+scanned+" tracked text files; "+findings+" potential secret findings.");if(findings)process.exitCode=1;
