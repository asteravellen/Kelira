import { SignJWT, jwtVerify } from "jose";
import { env } from "../env.js";
const key=new TextEncoder().encode(env.JWT_SECRET);
export async function issueToken(user:{id:string;role:string;tokenVersion?:number}) {
 return new SignJWT({role:user.role,ver:user.tokenVersion??0})
  .setProtectedHeader({alg:"HS256"}).setSubject(user.id).setIssuedAt().setExpirationTime("7d").sign(key);
}
export async function verifyToken(token:string) {
 const {payload}=await jwtVerify(token,key);
 if(!payload.sub) throw new Error("Invalid token");
 const version=Number(payload.ver??0);
 if(!Number.isSafeInteger(version)||version<0) throw new Error("Invalid token version");
 return {id:payload.sub,role:String(payload.role??"USER"),tokenVersion:version};
}
export function bearer(header:string|undefined) {
 if(!header?.startsWith("Bearer ")) return null;
 return header.slice(7);
}
