import { createHmac } from "node:crypto";
import { env } from "../env.js";
import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import type { IdentityLookup } from "../lib/identity.js";

type Deps = { prisma: PrismaClient; identity: IdentityLookup; thumbnailUrl: (key: string) => Promise<string> };
type TrendingRow = {
  id: string; title: string; description: string; thumbnailKey: string | null;
  durationSeconds: number | null; createdAt: Date; handle: string; displayName: string;
  viewCount: bigint | number; trendingScore: number;
};
const PUBLIC = { status: "READY" as const, visibility: "PUBLIC" };
const windowLimit = (max: number) => ({ config: { rateLimit: { max, timeWindow: "1 minute" } } });

export function makeDiscoveryRoutes({ prisma, identity, thumbnailUrl }: Deps) {
  return async function discoveryRoutes(app: FastifyInstance) {
    app.post("/videos/:id/view", windowLimit(120), async (req, reply) => {
      const id = (req.params as { id: string }).id;
      if (!(await prisma.video.findFirst({ where: { id, ...PUBLIC }, select: { id: true } }))) return reply.code(404).send({ error: "Video is not available" });
      const viewer = await identity(req.headers.authorization);
      const userAgent = String(req.headers["user-agent"] ?? "").slice(0, 300);
      const viewerKey = viewer ? "user:" + viewer.id : "anon:" + createHmac("sha256", env.JWT_SECRET).update(req.ip + "|" + userAgent).digest("hex");
      const viewDate = new Date().toISOString().slice(0, 10);
      const result = await prisma.videoView.createMany({ data: [{ videoId: id, userId: viewer?.id ?? null, viewerKey, viewDate }], skipDuplicates: true });
      return { counted: result.count === 1 };
    });

    app.get("/trending", async (req) => {
      const query = req.query as Record<string, unknown>;
      const limit = typeof query.limit === "string" && /^\\d+$/.test(query.limit) ? Math.min(Math.max(Number(query.limit), 1), 48) : 24;
      const offset = typeof query.offset === "string" && /^\\d+$/.test(query.offset) ? Math.min(Number(query.offset), 10000) : 0;
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      // Rank every eligible public video in SQL; do not truncate by upload date.
      const sql = `
        WITH recent_views AS (
          SELECT "videoId", COUNT(*)::bigint AS count FROM "VideoView"
          WHERE "viewedAt" >= $1 GROUP BY "videoId"
        ), recent_likes AS (
          SELECT "videoId", COUNT(*)::bigint AS count FROM "VideoLike"
          WHERE "createdAt" >= $1 GROUP BY "videoId"
        ), recent_comments AS (
          SELECT "videoId", COUNT(*)::bigint AS count FROM "Comment"
          WHERE "createdAt" >= $1 GROUP BY "videoId"
        )
        SELECT v."id", v."title", v."description", v."thumbnailKey",
               v."durationSeconds", v."createdAt", u."handle", u."displayName",
               COALESCE(rv.count, 0)::bigint AS "viewCount",
               ((COALESCE(rv.count, 0) * 3 + COALESCE(rl.count, 0) * 2 +
                 COALESCE(rc.count, 0) * 3 + 1) /
                 POWER(GREATEST(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - v."createdAt")) / 3600, 1) + 2, 0.35)
               )::double precision AS "trendingScore"
        FROM "Video" v
        INNER JOIN "User" u ON u."id" = v."creatorId"
        LEFT JOIN recent_views rv ON rv."videoId" = v."id"
        LEFT JOIN recent_likes rl ON rl."videoId" = v."id"
        LEFT JOIN recent_comments rc ON rc."videoId" = v."id"
        WHERE v."status" = 'READY' AND v."visibility" = 'PUBLIC'
        ORDER BY "trendingScore" DESC, v."createdAt" DESC, v."id" DESC
        LIMIT $2 OFFSET $3
      `;
      const [ranked, total] = await Promise.all([
        prisma.$queryRawUnsafe<TrendingRow[]>(sql, since, limit, offset),
        prisma.video.count({ where: PUBLIC })
      ]);
      const items = await Promise.all(ranked.map(async (video) => ({
        id: video.id, title: video.title, description: video.description,
        thumbnailUrl: video.thumbnailKey ? await thumbnailUrl(video.thumbnailKey) : null,
        durationSeconds: video.durationSeconds, createdAt: video.createdAt,
        creator: { handle: video.handle, displayName: video.displayName },
        viewCount: Number(video.viewCount),
        trendingScore: Math.round(Number(video.trendingScore) * 100) / 100
      })));
      return { items, total, windowDays: 7 };
    });
  };
}
