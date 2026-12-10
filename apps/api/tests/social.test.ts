import test from "node:test";
import assert from "node:assert/strict";
import { makeVideoSocialRoutes } from "../src/routes/social.ts";
import { makeCreatorRoutes } from "../src/routes/creators.ts";
import { makeApp, makeDb, tokens } from "./harness.ts";

async function setup() {
  const { db, t } = makeDb();
  const users = { amy: { id: "u1", handle: "amy", displayName: "Amy", role: "CREATOR" }, bob: { id: "u2", handle: "bob", displayName: "Bob", role: "USER" }, root: { id: "u3", handle: "root", displayName: "Root", role: "ADMIN" } };
  t.user.push(...Object.values(users));
  t.video.push({ id: "v1", creatorId: "u1", title: "Hello", description: "d", status: "READY", visibility: "PUBLIC", thumbnailKey: "thumb/1", durationSeconds: 60, createdAt: "2026-12-01T00:00:00Z" },
    { id: "v2", creatorId: "u1", title: "Private", description: "", status: "READY", visibility: "PRIVATE", thumbnailKey: null, durationSeconds: 5, createdAt: "2026-12-02T00:00:00Z" },
    { id: "v3", creatorId: "u1", title: "Processing", description: "", status: "PROCESSING", visibility: "PUBLIC", thumbnailKey: null, durationSeconds: null, createdAt: "2026-12-03T00:00:00Z" });
  const identity = tokens({ amy: users.amy, bob: users.bob, root: users.root });
  const server = makeApp();
  await server.register(makeVideoSocialRoutes({ prisma: db, identity, thumbnailUrl: async (k) => `https://s3/${k}` }), "/v1/videos");
  await server.register(makeCreatorRoutes({ prisma: db, identity }), "/v1/creators");
  const as = (name: string) => ({ Authorization: `Bearer ${name}` });
  return { ...server, t, as };
}

test("detail: public READY video with counts and signed thumbnail; anonymous has no viewer state", async () => {
  const s = await setup();
  const res = await s.inject("GET", "/v1/videos/v1");
  assert.equal(res.status, 200);
  assert.deepEqual({ ...res.body, createdAt: undefined }, { id: "v1", title: "Hello", description: "d", thumbnailUrl: "https://s3/thumb/1", durationSeconds: 60, createdAt: undefined, creator: { handle: "amy", displayName: "Amy", subscriberCount: 0, isSelf: false }, likeCount: 0, commentCount: 0, viewer: null });
});
test("detail: private, processing and unknown videos are 404", async () => {
  const s = await setup();
  for (const id of ["v2", "v3", "nope"]) assert.equal((await s.inject("GET", `/v1/videos/${id}`)).status, 404);
});
test("like is auth-only, idempotent, reversible, and reflected in detail", async () => {
  const s = await setup();
  assert.equal((await s.inject("PUT", "/v1/videos/v1/like")).status, 401);
  assert.deepEqual((await s.inject("PUT", "/v1/videos/v1/like", { headers: s.as("bob") })).body, { liked: true, likeCount: 1 });
  assert.deepEqual((await s.inject("PUT", "/v1/videos/v1/like", { headers: s.as("bob") })).body, { liked: true, likeCount: 1 }, "second like does not double count");
  assert.equal((await s.inject("PUT", "/v1/videos/v1/like", { headers: s.as("amy") })).body.likeCount, 2);
  const detail = (await s.inject("GET", "/v1/videos/v1", { headers: s.as("bob") })).body;
  assert.equal(detail.likeCount, 2); assert.equal(detail.viewer.liked, true);
  assert.deepEqual((await s.inject("DELETE", "/v1/videos/v1/like", { headers: s.as("bob") })).body, { liked: false, likeCount: 1 });
  assert.equal((await s.inject("PUT", "/v1/videos/v2/like", { headers: s.as("bob") })).status, 404, "cannot like a private video");
});
test("comments: validate, create, list newest-first with mine flag, paginate", async () => {
  const s = await setup();
  assert.equal((await s.inject("POST", "/v1/videos/v1/comments", { body: { body: "hi" } })).status, 401);
  for (const bad of [{}, { body: "" }, { body: "   " }, { body: "x".repeat(1001) }, { body: 5 }]) assert.equal((await s.inject("POST", "/v1/videos/v1/comments", { headers: s.as("bob"), body: bad })).status, 400);
  const first = await s.inject("POST", "/v1/videos/v1/comments", { headers: s.as("bob"), body: { body: "  first  " } });
  assert.equal(first.status, 201); assert.equal(first.body.body, "first"); assert.equal(first.body.mine, true);
  await s.inject("POST", "/v1/videos/v1/comments", { headers: s.as("amy"), body: { body: "second" } });
  const list = (await s.inject("GET", "/v1/videos/v1/comments", { headers: s.as("bob") })).body;
  assert.equal(list.total, 2);
  assert.deepEqual(list.items.map((c: any) => [c.body, c.mine, c.user.handle]), [["second", false, "amy"], ["first", true, "bob"]]);
  assert.equal((await s.inject("GET", "/v1/videos/v1/comments?limit=1&offset=1")).body.items[0].body, "first");
  assert.equal((await s.inject("GET", "/v1/videos/v1")).body.commentCount, 2);
  assert.equal((await s.inject("POST", "/v1/videos/v2/comments", { headers: s.as("bob"), body: { body: "x" } })).status, 404);
});
test("comment delete: author or admin only", async () => {
  const s = await setup();
  const id = (await s.inject("POST", "/v1/videos/v1/comments", { headers: s.as("bob"), body: { body: "mine" } })).body.id;
  assert.equal((await s.inject("DELETE", `/v1/videos/v1/comments/${id}`)).status, 401);
  assert.equal((await s.inject("DELETE", `/v1/videos/v1/comments/${id}`, { headers: s.as("amy") })).status, 403, "other users cannot delete");
  assert.equal((await s.inject("DELETE", `/v1/videos/v1/comments/${id}`, { headers: s.as("root") })).status, 200, "admin can");
  assert.equal((await s.inject("DELETE", `/v1/videos/v1/comments/${id}`, { headers: s.as("bob") })).status, 404, "already gone");
  const again = (await s.inject("POST", "/v1/videos/v1/comments", { headers: s.as("bob"), body: { body: "own" } })).body.id;
  assert.equal((await s.inject("DELETE", `/v1/videos/other/comments/${again}`, { headers: s.as("bob") })).status, 404, "comment must belong to that video");
  assert.equal((await s.inject("DELETE", `/v1/videos/v1/comments/${again}`, { headers: s.as("bob") })).status, 200);
});
test("subscriptions: profile counts, idempotent subscribe, no self-subscribe, unsubscribe", async () => {
  const s = await setup();
  assert.deepEqual((await s.inject("GET", "/v1/creators/AMY")).body, { handle: "amy", displayName: "Amy", subscriberCount: 0, videoCount: 1, viewer: null });
  assert.equal((await s.inject("GET", "/v1/creators/ghost")).status, 404);
  assert.equal((await s.inject("PUT", "/v1/creators/amy/subscription")).status, 401);
  assert.equal((await s.inject("PUT", "/v1/creators/amy/subscription", { headers: s.as("amy") })).status, 400);
  assert.deepEqual((await s.inject("PUT", "/v1/creators/amy/subscription", { headers: s.as("bob") })).body, { subscribed: true, subscriberCount: 1 });
  assert.equal((await s.inject("PUT", "/v1/creators/amy/subscription", { headers: s.as("bob") })).body.subscriberCount, 1);
  const detail = (await s.inject("GET", "/v1/videos/v1", { headers: s.as("bob") })).body;
  assert.equal(detail.creator.subscriberCount, 1); assert.equal(detail.viewer.subscribed, true);
  assert.equal((await s.inject("GET", "/v1/videos/v1", { headers: s.as("amy") })).body.creator.isSelf, true);
  assert.deepEqual((await s.inject("DELETE", "/v1/creators/amy/subscription", { headers: s.as("bob") })).body, { subscribed: false, subscriberCount: 0 });
});
