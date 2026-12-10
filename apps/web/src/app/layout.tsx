import type { Metadata, Viewport } from "next";
import "./globals.css";
import AppShell from "@/components/AppShell";
export const metadata: Metadata = { title: "Kelira — Video, without the noise", description: "Discover videos, follow creators, and find your next favorite on Kelira.", applicationName: "Kelira" };
export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#0c0e10", viewportFit: "cover", colorScheme: "dark" };
const INTRO_SCRIPT = "try{var k=\"kelira_intro\";if(sessionStorage.getItem(k)){document.documentElement.dataset.intro=\"skip\"}else{sessionStorage.setItem(k,\"1\")}}catch(e){}";
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="id"><head><script dangerouslySetInnerHTML={{ __html: INTRO_SCRIPT }} /></head><body><div className="intro" aria-hidden="true"><div className="intro-logo"><span className="brand-mark"><svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" /></svg></span><span>kelira</span></div></div><AppShell>{children}</AppShell></body></html>; }
