import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import type { IdentityLookup } from "../lib/identity.js";

type LibraryDeps = { prisma: PrismaClient; identity: IdentityLookup; thumbnailUrl: (key: string) => Promise<string> };
const PUBLIC = { status: "READY" as const, visibility: "PUBLIC" };
const limited = (max: number) => ({ config: { rateLimit: { max, timeWindow: "1 minute" } } });
const paging = (query: Record<string, unknown>) => ({
  take: typeof query.limit === "string" && /^\d+$/.test(query.limit) ? Math.min(Math.max(Number(query.limit), 1), 50) : 24,
  skip: typeof query.offset === "string" && /^\d+$/.test(query.offset) ? Math.min(Number(query.offset), 100000) : 0
});

export function makeLibraryRoutes({ prisma, identity, thumbnailUrl }: LibraryDeps) {
  return async function libraryRoutes(app: FastifyInstance) {
    app.get("/history", async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const { take, skip } = paging(req.query as Record<string, unknown>);
      const [rows, total] = await Promise.all([
        prisma.watchHistory.findMany({
          where: { userId: viewer.id, video: PUBLIC },
          orderBy: [{ watchedAt: "desc" }, { id: "desc" }], skip, take,
          select: { watchedAt: true, video: { select: { id: true, title: true, description: true, thumbnailKey: true, durationSeconds: true, createdAt: true, creator: { select: { handle: true, displayName: true } } } } }
        }),
        prisma.watchHistory.count({ where: { userId: viewer.id, video: PUBLIC } })
      ]);
      const items = await Promise.all(rows.map(async row => {
        const { thumbnailKey, ...video } = row.video;
        return { ...video, thumbnailUrl: thumbnailKey ? await thumbnailUrl(thumbnailKey) : null, watchedAt: row.watchedAt };
      }));
      return { items, total };
    });

    app.post("/history/:videoId", limited(90), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const videoId = (req.params as { videoId: string }).videoId;
      const video = await prisma.video.findFirst({ where: { id: videoId, ...PUBLIC }, select: { id: true } });
      if (!video) return reply.code(404).send({ error: "Video is not available" });
      await prisma.watchHistory.upsert({
        where: { userId_videoId: { userId: viewer.id, videoId } },
        create: { userId: viewer.id, videoId },
        update: { watchedAt: new Date() }
      });
      return reply.code(200).send({ recorded: true });
    });

    app.delete("/history", limited(10), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const result = await prisma.watchHistory.deleteMany({ where: { userId: viewer.id } });
      return { cleared: true, deleted: result.count };
    });

    app.get("/saved", async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const { take, skip } = paging(req.query as Record<string, unknown>);
      const [rows, total] = await Promise.all([
        prisma.savedVideo.findMany({
          where: { userId: viewer.id, video: PUBLIC },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take,
          select: { createdAt: true, video: { select: { id: true, title: true, description: true, thumbnailKey: true, durationSeconds: true, createdAt: true, creator: { select: { handle: true, displayName: true } } } } }
        }),
        prisma.savedVideo.count({ where: { userId: viewer.id, video: PUBLIC } })
      ]);
      const items = await Promise.all(rows.map(async row => {
        const { thumbnailKey, ...video } = row.video;
        return { ...video, thumbnailUrl: thumbnailKey ? await thumbnailUrl(thumbnailKey) : null, savedAt: row.createdAt };
      }));
      return { items, total };
    });

    app.get("/saved/:videoId", async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const videoId = (req.params as { videoId: string }).videoId;
      const saved = await prisma.savedVideo.findUnique({ where: { userId_videoId: { userId: viewer.id, videoId } }, select: { id: true } });
      return { saved: Boolean(saved) };
    });

    app.put("/saved/:videoId", limited(60), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const videoId = (req.params as { videoId: string }).videoId;
      if (!(await prisma.video.findFirst({ where: { id: videoId, ...PUBLIC }, select: { id: true } }))) return reply.code(404).send({ error: "Video is not available" });
      await prisma.savedVideo.upsert({
        where: { userId_videoId: { userId: viewer.id, videoId } },
        create: { userId: viewer.id, videoId }, update: {}
      });
      return { saved: true };
    });

    app.delete("/saved/:videoId", limited(60), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const videoId = (req.params as { videoId: string }).videoId;
      await prisma.savedVideo.deleteMany({ where: { userId: viewer.id, videoId } });
      return { saved: false };
    });
  };
}
