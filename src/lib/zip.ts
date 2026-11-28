// ZIP32, stored entries (no compression). All work happens in the recipient browser.
const table=Uint32Array.from({length:256},(_,i)=>{let c=i;for(let j=0;j<8;j++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0;});
function crc32(bytes:Uint8Array){let c=0xffffffff;for(const b of bytes)c=table[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
export async function makeZip(files:{name:string;blob:Blob}[]):Promise<Blob>{
 const parts:BlobPart[]=[], central:BlobPart[]=[];const used=new Set<string>();let offset=0,centralSize=0;
 for(const file of files){let name=file.name.replace(/[\\/\x00-\x1f\x7f]/g,"_").replace(/^\.+/,"_").trim()||"file";const original=name;let n=2;while(used.has(name.toLowerCase()))name=n+++"-"+original;used.add(name.toLowerCase());
 const filename=new TextEncoder().encode(name);const data=await file.blob.arrayBuffer();const crc=crc32(new Uint8Array(data));const local=new ArrayBuffer(30),l=new DataView(local);
 l.setUint32(0,0x04034b50,true);l.setUint16(4,20,true);l.setUint16(6,0x0800,true);l.setUint16(12,33,true);l.setUint32(14,crc,true);l.setUint32(18,data.byteLength,true);l.setUint32(22,data.byteLength,true);l.setUint16(26,filename.length,true);
 const header=new ArrayBuffer(46),c=new DataView(header);c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(14,33,true);c.setUint32(16,crc,true);c.setUint32(20,data.byteLength,true);c.setUint32(24,data.byteLength,true);c.setUint16(28,filename.length,true);c.setUint32(42,offset,true);
 parts.push(local,filename,data);central.push(header,filename);offset+=30+filename.length+data.byteLength;centralSize+=46+filename.length;
 }const end=new ArrayBuffer(22),e=new DataView(end);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,centralSize,true);e.setUint32(16,offset,true);return new Blob([...parts,...central,end],{type:"application/zip"});
}
