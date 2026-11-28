/** ZeroDrop minimal same-origin Node 22+/browser SDK. Never logs access credentials. */
export class ZeroDropError extends Error{constructor(message,status,retryAfter){super(message);this.name="ZeroDropError";this.status=status;this.retryAfter=retryAfter;}}
export class ZeroDrop{
 constructor(base="https://tempdrop.om-khalane-dev.workers.dev",fetcher=fetch){this.base=new URL(base);if(this.base.protocol!=="https:"&&!(this.base.protocol==="http:"&&["localhost","127.0.0.1"].includes(this.base.hostname)))throw Error("HTTPS required");if(this.base.username||this.base.password||this.base.search||this.base.hash||this.base.pathname!=="/")throw Error("An origin without credentials or path is required");this.fetcher=fetcher;}
 async call(path,opts={}){if(typeof path!=="string"||!path.startsWith("/api/"))throw Error("API path required");const url=new URL(path,this.base);if(url.origin!==this.base.origin||!url.pathname.startsWith("/api/")||url.username||url.password||url.hash)throw Error("Same-origin API path required");const r=await this.fetcher(url,{...opts,redirect:"error",cache:"no-store",signal:opts.signal||AbortSignal.timeout(30000)});if(!r.ok){let data;try{data=await r.json();}catch{}throw new ZeroDropError(data?.error||"HTTP "+r.status,r.status,r.headers.get("Retry-After"));}return r;}
 code(code){if(!/^[A-F0-9]{16}$/.test(code))throw Error("Invalid transfer code");return code;}
 auth(token){if(!/^[A-F0-9]{48}$/.test(token))throw Error("Invalid management token");return {Authorization:"Bearer "+token};}
 async upload(files,{password="",expiration=3600,maxDownloads=0,title=""}={}){if(!Array.isArray(files)||!files.length||files.length>10||files.some(f=>!(f instanceof File)||!f.size)||files.reduce((n,f)=>n+f.size,0)>8388608)throw Error("Choose 1–10 nonempty files within 8 MiB");const f=new FormData();for(const file of files)f.append("file",file,file.name);f.append("expiration",String(expiration));f.append("maxDownloads",String(maxDownloads));if(password)f.append("password",password);if(title)f.append("title",title);return (await this.call("/api/upload",{method:"POST",body:f})).json();}
 unlock(password){return password?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password})}:{};}
 async metadata(code,password=""){return (await this.call("/api/metadata/"+this.code(code),this.unlock(password))).json();}
 async download(code,index=0,password=""){if(!Number.isSafeInteger(index)||index<0)throw Error("Invalid index");return (await this.call("/api/download/"+this.code(code)+"?index="+index,this.unlock(password))).blob();}
 async manage(code,token){return (await this.call("/api/transfer/"+this.code(code),{headers:this.auth(token)})).json();}
 async update(code,token,operation,value){const form=new FormData();form.append("operation",operation);form.append("value",String(value));return (await this.call("/api/transfer/"+this.code(code),{method:"PATCH",headers:this.auth(token),body:form})).json();}
 async revoke(code,token){return (await this.call("/api/transfer/"+this.code(code),{method:"DELETE",headers:this.auth(token)})).json();}
 async quota(){return (await this.call("/api/quota")).json();}
 async status(){return (await this.call("/api/status")).json();}
 async operations(){return (await this.call("/api/operations")).json();}
 async provider(){return (await this.call("/api/provider")).json();}
 async security(){return (await this.call("/api/security")).json();}
}
