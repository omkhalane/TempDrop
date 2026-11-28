"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { Users, ArrowRight, ArrowLeft, Clock, Lock } from "lucide-react";
import { useStore } from "@/store/useStore";
import Link from "next/link";
import { useRouter } from "next/navigation";

export default function RoomPage() {
  const [isCreating, setIsCreating] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  
  const [roomPassword, setRoomPassword] = useState("");
  const [duration, setDuration] = useState("1440"); // default 24h in minutes
  
  const { apiUrl, addAdminToken } = useStore();
  const router = useRouter();

  const handleCreateRoom = async () => {
    if (roomPassword && roomPassword.length<8) { alert("Use at least 8 characters for your room password."); return; }
    setIsCreating(true);
    try {
      const formData = new FormData();
      formData.append("duration", duration);
      if (roomPassword) formData.append("password", roomPassword);

      const res = await fetch(`${apiUrl}/api/room`, { 
        method: "POST",
        body: formData
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create room");
      
      // Store admin token securely (in zustand or local storage)
      addAdminToken(data.code, data.adminToken);
      
      router.push(`/room/session?code=${data.code}`);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to create room");
    } finally {
      setIsCreating(false);
    }
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    if (/^[A-F0-9]{16}$/.test(joinCode.toUpperCase())) {
      router.push(`/room/session?code=${joinCode.toUpperCase()}`);
    }
  };

  return (
    <div className="min-h-[65vh] flex flex-col relative selection:bg-brand selection:text-white">


      <div className="flex-1 flex flex-col items-center justify-center px-4 py-12 z-10 relative">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="w-full max-w-md mx-auto">
          <div className="bg-card border border-border p-5 sm:p-8 rounded-[2rem] shadow-2xl relative overflow-hidden text-center">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-brand to-blue-400" />
            <div className="w-20 h-20 rounded-2xl bg-brand/10 text-brand flex items-center justify-center mx-auto mb-6">
              <Users className="w-10 h-10" />
            </div>
            
            <h1 className="text-3xl font-bold mb-2">ZeroDrop Rooms</h1>
            <p className="text-foreground/60 mb-8 text-sm">Temporary rooms with chat, voice and files. Up to 12 members and 16 MiB of attachments.</p><div className="td-actions mb-4"><Link href="/encrypted-room" prefetch={false} className="td-secondary">Encrypted text room</Link><Link href="/group-call" prefetch={false} className="td-secondary">Group call</Link></div>

            <div className="space-y-4 mb-6 bg-foreground/5 p-5 rounded-2xl text-left">
              <div>
                <label htmlFor="room-duration" className="text-sm font-medium text-foreground/80 mb-1 flex items-center gap-2"><Clock size={14}/> Room Lifespan</label>
                <select 
                  id="room-duration" value={duration} onChange={(e) => setDuration(e.target.value)}
                  className="w-full p-3 rounded-xl bg-background border border-border outline-none text-sm"
                >
                  <option value="60">1 Hour</option>
                  <option value="360">6 Hours</option>
                  <option value="1440">24 Hours (Max)</option>
                </select>
              </div>
              <div>
                <label htmlFor="room-password" className="text-sm font-medium text-foreground/80 mb-1 flex items-center gap-2"><Lock size={14}/> Room Password (Optional)</label>
                <input 
                  id="room-password" type="password" placeholder="Optional · 8+ characters" maxLength={128} value={roomPassword} onChange={(e) => setRoomPassword(e.target.value)}
                  className="w-full p-3 rounded-xl bg-background border border-border outline-none text-sm"
                />
              </div>
            </div>

            <button 
              onClick={handleCreateRoom} disabled={isCreating || (roomPassword.length>0 && roomPassword.length<8)}
              className="w-full py-4 rounded-xl bg-brand text-black font-bold hover:opacity-90 disabled:opacity-50 transition-all shadow-lg shadow-brand/20"
            >
              {isCreating ? "Deploying Room..." : "Deploy New Room"}
            </button>

            <div className="relative flex items-center py-6">
              <div className="flex-grow border-t border-border"></div>
              <span className="flex-shrink-0 mx-4 text-foreground/40 text-sm font-medium">OR JOIN WITH CODE</span>
              <div className="flex-grow border-t border-border"></div>
            </div>

            <form onSubmit={handleJoinRoom} className="flex gap-2">
              <input 
                aria-label="Room code" type="text" value={joinCode} onChange={(e) => setJoinCode(e.target.value)}
                placeholder="16-CHAR ROOM CODE" maxLength={16}
                className="flex-1 px-4 py-3 rounded-xl bg-background border border-border focus:border-brand outline-none transition-colors uppercase font-mono tracking-widest text-center"
              />
              <button aria-label="Join room" type="submit" disabled={!/^[A-F0-9]{16}$/.test(joinCode.toUpperCase())} className="px-6 rounded-xl bg-foreground text-background font-medium disabled:opacity-50 flex items-center justify-center">
                <ArrowRight size={20} />
              </button>
            </form>
          </div>
        </motion.div>
      </div>
    </div>
  );
}
