"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { FormEvent } from "react";
import { Bell, Bookmark, Compass, Flame, Home, Library, ListVideo, LogIn, LogOut, Play, Plus, Search, ShieldCheck, UploadCloud, Video, X } from "lucide-react";

type VideoItem = {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  creator: { handle: string; displayName: string };
};
type User = { id: string; email: string; handle: string; displayName: string; role: string };
const API = (process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "development" ? "http://localhost:4000" : "")).replace(/\/$/, "");
function duration(seconds: number | null) {
  if (!seconds) return "—";
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}
function messageFrom(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

function VideoPlayer({ src, title, onClose }: { src: string; title: string; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playerError, setPlayerError] = useState("");
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    let disposed = false;
    let destroy: (() => void) | undefined;
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.src = src;
    } else {
      void import("hls.js").then(({ default: Hls }) => {
        if (disposed) return;
        if (!Hls.isSupported()) { setPlayerError("This browser cannot play HLS video."); return; }
        const hls = new Hls({ enableWorker: true, lowLatencyMode: false });
        destroy = () => hls.destroy();
        hls.loadSource(src);
        hls.attachMedia(video);
        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (data.fatal) setPlayerError("Playback failed. The video may be unavailable or its stream has an error.");
        });
      }).catch(() => setPlayerError("The video player could not be loaded."));
    }
    return () => { disposed = true; destroy?.(); video.pause(); video.removeAttribute("src"); video.load(); };
  }, [src]);
  return <div className="modal-backdrop player-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="player-modal" role="dialog" aria-modal="true" aria-label={title}><div className="player-title">{title}</div>
      <button className="modal-close player-close" onClick={onClose} aria-label="Close player"><X size={19} /></button>
      <video ref={videoRef} controls autoPlay playsInline />
      {playerError && <p className="player-error">{playerError}</p>}
    </section>
  </div>;
}

export default function HomePage() {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [registerMode, setRegisterMode] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [selectedVideo, setSelectedVideo] = useState<VideoItem | null>(null);
  const [playbackUrl, setPlaybackUrl] = useState("");
  const [playbackLoading, setPlaybackLoading] = useState(false);

  useEffect(() => {
    const savedToken = window.localStorage.getItem("kelira_token");
    const savedUser = window.localStorage.getItem("kelira_user");
    if (savedToken && savedUser) {
      try { setToken(savedToken); setUser(JSON.parse(savedUser) as User); }
      catch { window.localStorage.removeItem("kelira_token"); window.localStorage.removeItem("kelira_user"); }
    }
  }, []);

  const loadVideos = useCallback(async () => {
    setLoading(true);
    if (!API) { setApiError("Kelira API URL is not configured. Set NEXT_PUBLIC_API_URL in the web deployment settings."); setLoading(false); return; }
    setApiError("");
    try {
      const response = await fetch(`${API}/v1/videos`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Video service returned ${response.status}`);
      const data = await response.json() as VideoItem[];
      setVideos(Array.isArray(data) ? data : []);
    } catch {
      setApiError(`Cannot connect to Kelira API at ${API}. Check NEXT_PUBLIC_API_URL and make sure the API is online.`);
    } finally { setLoading(false); }
  }, []);
  useEffect(() => { void loadVideos(); }, [loadVideos]);

  const filtered = useMemo(() => videos.filter((video) => {
    const text = `${video.title} ${video.description} ${video.creator.displayName} ${video.creator.handle}`.toLowerCase();
    return text.includes(query.toLowerCase());
  }), [videos, query]);

  async function openVideo(video: VideoItem) {
    if (!API) { setError("Kelira API URL is not configured for this deployment."); return; }
    setPlaybackLoading(true); setError("");
    try {
      const response = await fetch(`${API}/v1/videos/${video.id}/playback`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Playback is unavailable");
      setSelectedVideo(video);
      setPlaybackUrl(data.playbackUrl.startsWith("http") ? data.playbackUrl : `${API}${data.playbackUrl}`);
    } catch (cause) { setError(messageFrom(cause)); }
    finally { setPlaybackLoading(false); }
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!API) { setError("Kelira API URL is not configured for this deployment."); return; } setBusy(true); setError(""); setNotice("");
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

  async function becomeCreator() {
    if (!API) { setError("Kelira API URL is not configured for this deployment."); return; }
    if (!token) { setAuthOpen(true); return; }
    setBusy(true); setError("");
    try {
      const response = await fetch(`${API}/v1/auth/become-creator`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Could not activate creator account");
      const nextUser = { ...user!, role: data.role };
      setUser(nextUser); window.localStorage.setItem("kelira_user", JSON.stringify(nextUser));
      setNotice("Creator tools are now enabled.");
    } catch (cause) { setError(messageFrom(cause)); }
    finally { setBusy(false); }
  }

  async function submitUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!API) { setError("Kelira API URL is not configured for this deployment."); return; } setBusy(true); setError(""); setNotice("");
    const form = new FormData(event.currentTarget);
    const file = form.get("video") as File | null;
    if (!file || !file.size) { setError("Choose a video file first."); setBusy(false); return; }
    if (file.size > 5 * 1024 * 1024 * 1024) { setError("Maximum upload size is 5 GB."); setBusy(false); return; }
    try {
      const intentResponse = await fetch(`${API}/v1/videos/upload-intent`, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ title: String(form.get("title")), description: String(form.get("description") || ""), contentType: file.type, allowDownload: false })
      });
      const intent = await intentResponse.json();
      if (!intentResponse.ok) throw new Error(intent.error || "Could not start upload");
      const putResponse = await fetch(intent.uploadUrl, { method: "PUT", headers: { "Content-Type": file.type }, body: file });
      if (!putResponse.ok) throw new Error(`Storage upload failed (${putResponse.status}). Check bucket CORS and upload URL configuration.`);
      const completeResponse = await fetch(`${API}/v1/videos/${intent.videoId}/complete-upload`, { method: "POST", headers: { Authorization: `Bearer ${token}` } });
      const complete = await completeResponse.json();
      if (!completeResponse.ok) throw new Error(complete.error || "Upload was received but could not be queued");
      setUploadOpen(false); setNotice("Upload received. Your video is processing and will appear after transcoding.");
    } catch (cause) { setError(messageFrom(cause)); }
    finally { setBusy(false); }
  }

  function logout() {
    window.localStorage.removeItem("kelira_token"); window.localStorage.removeItem("kelira_user");
    setToken(""); setUser(null); setNotice("You have been signed out.");
  }

  return (
    <div className="shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Kelira home"><span className="brand-mark"><Play size={17} fill="currentColor" strokeWidth={0} /></span><span>kelira</span></a>
        <label className="search-wrap"><Search size={17} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search videos and creators..." aria-label="Search videos" /></label>
        <div className="top-actions"><button className="icon-button hide-mobile" aria-label="Notifications"><Bell size={19} /></button>{user ? <button className="account-button" onClick={logout} title="Sign out"><span className="avatar">{user.displayName.slice(0,1).toUpperCase()}</span><LogOut size={16} /></button> : <button className="account-button" onClick={() => setAuthOpen(true)}><LogIn size={17} /> Sign in</button>}</div>
      </header>
      <div className="layout">
        <aside className="sidebar">
          <div className="nav-label">DISCOVER</div><a className="nav-item active" href="#"><Home size={18} /> Home</a><a className="nav-item" href="#videos"><Compass size={18} /> Explore</a><a className="nav-item" href="#videos"><Flame size={18} /> Trending</a>
          <div className="nav-label">YOUR SPACE</div><a className="nav-item" href="#videos"><Library size={18} /> Library</a><a className="nav-item" href="#videos"><Bookmark size={18} /> Saved videos</a><a className="nav-item" href="#videos"><ListVideo size={18} /> Playlists</a>
          <div className="nav-label">CREATE</div><button className="nav-item nav-button" onClick={() => user?.role === "CREATOR" || user?.role === "ADMIN" ? setUploadOpen(true) : becomeCreator()}><Video size={18} /> Creator Studio</button>
          <div className="sidebar-note"><ShieldCheck size={17} style={{ verticalAlign: "middle", marginRight: 6 }} /> A calmer place for videos. No ads, no subscriptions — just creators and their work.</div>
        </aside>
        <main className="main">
          <section className="welcome"><div><div className="eyebrow">KELIRA VIDEO</div><h1>Find something worth watching.</h1><p className="subheading">Discover videos published by the Kelira creator community.</p></div><button className="upload-button" onClick={() => user?.role === "CREATOR" || user?.role === "ADMIN" ? setUploadOpen(true) : becomeCreator()}><Plus size={17} /> Upload</button></section>
          {notice && <div className="notice" role="status">{notice}<button onClick={() => setNotice("")} aria-label="Dismiss"><X size={15} /></button></div>}
          {error && <div className="error-banner" role="alert">{error}<button onClick={() => setError("")} aria-label="Dismiss"><X size={15} /></button></div>}
          <section className="hero"><div className="hero-copy"><span className="hero-tag">MADE FOR DISCOVERY</span><h2>Stories worth your time.</h2><p>Explore real uploads from creators. No sample videos or pretend playback — the feed below is connected to Kelira&apos;s video API.</p></div></section>
          <section id="videos">
            <div className="section-head"><h2>Explore videos</h2><button className="text-link refresh-button" onClick={() => void loadVideos()}>Refresh</button></div>
            <div className="section-head" style={{ marginTop: 22 }}><h2>Latest uploads</h2><span className="text-link">{filtered.length} videos</span></div>
            {apiError ? <div className="empty-state"><strong>Video service is not connected</strong><p>{apiError}</p><button className="secondary-button" onClick={() => void loadVideos()}>Try again</button></div> : loading ? <div className="empty-state">Loading videos from Kelira…</div> : filtered.length === 0 ? <div className="empty-state"><strong>No published videos yet</strong><p>When a creator uploads and processing finishes, their video will appear here.</p>{!user && <button className="secondary-button" onClick={() => setAuthOpen(true)}>Sign in</button>}</div> :
              <div className="video-grid">{filtered.map((video) => <article className="video-card" key={video.id}><button className="thumb-button" onClick={() => void openVideo(video)} aria-label={`Play ${video.title}`}><div className="thumb">{video.thumbnailUrl ? <img src={video.thumbnailUrl} alt="" /> : <div className="thumb-placeholder"><Play size={25} /></div>}<span className="duration">{duration(video.durationSeconds)}</span><span className="thumb-play"><Play size={21} fill="currentColor" /></span></div></button><div className="video-info"><div className="creator-avatar">{video.creator.displayName.slice(0,1).toUpperCase()}</div><div><p className="video-title">{video.title}</p><div className="video-meta">{video.creator.displayName} · @{video.creator.handle}</div></div></div></article>)}</div>}
          </section>
        </main>
      </div>
      <nav className="bottom-nav"><a className="active" href="#"><Home size={19} />Home</a><a href="#videos"><Compass size={19} />Explore</a><a href="#videos"><Flame size={19} />Trending</a><a href="#videos"><Library size={19} />Library</a></nav>

      {selectedVideo && playbackUrl && <VideoPlayer src={playbackUrl} title={selectedVideo.title} onClose={() => { setSelectedVideo(null); setPlaybackUrl(""); }} />}
      {playbackLoading && <div className="playback-loading">Preparing video…</div>}

      {authOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setAuthOpen(false); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="auth-title"><button className="modal-close" onClick={() => setAuthOpen(false)} aria-label="Close"><X size={19} /></button><div className="eyebrow">WELCOME TO KELIRA</div><h2 id="auth-title">{registerMode ? "Create your account" : "Sign in"}</h2><p className="modal-description">Your account lets you follow creators and publish videos.</p><form onSubmit={submitAuth}>{registerMode && <><label>Display name<input name="displayName" required minLength={1} maxLength={60} /></label><label>Username<input name="handle" required minLength={3} maxLength={24} pattern="[A-Za-z0-9_]+" /></label></>}<label>Email<input name="email" type="email" required maxLength={254} /></label><label>Password<input name="password" type="password" required minLength={registerMode ? 10 : 1} maxLength={128} /></label><button className="primary-button" disabled={busy}>{busy ? "Please wait…" : registerMode ? "Create account" : "Sign in"}</button></form><button className="switch-mode" onClick={() => { setRegisterMode(!registerMode); setError(""); }}>{registerMode ? "Already have an account? Sign in" : "New to Kelira? Create account"}</button></section></div>}

      {uploadOpen && <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) setUploadOpen(false); }}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="upload-title"><button className="modal-close" onClick={() => setUploadOpen(false)} aria-label="Close"><X size={19} /></button><div className="eyebrow">CREATOR STUDIO</div><h2 id="upload-title">Upload a video</h2><p className="modal-description">MP4, QuickTime, or WebM · maximum 5 GB.</p><form onSubmit={submitUpload}><label>Video title<input name="title" required minLength={1} maxLength={120} /></label><label>Description<textarea name="description" maxLength={5000} rows={3} /></label><label className="file-picker"><UploadCloud size={20} /> Choose video file<input name="video" type="file" accept="video/mp4,video/quicktime,video/webm" required /></label><button className="primary-button" disabled={busy}>{busy ? "Uploading video…" : "Upload and process"}</button></form></section></div>}
    </div>
  );
}
