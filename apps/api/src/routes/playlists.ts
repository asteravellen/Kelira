import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import type { IdentityLookup } from "../lib/identity.js";
type Deps = { prisma: PrismaClient; identity: IdentityLookup; thumbnailUrl: (key: string) => Promise<string> };
const PUBLIC = { status: "READY" as const, visibility: "PUBLIC" };
const limit = (max: number) => ({ config: { rateLimit: { max, timeWindow: "1 minute" } } });

export function makePlaylistRoutes({ prisma, identity, thumbnailUrl }: Deps) {
  return async function playlistRoutes(app: FastifyInstance) {
    app.get("/", async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const playlists = await prisma.playlist.findMany({ where: { userId: viewer.id }, orderBy: { updatedAt: "desc" }, include: { _count: { select: { videos: true } } } });
      return { items: playlists.map(({ _count, ...playlist }) => ({ ...playlist, videoCount: _count.videos })) };
    });
    app.post("/", limit(20), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const body = req.body as Record<string, unknown> | null;
      const title = typeof body?.title === "string" ? body.title.trim() : "";
      const description = typeof body?.description === "string" ? body.description.trim() : "";
      const visibility = body?.visibility === "PUBLIC" ? "PUBLIC" : "PRIVATE";
      if (title.length < 1 || title.length > 80 || description.length > 500) return reply.code(400).send({ error: "Title must be 1–80 characters and description up to 500 characters" });
      const playlist = await prisma.playlist.create({ data: { userId: viewer.id, title, description, visibility } });
      return reply.code(201).send({ ...playlist, videoCount: 0 });
    });
    app.get("/:id", async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      const id = (req.params as { id: string }).id;
      const playlist = await prisma.playlist.findUnique({ where: { id }, include: { user: { select: { handle: true, displayName: true } }, videos: { orderBy: { position: "asc" }, where: { video: PUBLIC }, include: { video: { select: { id: true, title: true, description: true, thumbnailKey: true, durationSeconds: true, createdAt: true, creator: { select: { handle: true, displayName: true } } } } } } } });
      if (!playlist || (playlist.visibility !== "PUBLIC" && playlist.userId !== viewer?.id)) return reply.code(404).send({ error: "Playlist is not available" });
      const items = await Promise.all(playlist.videos.map(async entry => { const { thumbnailKey, ...video } = entry.video; return { ...video, thumbnailUrl: thumbnailKey ? await thumbnailUrl(thumbnailKey) : null, addedAt: entry.addedAt }; }));
      return { id: playlist.id, title: playlist.title, description: playlist.description, visibility: playlist.visibility, createdAt: playlist.createdAt, updatedAt: playlist.updatedAt, owner: playlist.user, items, total: items.length, mine: viewer?.id === playlist.userId };
    });
    app.put("/:id/videos/:videoId", limit(60), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const { id, videoId } = req.params as { id: string; videoId: string };
      const playlist = await prisma.playlist.findFirst({ where: { id, userId: viewer.id }, select: { id: true } });
      if (!playlist) return reply.code(404).send({ error: "Playlist not found" });
      if (!(await prisma.video.findFirst({ where: { id: videoId, ...PUBLIC }, select: { id: true } }))) return reply.code(404).send({ error: "Video is not available" });
      const existing = await prisma.playlistVideo.findUnique({ where: { playlistId_videoId: { playlistId: id, videoId } } });
      if (existing) return { added: false };
      const last = await prisma.playlistVideo.aggregate({ where: { playlistId: id }, _max: { position: true } });
      await prisma.playlistVideo.create({ data: { playlistId: id, videoId, position: (last._max.position ?? -1) + 1 } });
      await prisma.playlist.update({ where: { id }, data: { updatedAt: new Date() } });
      return { added: true };
    });
    app.delete("/:id/videos/:videoId", limit(60), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const { id, videoId } = req.params as { id: string; videoId: string };
      const playlist = await prisma.playlist.findFirst({ where: { id, userId: viewer.id }, select: { id: true } });
      if (!playlist) return reply.code(404).send({ error: "Playlist not found" });
      await prisma.playlistVideo.deleteMany({ where: { playlistId: id, videoId } });
      await prisma.playlist.update({ where: { id }, data: { updatedAt: new Date() } });
      return { removed: true };
    });
    app.delete("/:id", limit(20), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const id = (req.params as { id: string }).id;
      const result = await prisma.playlist.deleteMany({ where: { id, userId: viewer.id } });
      if (!result.count) return reply.code(404).send({ error: "Playlist not found" });
      return { deleted: true };
    });
  };
}