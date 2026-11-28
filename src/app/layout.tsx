import type {Metadata,Viewport} from "next";
import "./globals.css";
import Link from "next/link";
import Image from "next/image";
import Footer from "@/components/Footer";
import {AppPreferences} from "@/components/AppPreferences";
export const metadata:Metadata={title:{default:"TempDrop — Temporary sharing",template:"%s | TempDrop"},description:"Share files, text and temporary rooms. No account required.",manifest:"/manifest.webmanifest",metadataBase:new URL("https://tempdrop.om-khalane-dev.workers.dev")};
export const viewport:Viewport={themeColor:"#0b1015"};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="en"><body><a className="td-skip" href="#main-content">Skip to main content</a><div className="td-site"><header className="td-header"><Link href="/" className="td-brand"><Image src="/logo.svg" alt="" width={32} height={32}/><span>TempDrop</span></Link><nav aria-label="Main navigation"><Link href="/">Share</Link><Link href="/direct">Direct</Link><Link href="/secret">Secrets</Link><Link href="/room">Rooms</Link><Link href="/transfers">Transfers</Link><Link href="/requests">Requests</Link><Link href="/snippets">Snippets</Link><Link href="/status">Status</Link><a className="td-github" href="https://github.com/omkhalane/TempDrop">GitHub</a></nav></header><main id="main-content" tabIndex={-1} className="td-main">{children}</main><Footer/><AppPreferences/></div></body></html>;}
