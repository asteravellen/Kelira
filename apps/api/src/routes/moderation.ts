import type { FastifyInstance } from "fastify";
import type { PrismaClient, ReportReason, ReportStatus } from "@prisma/client";
import type { IdentityLookup } from "../lib/identity.js";

type ModerationDeps = { prisma: PrismaClient; identity: IdentityLookup };
const limit = (max: number) => ({ config: { rateLimit: { max, timeWindow: "1 minute" } } });
const reasons = ["SPAM", "HARASSMENT", "HATEFUL_CONTENT", "VIOLENCE", "SEXUAL_CONTENT", "COPYRIGHT", "MISINFORMATION", "OTHER"] as const;
const statuses = ["REVIEWED", "ACTIONED", "DISMISSED"] as const;
const paging = (value: unknown, fallback: number, max: number) => typeof value === "string" && /^\d{1,5}$/.test(value) ? Math.min(Number(value), max) : fallback;

export function makeModerationRoutes({ prisma, identity }: ModerationDeps) {
  return async function moderationRoutes(app: FastifyInstance) {
    app.post("/videos/:id/report", limit(5), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const body = req.body as { reason?: unknown; details?: unknown } | null;
      if (!body || typeof body.reason !== "string" || !(reasons as readonly string[]).includes(body.reason)) {
        return reply.code(400).send({ error: "Choose a valid report reason" });
      }
      const details = typeof body.details === "string" ? body.details.trim() : "";
      if (details.length > 1000) return reply.code(400).send({ error: "Report details must be 1000 characters or fewer" });
      const videoId = (req.params as { id: string }).id;
      const video = await prisma.video.findFirst({ where: { id: videoId, status: "READY", visibility: "PUBLIC" }, select: { id: true, creatorId: true } });
      if (!video) return reply.code(404).send({ error: "Video is not available" });
      if (video.creatorId === viewer.id) return reply.code(400).send({ error: "You cannot report your own video" });
      try {
        const report = await prisma.contentReport.create({ data: { reporterId: viewer.id, videoId, reason: body.reason as ReportReason, details }, select: { id: true, status: true, createdAt: true } });
        return reply.code(201).send(report);
      } catch (error) {
        if ((error as { code?: string }).code === "P2002") return reply.code(409).send({ error: "You have already reported this video" });
        throw error;
      }
    });

    app.get("/moderation/reports", limit(60), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      if (viewer.role !== "ADMIN") return reply.code(403).send({ error: "Administrator access required" });
      const query = req.query as Record<string, unknown>;
      const take = paging(query.limit, 25, 100), skip = paging(query.offset, 0, 10000);
      const status = typeof query.status === "string" && ["PENDING", ...statuses].includes(query.status) ? query.status as ReportStatus : undefined;
      const where = status ? { status } : {};
      const [items, total] = await Promise.all([
        prisma.contentReport.findMany({
          where, orderBy: [{ createdAt: "asc" }, { id: "asc" }], skip, take,
          select: { id: true, reason: true, details: true, status: true, createdAt: true, updatedAt: true,
            reporter: { select: { id: true, handle: true, displayName: true } },
            video: { select: { id: true, title: true, visibility: true, status: true, creator: { select: { handle: true, displayName: true } } } },
            resolvedBy: { select: { id: true, handle: true, displayName: true } }
          }
        }),
        prisma.contentReport.count({ where })
      ]);
      return { items, total, limit: take, offset: skip };
    });

    app.patch("/moderation/reports/:id", limit(30), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      if (viewer.role !== "ADMIN") return reply.code(403).send({ error: "Administrator access required" });
      const body = req.body as { status?: unknown } | null;
      if (!body || typeof body.status !== "string" || !(statuses as readonly string[]).includes(body.status)) {
        return reply.code(400).send({ error: "Choose REVIEWED, ACTIONED, or DISMISSED" });
      }
      const id = (req.params as { id: string }).id;
      const existing = await prisma.contentReport.findUnique({ where: { id }, select: { id: true, videoId: true } });
      if (!existing) return reply.code(404).send({ error: "Report not found" });
      const status = body.status as ReportStatus;
      const updated = await prisma.$transaction(async (tx) => {
        if (status === "ACTIONED") await tx.video.update({ where: { id: existing.videoId }, data: { visibility: "PRIVATE" } });
        return tx.contentReport.update({ where: { id }, data: { status, resolvedById: viewer.id, resolvedAt: new Date() }, select: { id: true, status: true, resolvedAt: true, resolvedById: true } });
      });
      return updated;
    });
  };
}
