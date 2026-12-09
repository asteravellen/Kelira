import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Queue } from "bullmq";
import IORedis from "ioredis";
import { prisma } from "../server.js";
import { bearer,verifyToken } from "../lib/auth.js";
import { createVideoUploadUrl,publicS3,s3 } from "../lib/storage.js";
import { env } from "../env.js";
async function identity(header:string|undefined){const token=bearer(header);if(!token)return null;try{return await verifyToken(token)}catch{return null}}
const redis=new IORedis(env.REDIS_URL,{maxRetriesPerRequest:null});
const mediaQueue=new Queue("media-processing",{connection:redis});
export async function videoRoutes(app:FastifyInstance){
 app.post("/upload-intent",async(req,reply)=>{const user=await identity(req.headers.authorization);if(!user)return reply.code(401).send({error:"Authentication required"});const body=z.object({title:z.string().min(1).max(120),description:z.string().max(5000).optional(),contentType:z.enum(["video/mp4","video/quicktime","video/webm"]),allowDownload:z.boolean().default(false)}).safeParse(req.body);if(!body.success)return reply.code(400).send({error:"Invalid upload request"});if(user.role!=="CREATOR"&&user.role!=="ADMIN")return reply.code(403).send({error:"Creator account required"});const video=await prisma.video.create({data:{creatorId:user.id,title:body.data.title,description:body.data.description??"",allowDownload:body.data.allowDownload,status:"UPLOADING"}});const upload=await createVideoUploadUrl(user.id,body.data.contentType);await prisma.video.update({where:{id:video.id},data:{sourceKey:upload.key}});return reply.code(201).send({videoId:video.id,uploadUrl:upload.url,objectKey:upload.key,expiresIn:900});});
 app.post("/:id/complete-upload",async(req,reply)=>{const user=await identity(req.headers.authorization);if(!user)return reply.code(401).send({error:"Authentication required"});const video=await prisma.video.findFirst({where:{id:(req.params as {id:string}).id,creatorId:user.id,status:"UPLOADING"}});if(!video?.sourceKey)return reply.code(404).send({error:"Upload not found"});let head;try{head=await s3.send(new HeadObjectCommand({Bucket:env.S3_BUCKET,Key:video.sourceKey}));}catch{return reply.code(409).send({error:"Uploaded object is not available yet"});}if(!head.ContentLength||head.ContentLength<1)return reply.code(400).send({error:"Uploaded file is empty"});if(head.ContentLength>5*1024*1024*1024)return reply.code(413).send({error:"Video exceeds current 5 GB upload limit"});await prisma.video.update({where:{id:video.id},data:{status:"PROCESSING"}});await mediaQueue.add("transcode-video",{videoId:video.id,sourceKey:video.sourceKey},{jobId:video.id,removeOnComplete:100,removeOnFail:500});return {videoId:video.id,status:"PROCESSING"};});
 app.get("/:id/playback",async(req,reply)=>{const video=await prisma.video.findFirst({where:{id:(req.params as {id:string}).id,status:"READY",visibility:"PUBLIC"}});if(!video?.hlsMasterKey)return reply.code(404).send({error:"Video is not available"});const url=await getSignedUrl(publicS3,new GetObjectCommand({Bucket:env.S3_BUCKET,Key:video.hlsMasterKey}),{expiresIn:21600});return {videoId:video.id,playbackUrl:url,expiresIn:21600};});
 app.get("/",async()=>prisma.video.findMany({where:{status:"READY",visibility:"PUBLIC"},select:{id:true,title:true,description:true,thumbnailKey:true,durationSeconds:true,creator:{select:{handle:true,displayName:true}}},orderBy:{createdAt:"desc"},take:30}));
}
