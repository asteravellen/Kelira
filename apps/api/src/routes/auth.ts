import type { FastifyInstance } from "fastify";
import { z } from "zod";
import argon2 from "argon2";
import { prisma } from "../server.js";
import { env } from "../env.js";
import { issueToken } from "../lib/auth.js";
import { makeIdentity } from "../lib/identity.js";
import { nextCreatorRole } from "../lib/policy.js";
const registerSchema=z.object({email:z.string().email().max(254),password:z.string().min(10).max(128),handle:z.string().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/),displayName:z.string().min(1).max(60)});
const loginSchema=z.object({email:z.string().email(),password:z.string().min(1)});
const publicUser=(user:{id:string;email:string;handle:string;displayName:string;role:string})=>({id:user.id,email:user.email,handle:user.handle,displayName:user.displayName,role:user.role});
const limit=(max:number)=>({config:{rateLimit:{max,timeWindow:"1 minute"}}});
export async function authRoutes(app:FastifyInstance) {
 app.post("/register",limit(5),async(req,reply)=>{
  const parsed=registerSchema.safeParse(req.body);
  if(!parsed.success)return reply.code(400).send({error:"Invalid registration data",details:parsed.error.flatten()});
  const {email,password,handle,displayName}=parsed.data;
  const existing=await prisma.user.findFirst({where:{OR:[{email:email.toLowerCase()},{handle:handle.toLowerCase()}]}});
  if(existing)return reply.code(409).send({error:"Email or handle already exists"});
  try{
   const user=await prisma.user.create({data:{email:email.toLowerCase(),passwordHash:await argon2.hash(password),handle:handle.toLowerCase(),displayName}});
   return reply.code(201).send({token:await issueToken(user),user:publicUser(user)});
  }catch(error){
   if((error as {code?:string}).code==="P2002")return reply.code(409).send({error:"Email or handle already exists"});
   throw error;
  }
 });
 app.post("/login",limit(10),async(req,reply)=>{
  const parsed=loginSchema.safeParse(req.body);
  if(!parsed.success)return reply.code(400).send({error:"Invalid login data"});
  const user=await prisma.user.findUnique({where:{email:parsed.data.email.toLowerCase()}});
  if(!user||!(await argon2.verify(user.passwordHash,parsed.data.password)))return reply.code(401).send({error:"Invalid email or password"});
  return {token:await issueToken(user),user:publicUser(user)};
 });
 app.get("/me",async(req,reply)=>{
  const viewer=await makeIdentity(prisma)(req.headers.authorization);
  if(!viewer)return reply.code(401).send({error:"Authentication required"});
  const user=await prisma.user.findUnique({where:{id:viewer.id},select:{id:true,email:true,handle:true,displayName:true,role:true}});
  if(!user)return reply.code(401).send({error:"Authentication required"});
  return {user:publicUser(user)};
 });
 app.post("/logout-all",async(req,reply)=>{
  const viewer=await makeIdentity(prisma)(req.headers.authorization);
  if(!viewer)return reply.code(401).send({error:"Authentication required"});
  await prisma.user.update({where:{id:viewer.id},data:{tokenVersion:{increment:1}}});
  return {revoked:true,message:"All active sessions have been revoked"};
 });
 app.post("/become-creator",limit(10),async(req,reply)=>{
  const viewer=await makeIdentity(prisma)(req.headers.authorization);
  if(!viewer)return reply.code(401).send({error:"Authentication required"});
  const role=nextCreatorRole(viewer.role,env.CREATOR_SELF_SERVE);
  if(!role)return reply.code(403).send({error:"Creator accounts are invite-only on this deployment"});
  if(role!==viewer.role)await prisma.user.update({where:{id:viewer.id},data:{role}});
  return {id:viewer.id,role};
 });
}
