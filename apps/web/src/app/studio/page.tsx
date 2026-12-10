"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, CircleAlert, Clock3, Film, LoaderCircle, Plus, RefreshCw, UploadCloud } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { fetchStudioVideos, isAuthError, messageFrom, retryVideoProcessing } from "@/lib/api";
import type { StudioOverview, StudioVideo } from "@/lib/api";
import { timeAgo } from "@/lib/format";

const PAGE_SIZE = 24;

function statusLabel(status: StudioVideo["status"]) {
  return ({ READY: "Published", PROCESSING: "Processing", UPLOADING: "Uploading", FAILED: "Failed", DRAFT: "Draft" })[status];
}

function formatDate(value: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric" }).format(new Date(value));
}

export default function CreatorStudioPage() {
  const { user, token, openAuth, startUpload } = useApp();
  const [overview, setOverview] = useState<StudioOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [offset, setOffset] = useState(0);
  const [retryingId, setRetryingId] = useState("");

  const creatorEnabled = user?.role === "CREATOR" || user?.role === "ADMIN";

  const load = useCallback(async (append = false, pageOffset = 0) => {
    if (!token || !creatorEnabled) { setLoading(false); return; }
    if (append) setRefreshing(true); else setLoading(true);
    setError("");
    try {
      const result = await fetchStudioVideos(token, { limit: PAGE_SIZE, offset: append ? pageOffset : 0 });
      setOverview((current) => append && current
        ? { ...result, items: [...current.items, ...result.items.filter((item) => !current.items.some((old) => old.id === item.id))] }
        : result);
      if (!append) setOffset(0);
    } catch (cause) {
      setError(messageFrom(cause));
      if (isAuthError(cause)) openAuth();
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token, creatorEnabled, openAuth]);

  async function retryFailedVideo(videoId: string) {
    if (!token || retryingId) return;
    setRetryingId(videoId);
    setError("");
    try {
      await retryVideoProcessing(videoId, token);
      await load(false);
    } catch (cause) {
      setError(messageFrom(cause));
      if (isAuthError(cause)) openAuth();
    } finally {
      setRetryingId("");
    }
  }

  useEffect(() => { void load(false); }, [load]);

  if (!user) {
    return <section className="studio-gate"><span className="eyebrow">CREATOR STUDIO</span><h1>Your work, in one place.</h1><p>Sign in to manage uploads, review processing status, and keep track of your videos.</p><button className="upload-button" onClick={openAuth}>Sign in to continue</button></section>;
  }

  if (!creatorEnabled) {
    return <section className="studio-gate"><span className="eyebrow">CREATOR STUDIO</span><h1>Make something worth watching.</h1><p>Enable creator tools to upload videos and manage everything you publish on Kelira.</p><button className="upload-button" onClick={startUpload}><Plus size={17} /> Enable creator tools</button></section>;
  }

  const counts = overview?.counts ?? { total: 0, ready: 0, processing: 0, failed: 0, uploading: 0, draft: 0 };
  return (
    <div className="studio-page">
      <section className="studio-heading">
        <div><span className="eyebrow">CREATOR WORKSPACE</span><h1>Studio overview</h1><p className="subheading">A clear view of everything you’ve uploaded to Kelira.</p></div>
        <div className="studio-heading-actions">
          <button className="secondary-button" onClick={() => void load(false)} disabled={loading || refreshing}><RefreshCw size={16} className={refreshing ? "spin-icon" : ""} /> Refresh</button>
          <button className="upload-button" onClick={startUpload}><UploadCloud size={17} /> Upload video</button>
        </div>
      </section>

      <section className="studio-stats" aria-label="Channel overview">
        <article className="studio-stat studio-stat-featured"><span>Total videos</span><strong>{counts.total}</strong><small>Across your creator account</small><Film size={23} /></article>
        <article className="studio-stat"><span>Published</span><strong>{counts.ready}</strong><small>Public and ready to watch</small></article>
        <article className="studio-stat"><span>Processing</span><strong>{counts.processing + counts.uploading}</strong><small>Being prepared for playback</small></article>
        <article className="studio-stat"><span>Needs attention</span><strong>{counts.failed}</strong><small>Uploads that failed</small></article>
      </section>

      <section className="studio-library">
        <div className="studio-section-head"><div><span className="eyebrow">YOUR CATALOG</span><h2>Your videos</h2></div><span className="studio-total">{counts.total} total</span></div>
        {error && <div className="error-banner" role="alert"><CircleAlert size={16} /> {error}</div>}
        {loading ? <div className="studio-loading"><LoaderCircle className="spin-icon" size={22} /> Loading your videos…</div>
          : !overview?.items.length ? <div className="studio-empty"><div className="studio-empty-icon"><Film size={25} /></div><h3>Your first upload starts here.</h3><p>Once you upload a video, its processing and publishing status will appear in this workspace.</p><button className="upload-button" onClick={startUpload}><Plus size={17} /> Upload your first video</button></div>
          : <div className="studio-video-list">{overview.items.map((video) => (
            <article className="studio-video-row" key={video.id}>
              {video.status === "READY" ? (
                <Link className="studio-thumb" href={`/watch/${video.id}`} aria-label={`Watch ${video.title}`}>
                  {video.thumbnailUrl ? <img src={video.thumbnailUrl} alt="" loading="lazy" /> : <span><Film size={22} /></span>}
                  {video.durationSeconds != null && <small>{Math.floor(video.durationSeconds / 60)}:{String(video.durationSeconds % 60).padStart(2, "0")}</small>}
                </Link>
              ) : (
                <div className="studio-thumb" aria-label={`${video.title} — ${statusLabel(video.status)}`}>
                  {video.thumbnailUrl ? <img src={video.thumbnailUrl} alt="" loading="lazy" /> : <span><Film size={22} /></span>}
                  {video.durationSeconds != null && <small>{Math.floor(video.durationSeconds / 60)}:{String(video.durationSeconds % 60).padStart(2, "0")}</small>}
                </div>
              )}
              <div className="studio-video-info">
                <strong>{video.title}</strong><p>{video.description || "No description"} </p>
                <div className="studio-video-meta"><span>{formatDate(video.createdAt)}</span><span>Updated {timeAgo(video.updatedAt)}</span></div>
              </div>
              <div className="studio-video-state"><span className={`studio-status status-${video.status.toLowerCase()}`}><i />{statusLabel(video.status)}</span><span className="studio-visibility">{video.visibility.toLowerCase()}</span></div>
              {video.status === "READY" && <Link className="studio-open" href={`/watch/${video.id}`} aria-label="Open video"><ArrowUpRight size={18} /></Link>}
              {video.status === "FAILED" && <button className="secondary-button" type="button" disabled={Boolean(retryingId)} onClick={() => void retryFailedVideo(video.id)} aria-label={`Retry processing ${video.title}`}><RefreshCw size={15} className={retryingId === video.id ? "spin-icon" : ""} /> {retryingId === video.id ? "Retrying…" : "Retry processing"}</button>}
            </article>
          ))}</div>}
        {overview && overview.items.length < overview.total && <button className="secondary-button studio-load-more" disabled={refreshing} onClick={() => { const nextOffset = offset + PAGE_SIZE; setOffset(nextOffset); void load(true, nextOffset); }}><Clock3 size={15} /> {refreshing ? "Loading…" : "Load more videos"}</button>}
      </section>
      <p className="studio-footnote">Processing status is updated by the media worker. A video appears publicly only after transcoding succeeds.</p>
    </div>
  );
}
