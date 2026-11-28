export const STREAM_MAX=2*1024*1024*1024;
export const STREAM_CHUNK=32768;
export const STREAM_WINDOW=16*STREAM_CHUNK;
export const STREAM_PROTOCOL="zd-stream-v2";
export const hex=(a:Uint8Array)=>Array.from(a,x=>x.toString(16).padStart(2,"0")).join("");
export const safeStreamName=(s:string)=>s.replace(/[\\/\x00-\x1f\x7f<>:"|?*]/g,"_").replace(/^\.+|[. ]+$/g,"_").slice(0,180)||"file";
export type StreamOffer={type:"offer";protocol:string;name:string;size:number;resumeId:string};
export function parseOffer(value:unknown):StreamOffer{if(!value||typeof value!=="object")throw Error("Invalid stream offer");const m=value as Record<string,unknown>;if(m.type!=="offer"||m.protocol!==STREAM_PROTOCOL||typeof m.name!=="string"||!m.name.length||m.name.length>180||typeof m.size!=="number"||!Number.isSafeInteger(m.size)||m.size<1||m.size>STREAM_MAX||typeof m.resumeId!=="string"||!/^[a-f0-9]{32}$/.test(m.resumeId))throw Error("Invalid stream offer");return {type:"offer",protocol:STREAM_PROTOCOL,name:safeStreamName(m.name),size:m.size,resumeId:m.resumeId};}
export async function chainDigest(previous:Uint8Array,chunk:ArrayBuffer){if(previous.length!==32||!chunk.byteLength||chunk.byteLength>STREAM_CHUNK)throw Error("Invalid stream block");const data=new Uint8Array(32+chunk.byteLength);data.set(previous);data.set(new Uint8Array(chunk),32);return new Uint8Array(await crypto.subtle.digest("SHA-256",data));}

export function validResumeOffset(offset:unknown,size:number):offset is number{return typeof offset==="number"&&Number.isSafeInteger(offset)&&offset>=0&&offset<=size&&(offset%STREAM_CHUNK===0||offset===size);}
export async function prefixDigest(file:Blob,offset:number,alive=()=>true){if(!validResumeOffset(offset,file.size))throw Error("Invalid resume offset");let digest=new Uint8Array(32);for(let at=0;at<offset;at+=STREAM_CHUNK){if(!alive())throw Error("Resume interrupted");digest=await chainDigest(digest,await file.slice(at,Math.min(at+STREAM_CHUNK,offset)).arrayBuffer());}return digest;}
