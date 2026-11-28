import type {Metadata,Viewport} from "next";
import "./globals.css";
import Link from "next/link";
import Image from "next/image";
import Footer from "@/components/Footer";
import {AppPreferences} from "@/components/AppPreferences";
import {WorkspaceNav,MobileNav} from "@/components/WorkspaceNav";
export const metadata:Metadata={title:{default:"TempDrop — Temporary sharing",template:"%s | TempDrop"},description:"Share files, text and temporary rooms. No account required.",manifest:"/manifest.webmanifest",metadataBase:new URL("https://tempdrop.om-khalane-dev.workers.dev")};
export const viewport:Viewport={themeColor:"#0b1015"};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="en"><body><a className="td-skip" href="#main-content">Skip to main content</a><div className="td-site"><header className="td-header"><Link href="/" className="td-brand"><Image src="/logo.svg" alt="" width={32} height={32}/><span>TempDrop</span></Link><WorkspaceNav/></header><main id="main-content" tabIndex={-1} className="td-main">{children}</main><Footer/><AppPreferences/><MobileNav/></div></body></html>;}
