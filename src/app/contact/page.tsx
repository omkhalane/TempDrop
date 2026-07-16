"use client";

import { motion } from "framer-motion";
import { Mail, Send } from "lucide-react";

export default function ContactPage() {
  return (
    <div className="flex-1 flex items-center justify-center p-6">
      <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="w-full max-w-lg glass p-10 rounded-3xl relative overflow-hidden">
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1/2 h-[1px] bg-gradient-to-r from-transparent via-brand to-transparent opacity-50" />
        <div className="flex items-center gap-4 mb-8">
           <Mail className="text-brand w-10 h-10" />
           <h2 className="text-4xl font-bold tracking-tight text-gradient">Secure Contact</h2>
        </div>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); alert('Message encrypted and sent.'); }}>
           <input type="email" placeholder="YOUR EMAIL / ALIAS" required className="w-full p-4 bg-black/50 border border-border focus:border-brand/80 outline-none rounded-xl font-mono text-sm tracking-widest transition-all" />
           <textarea placeholder="ENCRYPTED MESSAGE CONTENT..." required className="w-full p-4 h-40 bg-black/50 border border-border focus:border-brand/80 outline-none rounded-xl font-mono text-sm resize-none tracking-widest transition-all" />
           <button type="submit" className="w-full py-4 bg-foreground text-background font-bold flex justify-center items-center gap-2 hover:bg-white hover:scale-[1.02] active:scale-95 transition-all rounded-xl tracking-widest shadow-lg">
              <Send size={18} /> Transmit
           </button>
        </form>
      </motion.div>
    </div>
  );
}
