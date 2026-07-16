"use client";

import { motion } from "framer-motion";
import { Bitcoin, CreditCard } from "lucide-react";

export default function DonatePage() {
  return (
    <div className="flex-1 max-w-3xl mx-auto px-6 py-12">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="text-center space-y-12">
        <div className="relative">
           <h1 className="text-5xl md:text-6xl font-bold tracking-tight mb-4 text-gradient">Support The Network</h1>
           <p className="text-foreground/70 text-lg">Keeping the servers running and encryption strong requires resources. Consider supporting.</p>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
           <div className="glass p-10 rounded-[2rem] flex flex-col items-center hover:bg-brand/5 transition-all duration-300 cursor-pointer shadow-lg hover:shadow-[0_0_20px_rgba(0,240,255,0.2)]">
              <Bitcoin size={48} className="text-brand mb-6" />
              <h3 className="font-bold text-xl mb-2">Cryptocurrency</h3>
              <p className="text-sm font-medium text-foreground/50">Anonymous & untraceable.</p>
           </div>
           <div className="glass p-10 rounded-[2rem] flex flex-col items-center hover:bg-white/5 transition-all duration-300 cursor-pointer shadow-lg hover:shadow-[0_0_20px_rgba(255,255,255,0.1)]">
              <CreditCard size={48} className="text-foreground mb-6" />
              <h3 className="font-bold text-xl mb-2">Credit Card</h3>
              <p className="text-sm font-medium text-foreground/50">Via Secure Stripe Gateway</p>
           </div>
        </div>
      </motion.div>
    </div>
  );
}
