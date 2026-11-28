import type {Metadata,Viewport} from "next";
import "./globals.css";
import Link from "next/link";
import Image from "next/image";
import Footer from "@/components/Footer";
import {AppPreferences} from "@/components/AppPreferences";
import {WorkspaceNav,MobileNav} from "@/components/WorkspaceNav";
export const metadata:Metadata={title:{default:"ZeroDrop — Share instantly. Built to expire.",template:"%s | ZeroDrop"},description:"Share files, media, secrets and temporary rooms. Direct device transfers, no account required.",applicationName:"ZeroDrop",openGraph:{title:"ZeroDrop — Share instantly. Built to expire.",description:"Temporary files, direct transfers, encrypted secrets and rooms. No account required.",type:"website",images:[{url:"/brand/og.png",width:1200,height:630,alt:"ZeroDrop — temporary sharing"}]},twitter:{card:"summary_large_image",title:"ZeroDrop",description:"Share instantly. Built to expire.",images:["/brand/og.png"]},manifest:"/manifest.webmanifest",metadataBase:new URL("https://tempdrop.om-khalane-dev.workers.dev")};
export const viewport:Viewport={themeColor:"#05070a"};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="en"><body><a className="td-skip" href="#main-content">Skip to main content</a><div className="td-site"><header className="td-header"><Link prefetch={false} href="/" className="td-brand"><Image src="/logo.svg" alt="" width={32} height={32}/><span>ZeroDrop</span></Link><WorkspaceNav/></header><main id="main-content" tabIndex={-1} className="td-main">{children}</main><Footer/><AppPreferences/><MobileNav/></div></body></html>;}
