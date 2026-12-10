import test from "node:test";
import assert from "node:assert/strict";
import { searchVideos, tokenize, matchesDuration } from "../src/lib/search.ts";
import { formatDuration, timeAgo } from "../src/lib/format.ts";

const v = (id: string, title: string, over: Record<string, unknown> = {}) => ({
  id, title, description: "", thumbnailUrl: null, durationSeconds: 120, createdAt: "2026-12-01T00:00:00Z",
  creator: { handle: "mira", displayName: "Mira Santos" }, ...over
});
const videos = [
  v("a", "Cooking pasta at home", { createdAt: "2026-12-01T00:00:00Z" }),
  v("b", "Mountain hike vlog", { description: "pasta picnic at the summit", durationSeconds: 900, createdAt: "2026-12-05T00:00:00Z" }),
  v("c", "Pasta masterclass", { creator: { handle: "chef_dani", displayName: "Dani" }, durationSeconds: 2400, createdAt: "2026-12-03T00:00:00Z" }),
  v("d", "Café ambience", { durationSeconds: null, createdAt: "2026-11-20T00:00:00Z" })
];
const ids = (list: { id: string }[]) => list.map((x) => x.id).join("");

test("tokenize lowercases, strips accents and @", () => {
  assert.deepEqual(tokenize("  Café  @Mira!! "), ["cafe", "mira"]);
  assert.deepEqual(tokenize(""), []);
});
test("empty query returns everything, newest first", () => {
  assert.equal(ids(searchVideos(videos, { query: "" })), "bcad");
});
test("title match outranks description match; non-matches excluded", () => {
  assert.equal(ids(searchVideos(videos, { query: "pasta" })), "cab"); // c: word-start title, a: title, b: description only
  assert.equal(searchVideos(videos, { query: "zzz" }).length, 0);
});
test("all tokens must match (AND)", () => {
  assert.equal(ids(searchVideos(videos, { query: "pasta home" })), "a");
});
test("searches creator name and handle, accent-insensitively", () => {
  assert.equal(ids(searchVideos(videos, { query: "chef_dani" })), "c");
  assert.equal(ids(searchVideos(videos, { query: "cafe" })), "d");
  assert.equal(ids(searchVideos(videos, { query: "@mira", sort: "newest" })), "bad");
});
test("sort=newest overrides relevance", () => {
  assert.equal(ids(searchVideos(videos, { query: "pasta", sort: "newest" })), "bca");
});
test("duration filters, null duration only matches 'any'", () => {
  assert.equal(ids(searchVideos(videos, { query: "", duration: "short" })), "a");
  assert.equal(ids(searchVideos(videos, { query: "", duration: "medium" })), "b");
  assert.equal(ids(searchVideos(videos, { query: "", duration: "long" })), "c");
  assert.equal(matchesDuration(null, "any"), true);
  assert.equal(matchesDuration(null, "short"), false);
});
test("does not mutate the input array", () => {
  const copy = [...videos];
  searchVideos(videos, { query: "pasta", sort: "newest" });
  assert.deepEqual(videos, copy);
});
test("formatDuration", () => {
  assert.equal(formatDuration(65), "1:05");
  assert.equal(formatDuration(3725), "1:02:05");
  assert.equal(formatDuration(null), "—");
  assert.equal(formatDuration(0), "—");
});
test("timeAgo", () => {
  const now = Date.parse("2026-12-10T12:00:00Z");
  assert.equal(timeAgo("2026-12-10T11:59:40Z", now), "Just now");
  assert.equal(timeAgo("2026-12-10T10:00:00Z", now), "2 hours ago");
  assert.equal(timeAgo("2026-12-09T12:00:00Z", now), "1 day ago");
  assert.equal(timeAgo("2026-11-01T12:00:00Z", now), "1 month ago");
  assert.equal(timeAgo("garbage", now), "");
});
