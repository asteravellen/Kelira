import { createHmac } from "node:crypto";
import { env } from "../env.js";
import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import type { IdentityLookup } from "../lib/identity.js";

type Deps = { prisma: PrismaClient; identity: IdentityLookup; thumbnailUrl: (key: string) => Promise<string> };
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
      const limit = typeof query.limit === "string" && /^\d+$/.test(query.limit) ? Math.min(Math.max(Number(query.limit), 1), 48) : 24;
      const offset = typeof query.offset === "string" && /^\d+$/.test(query.offset) ? Math.min(Number(query.offset), 10000) : 0;
      const since = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
      const candidates = await prisma.video.findMany({ where: PUBLIC, take: 120, orderBy: [{ createdAt: "desc" }, { id: "desc" }], select: { id: true, title: true, description: true, thumbnailKey: true, durationSeconds: true, createdAt: true, creator: { select: { handle: true, displayName: true } } } });
      if (!candidates.length) return { items: [], total: 0, windowDays: 7 };
      const ids = candidates.map(video => video.id);
      const [views, likes, comments] = await Promise.all([
        prisma.videoView.groupBy({ by: ["videoId"], where: { videoId: { in: ids }, viewedAt: { gte: since } }, _count: { _all: true } }),
        prisma.videoLike.groupBy({ by: ["videoId"], where: { videoId: { in: ids }, createdAt: { gte: since } }, _count: { _all: true } }),
        prisma.comment.groupBy({ by: ["videoId"], where: { videoId: { in: ids }, createdAt: { gte: since } }, _count: { _all: true } })
      ]);
      const viewCounts = new Map<string, number>(views.map(row => [row.videoId, row._count._all] as [string, number]));
      const likeCounts = new Map<string, number>(likes.map(row => [row.videoId, row._count._all] as [string, number]));
      const commentCounts = new Map<string, number>(comments.map(row => [row.videoId, row._count._all] as [string, number]));
      const ranked = candidates.map(video => {
        const viewCount = viewCounts.get(video.id) ?? 0;
        const likeCount = likeCounts.get(video.id) ?? 0;
        const commentCount = commentCounts.get(video.id) ?? 0;
        const ageHours = Math.max(1, (Date.now() - video.createdAt.getTime()) / 3600000);
        const score = (viewCount * 3 + likeCount * 2 + commentCount * 3 + 1) / Math.pow(ageHours + 2, 0.35);
        return { video, viewCount, score };
      }).sort((a, b) => b.score - a.score || b.video.createdAt.getTime() - a.video.createdAt.getTime());
      const page = ranked.slice(offset, offset + limit);
      const items = await Promise.all(page.map(async ({ video, viewCount, score }) => {
        const { thumbnailKey, ...rest } = video;
        return { ...rest, thumbnailUrl: thumbnailKey ? await thumbnailUrl(thumbnailKey) : null, viewCount, trendingScore: Math.round(score * 100) / 100 };
      }));
      return { items, total: ranked.length, windowDays: 7 };
    });
  };
}