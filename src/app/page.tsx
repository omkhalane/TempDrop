"use client";

import { useState, useCallback, useEffect } from "react";
import { motion } from "framer-motion";
import { Upload, FileText, Smartphone, Link as LinkIcon, Download, Zap, Shield, ArrowRight } from "lucide-react";

export default function Home() {
  const [isDragging, setIsDragging] = useState(false);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    // Process files
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) {
      console.log("Files dropped:", files);
      // Trigger upload logic here
    } else {
      // Process text/urls from drag
      const text = e.dataTransfer.getData("text");
      if (text) {
        console.log("Text dropped:", text);
      }
    }
  }, []);

  // Global paste handler
  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      // Don't intercept if user is typing in an input
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      
      const items = e.clipboardData?.items;
      if (!items) return;

      for (let i = 0; i < items.length; i++) {
        if (items[i].kind === 'file') {
          const file = items[i].getAsFile();
          if (file) {
            console.log("Pasted file:", file);
          }
        } else if (items[i].type === 'text/plain') {
          items[i].getAsString((text) => {
            console.log("Pasted text:", text);
          });
        }
      }
    };

    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, []);

  return (
    <div 
      className="min-h-screen flex flex-col relative selection:bg-brand selection:text-white"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Drag Overlay */}
      {isDragging && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center border-4 border-dashed border-brand transition-all">
          <div className="text-center p-8 glass rounded-3xl animate-in zoom-in duration-200">
            <Upload className="w-20 h-20 text-brand mx-auto mb-4 animate-bounce" />
            <h2 className="text-3xl font-bold">Drop anywhere to share</h2>
            <p className="text-foreground/60 mt-2">Files, text, or folders</p>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="px-6 py-4 flex items-center justify-between z-10">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-foreground text-background flex items-center justify-center font-bold">
            <Zap size={18} />
          </div>
          <span className="font-semibold text-lg tracking-tight">TempDrop</span>
        </div>
        <nav className="flex items-center gap-4 text-sm font-medium">
          <button className="text-foreground/70 hover:text-foreground transition-colors">How it works</button>
          <button className="px-4 py-2 bg-foreground text-background rounded-full hover:scale-105 active:scale-95 transition-all">
            Receive
          </button>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex-1 flex flex-col items-center justify-center px-4 pt-12 pb-24 z-10 relative">
        {/* Ambient Glow */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-brand/10 rounded-full blur-[100px] -z-10 pointer-events-none" />
        
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="text-center max-w-3xl mx-auto"
        >
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full glass border border-foreground/10 text-sm font-medium mb-6">
            <span className="w-2 h-2 rounded-full bg-brand animate-pulse" />
            End-to-end encrypted
          </div>
          
          <h1 className="text-5xl md:text-7xl font-bold tracking-tight mb-6">
            Share Anything. <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-brand to-cyan-400">Instantly.</span>
          </h1>
          
          <p className="text-lg md:text-xl text-foreground/60 mb-10 max-w-xl mx-auto leading-relaxed">
            No login. No apps. No limits on simplicity. 
            Just drop your files, paste your clipboard, and get a link.
          </p>
        </motion.div>

        {/* Action Area */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="w-full max-w-2xl mx-auto relative group"
        >
          <div className="absolute -inset-1 bg-gradient-to-r from-brand to-cyan-400 rounded-[2rem] blur opacity-20 group-hover:opacity-40 transition duration-1000 group-hover:duration-200" />
          
          <div className="relative bg-card border border-border p-8 md:p-12 rounded-[2rem] shadow-2xl flex flex-col items-center justify-center min-h-[300px] cursor-pointer hover:border-brand/50 transition-colors">
            
            <div className="w-16 h-16 rounded-2xl bg-brand/10 text-brand flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
              <Upload size={32} strokeWidth={1.5} />
            </div>
            
            <h3 className="text-2xl font-semibold mb-2">Click or drag files here</h3>
            <p className="text-foreground/50 mb-6 text-center">
              You can also paste (Ctrl+V) anywhere on this page
            </p>
            
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-foreground text-background font-medium hover:scale-105 active:scale-95 transition-all">
                <FileText size={18} />
                Browse Files
              </button>
              <button className="flex items-center gap-2 px-5 py-2.5 rounded-full glass font-medium hover:bg-foreground/5 transition-colors">
                <Smartphone size={18} />
                Receive
              </button>
            </div>
          </div>
        </motion.div>

        {/* Features Grid */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="grid grid-cols-1 md:grid-cols-3 gap-6 max-w-5xl mx-auto w-full mt-24"
        >
          {[
            { icon: <Zap size={24} />, title: "Lightning Fast", desc: "Peer-to-peer WebRTC ensures your files transfer at maximum network speed." },
            { icon: <Shield size={24} />, title: "Secure & Private", desc: "Files are encrypted and permanently deleted after they expire or are downloaded." },
            { icon: <LinkIcon size={24} />, title: "Universal Access", desc: "Share via short code, QR code, or direct link. Works on any modern device." }
          ].map((feature, i) => (
            <div key={i} className="p-6 rounded-2xl border border-border bg-card/50">
              <div className="w-12 h-12 rounded-xl bg-foreground/5 flex items-center justify-center mb-4 text-brand">
                {feature.icon}
              </div>
              <h4 className="text-lg font-semibold mb-2">{feature.title}</h4>
              <p className="text-foreground/60 text-sm leading-relaxed">{feature.desc}</p>
            </div>
          ))}
        </motion.div>
      </main>

    </div>
  );
}
