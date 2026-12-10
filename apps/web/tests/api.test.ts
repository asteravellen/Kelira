import test from "node:test";
import assert from "node:assert/strict";

process.env.NEXT_PUBLIC_API_URL = "https://api.example.test/";
const api = await import("../src/lib/api.ts");

type Call = { url: string; init: RequestInit };
function mockFetch(respond: (call: Call) => { status?: number; body?: unknown } | Error) {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const call = { url, init }; calls.push(call);
    const out = respond(call);
    if (out instanceof Error) throw out;
    return { ok: (out.status ?? 200) < 400, status: out.status ?? 200, json: async () => out.body } as Response;
  }) as typeof fetch;
  return calls;
}
const item = (id: string) => ({ id, title: `t${id}`, description: "d", thumbnailUrl: null, durationSeconds: 10, createdAt: "2026-12-01T00:00:00Z", creator: { handle: "h", displayName: "H" } });

test("API base URL drops the trailing slash", () => assert.equal(api.API, "https://api.example.test"));

test("fetchVideos sends q/limit/offset, drops malformed items, fills defaults", async () => {
  const calls = mockFetch(() => ({ body: [item("1"), { id: 5 }, null, { ...item("2"), description: undefined, durationSeconds: "x" }] }));
  const videos = await api.fetchVideos({ q: "  pasta night ", limit: 24, offset: 24 });
  assert.equal(calls[0].url, "https://api.example.test/v1/videos?q=pasta+night&limit=24&offset=24");
  assert.deepEqual(videos.map((v) => v.id), ["1", "2"]);
  assert.equal(videos[1].description, ""); assert.equal(videos[1].durationSeconds, null);
  await api.fetchVideos();
  assert.equal(calls[1].url, "https://api.example.test/v1/videos");
});
test("fetchVideos rejects non-array bodies and maps network failures to ApiError(0)", async () => {
  mockFetch(() => ({ body: { items: [] } }));
  await assert.rejects(api.fetchVideos(), (e: any) => e.name === "ApiError" && e.status === 502);
  mockFetch(() => new TypeError("failed"));
  await assert.rejects(api.fetchVideos(), (e: any) => e.status === 0 && /Cannot connect/.test(e.message));
});
test("server error messages are surfaced; 401 is recognised as an auth error", async () => {
  mockFetch(() => ({ status: 404, body: { error: "Video is not available" } }));
  await assert.rejects(api.fetchPlayback("x"), (e: any) => e.status === 404 && e.message === "Video is not available");
  mockFetch(() => ({ status: 401, body: { error: "Authentication required" } }));
  await assert.rejects(api.setLike("v", true, "t"), (e: unknown) => api.isAuthError(e));
  mockFetch(() => ({ status: 500, body: null }));
  await assert.rejects(api.fetchVideos(), (e: any) => e.message === "The video service returned an error.");
});
test("fetchPlayback returns an absolute URL for relative and absolute responses", async () => {
  mockFetch(() => ({ body: { playbackUrl: "/v1/videos/abc/hls/master.m3u8" } }));
  assert.equal(await api.fetchPlayback("abc"), "https://api.example.test/v1/videos/abc/hls/master.m3u8");
  mockFetch(() => ({ body: { playbackUrl: "https://cdn.test/m.m3u8" } }));
  assert.equal(await api.fetchPlayback("abc"), "https://cdn.test/m.m3u8");
  mockFetch(() => ({ body: {} }));
  await assert.rejects(api.fetchPlayback("abc"), (e: any) => e.status === 502);
});
test("ids are URL-encoded", async () => {
  const calls = mockFetch(() => ({ body: { playbackUrl: "/x" } }));
  await api.fetchPlayback("a/b?c");
  assert.equal(calls[0].url, "https://api.example.test/v1/videos/a%2Fb%3Fc/playback");
});
test("fetchVideo sends the token and validates the shape", async () => {
  const detail = { ...item("1"), creator: { handle: "h", displayName: "H", subscriberCount: 2, isSelf: false }, likeCount: 3, commentCount: 1, viewer: { liked: true, subscribed: false } };
  const calls = mockFetch(() => ({ body: detail }));
  const video = await api.fetchVideo("1", "tok");
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer tok");
  assert.equal(video.likeCount, 3);
  mockFetch(() => ({ body: { id: "1" } }));
  await assert.rejects(api.fetchVideo("1"), (e: any) => e.status === 502);
});
test("like / subscribe / comment requests use the right verb, path, auth and body", async () => {
  const calls = mockFetch(() => ({ body: { ok: true } }));
  await api.setLike("v1", true, "T"); await api.setLike("v1", false, "T");
  await api.setSubscription("Amy", true, "T"); await api.setSubscription("amy", false, "T");
  await api.postComment("v1", "hello", "T"); await api.deleteComment("v1", "c9", "T");
  await api.fetchComments("v1", { limit: 5, offset: 10 });
  assert.deepEqual(calls.map((c) => `${c.init.method} ${c.url.replace("https://api.example.test", "")}`), [
    "PUT /v1/videos/v1/like", "DELETE /v1/videos/v1/like", "PUT /v1/creators/Amy/subscription", "DELETE /v1/creators/amy/subscription",
    "POST /v1/videos/v1/comments", "DELETE /v1/videos/v1/comments/c9", "GET /v1/videos/v1/comments?limit=5&offset=10"]);
  for (const c of calls.slice(0, 6)) assert.equal((c.init.headers as Record<string, string>).Authorization, "Bearer T");
  assert.equal(calls[4].init.body, JSON.stringify({ body: "hello" }));
  assert.equal((calls[4].init.headers as Record<string, string>)["Content-Type"], "application/json");
  assert.equal((calls[0].init.headers as Record<string, string>)["Content-Type"], undefined, "no JSON header without a body");
  assert.equal((calls[6].init.headers as Record<string, string>).Authorization, undefined, "anonymous read sends no token");
});
