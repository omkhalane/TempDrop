import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Link from "next/link";
import Image from "next/image";
import Footer from "@/components/Footer";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "TempDrop | Secure Sharing",
  description: "Industry-grade encrypted file sharing.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#000000" },
    { media: "(prefers-color-scheme: dark)", color: "#000000" },
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex bg-background text-foreground selection:bg-brand selection:text-white overflow-x-hidden">
        
        {/* Left Sidebar Ad Space */}
        <div className="hidden lg:block w-[15vw] border-r border-border bg-[repeating-linear-gradient(45deg,transparent,transparent_15px,rgba(255,255,255,0.02)_15px,rgba(255,255,255,0.02)_30px)] relative overflow-hidden shrink-0">
          {/* Ad content placeholder */}
        </div>

        {/* Main Content Column */}
        <div className="flex-1 flex flex-col min-w-0 min-h-screen bg-background shadow-2xl relative z-10 mx-auto max-w-7xl">
          {/* Global Navigation */}
          <header className="px-6 md:px-8 py-5 flex items-center justify-between border-b border-border bg-background/60 backdrop-blur-xl sticky top-0 z-50">
            <Link href="/" className="flex items-center gap-3 group">
              <div className="w-10 h-10 rounded-xl border border-border bg-black shadow-[0_0_15px_rgba(0,240,255,0.15)] group-hover:border-brand/50 group-hover:shadow-[0_0_20px_rgba(0,240,255,0.3)] transition-all duration-300 flex items-center justify-center p-1.5">
                <Image src="/logo.svg" alt="TempDrop Logo" width={28} height={28} className="group-hover:scale-110 transition-transform" />
              </div>
              <span className="font-bold text-xl tracking-wide text-foreground">TempDrop</span>
            </Link>
            
            <nav className="flex items-center gap-6 md:gap-8 text-sm font-medium">
              <Link href="/about" className="hidden md:block text-foreground/60 hover:text-foreground transition-colors">About</Link>
              <Link href="/contact" className="hidden md:block text-foreground/60 hover:text-foreground transition-colors">Contact</Link>
              <Link href="/donate" className="hidden md:block text-foreground/60 hover:text-foreground transition-colors">Donate</Link>
              <Link href="/room" className="px-4 md:px-5 py-2.5 bg-foreground text-background font-semibold rounded-lg hover:bg-white hover:scale-105 active:scale-95 transition-all duration-300 shadow-[0_0_15px_rgba(255,255,255,0.1)]">
                Open Room
              </Link>
            </nav>
          </header>

          <main className="flex-1 flex flex-col">{children}</main>
          
          <Footer />
        </div>

        {/* Right Sidebar Ad Space */}
        <div className="hidden lg:block w-[15vw] border-l border-border bg-[repeating-linear-gradient(-45deg,transparent,transparent_15px,rgba(255,255,255,0.02)_15px,rgba(255,255,255,0.02)_30px)] relative overflow-hidden shrink-0">
          {/* Ad content placeholder */}
        </div>
      </body>
    </html>
  );
}
