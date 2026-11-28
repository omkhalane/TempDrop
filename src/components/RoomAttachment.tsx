"use client";
import {useEffect,useRef,useState} from "react";
export function RoomAttachment({code,token,name,voice=false}:{code:string;token:string;name:string;voice?:boolean}){
  const [url,setUrl]=useState("");const [error,setError]=useState("");const [busy,setBusy]=useState(false);
  const objectUrl=useRef("");
  useEffect(()=>()=>{if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);},[]);
  async function load(){
    if(busy)return;setBusy(true);setError("");
    try{
      const response=await fetch("/api/download/"+encodeURIComponent(code)+(voice?"?inline=1":""),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
      if(!response.ok)throw new Error("Attachment unavailable ("+response.status+")");
      const blob=await response.blob();const href=URL.createObjectURL(blob);
      if(voice){if(objectUrl.current)URL.revokeObjectURL(objectUrl.current);objectUrl.current=href;setUrl(href);}
      else{const a=document.createElement("a");a.href=href;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);}
    }catch(e){setError(e instanceof Error?e.message:"Download failed");}finally{setBusy(false);}
  }
  return <div className="min-w-0">{voice&&url?<audio controls src={url} className="h-9 max-w-[180px]"/>:<button type="button" disabled={busy} onClick={load} className="max-w-full break-all text-brand underline underline-offset-4 text-left text-xs">{busy?"Loading…":voice?"Load voice message":"Download "+name}</button>}{error&&<p role="alert" className="text-red-400 text-xs">{error}</p>}</div>;
}
