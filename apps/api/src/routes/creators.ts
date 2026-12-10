import type { FastifyInstance } from "fastify";
import type { PrismaClient } from "@prisma/client";
import type { IdentityLookup } from "../lib/identity.js";

export type CreatorDeps = { prisma: PrismaClient; identity: IdentityLookup };
const limit = (max: number) => ({ config: { rateLimit: { max, timeWindow: "1 minute" } } });

/** Creator profile + subscriptions. Registered under /v1/creators. */
export function makeCreatorRoutes({ prisma, identity }: CreatorDeps) {
  return async function creatorRoutes(app: FastifyInstance) {
    const find = (handle: string) => prisma.user.findUnique({ where: { handle: handle.toLowerCase() }, select: { id: true, handle: true, displayName: true } });

    app.get("/:handle", async (req, reply) => {
      const creator = await find((req.params as { handle: string }).handle);
      if (!creator) return reply.code(404).send({ error: "Creator not found" });
      const viewer = await identity(req.headers.authorization);
      const [subscriberCount, videoCount, subscription] = await Promise.all([
        prisma.subscription.count({ where: { creatorId: creator.id } }),
        prisma.video.count({ where: { creatorId: creator.id, status: "READY", visibility: "PUBLIC" } }),
        viewer ? prisma.subscription.findUnique({ where: { subscriberId_creatorId: { subscriberId: viewer.id, creatorId: creator.id } } }) : null
      ]);
      return { handle: creator.handle, displayName: creator.displayName, subscriberCount, videoCount, viewer: viewer ? { subscribed: Boolean(subscription), isSelf: viewer.id === creator.id } : null };
    });

    app.put("/:handle/subscription", limit(30), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const creator = await find((req.params as { handle: string }).handle);
      if (!creator) return reply.code(404).send({ error: "Creator not found" });
      if (creator.id === viewer.id) return reply.code(400).send({ error: "You can't subscribe to yourself" });
      await prisma.subscription.upsert({ where: { subscriberId_creatorId: { subscriberId: viewer.id, creatorId: creator.id } }, create: { subscriberId: viewer.id, creatorId: creator.id }, update: {} });
      return { subscribed: true, subscriberCount: await prisma.subscription.count({ where: { creatorId: creator.id } }) };
    });
    app.delete("/:handle/subscription", limit(30), async (req, reply) => {
      const viewer = await identity(req.headers.authorization);
      if (!viewer) return reply.code(401).send({ error: "Authentication required" });
      const creator = await find((req.params as { handle: string }).handle);
      if (!creator) return reply.code(404).send({ error: "Creator not found" });
      await prisma.subscription.deleteMany({ where: { subscriberId: viewer.id, creatorId: creator.id } });
      return { subscribed: false, subscriberCount: await prisma.subscription.count({ where: { creatorId: creator.id } }) };
    });
  };
}
