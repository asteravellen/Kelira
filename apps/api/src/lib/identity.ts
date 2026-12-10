import type { PrismaClient } from "@prisma/client";
import { bearer, verifyToken } from "./auth.js";

export type Identity = { id: string; role: string };
export type IdentityLookup = (header: string | undefined) => Promise<Identity | null>;

/** Verifies the bearer token, then reads the CURRENT role from the database (a role in an old JWT can be stale). */
export function makeIdentity(db: Pick<PrismaClient, "user">): IdentityLookup {
  return async (header) => {
    const token = bearer(header);
    if (!token) return null;
    let id: string;
    try { id = (await verifyToken(token)).id; } catch { return null; }
    const user = await db.user.findUnique({ where: { id }, select: { id: true, role: true } });
    return user ? { id: user.id, role: user.role } : null;
  };
}
