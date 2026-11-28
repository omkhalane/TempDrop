// ZIP32 stored entries. CRC is computed in bounded chunks; file bytes remain in Blob parts.
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
const segment=(s:string)=>s.replace(/[\\/\x00-\x1f\x7f<>:"|?*]/g,"_").replace(/^\.+|[. ]+$/g,"_").trim()||"file";
export function zipPath(name:string,relativePath?:string){if(!relativePath)return segment(name);const parts=relativePath.split("/");if(parts.length>32||parts.some(p=>!p||p==="."||p===".."||p.includes("\\")))throw Error("Unsafe folder path");return parts.map(segment).join("/");}
async function crc32(blob:Blob){let c=0xffffffff;for(let offset=0;offset<blob.size;offset+=1048576){const bytes=new Uint8Array(await blob.slice(offset,offset+1048576).arrayBuffer());for(const b of bytes)c=table[(c^b)&255]^(c>>>8);}return (c^0xffffffff)>>>0;}
export async function makeZip(files:{name:string;blob:Blob;relativePath?:string}[]):Promise<Blob>{
 if(!files.length||files.length>65535)throw Error("Invalid ZIP entry count");
 const parts:BlobPart[]=[],central:BlobPart[]=[];const used=new Set<string>(),directories=new Set<string>();let offset=0,centralSize=0;
 for(const file of files){let name=zipPath(file.name,file.relativePath);const original=name;let n=2;
 if(file.relativePath){if(used.has(name.toLowerCase())||directories.has(name.toLowerCase()))throw Error("Conflicting folder paths");}
 else while(used.has(name.toLowerCase())||directories.has(name.toLowerCase()))name=n+++ "-" + original;
 const lower=name.toLowerCase(),components=lower.split("/");for(let i=1;i<components.length;i++){const parent=components.slice(0,i).join("/");if(used.has(parent))throw Error("Conflicting folder paths");directories.add(parent);}used.add(lower);
 const filename=new TextEncoder().encode(name);if(filename.length>65535||file.blob.size>0xffffffff||offset+30+filename.length+file.blob.size>0xffffffff)throw Error("ZIP32 size limit reached");
 const crc=await crc32(file.blob),local=new ArrayBuffer(30),l=new DataView(local),length=file.blob.size;
 l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x0800,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,length,true);l.setUint32(22,length,true);l.setUint16(26,filename.length,true);
 const header=new ArrayBuffer(46),c=new DataView(header);c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(14,33,true);c.setUint32(16,crc,true);c.setUint32(20,length,true);c.setUint32(24,length,true);c.setUint16(28,filename.length,true);c.setUint32(42,offset,true);
 parts.push(local,filename,file.blob);central.push(header,filename);offset+=30+filename.length+length;centralSize+=46+filename.length;
 }if(offset+centralSize+22>0xffffffff)throw Error("ZIP32 size limit reached");const end=new ArrayBuffer(22),e=new DataView(end);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);return new Blob([...parts,...central,end],{type:"application/zip"});
}
