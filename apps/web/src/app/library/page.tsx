"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Bookmark, Clock3, Film, LoaderCircle, RefreshCw, Trash2 } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { clearWatchHistory, fetchSavedVideos, fetchWatchHistory, messageFrom, setSavedVideo } from "@/lib/api";
import type { LibraryVideo } from "@/lib/api";
import { timeAgo } from "@/lib/format";

type Tab = "history" | "saved";
const PAGE_SIZE = 24;

function duration(value: number | null) {
  if (value == null) return "";
  return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, "0")}`;
}

export default function LibraryPage() {
  const { user, token, openAuth } = useApp();
  const searchParams = useSearchParams();
  const [tab, setTab] = useState<Tab>(() => searchParams.get("tab") === "saved" ? "saved" : "history");
  const [items, setItems] = useState<LibraryVideo[]>([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (append = false, nextOffset = 0) => {
    if (!token) { setLoading(false); return; }
    if (append) setBusy(true); else setLoading(true);
    setError("");
    try {
      const result = tab === "history"
        ? await fetchWatchHistory(token, { limit: PAGE_SIZE, offset: append ? nextOffset : 0 })
        : await fetchSavedVideos(token, { limit: PAGE_SIZE, offset: append ? nextOffset : 0 });
      setItems(current => append ? [...current, ...result.items.filter(item => !current.some(old => old.id === item.id))] : result.items);
      setTotal(result.total);
      if (!append) setOffset(0);
    } catch (cause) {
      setError(messageFrom(cause));
    } finally {
      setLoading(false);
      setBusy(false);
    }
  }, [token, tab]);

  useEffect(() => { void load(false); }, [load]);

  async function clearHistory() {
    if (!token || busy || !window.confirm("Clear all videos from your watch history?")) return;
    setBusy(true); setError("");
    try {
      await clearWatchHistory(token);
      setItems([]); setTotal(0); setOffset(0);
    } catch (cause) { setError(messageFrom(cause)); }
    finally { setBusy(false); }
  }

  async function removeSaved(videoId: string) {
    if (!token || busy) return;
    setBusy(true); setError("");
    try {
      await setSavedVideo(videoId, false, token);
      setItems(current => current.filter(item => item.id !== videoId));
      setTotal(current => Math.max(0, current - 1));
    } catch (cause) { setError(messageFrom(cause)); }
    finally { setBusy(false); }
  }

  if (!user) return (
    <section className="library-gate">
      <div className="library-icon"><Bookmark size={24} /></div>
      <span className="eyebrow">YOUR LIBRARY</span>
      <h1>Your videos, kept close.</h1>
      <p>Sign in to keep your watch history and save videos to come back to later.</p>
      <button className="upload-button" onClick={openAuth}>Sign in to open your library</button>
    </section>
  );

  return (
    <div className="library-page">
      <header className="library-heading">
        <div><span className="eyebrow">YOUR SPACE</span><h1>Library</h1><p className="subheading">Pick up where you left off, or revisit something you saved.</p></div>
        <button className="secondary-button" onClick={() => void load(false)} disabled={loading || busy}><RefreshCw size={16} /> Refresh</button>
      </header>
      <div className="library-tabs" role="tablist" aria-label="Library sections">
        <button role="tab" aria-selected={tab === "history"} className={tab === "history" ? "active" : ""} onClick={() => setTab("history")}><Clock3 size={16} /> History</button>
        <button role="tab" aria-selected={tab === "saved"} className={tab === "saved" ? "active" : ""} onClick={() => setTab("saved")}><Bookmark size={16} /> Saved videos</button>
      </div>
      <section className="library-content">
        <div className="library-section-head"><div><h2>{tab === "history" ? "Recently watched" : "Saved for later"}</h2><span>{total} {total === 1 ? "video" : "videos"}</span></div>
          {tab === "history" && total > 0 && <button className="library-clear" onClick={() => void clearHistory()} disabled={busy}><Trash2 size={14} /> Clear history</button>}
        </div>
        {error && <p className="library-error" role="alert">{error}</p>}
        {loading ? <div className="library-loading"><LoaderCircle className="spin-icon" size={22} /> Loading your library…</div>
          : items.length === 0 ? <div className="library-empty"><div className="library-icon">{tab === "history" ? <Clock3 size={24} /> : <Bookmark size={24} />}</div><h3>{tab === "history" ? "Nothing watched yet." : "Nothing saved yet."}</h3><p>{tab === "history" ? "Videos you watch while signed in will show up here." : "Save a video from its watch page and it’ll be waiting here."}</p><Link className="secondary-button" href="/search">Explore videos</Link></div>
          : <div className="library-list">{items.map(video => <article className="library-row" key={video.id}>
            <Link className="library-thumb" href={`/watch/${video.id}`}>
              {video.thumbnailUrl ? <img src={video.thumbnailUrl} alt="" loading="lazy" /> : <Film size={23} />}
              {video.durationSeconds != null && <small>{duration(video.durationSeconds)}</small>}
            </Link>
            <div className="library-video-info"><Link href={`/watch/${video.id}`} className="library-video-title">{video.title}</Link><span>{video.creator.displayName} · @{video.creator.handle}</span><small>{tab === "history" ? `Watched ${video.watchedAt ? timeAgo(video.watchedAt) : "recently"}` : `Saved ${video.savedAt ? timeAgo(video.savedAt) : "recently"}`}</small></div>
            {tab === "saved" && <button className="library-remove" onClick={() => void removeSaved(video.id)} disabled={busy} aria-label={`Remove ${video.title} from saved videos`}><Bookmark size={17} fill="currentColor" /></button>}
          </article>)}</div>}
        {items.length < total && <button className="secondary-button library-more" disabled={busy} onClick={() => { const next = offset + PAGE_SIZE; setOffset(next); void load(true, next); }}>{busy ? "Loading…" : "Load more"}</button>}
      </section>
    </div>
  );
}
