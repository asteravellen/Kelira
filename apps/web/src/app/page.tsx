"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { VideoCard, VideoGridSkeleton } from "@/components/VideoCard";
import { fetchVideos, messageFrom } from "@/lib/api";
import type { VideoItem } from "@/lib/api";

export default function HomePage() {
  const { user, startUpload, openAuth } = useApp();
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setApiError("");
    try { setVideos(await fetchVideos({}, signal)); }
    catch (cause) { if (!signal?.aborted) setApiError(messageFrom(cause)); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, []);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); document.title = "Kelira — Video, without the noise"; return () => controller.abort(); }, [load]);

  return (
    <>
      <section className="welcome"><div><div className="eyebrow">KELIRA VIDEO</div><h1>Find something worth watching.</h1><p className="subheading">Discover videos published by the Kelira creator community.</p></div><button className="upload-button" onClick={startUpload}><Plus size={17} /> Upload</button></section>
      <section className="hero"><div className="hero-copy"><span className="hero-tag">MADE FOR DISCOVERY</span><h2>Stories worth your time.</h2><p>Explore real uploads from creators. No sample videos or pretend playback — the feed below is connected to Kelira&apos;s video API.</p></div></section>
      <section id="videos">
        <div className="section-head"><h2>Latest uploads</h2><span className="head-actions"><button className="text-link refresh-button" onClick={() => void load()}>Refresh</button><Link className="text-link" href="/search">Browse all</Link></span></div>
        {apiError ? <div className="empty-state"><strong>Video service is not connected</strong><p>{apiError}</p><button className="secondary-button" onClick={() => void load()}>Try again</button></div>
          : loading ? <VideoGridSkeleton />
          : videos.length === 0 ? <div className="empty-state"><strong>No published videos yet</strong><p>When a creator uploads and processing finishes, their video will appear here.</p>{!user && <button className="secondary-button" onClick={openAuth}>Sign in</button>}</div>
          : <div className="video-grid">{videos.map((video, index) => <VideoCard key={video.id} video={video} index={index} />)}</div>}
      </section>
    </>
  );
}
