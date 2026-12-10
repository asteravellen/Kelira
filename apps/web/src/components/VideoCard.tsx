import Link from "next/link";
import { Play } from "lucide-react";
import type { CSSProperties } from "react";
import type { VideoItem } from "@/lib/api";
import { formatDuration, timeAgo } from "@/lib/format";

export function VideoCard({ video, index = 0, variant = "grid" }: { video: VideoItem; index?: number; variant?: "grid" | "row" }) {
  const when = video.createdAt ? timeAgo(video.createdAt) : "";
  return (
    <article className={`video-card${variant === "row" ? " row" : ""}`} style={{ "--i": Math.min(index, 12) } as CSSProperties}>
      <Link className="thumb-button" href={`/watch/${video.id}`} aria-label={`Watch ${video.title}`}>
        <div className="thumb">
          {video.thumbnailUrl ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={video.thumbnailUrl} alt="" loading="lazy" decoding="async" /> : <div className="thumb-placeholder"><Play size={25} /></div>}
          <span className="duration">{formatDuration(video.durationSeconds)}</span>
          <span className="thumb-play"><Play size={21} fill="currentColor" /></span>
        </div>
      </Link>
      <div className="video-info">
        {variant === "grid" && <div className="creator-avatar" aria-hidden="true">{video.creator.displayName.slice(0, 1).toUpperCase()}</div>}
        <div>
          <Link href={`/watch/${video.id}`} className="video-title">{video.title}</Link>
          <div className="video-meta">{video.creator.displayName} · @{video.creator.handle}{when && <><br />{when}</>}</div>
        </div>
      </div>
    </article>
  );
}

export function VideoGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="video-grid" aria-busy="true" aria-label="Loading videos">
      {Array.from({ length: count }, (_, i) => <div key={i}><div className="skeleton thumb-skel" /><div className="skeleton skeleton-line" /><div className="skeleton skeleton-line short" /></div>)}
    </div>
  );
}
