import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import { PrismaClient } from "@prisma/client";
import { env } from "./env.js";
import { authRoutes } from "./routes/auth.js";
import { videoRoutes } from "./routes/videos.js";
export const prisma=new PrismaClient();
const app=Fastify({logger:true,bodyLimit:1024*1024});
await app.register(helmet);
await app.register(cors,{origin:env.APP_ORIGIN,credentials:true});
await app.register(rateLimit,{max:120,timeWindow:"1 minute"});
app.get("/health",async()=>({status:"ok",service:"kelira-api"}));
await app.register(authRoutes,{prefix:"/v1/auth"});
await app.register(videoRoutes,{prefix:"/v1/videos"});
app.addHook("onClose",async()=>{await prisma.$disconnect();});
try { await app.listen({port:env.PORT,host:env.HOST}); } catch(error) { app.log.error(error); process.exit(1); }