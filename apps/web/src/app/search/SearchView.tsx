"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { VideoCard, VideoGridSkeleton } from "@/components/VideoCard";
import { FEED_PAGE_SIZE, fetchVideos, messageFrom } from "@/lib/api";
import type { VideoItem } from "@/lib/api";
import { searchVideos } from "@/lib/search";
import type { DurationFilter, SortMode } from "@/lib/search";

const DURATIONS: { id: DurationFilter; label: string }[] = [{ id: "any", label: "Any length" }, { id: "short", label: "Under 4 min" }, { id: "medium", label: "4–20 min" }, { id: "long", label: "Over 20 min" }];

export default function SearchView() {
  const query = useSearchParams().get("q")?.trim() ?? "";
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [apiError, setApiError] = useState("");
  const [sort, setSort] = useState<SortMode>("relevance");
  const [duration, setDuration] = useState<DurationFilter>("any");

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setApiError("");
    try { const page = await fetchVideos({ q: query, limit: FEED_PAGE_SIZE }, signal); setVideos(page); setHasMore(page.length === FEED_PAGE_SIZE); }
    catch (cause) { if (!signal?.aborted) setApiError(messageFrom(cause)); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, [query]);
  useEffect(() => { const controller = new AbortController(); void load(controller.signal); return () => controller.abort(); }, [load]);
  useEffect(() => { document.title = query ? `${query} — Kelira search` : "Explore — Kelira"; }, [query]);

  async function loadMore() {
    setLoadingMore(true); setApiError("");
    try {
      const page = await fetchVideos({ q: query, limit: FEED_PAGE_SIZE, offset: videos.length });
      setVideos((current) => [...current, ...page.filter((video) => !current.some((item) => item.id === video.id))]);
      setHasMore(page.length === FEED_PAGE_SIZE);
    } catch (cause) { setApiError(messageFrom(cause)); }
    finally { setLoadingMore(false); }
  }

  // The server already filtered by `query`; this only ranks, sorts and applies the length filter to what is loaded.
  const results = useMemo(() => searchVideos(videos, { query, sort, duration }), [videos, query, sort, duration]);

  return (
    <>
      <section className="page-head">
        <div className="eyebrow">{query ? "SEARCH" : "EXPLORE"}</div>
        <h1>{query ? <>Results for “{query}”</> : "Explore videos"}</h1>
        {!loading && !apiError && <p className="subheading">{results.length} {results.length === 1 ? "video" : "videos"}{hasMore && " loaded · more available"}</p>}
      </section>
      <div className="filter-row" role="group" aria-label="Search filters">
        {DURATIONS.map((item) => <button key={item.id} className={`chip${duration === item.id ? " selected" : ""}`} aria-pressed={duration === item.id} onClick={() => setDuration(item.id)}>{item.label}</button>)}
        <label className="sort-select">Sort by
          <select value={sort} onChange={(event) => setSort(event.target.value as SortMode)}><option value="relevance">Relevance</option><option value="newest">Newest</option></select>
        </label>
      </div>
      {apiError && videos.length === 0 ? <div className="empty-state"><strong>Video service is not connected</strong><p>{apiError}</p><button className="secondary-button" onClick={() => void load()}>Try again</button></div>
        : loading ? <VideoGridSkeleton />
        : results.length === 0 ? <div className="empty-state"><strong>{query ? `No videos match “${query}”` : "No videos match these filters"}</strong><p>{duration !== "any" && videos.length > 0 ? "Try a different length filter, or load more results." : "Try different keywords or a creator name."}</p>{duration !== "any" && <button className="secondary-button" onClick={() => setDuration("any")}>Clear length filter</button>}{hasMore && <button className="secondary-button" onClick={() => void loadMore()} disabled={loadingMore}>Load more</button>}</div>
        : <>
          {apiError && <div className="error-banner" role="alert">{apiError}</div>}
          <div className="video-grid">{results.map((video, index) => <VideoCard key={video.id} video={video} index={index} />)}</div>
          {hasMore && <div className="load-more"><button className="secondary-button" onClick={() => void loadMore()} disabled={loadingMore}>{loadingMore ? "Loading…" : "Load more"}</button></div>}
        </>}
    </>
  );
}
