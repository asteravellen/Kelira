import type { PrismaClient } from "@prisma/client";
import { bearer, verifyToken } from "./auth.js";

export type Identity = { id: string; role: string };
export type IdentityLookup = (header: string | undefined) => Promise<Identity | null>;

/** Verify signature and reject tokens issued before the user's latest global revocation. */
export function makeIdentity(db: Pick<PrismaClient, "user">): IdentityLookup {
 return async (header) => {
  const token=bearer(header);
  if(!token)return null;
  let claims:{id:string;tokenVersion:number};
  try { claims=await verifyToken(token); } catch { return null; }
  const user=await db.user.findUnique({where:{id:claims.id},select:{id:true,role:true,tokenVersion:true}});
  if(!user || user.tokenVersion!==claims.tokenVersion)return null;
  return {id:user.id,role:user.role};
 };
}
