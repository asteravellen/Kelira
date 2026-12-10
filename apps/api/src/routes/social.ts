import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import type { IdentityLookup } from "../lib/identity.js";

export type SocialDeps = { prisma: PrismaClient; identity: IdentityLookup; thumbnailUrl: (key: string) => Promise<string> };
const PUBLIC = { status: "READY" as const, visibility: "PUBLIC" };
const limit = (max: number) => ({ config: { rateLimit: { max, timeWindow: "1 minute" } } });
const intParam = (value: unknown, fallback: number, min: number, max: number) => (typeof value === "string" && /^\d{1,6}$/.test(value) ? Math.min(Math.max(Number(value), min), max) : fallback);
const commentBody = (body: unknown): string | null => { const text = typeof (body as { body?: unknown } | null)?.body === "string" ? (body as { body: string }).body.trim() : ""; return text.length >= 1 && text.length <= 1000 ? text : null; };

/** Video detail, likes and comments. Registered under /v1/videos. */
export function makeVideoSocialRoutes({ prisma, identity, thumbnailUrl }: SocialDeps) {
  return async function videoSocialRoutes(app: FastifyInstance) {
    app.get("/:id", async (req, reply) => {
      const id = (req.params as { id: string }).id;
      const video = await prisma.video.findFirst({
        where: { id, ...PUBLIC },
        select: { id: true, title: true, description: true, thumbnailKey: true, durationSeconds: true, createdAt: true, creatorId: true, creator: { select: { handle: true, displayName: true } }, _count: { select: { likes: true, comments: true, views: true } } }
      });
      if (!video) return reply.code(404).send({ error: "Video is not available" });
      const viewer = await identity(req.headers.authorization);
      const [liked, subscribed, subscriberCount] = await Promise.all([
        viewer ? prisma.videoLike.findUnique({ where: { userId_videoId: { userId: viewer.id, videoId: id } } }) : null,
        viewer ? prisma.subscription.findUnique({ where: { subscriberId_creatorId: { subscriberId: viewer.id, creatorId: video.creatorId } } }) : null,
        prisma.subscription.count({ where: { creatorId: video.creatorId } })
      ]);
      return {
        id: video.id, title: video.title, description: video.description,
        thumbnailUrl: video.thumbnailKey ? await thumbnailUrl(video.thumbnailKey) : null,
        durationSeconds: video.durationSeconds, createdAt: video.createdAt,
        creator: { handle: video.creator.handle, displayName: video.creator.displayName, subscriberCount, isSelf: viewer?.id === video.creatorId },
        likeCount: video._count.likes, commentCount: video._count.comments, viewCount: video._count.views,
        viewer: viewer ? { liked: Boolean(liked), subscribed: Boolean(subscribed) } : null
      };
    });

    app.put("/:id/like", limit(60), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const id = (req.params as { id: string }).id;
      if (!(await prisma.video.findFirst({ where: { id, ...PUBLIC }, select: { id: true } }))) return reply.code(404).send({ error: "Video is not available" });
      await prisma.videoLike.upsert({ where: { userId_videoId: { userId: viewer.id, videoId: id } }, create: { userId: viewer.id, videoId: id }, update: {} });
      return { liked: true, likeCount: await prisma.videoLike.count({ where: { videoId: id } }) };
    });
    app.delete("/:id/like", limit(60), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const id = (req.params as { id: string }).id;
      await prisma.videoLike.deleteMany({ where: { userId: viewer.id, videoId: id } });
      return { liked: false, likeCount: await prisma.videoLike.count({ where: { videoId: id } }) };
    });

    app.get("/:id/comments", async (req, reply) => {
      const id = (req.params as { id: string }).id;
      const query = req.query as Record<string, unknown>;
      const take = intParam(query.limit, 20, 1, 50), skip = intParam(query.offset, 0, 0, 5000);
      if (!(await prisma.video.findFirst({ where: { id, ...PUBLIC }, select: { id: true } }))) return reply.code(404).send({ error: "Video is not available" });
      const viewer = await identity(req.headers.authorization);
      const [rows, total] = await Promise.all([
        prisma.comment.findMany({ where: { videoId: id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }], skip, take, select: { id: true, body: true, createdAt: true, userId: true, user: { select: { handle: true, displayName: true } } } }),
        prisma.comment.count({ where: { videoId: id } })
      ]);
      return { total, items: rows.map((row) => ({ id: row.id, body: row.body, createdAt: row.createdAt, user: row.user, mine: viewer?.id === row.userId })) };
    });
    app.post("/:id/comments", limit(20), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const body = commentBody(req.body);
      if (!body) return reply.code(400).send({ error: "Comment must be 1–1000 characters" });
      const id = (req.params as { id: string }).id;
      if (!(await prisma.video.findFirst({ where: { id, ...PUBLIC }, select: { id: true } }))) return reply.code(404).send({ error: "Video is not available" });
      const row = await prisma.comment.create({ data: { userId: viewer.id, videoId: id, body }, select: { id: true, body: true, createdAt: true, user: { select: { handle: true, displayName: true } } } });
      return reply.code(201).send({ id: row.id, body: row.body, createdAt: row.createdAt, user: row.user, mine: true });
    });
    app.delete("/:id/comments/:commentId", limit(30), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const { id, commentId } = req.params as { id: string; commentId: string };
      const comment = await prisma.comment.findFirst({ where: { id: commentId, videoId: id }, select: { id: true, userId: true } });
      if (!comment) return reply.code(404).send({ error: "Comment not found" });
      if (comment.userId !== viewer.id && viewer.role !== "ADMIN") return reply.code(403).send({ error: "You can only delete your own comments" });
      await prisma.comment.delete({ where: { id: comment.id } });
      return { deleted: true };
    });
  };
}
