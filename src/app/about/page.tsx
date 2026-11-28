"use client";

import { Shield, Lock, Clock, Zap } from "lucide-react";
import { motion } from "framer-motion";

export default function AboutPage() {
  return (
    <div className="flex-1 max-w-4xl mx-auto px-6 py-12">
      <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-12">
        <div className="text-center relative">
           <Zap className="w-16 h-16 text-brand mx-auto mb-4" />
           <h1 className="text-5xl md:text-6xl font-bold tracking-tight mb-4 text-gradient">About TempDrop</h1>
           <p className="text-foreground/70 text-lg max-w-2xl mx-auto">Temporary file sharing and collaborative rooms.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
           <div className="p-8 border border-border glass rounded-2xl">
              <Shield className="text-brand w-10 h-10 mb-4" />
              <h3 className="text-xl font-bold mb-2">Optional encryption</h3>
              <p className="text-foreground/60 text-sm">Confidential mode encrypts file contents in the browser using AES-256-GCM. Passwords are sent to the service for access control; rooms are not end-to-end encrypted.</p>
           </div>
           <div className="p-8 border border-border glass rounded-2xl">
              <Clock className="text-brand w-10 h-10 mb-4" />
              <h3 className="text-xl font-bold mb-2">Self-Destructing</h3>
              <p className="text-foreground/60 text-sm">Transfers and rooms stop being accessible at expiration. Cloudflare Durable Object alarms schedule deletion of their stored contents.</p>
           </div>
        </div>
      </motion.div>
    </div>
  );
}
