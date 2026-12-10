export type Creator = { handle: string; displayName: string };
export type VideoItem = {
  id: string;
  title: string;
  description: string;
  thumbnailUrl: string | null;
  durationSeconds: number | null;
  createdAt: string;
  creator: Creator;
};
export type VideoDetail = Omit<VideoItem, "creator"> & {
  creator: Creator & { subscriberCount: number; isSelf: boolean };
  likeCount: number;
  commentCount: number;
  viewCount: number;
  viewer: { liked: boolean; subscribed: boolean } | null;
};
export type CommentItem = { id: string; body: string; createdAt: string; user: Creator; mine: boolean };
export type User = { id: string; email: string; handle: string; displayName: string; role: string };
export type StudioVideo = {
  id: string; title: string; description: string; status: "DRAFT" | "UPLOADING" | "PROCESSING" | "READY" | "FAILED";
  visibility: string; thumbnailUrl: string | null; durationSeconds: number | null; createdAt: string; updatedAt: string;
};
export type StudioOverview = {
  items: StudioVideo[]; total: number;
  counts: { total: number; ready: number; processing: number; failed: number; uploading: number; draft: number };
};


export const API = (process.env.NEXT_PUBLIC_API_URL || (process.env.NODE_ENV === "development" ? "http://localhost:4000" : "")).replace(/\/$/, "");

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.name = "ApiError"; this.status = status; }
}

export function messageFrom(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}

type RequestInit2 = { method?: string; token?: string; body?: unknown; signal?: AbortSignal; fallback: string };

async function request<T>(path: string, init: RequestInit2): Promise<T> {
  if (!API) throw new ApiError("Kelira API URL is not configured. Set NEXT_PUBLIC_API_URL in the web deployment settings.", 0);
  const headers: Record<string, string> = {};
  if (init.body !== undefined) headers["Content-Type"] = "application/json";
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  let response: Response;
  try {
    response = await fetch(`${API}${path}`, { method: init.method ?? "GET", cache: "no-store", signal: init.signal, headers, body: init.body !== undefined ? JSON.stringify(init.body) : undefined });
  } catch (cause) {
    if (init.signal?.aborted) throw cause;
    throw new ApiError(`Cannot connect to Kelira API at ${API}. Check NEXT_PUBLIC_API_URL and make sure the API is online.`, 0);
  }
  const data: unknown = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError((data as { error?: string } | null)?.error || init.fallback, response.status);
  return data as T;
}

/** True when an error means the stored session is no longer valid. */
export const isAuthError = (error: unknown) => error instanceof ApiError && error.status === 401;

/** POST /v1/auth/logout-all — revoke every token issued before this request. */
export const revokeAllSessions = (token: string) =>
  request<{ revoked: boolean; message: string }>("/v1/auth/logout-all", { method: "POST", token, fallback: "Could not revoke active sessions." });

export function isVideoItem(value: unknown): value is VideoItem {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  const c = v.creator as Record<string, unknown> | null | undefined;
  return typeof v.id === "string" && typeof v.title === "string" && typeof c?.handle === "string" && typeof c?.displayName === "string";
}

export const FEED_PAGE_SIZE = 24;

/** GET /v1/videos — newest READY + PUBLIC videos; `q` searches title, description and creator on the server. */
export async function fetchVideos(params: { q?: string; limit?: number; offset?: number } = {}, signal?: AbortSignal): Promise<VideoItem[]> {
  const search = new URLSearchParams();
  if (params.q?.trim()) search.set("q", params.q.trim());
  if (params.limit) search.set("limit", String(params.limit));
  if (params.offset) search.set("offset", String(params.offset));
  const query = search.toString();
  const data = await request<unknown>(`/v1/videos${query ? `?${query}` : ""}`, { signal, fallback: "The video service returned an error." });
  if (!Array.isArray(data)) throw new ApiError("Video service returned an unexpected response.", 502);
  return data.filter(isVideoItem).map((v) => ({
    ...v,
    description: typeof v.description === "string" ? v.description : "",
    thumbnailUrl: typeof v.thumbnailUrl === "string" ? v.thumbnailUrl : null,
    durationSeconds: typeof v.durationSeconds === "number" ? v.durationSeconds : null,
    createdAt: typeof v.createdAt === "string" ? v.createdAt : ""
  }));
}


/** GET /v1/videos/mine — authenticated creator dashboard, including non-public processing states. */
export async function fetchStudioVideos(token: string, params: { limit?: number; offset?: number } = {}, signal?: AbortSignal): Promise<StudioOverview> {
  const search = new URLSearchParams();
  if (params.limit) search.set("limit", String(params.limit));
  if (params.offset) search.set("offset", String(params.offset));
  const query = search.toString();
  const data = await request<StudioOverview>(`/v1/videos/mine${query ? `?${query}` : ""}`, { token, signal, fallback: "Creator videos are unavailable." });
  if (!data || !Array.isArray(data.items) || !data.counts) throw new ApiError("Creator dashboard returned an unexpected response.", 502);
  return data;
}

/** POST /v1/videos/:id/retry-processing — retry a failed transcode from the retained source object. */
export const retryVideoProcessing = (id: string, token: string) =>
  request<{ videoId: string; status: "PROCESSING" | "READY"; retried?: boolean }>(`/v1/videos/${encodeURIComponent(id)}/retry-processing`, { method: "POST", token, fallback: "Could not retry video processing." });

/** GET /v1/videos/:id — detail with like/comment counts and, when a token is sent, the viewer's own state. */
export async function fetchVideo(id: string, token?: string, signal?: AbortSignal): Promise<VideoDetail> {
  const data = await request<VideoDetail>(`/v1/videos/${encodeURIComponent(id)}`, { token, signal, fallback: "Video details are unavailable." });
  if (!data || typeof data.id !== "string" || typeof data.creator?.handle !== "string" || typeof data.likeCount !== "number") throw new ApiError("The video details response was invalid.", 502);
  return { ...data, viewCount: typeof data.viewCount === "number" ? data.viewCount : 0, description: data.description ?? "", createdAt: data.createdAt ?? "" };
}

/** GET /v1/videos/:id/playback — returns an absolute URL of the API-served HLS master playlist. */
export async function fetchPlayback(id: string, signal?: AbortSignal): Promise<string> {
  const data = await request<{ playbackUrl?: unknown }>(`/v1/videos/${encodeURIComponent(id)}/playback`, { signal, fallback: "Playback is unavailable" });
  if (typeof data?.playbackUrl !== "string") throw new ApiError("The playback response was invalid.", 502);
  return data.playbackUrl.startsWith("http") ? data.playbackUrl : `${API}${data.playbackUrl}`;
}

export const setLike = (id: string, liked: boolean, token: string) =>
  request<{ liked: boolean; likeCount: number }>(`/v1/videos/${encodeURIComponent(id)}/like`, { method: liked ? "PUT" : "DELETE", token, fallback: "Could not update your like." });

export const setSubscription = (handle: string, subscribed: boolean, token: string) =>
  request<{ subscribed: boolean; subscriberCount: number }>(`/v1/creators/${encodeURIComponent(handle)}/subscription`, { method: subscribed ? "PUT" : "DELETE", token, fallback: "Could not update your subscription." });

export const fetchComments = (id: string, params: { limit?: number; offset?: number }, token?: string, signal?: AbortSignal) =>
  request<{ total: number; items: CommentItem[] }>(`/v1/videos/${encodeURIComponent(id)}/comments?limit=${params.limit ?? 20}&offset=${params.offset ?? 0}`, { token, signal, fallback: "Comments are unavailable." });

export const postComment = (id: string, body: string, token: string) =>
  request<CommentItem>(`/v1/videos/${encodeURIComponent(id)}/comments`, { method: "POST", token, body: { body }, fallback: "Could not post your comment." });

export const deleteComment = (id: string, commentId: string, token: string) =>
  request<{ deleted: boolean }>(`/v1/videos/${encodeURIComponent(id)}/comments/${encodeURIComponent(commentId)}`, { method: "DELETE", token, fallback: "Could not delete the comment." });


export type LibraryVideo = VideoItem & { watchedAt?: string; savedAt?: string };
export type LibraryPage = { items: LibraryVideo[]; total: number };

function libraryQuery(params: { limit?: number; offset?: number } = {}) {
  const query = new URLSearchParams();
  if (params.limit) query.set("limit", String(params.limit));
  if (params.offset) query.set("offset", String(params.offset));
  return query.toString();
}

export const fetchWatchHistory = (token: string, params: { limit?: number; offset?: number } = {}, signal?: AbortSignal) =>
  request<LibraryPage>(`/v1/library/history${libraryQuery(params) ? `?${libraryQuery(params)}` : ""}`, { token, signal, fallback: "Watch history is unavailable." });

export const recordWatchHistory = (videoId: string, token: string) =>
  request<{ recorded: boolean }>(`/v1/library/history/${encodeURIComponent(videoId)}`, { method: "POST", token, fallback: "Could not update watch history." });

export const clearWatchHistory = (token: string) =>
  request<{ cleared: boolean; deleted: number }>("/v1/library/history", { method: "DELETE", token, fallback: "Could not clear watch history." });

export const fetchSavedVideos = (token: string, params: { limit?: number; offset?: number } = {}, signal?: AbortSignal) =>
  request<LibraryPage>(`/v1/library/saved${libraryQuery(params) ? `?${libraryQuery(params)}` : ""}`, { token, signal, fallback: "Saved videos are unavailable." });

export const fetchSavedState = (videoId: string, token: string, signal?: AbortSignal) =>
  request<{ saved: boolean }>(`/v1/library/saved/${encodeURIComponent(videoId)}`, { token, signal, fallback: "Could not check saved state." });

export const setSavedVideo = (videoId: string, saved: boolean, token: string) =>
  request<{ saved: boolean }>(`/v1/library/saved/${encodeURIComponent(videoId)}`, { method: saved ? "PUT" : "DELETE", token, fallback: "Could not update saved videos." });


export type TrendingVideo = VideoItem & { viewCount: number; trendingScore: number };
export type TrendingPage = { items: TrendingVideo[]; total: number; windowDays: number };
export type PlaylistSummary = { id: string; title: string; description: string; visibility: "PUBLIC" | "PRIVATE"; createdAt: string; updatedAt: string; videoCount: number };
export type PlaylistDetail = { id: string; title: string; description: string; visibility: "PUBLIC" | "PRIVATE"; createdAt: string; updatedAt: string; owner: Creator; items: (VideoItem & { addedAt: string })[]; total: number; mine: boolean };

export const fetchTrending = (params: { limit?: number; offset?: number } = {}, signal?: AbortSignal) => {
  const query = new URLSearchParams();
  if (params.limit) query.set("limit", String(params.limit));
  if (params.offset) query.set("offset", String(params.offset));
  const suffix = query.toString();
  return request<TrendingPage>(`/v1/trending${suffix ? `?${suffix}` : ""}`, { signal, fallback: "Trending videos are unavailable." });
};

export const recordVideoView = (videoId: string, token?: string) =>
  request<{ counted: boolean }>(`/v1/videos/${encodeURIComponent(videoId)}/view`, { method: "POST", token, fallback: "Could not record this view." });

export const fetchPlaylists = (token: string, signal?: AbortSignal) =>
  request<{ items: PlaylistSummary[] }>("/v1/playlists", { token, signal, fallback: "Your playlists are unavailable." });

export const createPlaylist = (token: string, data: { title: string; description?: string; visibility?: "PUBLIC" | "PRIVATE" }) =>
  request<PlaylistSummary>("/v1/playlists", { method: "POST", token, body: data, fallback: "Could not create playlist." });

export const fetchPlaylist = (id: string, token?: string, signal?: AbortSignal) =>
  request<PlaylistDetail>(`/v1/playlists/${encodeURIComponent(id)}`, { token, signal, fallback: "Playlist is unavailable." });

export const addVideoToPlaylist = (id: string, videoId: string, token: string) =>
  request<{ added: boolean }>(`/v1/playlists/${encodeURIComponent(id)}/videos/${encodeURIComponent(videoId)}`, { method: "PUT", token, fallback: "Could not add video to playlist." });

export const removeVideoFromPlaylist = (id: string, videoId: string, token: string) =>
  request<{ removed: boolean }>(`/v1/playlists/${encodeURIComponent(id)}/videos/${encodeURIComponent(videoId)}`, { method: "DELETE", token, fallback: "Could not remove video from playlist." });

export const deletePlaylist = (id: string, token: string) =>
  request<{ deleted: boolean }>(`/v1/playlists/${encodeURIComponent(id)}`, { method: "DELETE", token, fallback: "Could not delete playlist." });


export type ReportReason = "SPAM" | "HARASSMENT" | "HATEFUL_CONTENT" | "VIOLENCE" | "SEXUAL_CONTENT" | "COPYRIGHT" | "MISINFORMATION" | "OTHER";
export type ReportStatus = "PENDING" | "REVIEWED" | "ACTIONED" | "DISMISSED";
export type ModerationReport = {
  id: string; reason: ReportReason; details: string; status: ReportStatus; createdAt: string; updatedAt: string;
  reporter: { id: string; handle: string; displayName: string };
  video: { id: string; title: string; visibility: string; status: string; creator: Creator };
  resolvedBy: { id: string; handle: string; displayName: string } | null;
};
export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
  { value: "SPAM", label: "Spam or misleading" }, { value: "HARASSMENT", label: "Harassment or bullying" },
  { value: "HATEFUL_CONTENT", label: "Hateful content" }, { value: "VIOLENCE", label: "Violence or dangerous acts" },
  { value: "SEXUAL_CONTENT", label: "Sexual content" }, { value: "COPYRIGHT", label: "Copyright concern" },
  { value: "MISINFORMATION", label: "Misinformation" }, { value: "OTHER", label: "Other" }
];
export const reportVideo = (id: string, reason: ReportReason, details: string, token: string) =>
  request<{ id: string; status: ReportStatus; createdAt: string }>(`/v1/videos/${encodeURIComponent(id)}/report`, { method: "POST", token, body: { reason, details }, fallback: "Could not submit this report." });
export const fetchModerationReports = (token: string, params: { status?: ReportStatus; limit?: number; offset?: number } = {}, signal?: AbortSignal) => {
  const query = new URLSearchParams();
  if (params.status) query.set("status", params.status);
  if (params.limit) query.set("limit", String(params.limit));
  if (params.offset) query.set("offset", String(params.offset));
  const suffix = query.toString();
  return request<{ items: ModerationReport[]; total: number; limit: number; offset: number }>(`/v1/moderation/reports${suffix ? `?${suffix}` : ""}`, { token, signal, fallback: "Moderation reports are unavailable." });
};
export const updateModerationReport = (id: string, status: Exclude<ReportStatus, "PENDING">, token: string) =>
  request<{ id: string; status: ReportStatus; resolvedAt: string | null; resolvedById: string | null }>(`/v1/moderation/reports/${encodeURIComponent(id)}`, { method: "PATCH", token, body: { status }, fallback: "Could not update this report." });
