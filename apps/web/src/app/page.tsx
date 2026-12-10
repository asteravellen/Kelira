"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowUpRight, Plus, Play, Sparkles } from "lucide-react";
import { useApp } from "@/components/AppShell";
import { VideoCard, VideoGridSkeleton } from "@/components/VideoCard";
import { fetchVideos, messageFrom } from "@/lib/api";
import type { VideoItem } from "@/lib/api";
import { formatDuration, timeAgo } from "@/lib/format";

export default function HomePage() {
  const { user, startUpload, openAuth } = useApp();
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [apiError, setApiError] = useState("");

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setApiError("");
    try { setVideos(await fetchVideos({ limit: 24 }, signal)); }
    catch (cause) { if (!signal?.aborted) setApiError(messageFrom(cause)); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, []);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); document.title = "Kelira — Video, without the noise"; return () => controller.abort(); }, [load]);

  const featured = videos[0];

  return (
    <div className="home-page">
      <section className="home-intro">
        <div>
          <div className="eyebrow"><Sparkles size={13} /> YOUR NEXT GOOD WATCH</div>
          <h1>Less noise.<br /><span>More worth watching.</span></h1>
          <p className="subheading">A home for videos and the people who make them.</p>
        </div>
        <button className="upload-button" onClick={startUpload}><Plus size={17} /> Create</button>
      </section>

      {featured && (
        <section className="featured-panel" aria-label="Latest video">
          <div className="featured-visual">
            {featured.thumbnailUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={featured.thumbnailUrl} alt="" fetchPriority="high" /> : <div className="featured-no-image"><Play size={42} /></div>}
            <div className="featured-shade" />
            <div className="featured-index"><span className="featured-pulse" /> LATEST FROM THE COMMUNITY</div>
            <div className="featured-copy">
              <div className="featured-kicker">JUST PUBLISHED · {timeAgo(featured.createdAt)}</div>
              <h2>{featured.title}</h2>
              <p>By {featured.creator.displayName} <span>@{featured.creator.handle}</span></p>
              <Link className="featured-watch" href={`/watch/${featured.id}`}><Play size={15} fill="currentColor" /> Watch video <ArrowUpRight size={15} /></Link>
            </div>
            <span className="featured-duration">{formatDuration(featured.durationSeconds)}</span>
          </div>
          <div className="featured-caption">
            <span>01 / LATEST UPLOAD</span>
            <span>Discover something new, one creator at a time.</span>
          </div>
        </section>
      )}

      <section id="videos" className="home-feed">
        <div className="section-head">
          <div><div className="eyebrow">THE COMMUNITY FEED</div><h2>Fresh uploads</h2></div>
          <span className="head-actions"><button className="text-link refresh-button" onClick={() => void load()}>Refresh</button><Link className="text-link" href="/search">Explore all <ArrowUpRight size={14} /></Link></span>
        </div>
        {apiError ? <div className="empty-state"><strong>Video service is not connected</strong><p>{apiError}</p><button className="secondary-button" onClick={() => void load()}>Try again</button></div>
          : loading ? <VideoGridSkeleton />
          : videos.length === 0 ? <div className="empty-state"><strong>No published videos yet</strong><p>Kelira is ready for its first creator. Upload a video and it will appear here after processing.</p>{!user ? <button className="secondary-button" onClick={openAuth}>Create an account</button> : <button className="secondary-button" onClick={startUpload}>Upload the first video</button>}</div>
          : <div className="video-grid">{videos.map((video, index) => <VideoCard key={video.id} video={video} index={index} />)}</div>}
      </section>
      <footer className="home-footer"><span>KELIRA</span><span>Made for the videos worth your time.</span></footer>
    </div>
  );
}
