"use client";

import { useEffect, useState } from "react";
import { Flame, LoaderCircle, TrendingUp } from "lucide-react";
import { VideoCard } from "@/components/VideoCard";
import { fetchTrending, messageFrom } from "@/lib/api";
import type { TrendingVideo } from "@/lib/api";

export default function TrendingPage() {
  const [items, setItems] = useState<TrendingVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    void fetchTrending({ limit: 48 }, controller.signal).then(result => setItems(result.items)).catch(cause => { if (!controller.signal.aborted) setError(messageFrom(cause)); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, []);
  return <div className="discovery-page">
    <header className="discovery-heading"><div><span className="eyebrow">WHAT&apos;S MOVING</span><h1><Flame size={27} /> Trending</h1><p className="subheading">Videos gaining attention across Kelira over the last 7 days.</p></div><div className="trending-window"><TrendingUp size={16} /> 7-day momentum</div></header>
    {error && <p className="discovery-error" role="alert">{error}</p>}
    {loading ? <div className="discovery-loading"><LoaderCircle className="spin-icon" /> Finding what’s trending…</div>
      : items.length ? <div className="video-grid">{items.map((video,index) => <article className="trending-card" key={video.id}><VideoCard video={video} index={index}/><div className="trending-metric"><Flame size={13}/>{video.viewCount.toLocaleString()} views this week</div></article>)}</div>
      : <div className="empty-state"><strong>No trending videos yet.</strong><p>As people watch, like, and discuss public videos, the weekly ranking will take shape.</p></div>}
  </div>;
}
