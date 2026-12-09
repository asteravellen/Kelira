import { SignJWT, jwtVerify } from "jose";
import { env } from "../env.js";
const key=new TextEncoder().encode(env.JWT_SECRET);
export async function issueToken(user:{id:string;role:string}) { return new SignJWT({role:user.role}).setProtectedHeader({alg:"HS256"}).setSubject(user.id).setIssuedAt().setExpirationTime("7d").sign(key); }
export async function verifyToken(token:string) { const {payload}=await jwtVerify(token,key); if(!payload.sub) throw new Error("Invalid token"); return {id:payload.sub,role:String(payload.role??"USER")}; }
export function bearer(header:string|undefined) { if(!header?.startsWith("Bearer ")) return null; return header.slice(7); }