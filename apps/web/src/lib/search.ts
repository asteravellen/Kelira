import type { VideoItem } from "./api";

export type SortMode = "relevance" | "newest";
export type DurationFilter = "any" | "short" | "medium" | "long";
export type SearchOptions = { query: string; sort?: SortMode; duration?: DurationFilter };

export const SHORT_MAX_SECONDS = 240;
export const LONG_MIN_SECONDS = 1200;

export function normalize(text: string): string {
  return text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "");
}

export function tokenize(query: string): string[] {
  return normalize(query).split(/[^\p{L}\p{N}_@]+/u).map((t) => t.replace(/^@/, "")).filter(Boolean);
}

function wordStart(text: string, token: string): boolean {
  return text.startsWith(token) || text.includes(` ${token}`);
}

/** 0 = no match. Every token must match somewhere (title, creator, description). */
export function scoreVideo(video: VideoItem, tokens: string[]): number {
  if (!tokens.length) return 1;
  const title = normalize(video.title), description = normalize(video.description);
  const name = normalize(video.creator.displayName), handle = normalize(video.creator.handle);
  let total = 0;
  for (const token of tokens) {
    let score = 0;
    if (title.includes(token)) score += wordStart(title, token) ? 15 : 10;
    if (name.includes(token) || handle.includes(token)) score += 6;
    if (description.includes(token)) score += 2;
    if (!score) return 0;
    total += score;
  }
  return total;
}

export function matchesDuration(seconds: number | null, filter: DurationFilter): boolean {
  if (filter === "any") return true;
  if (seconds === null) return false;
  if (filter === "short") return seconds < SHORT_MAX_SECONDS;
  if (filter === "long") return seconds > LONG_MIN_SECONDS;
  return seconds >= SHORT_MAX_SECONDS && seconds <= LONG_MIN_SECONDS;
}

export function searchVideos(videos: VideoItem[], { query, sort = "relevance", duration = "any" }: SearchOptions): VideoItem[] {
  const tokens = tokenize(query);
  const rows = videos
    .map((video, index) => ({ video, index, score: scoreVideo(video, tokens) }))
    .filter((row) => row.score > 0 && matchesDuration(row.video.durationSeconds, duration));
  const newest = (a: (typeof rows)[number], b: (typeof rows)[number]) => (Date.parse(b.video.createdAt) - Date.parse(a.video.createdAt)) || a.index - b.index;
  rows.sort(sort === "relevance" && tokens.length ? (a, b) => (b.score - a.score) || newest(a, b) : newest);
  return rows.map((row) => row.video);
}
