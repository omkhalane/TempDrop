"use client";

import { useEffect, useState, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useStore } from "@/store/useStore";
import { RoomAttachment } from "@/components/RoomAttachment";
import {SafeRichText} from "@/components/SafeRichText";
import {QRCodeSVG} from "qrcode.react";
import { 
  Send, Upload, X, Clock, Users, Mic, Square, Trash2, 
  ImageIcon, FileText, Download, Check, CheckCheck, CornerDownRight, Reply
} from "lucide-react";

export default function RoomWorkspace() {
  const router = useRouter();
  const [code, setCode] = useState("");
  useEffect(() => { setCode((new URLSearchParams(window.location.search).get("code") || "INVALID").toUpperCase()); }, []);
  const { apiUrl, roomTokens, adminTokens, addRoomToken, removeRoomToken } = useStore();

  const [room, setRoom] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [info,setInfo]=useState("");
  const [isLoading, setIsLoading] = useState(true);

  // Join State
  const [needsJoin, setNeedsJoin] = useState(true);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [avatar, setAvatar] = useState("😎");

  // Chat State
  const [chatMessage, setChatMessage] = useState("");
  const [messageTtl,setMessageTtl]=useState("0"),[showEmoji,setShowEmoji]=useState(false),[fileQuery,setFileQuery]=useState(""),[roomSound,setRoomSound]=useState(false);const soundContext=useRef<AudioContext|null>(null),seenMessages=useRef<Set<string>|null>(null);
  const [editing,setEditing]=useState<string|null>(null);
  const [mobileFiles,setMobileFiles]=useState(false);
  const [showMembers,setShowMembers]=useState(false),[search,setSearch]=useState(""),[showInvite,setShowInvite]=useState(false);
  const [uploading,setUploading]=useState(false);
  const sendingRef=useRef(false);
  const [replyTo, setReplyTo] = useState<any | null>(null);
  const [isTyping, setIsTyping] = useState(false);
  
  // Voice Recording State
  const [isRecording, setIsRecording] = useState(false);
  const recordingLimit = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const markReadTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  const isAdmin = !!adminTokens[code];
  const userToken = roomTokens[code];
  const [live,setLive]=useState(false);const liveRef=useRef(false);

  // Fetch Room Data (Polling)
  const fetchRoom = useCallback(async (silent = false) => {
    try {
      if (!silent) { setIsLoading(true); setError(null); }
      const res = await fetch(`${apiUrl}/api/room/${code}`, { headers: userToken ? { Authorization: `Bearer ${userToken}` } : {}, cache: "no-store",signal:AbortSignal.timeout(15000) });
      if (!res.ok) {
        if (res.status === 404 || res.status === 400) {
          setRoom(null); setError("Room has been destroyed or expired");
          return false;
        }
        if(res.status===429||res.status===503){const d=await res.json().catch(()=>({}));setError(d.error||"Service unavailable or quota exhausted.");return false;}
        throw new Error("Failed to fetch room");
      }
      const data = await res.json();
      if(data.roomMode&&data.roomMode!=="ordinary"){setRoom(null);setError("This room requires its complete encrypted-room or group-call invitation. Open the original link.");return false;}
      if (silent) setError(previous => previous?.startsWith("Connection unavailable") ? null : previous);
      setRoom(data); setNeedsJoin(!data.authenticated); if (data.username) setUsername(data.username);
      
      // Auto-scroll logic if new message arrived
      if (messagesEndRef.current && !silent) {
        messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
      }
      
      return true;
    } catch (err) {
      setError("Connection unavailable. Retrying automatically.");
      return false;
    } finally {
      setIsLoading(false);
    }
  }, [apiUrl, code, userToken]);

  useEffect(() => {
    if (!code) return;
    if (!/^[A-F0-9]{16}$/.test(code)) { setError("Invalid room code"); setIsLoading(false); return; }
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      await fetchRoom(true);
      if (!stopped) timer = setTimeout(poll, liveRef.current?60000:document.hidden?30000:8000);
    };
    fetchRoom().then(() => { if (!stopped) timer = setTimeout(poll, 8000); });
    return () => { stopped = true; clearTimeout(timer); };
  }, [fetchRoom, userToken]);

  useEffect(()=>{
    if(!userToken||!/^[A-F0-9]{16}$/.test(code))return;let disposed=false,ws:WebSocket|null=null,retry:ReturnType<typeof setTimeout>,refresh:ReturnType<typeof setTimeout>;let attempts=0;
    const connected=(value:boolean)=>{liveRef.current=value;if(!disposed)setLive(value);};
    function open(){if(disposed)return;const address=new URL("/api/room/"+code+"/live",location.href);address.protocol=location.protocol==="https:"?"wss:":"ws:";try{ws=new WebSocket(address,["tempdrop.v1",userToken]);ws.onopen=()=>{attempts=0;connected(true);void fetchRoom(true);};ws.onmessage=e=>{if(e.data==="pong")return;clearTimeout(refresh);refresh=setTimeout(()=>void fetchRoom(true),120);};ws.onclose=e=>{connected(false);if(!disposed&&e.code!==1008){retry=setTimeout(open,Math.min(30000,1000*2**Math.min(attempts++,5)));}else if(!disposed)void fetchRoom(true);};ws.onerror=()=>ws?.close();}catch{connected(false);if(!disposed)retry=setTimeout(open,10000);}}
    open();return()=>{disposed=true;clearTimeout(retry);clearTimeout(refresh);connected(false);ws?.close();};
  },[code,userToken,fetchRoom]);
  useEffect(() => () => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (recordingLimit.current) clearTimeout(recordingLimit.current);
    if (markReadTimeoutRef.current) clearTimeout(markReadTimeoutRef.current);
    const recorder = mediaRecorderRef.current;
    if (recorder) { recorder.onstop = null; if (recorder.state !== "inactive") recorder.stop(); recorder.stream.getTracks().forEach(t => t.stop()); }
  }, []);

  useEffect(()=>()=>{void soundContext.current?.close().catch(()=>{});},[]);
  useEffect(()=>{if(!room?.messages||needsJoin)return;const messages=room.messages as {id:string;sender:string;deleted?:boolean;type:string}[];const seen=seenMessages.current;seenMessages.current=new Set(messages.map(m=>m.id));if(!seen||!roomSound||document.visibilityState!=="visible"||!messages.some(m=>!seen.has(m.id)&&m.sender!==username&&!m.deleted&&m.type!=="system"))return;const ctx=soundContext.current;if(ctx?.state==="running"){const o=ctx.createOscillator(),g=ctx.createGain();o.frequency.value=540;g.gain.setValueAtTime(.025,ctx.currentTime);g.gain.exponentialRampToValueAtTime(.001,ctx.currentTime+.14);o.connect(g);g.connect(ctx.destination);o.start();o.stop(ctx.currentTime+.15);}},[room,needsJoin,roomSound,username]);
  // Mark as read when new messages appear
  useEffect(() => {
    if (room && !needsJoin && userToken && document.visibilityState==="visible") {
      const unread = room.messages?.filter((m: any) => m.sender !== username && (!m.seenBy || !m.seenBy.includes(username)));
      if (unread?.length > 0) {
        if (markReadTimeoutRef.current) clearTimeout(markReadTimeoutRef.current);
        markReadTimeoutRef.current = setTimeout(() => {
          if(document.visibilityState!=="visible")return;
          fetch(`${apiUrl}/api/room/${code}/read`, {
            method: "POST",
            headers: { "Authorization": `Bearer ${userToken}` }
          }).then(() => fetchRoom(true)).catch(()=>{});
        }, 1000); // Wait 1s before marking read to avoid spamming
      }
    }
    return ()=>{if(markReadTimeoutRef.current)clearTimeout(markReadTimeoutRef.current);};
  }, [room, needsJoin, userToken, code, apiUrl, username, fetchRoom]);
  useEffect(()=>{const visible=()=>{if(document.visibilityState==="visible"&&code&&userToken)void fetchRoom(true);};document.addEventListener("visibilitychange",visible);return()=>document.removeEventListener("visibilitychange",visible);},[code,userToken,fetchRoom]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const formData = new FormData();
      formData.append("username", username.trim());
      formData.append("avatar", avatar);
      if (password) formData.append("password", password);

      const res = await fetch(`${apiUrl}/api/room/${code}/join`, {
        method: "POST",
        body: formData
      });
      const data = await res.json();
      
      if (!res.ok) throw new Error(data.error || "Failed to join");
      
      addRoomToken(code, data.token);
      setUsername(data.username);
      setPassword("");
      setError(null);
    } catch (err: any) {
      setError(err.message);
    }
  };

  const handleTyping = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setChatMessage(e.target.value);
    if (!isTyping) {
      setIsTyping(true);
      fetch(`${apiUrl}/api/room/${code}/typing`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${userToken}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ isTyping: 'true' })
      }).catch(()=>{});
    }
    
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      setIsTyping(false);
      fetch(`${apiUrl}/api/room/${code}/typing`, {
        method: "POST",
        headers: { "Authorization": `Bearer ${userToken}`, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ isTyping: 'false' })
      }).catch(()=>{});
    }, 2000);
  };

  async function roomAction(path:string,fields:Record<string,string>,admin=false){try{const f=new FormData();for(const [k,v] of Object.entries(fields))f.append(k,v);const response=await fetch(apiUrl+"/api/room/"+code+"/"+path,{method:"POST",headers:{Authorization:"Bearer "+(admin?adminTokens[code]:userToken)},body:f});if(!response.ok)throw Error((await response.json()).error||"Action failed");setError(null);if(path==="leave"){removeRoomToken(code);router.push("/room");return;}await fetchRoom(true);}catch(e){setError(e instanceof Error?e.message:"Action failed");}}
  const handleSendMessage = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!chatMessage.trim() || sendingRef.current) return;
    sendingRef.current=true;
    
    try {
      const formData = new FormData();
      formData.append("type", "text");
      formData.append("content", chatMessage);
      if(!editing)formData.append("ttl",messageTtl);
      if (replyTo) formData.append("replyTo", replyTo.id);
      
      const response = await fetch(`${apiUrl}/api/room/${code}/message${editing?"/"+editing:""}`, {
        method: editing?"PATCH":"POST",
        headers: { "Authorization": `Bearer ${userToken}` },
        body: formData
      });
      if (!response.ok) throw new Error((await response.json()).error || "Message failed");
      setChatMessage("");
      setEditing(null);
      setReplyTo(null);
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      fetchRoom(true);
      setTimeout(() => messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to send message");
    } finally { sendingRef.current=false; }
  };

  const deleteMessage = async (id: string) => {
    try {
      const response = await fetch(`${apiUrl}/api/room/${code}/message/${id}`, {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${userToken}` }
      });
      if (!response.ok) throw new Error("Delete failed");
      fetchRoom(true);
    } catch (err) {
      alert("Failed to delete message");
    }
  };

  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      mediaRecorder.onstop = async () => {
        try {
        if (recordingLimit.current) clearTimeout(recordingLimit.current);
        const audioBlob = new Blob(audioChunksRef.current, { type: mediaRecorder.mimeType || 'audio/webm' });
        const uploadData = new FormData();
        uploadData.append("file", audioBlob, "voice_message." + (audioBlob.type.includes("mp4") ? "m4a" : audioBlob.type.includes("ogg") ? "ogg" : "webm"));
        
        const upRes = await fetch(`${apiUrl}/api/upload`, { method: "POST", headers: { Authorization: `Bearer ${userToken}`, "X-Room-Code": code }, body: uploadData });
        if (!upRes.ok) throw new Error((await upRes.json()).error || "Voice upload failed");
        if (upRes.ok) {
           const { code: audioCode } = await upRes.json();
           const msgData = new FormData();
           msgData.append("type", "voice");
           msgData.append("content", audioCode);
           if (replyTo) msgData.append("replyTo", replyTo.id);
           const sent = await fetch(`${apiUrl}/api/room/${code}/message`, {
              method: "POST",
              headers: { "Authorization": `Bearer ${userToken}` },
              body: msgData
           });
           if (!sent.ok) throw new Error((await sent.json()).error || "Voice message failed");
           setReplyTo(null);
           fetchRoom(true);
        }
        } catch (err) { alert(err instanceof Error ? err.message : "Voice upload failed"); }
      };

      mediaRecorder.start(1000);
      recordingLimit.current = setTimeout(() => { if(mediaRecorder.state==="recording"){mediaRecorder.stop();stream.getTracks().forEach(t=>t.stop());setIsRecording(false);} }, 60000);
      setIsRecording(true);
    } catch (err) {
      alert("Microphone access denied or unavailable.");
    }
  };

  const stopRecording = () => {
    if (recordingLimit.current) clearTimeout(recordingLimit.current);
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current.stream.getTracks().forEach(t => t.stop());
      setIsRecording(false);
    }
  };

  const destroyRoom = async () => {
    if (!confirm("Are you sure you want to destroy this room? This cannot be undone.")) return;
    try {
      const response = await fetch(`${apiUrl}/api/room/${code}`, {
        method: "DELETE",
        headers: { "Authorization": `Bearer ${adminTokens[code]}` }
      });
      if (!response.ok) throw new Error('Destruction failed');
      router.push('/room');
    } catch (err) {
      alert("Failed to destroy room");
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length || uploading) return;
    const file = e.target.files[0];
    e.target.value = "";
    if (file.size===0||file.size > 8 * 1024 * 1024) { setError("Select a nonempty file up to 8 MiB."); return; }
    setUploading(true);setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("roomId", code);
      const res = await fetch(`${apiUrl}/api/upload`, { method: "POST", headers: { Authorization: `Bearer ${userToken}`, "X-Room-Code": code }, body: formData });
      if (!res.ok) throw new Error((await res.json()).error || "Upload failed");
      if (res.ok) {
        const { code: fCode } = await res.json();
        const msgData = new FormData();
        msgData.append("type", "file");
        msgData.append("content", JSON.stringify({ code: fCode, name: file.name, type: file.type }));
        const sent = await fetch(`${apiUrl}/api/room/${code}/message`, {
           method: "POST",
           headers: { "Authorization": `Bearer ${userToken}` },
           body: msgData
        });
        if (!sent.ok) throw new Error((await sent.json()).error || "File message failed");
        fetchRoom(true);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to upload file");
    } finally {setUploading(false);}
  };

  if (isLoading && !room) return <div className="min-h-[65vh] flex items-center justify-center font-mono">Connecting to room…</div>;

  if (error && !room) return (
    <div className="min-h-screen flex flex-col items-center justify-center text-center p-4">
      <div className="w-20 h-20 rounded-2xl bg-brand/10 text-brand flex items-center justify-center mb-6 shadow-[0_0_15px_rgba(91,140,255,0.25)]">
        <X className="w-10 h-10" />
      </div>
      <h1 className="text-3xl font-black uppercase mb-4 text-brand">{error}</h1>
      <button onClick={() => router.push('/room')} className="px-6 py-3 rounded-xl bg-brand text-black font-bold">TERMINATE CONNECTION</button>
    </div>
  );

  if (needsJoin) return (
    <div className="min-h-screen flex items-center justify-center p-4 relative">
       <div className="absolute inset-0 zd-room-texture opacity-10 pointer-events-none mix-blend-screen" />
       <div className="glass p-4 sm:p-10 rounded-[2rem] shadow-2xl relative w-full max-w-md text-center">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1/2 h-[1px] bg-gradient-to-r from-transparent via-brand to-transparent opacity-50" />
          <h2 className="text-4xl font-bold tracking-tight mb-2">Join room <span className="break-all text-brand text-xl">{code}</span></h2>
          <p className="text-sm font-medium text-foreground/60 mb-8 uppercase tracking-widest">Choose your display name</p>
          
          <form onSubmit={handleJoin} className="space-y-4">
             <div className="flex flex-wrap justify-center gap-2 mb-4">
               {['😎','🤖','👻','👽','🦊'].map(a => (
               <button key={a} type="button" aria-label={"Avatar "+a} aria-pressed={avatar===a} onClick={() => setAvatar(a)} className={`w-14 h-14 text-2xl flex items-center justify-center rounded-2xl border transition-all duration-300 ${avatar === a ? 'border-brand bg-brand/10 shadow-lg' : 'border-border opacity-50 hover:opacity-100 hover:border-border/80'}`}>
                   {a}
                 </button>
               ))}
             </div>
             <input aria-label="Display name" type="text" placeholder="Display name" maxLength={24} value={username} onChange={e => setUsername(e.target.value)} required className="w-full p-4 rounded-xl bg-black/50 border border-border focus:border-brand outline-none text-center font-mono tracking-widest transition-all" />
             {room?.password && (
               <input aria-label="Room password" type="password" maxLength={128} placeholder="Room password" value={password} onChange={e => setPassword(e.target.value)} required className="w-full p-4 rounded-xl bg-black/50 border border-border focus:border-brand outline-none text-center font-mono tracking-widest transition-all" />
             )}
             {error && <p className="text-red-400 text-sm font-semibold">{error}</p>}
             <button type="submit" className="w-full py-4 mt-4 rounded-xl bg-foreground text-background font-bold tracking-widest hover:bg-white hover:scale-[1.02] active:scale-95 transition-all shadow-lg">Join room</button>
          </form>
       </div>
    </div>
  );

  const timeRemaining = Math.max(0, Math.floor((room.expiresAt - Date.now()) / 1000));
  const hours = Math.floor(timeRemaining / 3600);
  const mins = Math.floor((timeRemaining % 3600) / 60);
  
  // Only show users who typed recently
  const typingUsers = Object.keys(room.typingUsers || {}).filter(u => u !== username);

  return (
    <div className="min-h-[580px] h-[calc(100dvh-90px)] flex flex-col bg-background font-mono">
      <header className="px-3 md:px-8 py-4 flex flex-wrap gap-2 items-center justify-between border-b border-border bg-background/80 backdrop-blur-md">
        <div className="flex flex-wrap items-center gap-3">
          <div className="font-bold tracking-widest text-lg text-foreground/80">Room: <span className="text-gradient break-all text-xs">{code}</span></div>
          <div className="flex items-center gap-2 text-xs font-semibold px-4 py-1.5 border border-brand/30 bg-brand/5 text-brand rounded-full">
            <Clock size={14} /> Expires in {hours}H {mins}M
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button className="text-xs text-brand min-h-11 px-2" onClick={async () => { try { await navigator.clipboard.writeText(window.location.href); setError(null);setInfo("Invite link copied."); } catch { setError("Clipboard unavailable. Copy the address manually."); } }}>Copy invite</button>
          <div className="flex items-center gap-2 text-xs font-bold text-foreground/70">
            <Users size={16} /> {room?.users?.length} MEMBERS
          </div>
          <span className="text-xs text-foreground/70" role="status">{room.messages?.filter((m:any)=>!m.deleted&&m.sender!==username&&!m.seenBy?.includes(username)).length||0} unread</span><button className="min-h-11 px-2 text-xs text-brand lg:hidden" aria-expanded={mobileFiles} onClick={()=>setMobileFiles(v=>!v)}>{mobileFiles?"Show chat":"Show files"}</button>
          <button className="min-h-11 px-2 text-brand text-xs" aria-pressed={roomSound} onClick={async()=>{if(roomSound){setRoomSound(false);return;}try{soundContext.current??=new AudioContext();await soundContext.current.resume();setRoomSound(true);}catch{setError("Notification sound unavailable.");}}}>{roomSound?"Mute chat alerts":"Enable chat alerts"}</button><button className="min-h-11 px-2 text-brand text-xs" aria-expanded={showMembers} onClick={()=>setShowMembers(v=>!v)}>Members</button><button className="min-h-11 px-2 text-brand text-xs" aria-expanded={showInvite} onClick={()=>setShowInvite(v=>!v)}>Invite QR</button><button className="min-h-11 px-2 text-foreground text-xs" onClick={()=>{if(confirm("Leave this room?"))void roomAction("leave",{});}}>Leave room</button>
          {isAdmin && (
            <button onClick={destroyRoom} className="px-5 py-2 bg-red-500/10 border border-red-500/50 hover:bg-red-500 hover:text-white text-red-500 transition-all text-xs font-bold tracking-wider rounded-lg flex items-center gap-2 uppercase">
              <Trash2 size={14} /> Destruct
            </button>
          )}
        </div>
      </header>

      {showInvite&&<div className="flex items-center gap-4 p-3 border-b border-border"><QRCodeSVG value={typeof window!=="undefined"?window.location.origin+"/room/session?code="+code:""} size={104} title="Room invitation QR code" style={{background:"white",padding:5}}/><p className="text-sm">Scan this QR to join.</p></div>}
      {showMembers&&<div className="p-3 border-b border-border space-y-2 max-h-48 overflow-y-auto"><h2 className="font-bold">Room members</h2><p className="text-xs">{live?"Live updates connected":"Polling fallback"}</p>{room.users.map((u:any)=><div key={u.username} className="flex items-center justify-between gap-2"><span>{u.avatar} {u.username} <small className="text-foreground/70">{u.online?"Online":"Offline"}</small></span>{isAdmin&&u.username!==username&&<button className="td-secondary" onClick={()=>{if(confirm("Remove "+u.username+" from the room?"))void roomAction("admin",{operation:"kick",value:u.username},true);}}>Remove member</button>}</div>)}{isAdmin&&<button className="td-secondary" onClick={()=>roomAction("admin",{operation:"lock",value:String(!room.locked)},true)}>{room.locked?"Unlock room":"Lock room"}</button>}</div>}
      {info&&<p role="status" className="px-4 py-2 text-brand">{info}</p>}
      {error && <p role="alert" className="text-red-400 px-4 py-2">{error}</p>}
      <div className="flex-1 flex overflow-hidden">
        
        {/* Chat Section */}
        <section className={(mobileFiles?"hidden lg:flex ":"flex ")+"flex-1 min-w-0 flex-col border-r border-border zd-room-texture relative"}>
          <div className="absolute inset-0 bg-background/95 backdrop-blur-sm -z-10" />
          <div className="p-2 border-b border-border flex items-center gap-2"><label htmlFor="room-search" className="text-xs">Search</label><input id="room-search" className="min-w-0 flex-1 p-2 border border-border rounded" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find message"/><button className="text-xs min-h-11 px-2" onClick={()=>{const data=new Blob([JSON.stringify(room.messages,null,2)],{type:"application/json"});const url=URL.createObjectURL(data);const a=document.createElement("a");a.href=url;a.download="zerodrop-room-"+code+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}}>Export chat</button></div>{room.pinned&&<div className="p-2 border-b border-border text-sm break-all"><strong>Pinned: </strong>{room.messages.find((m:any)=>m.id===room.pinned)?.content}{isAdmin&&<button className="ml-2 underline" onClick={()=>roomAction("admin",{operation:"pin",value:""},true)}>Unpin</button>}</div>}
          <div role="log" aria-label="Room messages" aria-live="polite" className="flex-1 min-w-0 overflow-y-auto p-3 sm:p-6 space-y-6">
            {room?.messages?.filter((m:any)=>!search||m.sender.toLowerCase().includes(search.toLowerCase())||m.content.toLowerCase().includes(search.toLowerCase())).map((msg: any) => {
              const isMe = msg.sender === username;
              const isDeleted = msg.deleted;
              const replyObj = msg.replyTo ? room.messages.find((m: any) => m.id === msg.replyTo) : null;
              
              // Determine Read Receipt Status
              const totalUsers = room.users.length;
              const seenCount = msg.seenBy?.length || 0;
              const isReadByAll = seenCount >= totalUsers && totalUsers > 1;

              return (
                <div key={msg.id} className={`flex flex-col group ${msg.type === 'system' ? 'items-center text-xs text-brand/50 uppercase' : (isMe ? 'items-end' : 'items-start')}`}>
                  {msg.type === 'system' ? (
                    <div className="px-3 py-1 border border-border bg-black rounded">{msg.content}</div>
                  ) : (
                    <>
                      {!isMe && <span className="text-xs text-foreground/75 mb-1 ml-1">{msg.avatar} {msg.sender}</span>}
                      
                      <div className="flex items-center gap-2 max-w-[85%]">
                        {isMe && !isDeleted && (
                          <button aria-label="Delete message" onClick={() => deleteMessage(msg.id)} className="opacity-100 text-brand hover:text-brand transition-opacity">
                            <Trash2 size={16} />
                          </button>
                        )}
                        {isMe&&!isDeleted&&msg.type==="text"&&<button aria-label="Edit message" className="text-brand min-h-9 px-2" onClick={()=>{setEditing(msg.id);setChatMessage(msg.content);setReplyTo(null);}}>Edit</button>}
                        {!isMe && !isDeleted && (
                           <button aria-label="Reply to message" onClick={() => setReplyTo(msg)} className="opacity-100 text-brand/40 hover:text-brand transition-opacity">
                             <Reply size={16} />
                           </button>
                        )}
                        
                        <div className={`relative flex flex-col rounded-lg px-4 py-2 text-sm ${isDeleted ? 'border border-dashed border-brand/50 text-brand/50 italic' : (isMe ? 'bg-brand/10 border border-brand/30 text-brand' : 'bg-black border border-border text-foreground')}`}>
                          
                          {/* Replied To Context */}
                          {replyObj && !isDeleted && (
                            <div className="mb-2 p-2 bg-black/40 border-l-2 border-brand rounded text-xs opacity-70">
                              <span className="font-bold text-brand">{replyObj.sender}</span>
                              <p className="truncate">{replyObj.type === 'text' ? replyObj.content : `[${replyObj.type.toUpperCase()}]`}</p>
                            </div>
                          )}

                          {msg.deleted?<p>Message deleted</p>:msg.type === 'text' && <SafeRichText value={String(msg.content)}/>}
                          {msg.editedAt&&!msg.deleted&&<small className="text-xs">Edited</small>}{msg.expiresAt&&!msg.deleted&&<small className="text-xs">Expires {new Date(msg.expiresAt).toLocaleTimeString()}</small>}
                          {msg.createdAt&&<small className="text-xs text-foreground/70">{new Date(msg.createdAt).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"})}</small>}
                          {msg.type === 'voice' && !isDeleted && (
                            <div className="flex items-center gap-2">
                              <Mic size={16} />
                              <RoomAttachment code={msg.content} token={userToken} voice name="Voice message" />
                            </div>
                          )}
                          {msg.type === 'file' && !isDeleted && (
                            <div className="flex items-center gap-3 bg-black/50 p-2 rounded">
                              <FileText size={16} />
                              <RoomAttachment code={JSON.parse(msg.content).code} token={userToken} name={JSON.parse(msg.content).name}/>
                            </div>
                          )}
                          
                          {!isDeleted&&<div className="flex flex-wrap gap-1 mt-2">{[["👍","thumbs up"],["❤️","heart"],["😂","laugh"],["🎉","celebrate"],["😮","surprise"],["✅","check"]].map(([emoji,label])=><button key={emoji} type="button" className="text-xs min-h-9 px-1" aria-label={"Toggle "+label+" reaction"} aria-pressed={!!msg.reactions?.[emoji]?.includes(username)} onClick={()=>void roomAction("reaction/"+msg.id,{emoji})}>{emoji} {msg.reactions?.[emoji]?.length||0}</button>)}{isAdmin&&msg.type==="text"&&<button className="text-xs px-1 underline" onClick={()=>roomAction("admin",{operation:"pin",value:msg.id},true)}>Pin</button>}</div>}
                          {/* Read Receipts */}
                          {isMe && !isDeleted && (
                            <div className="absolute bottom-1 right-2 flex items-center justify-end w-full translate-y-[120%]">
                              {isReadByAll ? (
                                <CheckCheck size={14} className="text-brand shadow-brand drop-shadow-[0_0_2px_rgba(0,255,65,0.8)]" />
                              ) : (
                                <Check size={14} className="text-brand/40" />
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </>
                  )}
                </div>
              );
            })}
            
            {/* Typing Indicator */}
            {typingUsers.length > 0 && (
              <div className="flex items-center gap-2 text-brand/60 text-xs italic">
                <span className="flex gap-1">
                  <span className="animate-bounce">.</span><span className="animate-bounce" style={{animationDelay: '0.1s'}}>.</span><span className="animate-bounce" style={{animationDelay: '0.2s'}}>.</span>
                </span>
                {typingUsers.join(', ')} {typingUsers.length > 1 ? 'are' : 'is'} typing
              </div>
            )}
            
            <div ref={messagesEndRef} className="h-4" />
          </div>

          <div className="p-4 border-t border-border bg-black relative flex flex-col">
            {editing&&<div className="flex justify-between items-center mb-2 text-sm">Editing message <button className="min-h-11 px-2" onClick={()=>{setEditing(null);setChatMessage("");}}>Cancel edit</button></div>}
            {uploading&&<p role="status">Uploading attachment…</p>}
            {/* Reply Preview */}
            {replyTo && (
              <div className="flex items-center justify-between bg-brand/10 border-l-2 border-brand p-2 mb-2 rounded text-xs text-brand">
                <div className="flex items-center gap-2">
                  <CornerDownRight size={14} />
                  <span>Replying to <b>{replyTo.sender}</b></span>
                </div>
                <button aria-label="Cancel reply" onClick={() => setReplyTo(null)} className="hover:text-white"><X size={14}/></button>
              </div>
            )}

            <div className="flex flex-wrap gap-2 mb-2 items-center"><label className="text-xs" htmlFor="room-message-ttl">Message visibility</label><select id="room-message-ttl" className="border border-border rounded text-xs p-2" value={messageTtl} disabled={!!editing} onChange={e=>setMessageTtl(e.target.value)}><option value="0">Until room expiry</option><option value="60">1 minute</option><option value="300">5 minutes</option><option value="900">15 minutes</option></select><button type="button" aria-expanded={showEmoji} className="td-secondary" onClick={()=>setShowEmoji(v=>!v)}>Emoji</button></div>{showEmoji&&<div aria-label="Emoji picker" className="flex flex-wrap gap-1 mb-2">{["😀","😂","❤️","👍","🎉","😮","✅","🙏","🔥","👋","💡","🎯","🤔","😢","🚀","💻","📎","☕"].map(emoji=><button type="button" className="min-h-9 min-w-9 border border-border rounded" key={emoji} aria-label={"Insert "+emoji} disabled={chatMessage.length+emoji.length>2000} onClick={()=>setChatMessage(v=>v.length+emoji.length<=2000?v+emoji:v)}>{emoji}</button>)}</div>}{!editing&&chatMessage.match(/(?:^|\s)@[\w.-]*$/)&&<div className="flex flex-wrap gap-1" aria-label="Mention suggestions">{room.users.filter((u:any)=>u.username!==username&&u.username.toLowerCase().startsWith(chatMessage.split("@").at(-1)?.toLowerCase()||"")).slice(0,6).map((u:any)=><button type="button" className="td-secondary" key={u.username} onClick={()=>setChatMessage(v=>(v.replace(/@[^\s]*$/,"@"+u.username+" ")).slice(0,2000))}>@{u.username}</button>)}</div>}<form onSubmit={handleSendMessage} className="flex gap-2">
              <label title="Attach file" className="relative cursor-pointer p-3 bg-brand/10 text-brand rounded focus-within:ring-2 focus-within:ring-brand"><Upload size={20} aria-hidden/><input aria-label="Attach file" disabled={uploading} type="file" className="absolute inset-0 w-full opacity-0 cursor-pointer" onChange={handleFileUpload}/></label>
              <textarea aria-label="Message" rows={1} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void handleSendMessage();}}} placeholder="Write a message…" maxLength={2000} value={chatMessage} onChange={handleTyping} className="flex-1 min-w-0 px-4 py-3 rounded bg-background border border-border focus:border-brand outline-none placeholder:text-foreground/60 text-sm" />
              {isRecording ? (
                <button type="button" aria-label="Stop voice recording" onClick={stopRecording} className="p-3 bg-red-500/20 text-red-500 border border-red-500 rounded animate-pulse"><Square size={20}/></button>
              ) : (
                <button type="button" title="Record voice (max 60 seconds)" aria-label="Record voice message" disabled={uploading} onClick={startRecording} className="p-3 bg-brand/10 text-brand border border-brand/30 rounded hover:bg-brand/20"><Mic size={20}/></button>
              )}
              <button type="submit" aria-label="Send message" disabled={!chatMessage.trim()} className="p-3 bg-brand text-black rounded disabled:opacity-50 hover:bg-brand-hover font-bold"><Send size={20}/></button>
            </form>
          </div>
        </section>

        {/* Media/Files Section */}
        <section className={(mobileFiles?"flex w-full ":"hidden ")+"lg:flex lg:w-80 flex-col bg-black"}>
          <div className="p-4 border-b border-border text-brand font-black uppercase tracking-widest text-sm flex justify-between items-center shadow-[0_4px_10px_rgba(0,0,0,0.5)] z-10">
            Room files
            <label className="relative cursor-pointer bg-brand/10 hover:bg-brand hover:text-black transition-colors px-2 py-3 rounded border border-brand text-xs flex items-center gap-1 focus-within:ring-2">
               <Upload size={12}/> SEND
               <input aria-label="Upload room file" type="file" disabled={uploading} className="absolute inset-0 w-full opacity-0 cursor-pointer" onChange={handleFileUpload} />
            </label>
          </div>
          <div className="px-4 py-2 text-xs text-foreground/50">{room.usage?.attachments ?? 0}/20 attachments · {((room.usage?.bytes ?? 0)/1048576).toFixed(2)}/16 MiB</div>
          <label className="px-4 text-xs" htmlFor="room-file-search">Filter attachments</label><input id="room-file-search" className="mx-4 mb-2 p-2 border border-border rounded text-sm" value={fileQuery} onChange={e=>setFileQuery(e.target.value)} placeholder="Find a file"/><div className="flex-1 overflow-y-auto p-4 space-y-2">
             {room?.files?.length === 0 && <p className="text-xs text-foreground/70 text-center mt-10 uppercase">No shared files yet</p>}
             {room?.files?.filter((f:any)=>String(f.name||"").toLowerCase().includes(fileQuery.trim().toLowerCase())).map((f: any, i: number) => (
               <div key={i} className="flex flex-col p-3 bg-background border border-border rounded-lg gap-2 group hover:border-brand/50 transition-colors">
                 <div className="truncate text-xs flex items-center gap-2">
                   <ImageIcon size={14} className="text-brand shrink-0"/> 
                   <span className="truncate">{f.name}</span>
                 </div>
                 <RoomAttachment code={f.code} token={userToken} name={f.name}/>
               </div>
             ))}
          </div>
        </section>

      </div>
    </div>
  );
}
