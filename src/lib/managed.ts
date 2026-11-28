export type ManagedTransfer={code:string;adminToken:string;expiresAt:number;title:string};
const KEY="tempdrop-managed-v1";
export function readManaged():ManagedTransfer[]{try{const entries=JSON.parse(sessionStorage.getItem(KEY)||"[]");return Array.isArray(entries)?entries.filter(e=>e&&/^[A-F0-9]{16}$/.test(e.code)&&/^[A-F0-9]{48}$/.test(e.adminToken)&&Number.isFinite(e.expiresAt)).slice(0,30):[];}catch{return [];}}
export function rememberTransfer(value:ManagedTransfer){try{sessionStorage.setItem(KEY,JSON.stringify([value,...readManaged().filter(e=>e.code!==value.code)].slice(0,30)));}catch{}}
export function forgetTransfer(code:string){try{sessionStorage.setItem(KEY,JSON.stringify(readManaged().filter(e=>e.code!==code)));}catch{}}
