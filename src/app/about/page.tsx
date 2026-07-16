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
           <p className="text-foreground/70 text-lg max-w-2xl mx-auto">Industry-grade ephemeral file sharing. Zero logs. Zero traces. End-to-end encrypted architecture.</p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
           <div className="p-8 border border-border glass rounded-2xl">
              <Shield className="text-brand w-10 h-10 mb-4" />
              <h3 className="text-xl font-bold mb-2">Zero Knowledge</h3>
              <p className="text-foreground/60 text-sm">Our servers never see your data. Files are encrypted client-side using AES-256-GCM before they leave your browser.</p>
           </div>
           <div className="p-8 border border-border glass rounded-2xl">
              <Clock className="text-brand w-10 h-10 mb-4" />
              <h3 className="text-xl font-bold mb-2">Self-Destructing</h3>
              <p className="text-foreground/60 text-sm">Every byte is automatically purged from our Cloudflare R2 object storage upon expiration. Absolutely no backups.</p>
           </div>
        </div>
      </motion.div>
    </div>
  );
}
