import test from "node:test";
import assert from "node:assert/strict";
import { makeModerationRoutes } from "../src/routes/moderation.ts";
import { makeApp } from "./harness.ts";

const viewer = { id: "viewer-1", role: "USER" };
const admin = { id: "admin-1", role: "ADMIN" };
async function setup() {
  let created = false;
  const state = { visibility: "PUBLIC", status: "PENDING" as string };
  const report = { id: "report-1", videoId: "video-1", status: "PENDING", createdAt: new Date("2026-12-10T00:00:00Z") };
  const prisma: any = {
    video: {
      findFirst: async () => ({ id: "video-1", creatorId: "creator-1" }),
      update: async ({ data }: any) => { state.visibility = data.visibility; return { id: "video-1", ...state }; }
    },
    contentReport: {
      create: async ({ data }: any) => {
        if (created) throw Object.assign(new Error("duplicate"), { code: "P2002" });
        created = true;
        return { ...report, ...data };
      },
      findUnique: async () => ({ id: report.id, videoId: report.videoId }),
      update: async ({ data }: any) => { state.status = data.status; return { id: report.id, status: data.status, ...data }; }
    },
    $transaction: async (callback: (tx: any) => Promise<unknown>) => callback(prisma)
  };
  const app = makeApp();
  await app.register(makeModerationRoutes({ prisma, identity: async (header) => header === "Bearer admin" ? admin : header === "Bearer viewer" ? viewer : null }), "/v1");
  return { app, state };
}

test("video reports require authentication", async () => {
  const { app } = await setup();
  const response = await app.inject("POST", "/v1/videos/video-1/report", { body: { reason: "SPAM" } });
  assert.equal(response.status, 401);
});

test("video report validates reason and rejects duplicate submissions", async () => {
  const { app } = await setup();
  const invalid = await app.inject("POST", "/v1/videos/video-1/report", { headers: { authorization: "Bearer viewer" }, body: { reason: "NOT_A_REASON" } });
  assert.equal(invalid.status, 400);
  const first = await app.inject("POST", "/v1/videos/video-1/report", { headers: { authorization: "Bearer viewer" }, body: { reason: "SPAM", details: "Suspicious link" } });
  assert.equal(first.status, 201);
  const duplicate = await app.inject("POST", "/v1/videos/video-1/report", { headers: { authorization: "Bearer viewer" }, body: { reason: "SPAM" } });
  assert.equal(duplicate.status, 409);
});

test("taking action on a report makes the video private", async () => {
  const { app, state } = await setup();
  const forbidden = await app.inject("PATCH", "/v1/moderation/reports/report-1", { headers: { authorization: "Bearer viewer" }, body: { status: "ACTIONED" } });
  assert.equal(forbidden.status, 403);
  const response = await app.inject("PATCH", "/v1/moderation/reports/report-1", { headers: { authorization: "Bearer admin" }, body: { status: "ACTIONED" } });
  assert.equal(response.status, 200);
  assert.equal(state.visibility, "PRIVATE");
  assert.equal(state.status, "ACTIONED");
});
