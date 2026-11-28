"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Upload, FileText, Download, Zap, Shield, X, Copy, Check, Type, Image as ImageIcon, Lock, Key } from "lucide-react";
import { useStore } from "@/store/useStore";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";

type Mode = "send" | "receive";
type SendMode = "media" | "text";

export default function Home() {
  const [mode, setMode] = useState<Mode>("send");
  const [sendMode, setSendMode] = useState<SendMode>("media");
  
  // Send States
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [resultCode, setResultCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [textContent, setTextContent] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [expiresAt, setExpiresAt] = useState(0);
  const [now, setNow] = useState(0);
  const fileBytes = files.reduce((n, f) => n + f.size, 0);
  const addFiles = useCallback((incoming: File[]) => {
    setUploadError("");
    setFiles(previous => {
      const combined = [...previous, ...incoming.filter(f => !previous.some(p => p.name===f.name && p.size===f.size && p.lastModified===f.lastModified))];
      if (combined.some(f=>!f.size) || combined.length>10 || combined.reduce((n,f)=>n+f.size,0)>8*1024*1024-160) return previous;
      return combined;
    });
  }, []);
  useEffect(() => { const tick=()=>setNow(Date.now()); tick(); const id=setInterval(tick,1000); return ()=>clearInterval(id); }, []);
  
  // Options
  const [password, setPassword] = useState("");
  const [isEncrypted, setIsEncrypted] = useState(false);
  const [expiration, setExpiration] = useState("300"); // 5 mins default
  
  // Receive States
  const [receiveCode, setReceiveCode] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [receiveError, setReceiveError] = useState<string | null>(null);
  const [metadata, setMetadata] = useState<any | null>(null);
  const [receivePassword, setReceivePassword] = useState("");
  const [requiresPassword, setRequiresPassword] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const { apiUrl, addTransfer } = useStore();

  const handleUpload = async () => {
    if (sendMode === "media" && files.length === 0) return;
    if (sendMode === "text" && !textContent.trim()) return;

    setUploadError("");
    if (password && password.length < 8) { setUploadError("Use at least 8 characters for your password."); return; }
    if (isEncrypted && !password) { setUploadError("Set a password to enable encryption."); return; }
    if (sendMode === "media" && (files.length > 10 || fileBytes > 8 * 1024 * 1024 - 160)) { setUploadError("Choose up to 10 nonempty files, 8 MiB total."); return; }
    setIsUploading(true);
    setUploadProgress(0);
    
    try {
      const formData = new FormData();
      
      let uploadFiles: File[] = [];
      if (sendMode === "media") {
        uploadFiles = [...files];
      } else {
        const blob = new Blob([textContent], { type: "text/plain" });
        uploadFiles = [new File([blob], "message.txt", { type: "text/plain" })];
        formData.append("textContent", "true");
      }

      // Check encryption
      if (password && isEncrypted) {
        const { encryptFile } = await import('@/lib/crypto');
        for (let i = 0; i < uploadFiles.length; i++) {
          const { encryptedBlob, salt, iv } = await encryptFile(uploadFiles[i], password);
          formData.append("encryption", JSON.stringify({ salt, iv }));
          formData.append("file", encryptedBlob, uploadFiles[i].name);
        }
        formData.append("isEncrypted", "true");
      } else {
        for (const file of uploadFiles) {
          formData.append("file", file, file.name);
        }
      }
      
      formData.append("expiration", expiration);
      if (password) {
        formData.append("password", password);
        formData.append("requiresPassword", "true");
      }

      const data = await new Promise<{ code: string; expiresAt: number }>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("POST", `${apiUrl}/api/upload`);
        xhr.timeout = 120000;
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) setUploadProgress(Math.min(99, Math.round(event.loaded / event.total * 100)));
        };
        xhr.onerror = () => reject(new Error("Network unavailable"));
        xhr.ontimeout = () => reject(new Error("Upload timed out"));
        xhr.onload = () => {
          try {
            const result = JSON.parse(xhr.responseText);
            if (xhr.status >= 200 && xhr.status < 300 && result.code) resolve(result);
            else reject(new Error(result.error || "Upload failed"));
          } catch { reject(new Error("Service unavailable; check deployment.")); }
        };
        xhr.send(formData);
      });
      setUploadProgress(100);
      setResultCode(data.code); setExpiresAt(data.expiresAt);
      
      addTransfer({
        code: data.code,
        filename: uploadFiles.length > 1 ? `${uploadFiles.length} files` : uploadFiles[0].name,
        size: uploadFiles.reduce((acc, f) => acc + f.size, 0),
        uploadedAt: Date.now()
      });

    } catch (error) {
      console.error(error);
      setUploadError(error instanceof Error ? error.message : "Failed to upload");
    } finally {
      setTimeout(() => {
        setIsUploading(false);
        setUploadProgress(0);
      }, 500);
    }
  };

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    if (mode === "send" && sendMode === "media") setIsDragging(true);
  }, [mode, sendMode]);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    
    if (mode !== "send" || sendMode !== "media" || isUploading || resultCode) return;

    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length > 0) {
      if (droppedFiles.some(f=>!f.size) || files.length+droppedFiles.length>10 || fileBytes+droppedFiles.reduce((n,f)=>n+f.size,0)>8*1024*1024-160) setUploadError("Choose up to 10 nonempty files within 8 MiB."); else addFiles(droppedFiles);
    }
  }, [mode, sendMode, isUploading, resultCode, files.length, fileBytes, addFiles]);

  // Remove individual file
  const removeFile = (index: number) => {
    setFiles(files.filter((_, i) => i !== index));
  };

  const copyLink = async () => {
    const link = `${window.location.origin}/?code=${resultCode}`;
    try { await navigator.clipboard.writeText(link); } catch { setUploadError("Clipboard unavailable. Copy the displayed code manually."); return; }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("code")?.toUpperCase();
    if (code && /^[A-F0-9]{16}$/.test(code)) { setMode("receive"); setReceiveCode(code); }
  }, []);

  // Receive Logic
  const handleReceive = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!/^[A-F0-9]{16}$/.test(receiveCode)) { setReceiveError("Enter a valid 16-character hexadecimal code."); return; }
    
    setIsSearching(true);
    setReceiveError(null);
    
    try {
      const response = await fetch(`${apiUrl}/api/metadata/${receiveCode}`, {
        method: requiresPassword ? 'POST' : 'GET',
        headers: requiresPassword ? { 'Content-Type': 'application/json' } : {},
        body: requiresPassword ? JSON.stringify({ password: receivePassword }) : undefined
      });
      
      const data = await response.json();

      if (!response.ok) {
        if (data.requiresPassword) {
          setRequiresPassword(true);
          throw new Error(data.error || "Password required");
        }
        throw new Error(data.error || "File not found or expired");
      }
      
      setMetadata(data);
      setRequiresPassword(false);
    } catch (err: any) {
      setReceiveError(err.message);
    } finally {
      setIsSearching(false);
    }
  };

  const handleDownloadFile = async (index: number, fileMeta: any) => {
    setIsDownloading(true);
    try {
      const reqOpts: RequestInit = {
        method: receivePassword ? 'POST' : 'GET',
        headers: receivePassword ? { 'Content-Type': 'application/json' } : {},
        body: receivePassword ? JSON.stringify({ password: receivePassword }) : undefined
      };
      const response = await fetch(`${apiUrl}/api/download/${receiveCode}?index=${index}`, reqOpts);
      
      if (!response.ok) throw new Error("Download failed");
      let blob = await response.blob();
      
      if (metadata.isEncrypted && receivePassword) {
         const { decryptFile } = await import('@/lib/crypto');
         blob = await decryptFile(blob, receivePassword, fileMeta.salt, fileMeta.iv, fileMeta.type);
      }

      if (metadata.textContent && index === 0) {
        const text = await blob.text();
        await navigator.clipboard.writeText(text);
        alert("Text copied to clipboard!");
        setIsDownloading(false);
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = fileMeta.filename;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      alert("Download failed or incorrect encryption password.");
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div 
      className="min-h-screen flex flex-col relative selection:bg-brand selection:text-white"
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      {/* Hidden File Input */}
      <input 
        type="file" 
        multiple
        className="hidden" 
        ref={fileInputRef} 
        onChange={(e) => {
          if (e.target.files) { const selected=Array.from(e.target.files); if(selected.some(f=>!f.size)||files.length+selected.length>10||fileBytes+selected.reduce((n,f)=>n+f.size,0)>8*1024*1024-160) setUploadError("Choose up to 10 nonempty files within 8 MiB."); else addFiles(selected); }
          if (fileInputRef.current) fileInputRef.current.value = '';
        }} 
      />

      {isDragging && (
        <div className="fixed inset-0 z-50 bg-background/80 backdrop-blur-sm flex items-center justify-center border-4 border-dashed border-brand transition-all">
          <div className="text-center p-8 glass rounded-3xl animate-in zoom-in duration-200">
            <Upload className="w-20 h-20 text-brand mx-auto mb-4 animate-bounce" />
            <h2 className="text-3xl font-bold">Drop files to add</h2>
          </div>
        </div>
      )}



      <main className="flex-1 flex flex-col items-center justify-start px-4 pt-12 pb-16 z-10 relative">
        <div className="absolute inset-0 bg-[url('/bg-modern.png')] bg-cover bg-center bg-no-repeat opacity-20 -z-20 pointer-events-none mix-blend-screen" />
        <div className="absolute inset-0 bg-gradient-to-b from-background via-background/90 to-background -z-10 pointer-events-none" />
        
        <div className="text-center mb-8 relative">
          <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <h1 className="text-4xl md:text-6xl font-bold tracking-tight mb-4">
              Share anything.<br/><span className="text-gradient">Keep it temporary.</span>
            </h1>
            <p className="text-foreground/50 text-lg md:text-xl max-w-xl mx-auto font-medium">
              Temporary file and text sharing with optional browser-side encryption.
            </p>
          </motion.div>
        </div>
        {/* Main Send/Receive Toggle */}
        {!resultCode && !isUploading && !metadata && (
          <div className="flex p-1 bg-foreground/5 rounded-2xl mb-10 border border-border">
            <button 
              onClick={() => setMode("send")}
              className={`px-4 sm:px-8 py-3 rounded-xl font-medium transition-all ${mode === "send" ? 'bg-background shadow-md' : 'text-foreground/60 hover:text-foreground'}`}
            >
              Send Securely
            </button>
            <button 
              onClick={() => setMode("receive")}
              className={`px-8 py-3 rounded-xl font-medium transition-all ${mode === "receive" ? 'bg-background shadow-md' : 'text-foreground/60 hover:text-foreground'}`}
            >
              Receive File
            </button>
          </div>
        )}

        <AnimatePresence mode="wait">
          {mode === "send" && !resultCode && !isUploading && (
            <motion.div key="send" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="w-full max-w-2xl mx-auto">
              
              <div className="glass p-5 sm:p-8 rounded-[2rem] shadow-2xl relative overflow-hidden">
                {/* Subtle top border glow */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-1/2 h-[1px] bg-gradient-to-r from-transparent via-brand to-transparent opacity-50" />
                {/* Media vs Text Toggle */}
                <div className="flex flex-wrap gap-2 mb-6 border-b border-border pb-4">
                  <button onClick={() => setSendMode("media")} className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${sendMode === "media" ? 'bg-brand/10 text-brand' : 'hover:bg-foreground/5'}`}>
                    <ImageIcon size={18} /> Media & Files
                  </button>
                  <button onClick={() => setSendMode("text")} className={`flex items-center gap-2 px-4 py-2 rounded-lg font-medium transition-colors ${sendMode === "text" ? 'bg-brand/10 text-brand' : 'hover:bg-foreground/5'}`}>
                    <Type size={18} /> Text Snippet
                  </button>
                </div>

                {sendMode === "media" ? (
                  <div className="space-y-4">
                    <button type="button" 
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full border-2 border-dashed border-border rounded-2xl p-10 flex flex-col items-center justify-center text-center cursor-pointer hover:border-brand/50 hover:bg-brand/5 transition-all min-h-[200px]"
                    >
                      <Upload size={32} className="text-foreground/40 mb-4" />
                      <h3 className="font-semibold text-lg mb-1">Click or drag files here</h3>
                      <p className="text-sm text-foreground/50">Supports all formats • Max 8 MiB total · 10 files</p>
                    </button>
                    <div className="flex justify-between text-xs text-foreground/60"><span>{files.length} / 10 files</span><span>{(fileBytes/1048576).toFixed(2)} / 8 MiB</span></div>
                    <progress className="w-full h-1 accent-brand" max={8388608} value={fileBytes} />

                    {files.length > 0 && (
                      <div className="bg-foreground/5 rounded-2xl p-4 max-h-48 overflow-y-auto space-y-2">
                        {files.map((f, i) => (
                          <div key={i} className="flex items-center justify-between bg-background p-3 rounded-xl border border-border text-sm">
                            <div className="flex items-center gap-3 truncate">
                              <FileText size={16} className="text-brand shrink-0" />
                              <span className="truncate font-medium">{f.name}</span>
                            </div>
                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-foreground/50 text-xs">{(f.size / 1024 / 1024).toFixed(2)} MB</span>
                              <button aria-label={`Remove ${f.name}`} onClick={() => removeFile(i)} className="text-red-500 hover:text-red-600"><X size={16} /></button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <textarea 
                      value={textContent}
                      onChange={(e) => setTextContent(e.target.value)}
                      placeholder="Paste your text or code here..."
                      className="w-full h-64 p-4 rounded-2xl bg-background border border-border focus:border-brand outline-none resize-none font-mono text-sm"
                      maxLength={100000}
                    />
                    <div className="text-right text-xs text-foreground/40 font-mono">
                      {textContent.length} / 100,000 chars
                    </div>
                  </div>
                )}

                {/* Options Section */}
                <div className="mt-8 space-y-4 bg-foreground/5 p-5 rounded-2xl">
                  <div className="flex items-center gap-2 mb-2 font-semibold text-sm">
                    <Shield size={16} /> Security & Options
                  </div>
                  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-medium text-foreground/60 mb-1 block">Visibility Time</label>
                      <select 
                        value={expiration} onChange={(e) => setExpiration(e.target.value)}
                        className="w-full p-3 rounded-xl bg-background border border-border outline-none text-sm"
                      >
                        <option value="300">5 Minutes (Default)</option>
                        <option value="600">10 Minutes</option>
                        <option value="1800">30 Minutes</option>
                        <option value="3600">1 Hour</option>
                        <option value="43200">12 Hours</option>
                        <option value="86400">24 Hours (Max)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-medium text-foreground/60 mb-1 block">Password Protect</label>
                      <input 
                        type="password" placeholder="Optional · 8+ characters" value={password} maxLength={128} onChange={(e) => { setPassword(e.target.value); if (!e.target.value) setIsEncrypted(false); }}
                        className="w-full p-3 rounded-xl bg-background border border-border outline-none text-sm"
                      />
                    </div>
                  </div>

                  {password && (
                    <label className="flex items-center gap-2 text-sm text-foreground/80 cursor-pointer p-3 bg-brand/10 border border-brand/20 rounded-xl mt-2">
                      <input type="checkbox" checked={isEncrypted} onChange={(e) => setIsEncrypted(e.target.checked)} className="rounded" />
                      <Key size={16} className="text-brand" />
                      Enable Confidential Mode (Client-side AES-GCM Encryption)
                    </label>
                  )}
                </div>

                {uploadError && <p role="alert" className="mt-4 text-sm text-red-400">{uploadError}</p>}
                <button 
                  onClick={handleUpload}
                  disabled={(sendMode === "media" ? files.length === 0 : !textContent.trim()) || (password.length>0 && password.length<8)}
                  className="w-full mt-6 py-4 rounded-xl bg-foreground text-background font-bold hover:opacity-90 disabled:opacity-50 transition-all text-lg"
                >
                  Send transfer
                </button>
              </div>
            </motion.div>
          )}

          {mode === "receive" && !metadata && (
             <motion.div key="receive" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="w-full max-w-md mx-auto">
                <div className="bg-card border border-border p-8 rounded-[2rem] shadow-xl text-center">
                  <Download className="w-12 h-12 mx-auto mb-4 text-foreground/80" />
                  <h2 className="text-2xl font-bold mb-6">Receive File</h2>
                  
                  <form onSubmit={handleReceive} className="space-y-4">
                    <input 
                      type="text" value={receiveCode} onChange={(e) => { setReceiveCode(e.target.value.toUpperCase().replace(/[^A-F0-9]/g,"")); setReceiveError(null); setRequiresPassword(false); setReceivePassword(""); }}
                      placeholder="ENTER 16-CHARACTER CODE" maxLength={16}
                      className="w-full text-center text-base sm:text-lg font-bold tracking-wide p-4 rounded-xl bg-background border border-border focus:border-brand outline-none uppercase"
                    />
                    
                    {requiresPassword && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }}>
                        <input 
                          type="password" maxLength={128} value={receivePassword} onChange={(e) => setReceivePassword(e.target.value)}
                          placeholder="Password Required"
                          className="w-full text-center p-4 rounded-xl bg-background border border-border focus:border-brand outline-none"
                        />
                      </motion.div>
                    )}

                    {receiveError && <p className="text-red-500 text-sm font-medium">{receiveError}</p>}
                    
                    <button type="submit" disabled={isSearching || !/^[A-F0-9]{16}$/.test(receiveCode)} className="w-full py-4 rounded-xl bg-foreground text-background font-bold disabled:opacity-50">
                      {isSearching ? "Searching..." : requiresPassword ? "Unlock" : "Find File"}
                    </button>
                  </form>
                </div>
             </motion.div>
          )}

          {/* Uploading State */}
          {isUploading && (
            <motion.div key="uploading" className="w-full max-w-md mx-auto bg-card border border-border p-8 rounded-[2rem] shadow-2xl text-center">
              <h2 className="text-2xl font-bold mb-6">Uploading & Encrypting...</h2>
              <div className="w-full h-3 bg-foreground/10 rounded-full overflow-hidden mb-4">
                <motion.div className="h-full bg-brand" animate={{ width: `${uploadProgress}%` }} />
              </div>
              <p className="text-foreground/60 font-medium">{uploadProgress}% Complete</p>
            </motion.div>
          )}

          {/* Upload Result State */}
          {resultCode && (
            <motion.div key="result" className="w-full max-w-xl mx-auto bg-card border border-border p-8 md:p-10 rounded-[2rem] shadow-2xl relative text-center">
              <button onClick={() => { setResultCode(null); setFiles([]); setTextContent(""); setUploadError(""); setPassword(""); setIsEncrypted(false); }} className="absolute top-6 right-6 text-foreground/40 hover:text-foreground">
                <X size={24} />
              </button>
              <div className="w-16 h-16 rounded-full bg-green-500/10 text-green-500 flex items-center justify-center mx-auto mb-4">
                <Check size={32} strokeWidth={2.5} />
              </div>
              <h2 className="text-3xl font-bold mb-2">Ready to share</h2>
              {expiresAt>0 && <p className="mb-3 text-sm text-brand">{now>=expiresAt ? "Expired" : `Expires in ${Math.ceil((expiresAt-now)/60000)} min`}</p>}
              {uploadError && <p role="alert" className="text-sm text-red-400">{uploadError}</p>}
              <p className="text-foreground/60 text-sm mb-8">Share the code or QR link. Access ends at the expiry time.</p>
              
              <div className="flex flex-col md:flex-row gap-8 items-center justify-center bg-foreground/5 p-6 rounded-2xl mb-6">
                <div className="flex-1">
                  <p className="text-sm text-foreground/60 font-medium mb-2 uppercase tracking-wider">Share Code</p>
                  <div className="text-xl sm:text-2xl break-all font-black tracking-wider text-brand font-mono mb-4">{resultCode}</div>
                  <button onClick={copyLink} className="flex items-center gap-2 justify-center w-full py-3 rounded-xl bg-background border border-border hover:border-brand font-medium">
                    {copied ? <Check size={18} className="text-green-500" /> : <Copy size={18} />} {copied ? "Copied Link!" : "Copy Direct Link"}
                  </button>
                </div>
                <div className="hidden md:block w-px h-32 bg-border" />
                <div className="bg-white p-3 rounded-xl shadow-sm">
                  <QRCodeSVG value={`${typeof window !== 'undefined' ? window.location.origin : ''}?code=${resultCode}`} size={120} level="Q" />
                </div>
              </div>

              {/* Uploaded Files Summary */}
              {sendMode === "media" && files.length > 0 && (
                <div className="text-left bg-foreground/5 p-4 rounded-xl max-h-40 overflow-y-auto">
                  <h4 className="font-semibold text-sm mb-3">Included Files ({files.length})</h4>
                  <div className="space-y-2">
                    {files.map((f, i) => (
                      <div key={i} className="flex items-center gap-3 text-sm bg-background p-2 rounded-lg border border-border">
                        <FileText size={16} className="text-brand shrink-0" />
                        <span className="truncate flex-1">{f.name}</span>
                        <span className="text-foreground/50 text-xs shrink-0">{(f.size / 1024 / 1024).toFixed(2)} MB</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* Download View */}
          {metadata && (
             <motion.div key="download_view" className="w-full max-w-2xl mx-auto bg-card border border-border p-8 rounded-[2rem] shadow-2xl">
                <button onClick={() => { setMetadata(null); setReceiveCode(""); setReceivePassword(""); setRequiresPassword(false); }} className="mb-6 flex items-center gap-2 text-sm font-medium text-foreground/60 hover:text-foreground">
                  <X size={16} /> Close Viewer
                </button>
                
                <h2 className="text-2xl font-bold mb-6">
                  {metadata.textContent ? "Secure Text Snippet" : `Shared Files (${metadata.files.length})`}
                </h2>

                {metadata.textContent ? (
                  <div className="bg-foreground/5 p-6 rounded-2xl text-center">
                    <Type size={48} className="mx-auto mb-4 text-foreground/40" />
                    <p className="mb-6 text-foreground/60">This is a secure text snippet. Copy it directly to your clipboard.</p>
                    <button 
                      onClick={() => handleDownloadFile(0, metadata.files[0])}
                      disabled={isDownloading}
                      className="w-full py-4 rounded-xl bg-brand text-white font-bold flex justify-center items-center gap-2 disabled:opacity-50"
                    >
                      {isDownloading ? "Decrypting..." : <><Copy size={20} /> Copy to Clipboard</>}
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 max-h-96 overflow-y-auto pr-2">
                    {metadata.files.map((f: any, i: number) => (
                      <div key={i} className="flex items-center justify-between p-4 bg-background border border-border rounded-xl">
                        <div className="flex items-center gap-3 min-w-0">
                          <FileText size={20} className="text-brand shrink-0" />
                          <div className="truncate">
                            <p className="font-medium truncate">{f.filename}</p>
                            <p className="text-xs text-foreground/50">{(f.size / 1024 / 1024).toFixed(2)} MB</p>
                          </div>
                        </div>
                        <button 
                          onClick={() => handleDownloadFile(i, f)}
                          disabled={isDownloading}
                          className="px-4 py-2 rounded-lg bg-foreground text-background text-sm font-medium flex items-center gap-2 shrink-0 disabled:opacity-50"
                        >
                          <Download size={16} /> Download
                        </button>
                      </div>
                    ))}
                  </div>
                )}
             </motion.div>
          )}

        </AnimatePresence>
      </main>
    </div>
  );
}
