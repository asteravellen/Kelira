import test from "node:test";
import assert from "node:assert/strict";
import { makeDiscoveryRoutes } from "../src/routes/discovery.ts";
import { makeApp } from "./harness.ts";

test("Trending ranks globally and paginates after ranking, including older popular videos", async () => {
  let capturedSql = "";
  let capturedParams: unknown[] = [];
  const olderVideo = {
    id: "old-popular", title: "Evergreen hit", description: "Still popular",
    thumbnailKey: "thumb/old", durationSeconds: 240,
    createdAt: new Date("2025-01-01T00:00:00.000Z"),
    handle: "creator", displayName: "Creator", viewCount: 2500n, trendingScore: 31.456
  };
  const prisma: any = {
    $queryRawUnsafe: async (sql: string, ...params: unknown[]) => {
      capturedSql = sql;
      capturedParams = params;
      return [olderVideo];
    },
    video: { count: async ({ where }: any) => {
      assert.deepEqual(where, { status: "READY", visibility: "PUBLIC" });
      return 241;
    } }
  };
  const app = makeApp();
  await app.register(makeDiscoveryRoutes({
    prisma, identity: async () => null, jwtSecret: "test-secret-for-discovery",
    thumbnailUrl: async (key) => `https://cdn.example/${key}`
  }), "/v1");

  const response = await app.inject("GET", "/v1/trending?limit=10&offset=20");
  assert.equal(response.status, 200);
  assert.equal(response.body.total, 241);
  assert.equal(response.body.items[0].id, "old-popular");
  assert.equal(response.body.items[0].viewCount, 2500);
  assert.equal(response.body.items[0].trendingScore, 31.46);
  assert.equal(response.body.items[0].thumbnailUrl, "https://cdn.example/thumb/old");
  assert.match(capturedSql, /FROM "Video" v/);
  assert.match(capturedSql, /LEFT JOIN recent_views/);
  assert.match(capturedSql, /ORDER BY "trendingScore" DESC/);
  assert.doesNotMatch(capturedSql, /LIMIT 120/);
  assert.equal(capturedParams[1], 10);
  assert.equal(capturedParams[2], 20);
});
