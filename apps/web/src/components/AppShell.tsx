"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, Suspense, useContext, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import { Compass, Flame, Home, Library, ListVideo, LogIn, LogOut, Menu, Play, Plus, Search, ShieldCheck, UploadCloud, Video, X } from "lucide-react";
import { API, messageFrom } from "@/lib/api";
import type { User } from "@/lib/api";

type AppContextValue = { user: User | null; token: string; startUpload: () => void; openAuth: () => void };
const AppContext = createContext<AppContextValue>({ user: null, token: "", startUpload: () => undefined, openAuth: () => undefined });
export const useApp = () => useContext(AppContext);

const UPLOAD_TYPES = ["video/mp4", "video/quicktime", "video/webm"];
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024 * 1024;

function SearchBox() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const q = pathname === "/search" ? (params.get("q") ?? "") : "";
  const inputRef = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(q);

  useEffect(() => { if (document.activeElement !== inputRef.current) setValue(q); }, [q]);
  useEffect(() => {
    if (pathname !== "/search" || value.trim() === q.trim()) return;
    const id = window.setTimeout(() => router.replace(value.trim() ? `/search?q=${encodeURIComponent(value.trim())}` : "/search"), 300);
    return () => window.clearTimeout(id);
  }, [value, q, pathname, router]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = value.trim();
    router.push(term ? `/search?q=${encodeURIComponent(term)}` : "/search");
  }
  return (
    <form className="search-wrap" role="search" onSubmit={submit}>
      <Search size={17} />
      <input ref={inputRef} type="search" enterKeyHint="search" value={value} onChange={(event) => setValue(event.target.value)} placeholder="Search videos and creators..." aria-label="Search videos" />
    </form>
  );
}

function NavLink({ href, active, icon, label }: { href: string; active: boolean; icon: ReactNode; label: string }) {
  return <Link className={`nav-item${active ? " active" : ""}`} href={href} aria-current={active ? "page" : undefined}>{icon}<span className="nav-text">{label}</span></Link>;
}
export default function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [registerMode, setRegisterMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pendingUploadId, setPendingUploadId] = useState("");
  const [compact, setCompact] = useState(false);

  useEffect(() => {
    const savedToken = window.localStorage.getItem("kelira_token");
    const savedUser = window.localStorage.getItem("kelira_user");
    if (!savedToken || !savedUser) return;
    let cachedUser: User;
    try {
      cachedUser = JSON.parse(savedUser) as User;
      setToken(savedToken);
      setUser(cachedUser);
    } catch {
      window.localStorage.removeItem("kelira_token");
      window.localStorage.removeItem("kelira_user");
      return;
    }
    if (!API) return;
    const controller = new AbortController();
    void fetch(`${API}/v1/auth/me`, { headers: { Authorization: `Bearer ${savedToken}` }, cache: "no-store", signal: controller.signal })
      .then(async (response) => {
        if (response.status === 401) {
          window.localStorage.removeItem("kelira_token");
          window.localStorage.removeItem("kelira_user");
          setToken("");
          setUser(null);
          return;
        }
        if (!response.ok) throw new Error("Could not verify the saved session.");
        const data = await response.json() as { user?: User };
        if (!data.user?.id) throw new Error("The session response was invalid.");
        setUser(data.user);
        window.localStorage.setItem("kelira_user", JSON.stringify(data.user));
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) setError(messageFrom(cause));
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!authOpen && !uploadOpen && !accountOpen) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") { setAuthOpen(false); setUploadOpen(false); setAccountOpen(false); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [authOpen, uploadOpen, accountOpen]);

  useEffect(() => { if (!notice) return; const id = window.setTimeout(() => setNotice(""), 6000); return () => window.clearTimeout(id); }, [notice]);

  const isCreator = user?.role === "CREATOR" || user?.role === "ADMIN";

  async function becomeCreator() {
    if (!API) { setError("Kelira API URL is not configured for this deployment."); return; }
    if (!token || !user) { setAuthOpen(true); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API}/v1/auth/become-creator`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not activate creator account");
      const nextUser = { ...user, role: data.role as string };
      setUser(nextUser); window.localStorage.setItem("kelira_user", JSON.stringify(nextUser));
      setNotice("Creator tools are now enabled.");
    } catch (cause) { setError(messageFrom(cause)); }
    finally { setBusy(false); }
  }

  const startUpload = () => { if (isCreator) setUploadOpen(true); else void becomeCreator(); };
  const openAuth = () => { setError(""); setAuthOpen(true); };

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!API) { setError("Kelira API URL is not configured for this deployment."); return; }
    setBusy(true); setError(""); setNotice("");
    const form = new FormData(event.currentTarget);
    const payload = registerMode
      ? { email: String(form.get("email")), password: String(form.get("password")), handle: String(form.get("handle")), displayName: String(form.get("displayName")) }
      : { email: String(form.get("email")), password: String(form.get("password")) };
    try {
      const response = await fetch(`${API}/v1/auth/${registerMode ? "register" : "login"}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Authentication failed");
      setToken(data.token); setUser(data.user);
      window.localStorage.setItem("kelira_token", data.token);
      window.localStorage.setItem("kelira_user", JSON.stringify(data.user));
      setAuthOpen(false); setNotice(`Welcome, ${data.user.displayName}.`);
    } catch (cause) { setError(messageFrom(cause)); }
    finally { setBusy(false); }
  }

  async function submitUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!API) { setError("Kelira API URL is not configured for this deployment."); return; }
    setBusy(true); setError(""); setNotice("");
    const form = new FormData(event.currentTarget);
    const file = form.get("video") as File | null;
    if (!file || !file.size) { setError("Choose a video file first."); setBusy(false); return; }
    if (!UPLOAD_TYPES.includes(file.type)) { setError("Unsupported file type. Use MP4, QuickTime (MOV), or WebM."); setBusy(false); return; }
    if (file.size > MAX_UPLOAD_BYTES) { setError("Maximum upload size is 5 GB."); setBusy(false); return; }
    try {
      const intentResponse = await fetch(`${API}/v1/videos/upload-intent`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: String(form.get("title")), description: String(form.get("description") || ""), contentType: file.type, allowDownload: false, fileSize: file.size })
      });
      const intent = await intentResponse.json();
      if (!intentResponse.ok) throw new Error(intent.error || "Could not start upload");
      const putResponse = await fetch(intent.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
      if (!putResponse.ok) throw new Error(`Storage upload failed (${putResponse.status}). Check bucket CORS and upload URL configuration.`);
      const completeResponse = await fetch(`${API}/v1/videos/${intent.videoId}/complete-upload`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      const complete = await completeResponse.json();
      if (!completeResponse.ok) { if (completeResponse.status === 503) setPendingUploadId(intent.videoId); throw new Error(complete.error || "Upload was received but could not be queued"); }
      setPendingUploadId(""); setUploadOpen(false); setNotice("Upload received. Your video is processing and will appear after transcoding.");
    } catch (cause) { setError(messageFrom(cause)); }
    finally { setBusy(false); }
  }

  async function retryProcessing() {
    if (!API || !token || !pendingUploadId) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API}/v1/videos/${pendingUploadId}/complete-upload`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not retry video processing.");
      setPendingUploadId(""); setUploadOpen(false); setNotice("Processing has been queued. Your video will appear after transcoding.");
    } catch (cause) { setError(messageFrom(cause)); }
    finally { setBusy(false); }
  }

  function logout() {
    window.localStorage.removeItem("kelira_token"); window.localStorage.removeItem("kelira_user");
    setToken(""); setUser(null); setAccountOpen(false); setNotice("You have been signed out.");
  }
  const accountAction = () => { if (user) setAccountOpen(true); else openAuth(); };
  const context = useMemo<AppContextValue>(() => ({ user, token, startUpload, openAuth }), [user, token]); // eslint-disable-line react-hooks/exhaustive-deps
  const onHome = pathname === "/";
  const onSearch = pathname.startsWith("/search");

  return (
    <AppContext.Provider value={context}>
      <div className="shell">
        <header className="topbar">
          <button className="icon-button menu-toggle" onClick={() => setCompact((value) => !value)} aria-label={compact ? "Expand sidebar" : "Collapse sidebar"} aria-expanded={!compact}><Menu size={20} /></button>
          <Link className="brand" href="/" aria-label="Kelira home"><span className="brand-mark"><Play size={17} fill="currentColor" strokeWidth={0} /></span><span>kelira</span></Link>
          <Suspense fallback={<div className="search-wrap" />}><SearchBox /></Suspense>
          <div className="top-actions">
            {user
              ? <button className="account-button" onClick={accountAction} aria-label="Account"><span className="avatar">{user.displayName.slice(0, 1).toUpperCase()}</span></button>
              : <button className="account-button" onClick={accountAction}><LogIn size={17} /> Sign in</button>}
          </div>
        </header>
        <div className={`layout${compact ? " compact" : ""}`}>
          <aside className="sidebar" aria-label="Primary">
            <div className="nav-label">DISCOVER</div>
            <NavLink href="/" active={onHome} icon={<Home size={18} />} label="Home" />
            <NavLink href="/search" active={onSearch} icon={<Compass size={18} />} label="Explore" />
            <NavLink href="/trending" active={pathname.startsWith("/trending")} icon={<Flame size={18} />} label="Trending" />
            <div className="nav-label">YOUR SPACE</div>
            <NavLink href="/library" active={pathname === "/library"} icon={<Library size={18} />} label="Library" />
            <NavLink href="/playlists" active={pathname.startsWith("/playlists")} icon={<ListVideo size={18} />} label="Playlists" />
            <div className="nav-label">CREATE</div>
            <NavLink href="/studio" active={pathname.startsWith("/studio")} icon={<Video size={18} />} label="Creator Studio" />
            {user?.role === "ADMIN" && <NavLink href="/moderation" active={pathname.startsWith("/moderation")} icon={<ShieldCheck size={18} />} label="Moderation" />}
            <div className="sidebar-note"><ShieldCheck size={17} style={{ verticalAlign: "middle", marginRight: 6 }} /> A calmer place for videos. No ads, no subscriptions — just creators and their work.</div>
          </aside>
          <main className="main" id="main">{children}</main>
        </div>
        <nav className="bottom-nav" aria-label="Primary">
          <Link className={onHome ? "active" : ""} href="/"><Home size={19} />Home</Link>
          <Link className={pathname.startsWith("/trending") ? "active" : ""} href="/trending"><Flame size={19} />Trending</Link>
          <Link className={pathname === "/library" ? "active" : ""} href="/library"><Library size={19} />Library</Link>
          <Link className={pathname.startsWith("/playlists") ? "active" : ""} href="/playlists"><ListVideo size={19} />Playlists</Link>
          <Link className={pathname.startsWith("/studio") ? "active" : ""} href="/studio"><Plus size={19} />Studio</Link>
          {user?.role === "ADMIN" && <Link className={pathname.startsWith("/moderation") ? "active" : ""} href="/moderation"><ShieldCheck size={19} />Review</Link>}
          <button onClick={accountAction}><LogIn size={19} />{user ? "Account" : "Sign in"}</button>
        </nav>

        <div className="toasts" aria-live="polite">
          {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15} /></button></div>}
          {error && <div className="error-banner" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss"><X size={15} /></button></div>}
        </div>

        {authOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button className="modal-close" onClick={() => setAuthOpen(false)} aria-label="Close"><X size={19} /></button><div className="eyebrow">WELCOME TO KELIRA</div><h2 id="auth-title">{registerMode ? "Create your account" : "Sign in"}</h2><p className="modal-description">Your account lets you publish videos.</p><form onSubmit={submitAuth}>{registerMode && <><label>Display name<input name="displayName" required minLength={1} maxLength={60} /></label><label>Username<input name="handle" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" /></label></>}<label>Email<input name="email" type="email" required maxLength={254} /></label><label>Password<input name="password" type="password" required minLength={registerMode ? 10 : 1} maxLength={128} /></label><button className="primary-button" disabled={busy}>{busy ? "Please wait…" : registerMode ? "Create account" : "Sign in"}</button></form><button className="switch-mode" onClick={() => { setRegisterMode(!registerMode); setError(""); }}>{registerMode ? "Already have an account? Sign in" : "New to Kelira? Create account"}</button></section></div>}

        {uploadOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setUploadOpen(false); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="upload-title"><button className="modal-close" onClick={() => setUploadOpen(false)} aria-label="Close"><X size={19} /></button><div className="eyebrow">CREATOR STUDIO</div><h2 id="upload-title">Upload a video</h2><p className="modal-description">MP4, QuickTime, or WebM · maximum 5 GB.</p><form onSubmit={submitUpload}><label>Video title<input name="title" required minLength={1} maxLength={120} /></label><label>Description<textarea name="description" maxLength={5000} rows={3} /></label><label className="file-picker"><UploadCloud size={20} /> Choose video file<input name="video" type="file" accept="video/mp4,video/quicktime,video/webm" required /></label><button className="primary-button" disabled={busy}>{busy ? "Uploading video…" : "Upload and process"}</button>{pendingUploadId && <button className="secondary-button" type="button" disabled={busy} onClick={() => void retryProcessing()}>{busy ? "Retrying…" : "Retry processing existing upload"}</button>}</form></section></div>}

        {accountOpen && user && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAccountOpen(false); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="account-title"><button className="modal-close" onClick={() => setAccountOpen(false)} aria-label="Close"><X size={19} /></button><div className="eyebrow">ACCOUNT</div><h2 id="account-title">{user.displayName}</h2><p className="modal-description">@{user.handle} · {user.email}<br />Role: {user.role.toLowerCase()}</p><button className="secondary-button" onClick={logout}><LogOut size={16} /> Sign out</button></section></div>}
      </div>
    </AppContext.Provider>
  );
}
