"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { ArrowLeft, Download, QrCode } from "lucide-react";
import Link from "next/link";

export default function ReceivePage() {
  const [code, setCode] = useState("");
  const [isSearching, setIsSearching] = useState(false);

  const handleReceive = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code) return;
    setIsSearching(true);
    // Simulate API call
    setTimeout(() => {
      setIsSearching(false);
      // Navigate or show result
    }, 1500);
  };

  return (
    <div className="min-h-screen flex flex-col relative selection:bg-brand selection:text-white">
      <header className="px-6 py-4 flex items-center justify-between z-10">
        <Link href="/" className="flex items-center gap-2 text-foreground/70 hover:text-foreground transition-colors">
          <ArrowLeft size={18} />
          <span className="font-medium">Back to Home</span>
        </Link>
      </header>

      <main className="flex-1 flex flex-col items-center justify-center px-4 pb-24 z-10 relative">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[500px] h-[500px] bg-brand/5 rounded-full blur-[100px] -z-10 pointer-events-none" />

        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.4 }}
          className="w-full max-w-md mx-auto"
        >
          <div className="bg-card border border-border p-8 md:p-10 rounded-[2rem] shadow-2xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-brand to-cyan-400" />
            
            <div className="text-center mb-8">
              <div className="w-16 h-16 rounded-2xl bg-foreground/5 flex items-center justify-center mx-auto mb-4">
                <Download className="w-8 h-8 text-foreground" />
              </div>
              <h1 className="text-3xl font-bold mb-2">Receive File</h1>
              <p className="text-foreground/60 text-sm">Enter the 6-digit code or scan a QR</p>
            </div>

            <form onSubmit={handleReceive} className="space-y-4">
              <div>
                <input 
                  type="text" 
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="e.g. 6PXRK2"
                  maxLength={6}
                  className="w-full text-center text-4xl font-bold tracking-widest p-4 rounded-xl bg-background border border-border focus:border-brand focus:ring-2 focus:ring-brand/20 outline-none transition-all uppercase placeholder:text-foreground/20"
                />
              </div>

              <button 
                type="submit" 
                disabled={code.length < 6 || isSearching}
                className="w-full py-4 rounded-xl bg-foreground text-background font-medium hover:opacity-90 disabled:opacity-50 disabled:cursor-not-allowed transition-opacity flex justify-center items-center h-14"
              >
                {isSearching ? (
                  <div className="w-5 h-5 border-2 border-background/30 border-t-background rounded-full animate-spin" />
                ) : (
                  "Retrieve File"
                )}
              </button>
            </form>

            <div className="mt-6 flex items-center justify-center">
              <div className="h-px bg-border flex-1" />
              <span className="px-4 text-xs font-medium text-foreground/40 uppercase">OR</span>
              <div className="h-px bg-border flex-1" />
            </div>

            <button className="mt-6 w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-border hover:bg-foreground/5 transition-colors font-medium text-sm">
              <QrCode size={18} />
              Scan QR Code
            </button>
          </div>
        </motion.div>
      </main>
    </div>
  );
}
