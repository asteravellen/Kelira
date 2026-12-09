import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { prisma } from "../server.js";
import { bearer,verifyToken } from "../lib/auth.js";
import { createVideoUploadUrl } from "../lib/storage.js";
async function identity(header:string|undefined){const token=bearer(header);if(!token)return null;try{return await verifyToken(token)}catch{return null}}
export async function videoRoutes(app:FastifyInstance){
 app.post("/upload-intent",async(req,reply)=>{const user=await identity(req.headers.authorization);if(!user)return reply.code(401).send({error:"Authentication required"});const body=z.object({title:z.string().min(1).max(120),description:z.string().max(5000).optional(),contentType:z.enum(["video/mp4","video/quicktime","video/webm"]),allowDownload:z.boolean().default(false)}).safeParse(req.body);if(!body.success)return reply.code(400).send({error:"Invalid upload request"});const video=await prisma.video.create({data:{creatorId:user.id,title:body.data.title,description:body.data.description??"",allowDownload:body.data.allowDownload,status:"UPLOADING"}});const upload=await createVideoUploadUrl(user.id,body.data.contentType);await prisma.video.update({where:{id:video.id},data:{sourceKey:upload.key}});return reply.code(201).send({videoId:video.id,uploadUrl:upload.url,objectKey:upload.key,expiresIn:900,note:"Upload directly to private object storage. Processing queue integration is the next worker step."});});
 app.get("/",async()=>prisma.video.findMany({where:{status:"READY",visibility:"PUBLIC"},select:{id:true,title:true,description:true,thumbnailKey:true,durationSeconds:true,creator:{select:{handle:true,displayName:true}}},orderBy:{createdAt:"desc"},take:30}));
}