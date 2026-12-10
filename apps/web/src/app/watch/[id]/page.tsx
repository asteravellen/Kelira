"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Bookmark, Flag, ListVideo, Plus, Share2, ThumbsUp, X } from "lucide-react";
import { useApp } from "@/components/AppShell";
import Comments from "@/components/Comments";
import HlsPlayer from "@/components/HlsPlayer";
import { VideoCard } from "@/components/VideoCard";
import { ApiError, fetchPlayback, addVideoToPlaylist, fetchPlaylists, fetchSavedState, fetchVideo, fetchVideos, isAuthError, messageFrom, recordWatchHistory, recordVideoView, setLike, setSavedVideo, setSubscription, reportVideo, REPORT_REASONS } from "@/lib/api";
import type { PlaylistSummary, VideoDetail, VideoItem, ReportReason } from "@/lib/api";
import { timeAgo } from "@/lib/format";

type Playback = { status: "loading" } | { status: "ready"; url: string } | { status: "error"; message: string; notFound: boolean };
const LONG_DESCRIPTION = 220;

export default function WatchPage() {
  const id = useParams<{ id: string }>().id;
  const { user, token, openAuth } = useApp();
  const [playback, setPlayback] = useState<Playback>({ status: "loading" });
  const [video, setVideo] = useState<VideoDetail | null>(null);
  const [related, setRelated] = useState<VideoItem[]>([]);
  const [detailReady, setDetailReady] = useState(false);
  const [relatedReady, setRelatedReady] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [note, setNote] = useState("");
  const [liked, setLiked] = useState(false);
  const [likeCount, setLikeCount] = useState(0);
  const [subscribed, setSubscribed] = useState(false);
  const [saved, setSaved] = useState(false);
  const [playlistPickerOpen, setPlaylistPickerOpen] = useState(false);
  const [playlists, setPlaylists] = useState<PlaylistSummary[]>([]);
  const [selectedPlaylistId, setSelectedPlaylistId] = useState("");
  const [playlistBusy, setPlaylistBusy] = useState(false);
  const [playlistNote, setPlaylistNote] = useState("");
  const [subscriberCount, setSubscriberCount] = useState(0);
  const [busy, setBusy] = useState(false);\n  const [reportOpen, setReportOpen] = useState(false);\n  const [reportReason, setReportReason] = useState<ReportReason>("SPAM");\n  const [reportDetails, setReportDetails] = useState("");\n  const [reportBusy, setReportBusy] = useState(false);\n  const [reportNote, setReportNote] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    setPlayback({ status: "loading" }); setRelatedReady(false); setExpanded(false); setNote("");
    fetchPlayback(id, signal)
      .then((url) => setPlayback({ status: "ready", url }))
      .catch((cause) => { if (!signal.aborted) setPlayback({ status: "error", message: messageFrom(cause), notFound: cause instanceof ApiError && cause.status === 404 }); });
    fetchVideos({ limit: 13 }, signal)
      .then((items) => setRelated(items.filter((item) => item.id !== id).slice(0, 12)))
      .catch(() => { if (!signal.aborted) setRelated([]); })
      .finally(() => { if (!signal.aborted) setRelatedReady(true); });
    return () => controller.abort();
  }, [id, reloadKey]);

  useEffect(() => {
    const controller = new AbortController();
    setDetailReady(false);
    fetchVideo(id, token || undefined, controller.signal)
      .then((detail) => { setVideo(detail); setLiked(Boolean(detail.viewer?.liked)); setLikeCount(detail.likeCount); setSubscribed(Boolean(detail.viewer?.subscribed)); setSubscriberCount(detail.creator.subscriberCount); })
      .catch(() => { if (!controller.signal.aborted) setVideo(null); })
      .finally(() => { if (!controller.signal.aborted) setDetailReady(true); });
    return () => controller.abort();
  }, [id, token, reloadKey]);

  useEffect(() => {
    if (!token) { setSaved(false); return; }
    const controller = new AbortController();
    void fetchSavedState(id, token, controller.signal).then(result => setSaved(result.saved)).catch(() => undefined);
    return () => controller.abort();
  }, [id, token]);

  async function openPlaylistPicker() {
    if (!token) { openAuth(); return; }
    setPlaylistNote("");
    if (playlistPickerOpen) { setPlaylistPickerOpen(false); return; }
    setPlaylistPickerOpen(true);
    try { const result = await fetchPlaylists(token); setPlaylists(result.items); if (!selectedPlaylistId && result.items[0]) setSelectedPlaylistId(result.items[0].id); }
    catch (cause) { setPlaylistNote(messageFrom(cause)); }
  }

  async function addToPlaylist() {
    if (!token || !selectedPlaylistId || playlistBusy) return;
    setPlaylistBusy(true); setPlaylistNote("");
    try { const result = await addVideoToPlaylist(selectedPlaylistId, id, token); setPlaylistNote(result.added ? "Added to playlist." : "This video is already in that playlist."); }
    catch (cause) { setPlaylistNote(messageFrom(cause)); if (isAuthError(cause)) openAuth(); }
    finally { setPlaylistBusy(false); }
  }

  async function toggleSaved() {
    if (!token) { openAuth(); return; }
    if (busy) return;
    const next = !saved;
    setBusy(true); setNote(""); setSaved(next);
    try { const result = await setSavedVideo(id, next, token); setSaved(result.saved); }
    catch (cause) { setSaved(!next); setNote(messageFrom(cause)); if (isAuthError(cause)) openAuth(); }
    finally { setBusy(false); }
  }

  useEffect(() => { document.title = video ? `${video.title} — Kelira` : "Watch — Kelira"; }, [video]);
  const longDescription = useMemo(() => (video?.description.length ?? 0) > LONG_DESCRIPTION, [video]);

  async function share() {
    const url = window.location.href;
    setNote("");
    try {
      if (navigator.share) { await navigator.share({ title: video?.title ?? "Kelira video", url }); return; }
      await navigator.clipboard.writeText(url);
      setNote("Link copied");
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") return;
      setNote("Copy the link from your browser's address bar.");
    }
  }

  async function submitReport(event: React.FormEvent<HTMLFormElement>) {\n    event.preventDefault();\n    if (!token) { openAuth(); return; }\n    if (reportBusy) return;\n    setReportBusy(true); setReportNote("");\n    try {\n      await reportVideo(id, reportReason, reportDetails, token);\n      setReportOpen(false); setReportDetails(""); setReportNote("Report submitted. Our moderation team will review it.");\n    } catch (cause) { setReportNote(messageFrom(cause)); if (isAuthError(cause)) openAuth(); }\n    finally { setReportBusy(false); }\n  }\n\n  async function toggleLike() {
    if (!token) { openAuth(); return; }
    if (busy) return;
    const next = !liked;
    setBusy(true); setNote(""); setLiked(next); setLikeCount((n) => Math.max(0, n + (next ? 1 : -1)));
    try { const result = await setLike(id, next, token); setLiked(result.liked); setLikeCount(result.likeCount); }
    catch (cause) { setLiked(!next); setLikeCount((n) => Math.max(0, n + (next ? -1 : 1))); setNote(messageFrom(cause)); if (isAuthError(cause)) openAuth(); }
    finally { setBusy(false); }
  }

  async function toggleSubscribe() {
    if (!video) return;
    if (!token) { openAuth(); return; }
    if (busy) return;
    const next = !subscribed;
    setBusy(true); setNote(""); setSubscribed(next); setSubscriberCount((n) => Math.max(0, n + (next ? 1 : -1)));
    try { const result = await setSubscription(video.creator.handle, next, token); setSubscribed(result.subscribed); setSubscriberCount(result.subscriberCount); }
    catch (cause) { setSubscribed(!next); setSubscriberCount((n) => Math.max(0, n + (next ? -1 : 1))); setNote(messageFrom(cause)); if (isAuthError(cause)) openAuth(); }
    finally { setBusy(false); }
  }

  const description = video?.description ?? "";
  const canSubscribe = Boolean(video && !video.creator.isSelf && video.creator.handle !== user?.handle);
  return (
    <div className="watch-layout">
      <div className="watch-main">
        {playback.status === "ready" ? (
          <HlsPlayer src={playback.url} poster={video?.thumbnailUrl} title={video?.title ?? "Video"} onPlay={() => { if (token) void recordWatchHistory(id, token).catch(() => undefined); void recordVideoView(id, token || undefined).then(result => { if (result.counted) setVideo(current => current ? { ...current, viewCount: current.viewCount + 1 } : current); }).catch(() => undefined); }} />
        ) : playback.status === "error" ? (
          <div className="player-wrap">
            <div className="player-frame player-unavailable">
              <div className="player-unavailable-content">
                <strong>{playback.notFound ? "This video isn’t available" : "Playback couldn’t start"}</strong>
                <p>{playback.notFound ? "It may be private, still processing, or removed by the creator." : playback.message}</p>
                <div className="empty-actions">
                  {!playback.notFound && <button className="secondary-button" onClick={() => setReloadKey((n) => n + 1)}>Try again</button>}
                  <Link className="secondary-button" href="/"><ArrowLeft size={16} /> Back to home</Link>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="player-wrap"><div className="player-frame"><div className="skeleton player-skel" /><div className="spinner" aria-hidden="true" /></div></div>
        )}
        <h1 className="watch-title">{video ? video.title : detailReady ? "Video" : <span className="skeleton skeleton-line" style={{ display: "block" }} />}</h1>
        <div className="watch-actions">
          {video && <div className="watch-creator"><div className="creator-avatar" aria-hidden="true">{video.creator.displayName.slice(0, 1).toUpperCase()}</div><div><strong>{video.creator.displayName}</strong><span>@{video.creator.handle} · {video.viewCount.toLocaleString()} views · {subscriberCount} {subscriberCount === 1 ? "subscriber" : "subscribers"}</span></div></div>}
          {canSubscribe && <button className={subscribed ? "secondary-button" : "primary-button subscribe"} onClick={() => void toggleSubscribe()} aria-pressed={subscribed}>{subscribed ? "Subscribed" : "Subscribe"}</button>}
          {video && <button className="secondary-button" onClick={() => void openPlaylistPicker()}><ListVideo size={16}/> Add to playlist</button>}
          {video && <button className={`secondary-button${saved ? " active" : ""}`} onClick={() => void toggleSaved()} aria-pressed={saved}><Bookmark size={16} fill={saved ? "currentColor" : "none"} /> {saved ? "Saved" : "Save"}</button>}
          {video && <button className={`secondary-button${liked ? " active" : ""}`} onClick={() => void toggleLike()} aria-pressed={liked}><ThumbsUp size={16} fill={liked ? "currentColor" : "none"} /> {likeCount}</button>}
          <button className="secondary-button" onClick={() => void share()}><Share2 size={16} /> Share</button>\n          {video && !video.creator.isSelf && <button className="secondary-button" onClick={() => { if (!token) { openAuth(); return; } setReportOpen(value => !value); setReportNote(""); }} aria-expanded={reportOpen}><Flag size={16} /> Report</button>}
        </div>
        {note && <p className="share-note" role="status">{note}</p>}\n        {reportNote && <p className="report-feedback" role="status">{reportNote}</p>}\n        {reportOpen && <section className="watch-report-panel" aria-label="Report this video"><div className="watch-report-heading"><strong>Report this video</strong><button className="icon-button" onClick={() => setReportOpen(false)} aria-label="Close report form"><X size={16} /></button></div><form onSubmit={submitReport}><label>Reason<select value={reportReason} onChange={event => setReportReason(event.target.value as ReportReason)}>{REPORT_REASONS.map(item => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label><label>Additional details <span>(optional)</span><textarea value={reportDetails} onChange={event => setReportDetails(event.target.value)} maxLength={1000} rows={3} placeholder="Share context that may help our review." /></label><div className="watch-report-footer"><small>{reportDetails.length}/1000</small><button className="primary-button" type="submit" disabled={reportBusy}>{reportBusy ? "Submitting…" : "Submit report"}</button></div></form></section>}
        {playlistPickerOpen && <section className="watch-playlist-picker" aria-label="Add video to playlist">
          <div><strong>Add to a playlist</strong><Link href="/playlists">Manage playlists <Plus size={13}/></Link></div>
          {playlists.length ? <><select value={selectedPlaylistId} onChange={event => setSelectedPlaylistId(event.target.value)} aria-label="Choose playlist">{playlists.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}</select><button className="primary-button" onClick={() => void addToPlaylist()} disabled={playlistBusy || !selectedPlaylistId}>{playlistBusy ? "Adding…" : "Add video"}</button></> : <p>Create a playlist first to collect videos. <Link href="/playlists">Create playlist</Link></p>}
          {playlistNote && <small role="status">{playlistNote}</small>}
        </section>}

        {video && (
          <div className="description-card">
            {video.createdAt && <div className="description-meta">Published {timeAgo(video.createdAt)}</div>}
            <p className={expanded || !longDescription ? "" : "clamped"}>{description || "No description provided."}</p>
            {longDescription && <button className="text-link" onClick={() => setExpanded((value) => !value)}>{expanded ? "Show less" : "Show more"}</button>}
          </div>
        )}
        {detailReady && !video && <p className="muted-note">Details for this video couldn’t be loaded, but playback is available.</p>}
        {video && <Comments videoId={id} />}
      </div>
      <aside className="watch-related" aria-label="More videos">
        <h2>More videos</h2>
        {!relatedReady ? <div className="related-list">{[0, 1, 2].map((n) => <div key={n} className="skeleton related-skel" />)}</div>
          : related.length === 0 ? <p className="muted-note">No other videos yet.</p>
          : <div className="related-list">{related.map((item, index) => <VideoCard key={item.id} video={item} index={index} variant="row" />)}</div>}
      </aside>
    </div>
  );
}
