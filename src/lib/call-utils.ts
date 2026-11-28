export type Invitation={code:string;token:string};
export function parseInvitation(value:string):Invitation{
 let fragment=value.trim();try{const url=new URL(fragment);fragment=url.hash.slice(1);}catch{fragment=fragment.replace(/^#/,"");}
 const [code,token,...rest]=fragment.split(".");if(rest.length||!/^[A-F0-9]{16}$/.test(code||"")||!/^[A-F0-9]{48}$/.test(token||""))throw Error("Paste the complete call invitation.");return {code,token};
}
export async function callSafetyCode(local:string,remote:string){
 function fingerprint(sdp:string){const values=Array.from(new Set(sdp.split(/\r?\n/).map(l=>l.match(/^a=fingerprint:sha-256 ([0-9a-f:]+)$/i)?.[1].replaceAll(":","").toLowerCase()).filter((v):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v)))).sort();if(!values.length)throw Error("Peer fingerprint unavailable.");return values.join(",");}
 const material=[fingerprint(local),fingerprint(remote)].sort().join("|");const bytes=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode("ZeroDrop call safety v1:"+material)));return Array.from(bytes.slice(0,8),x=>x.toString(16).padStart(2,"0")).join("").match(/.{4}/g)!.join(" ").toUpperCase();
}
export function recordingExtension(mime:string){return mime.includes("mp4")?"mp4":mime.includes("ogg")?"ogg":"webm";}
