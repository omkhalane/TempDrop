"use client";

import Link from "next/link";
import Image from "next/image";
import { Shield, Lock, ExternalLink } from "lucide-react";

export default function Footer() {
  return (
    <footer className="border-t border-border bg-[#050505] pt-16 pb-8 px-8 mt-auto z-50 relative overflow-hidden">
      {/* Subtle background glow */}
      <div className="absolute bottom-0 left-1/2 -translate-x-1/2 w-[800px] h-[200px] bg-brand/5 blur-[100px] rounded-full pointer-events-none -z-10" />

      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12 mb-12">
          
          {/* Brand Column */}
          <div className="md:col-span-2 space-y-4">
            <Link href="/" className="flex items-center gap-3 group w-fit">
              <div className="w-8 h-8 rounded border border-border bg-black shadow-[0_0_10px_rgba(0,240,255,0.1)] flex items-center justify-center p-1.5 transition-all group-hover:border-brand/50">
                <Image src="/logo.svg" alt="TempDrop Logo" width={24} height={24} className="group-hover:scale-110 transition-transform" />
              </div>
              <span className="font-bold text-xl tracking-wide text-foreground">TempDrop</span>
            </Link>
            <p className="text-foreground/50 text-sm max-w-sm leading-relaxed">
              Industry-grade ephemeral file sharing. Temporary sharing. optional client-side encryption architecture designed for maximum security collaboration.
            </p>
            <div className="flex items-center gap-4 text-brand/70 text-xs font-mono uppercase tracking-widest pt-4">
              <span className="flex items-center gap-1"><Shield size={14} /> Audited</span>
              <span className="flex items-center gap-1"><Lock size={14} /> AES-256-GCM</span>
            </div>
          </div>

          {/* Links Column 1 */}
          <div className="space-y-4">
            <h4 className="font-bold text-foreground tracking-widest uppercase text-sm mb-6">Navigation</h4>
            <nav className="flex flex-col gap-3 text-sm text-foreground/60 font-medium">
              <Link href="/" className="hover:text-brand transition-colors w-fit">Home</Link>
              <Link href="/room" className="hover:text-brand transition-colors w-fit">Open Room</Link>
              <Link href="/about" className="hover:text-brand transition-colors w-fit">About Us</Link>
              <Link href="/contact" className="hover:text-brand transition-colors w-fit">Secure Contact</Link>
              <Link href="/donate" className="hover:text-brand transition-colors w-fit">Donate</Link>
            </nav>
          </div>

          {/* Links Column 2 */}
          <div className="space-y-4">
            <h4 className="font-bold text-foreground tracking-widest uppercase text-sm mb-6">Resources</h4>
            <nav className="flex flex-col gap-3 text-sm text-foreground/60 font-medium">
              <a href="#" className="hover:text-brand transition-colors flex items-center gap-1 w-fit">
                GitHub <ExternalLink size={12} />
              </a>
              <a href="#" className="hover:text-brand transition-colors flex items-center gap-1 w-fit">
                Privacy Policy <ExternalLink size={12} />
              </a>
              <a href="#" className="hover:text-brand transition-colors flex items-center gap-1 w-fit">
                Terms of Service <ExternalLink size={12} />
              </a>
              <a href="#" className="hover:text-brand transition-colors flex items-center gap-1 w-fit">
                Security Architecture <ExternalLink size={12} />
              </a>
            </nav>
          </div>

        </div>

        <div className="pt-8 border-t border-border/50 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-foreground/40 text-xs font-mono uppercase tracking-widest">
            © {new Date().getFullYear()} TempDrop Secure Systems. All rights reserved.
          </p>
          <div className="flex gap-4">
            {/* Social or extra links could go here */}
            <div className="w-2 h-2 rounded-full bg-brand animate-pulse" title="Systems Operational" />
          </div>
        </div>
      </div>
    </footer>
  );
}
