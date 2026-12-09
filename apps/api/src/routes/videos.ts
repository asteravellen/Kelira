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
 app.post("/upload-intent",async(req,reply)=>{const user=await identity(req.headers.authorization);if(!user)return reply.code(401).send({error:"Authentication required"});const body=z.object({title:z.string().min(1).max(120),description:z.string().max(5000).optional(),contentType:z.enum(["video/mp4","video/quicktime","video/webm"]),allowDownload:z.boolean().default(false)}).safeParse(req.body);if(!body.success)return reply.code(400).send({error:"Invalid upload request"});if(user.role!=="CREATOR"&&user.role!=="ADMIN")return reply.code(403).send({error:"Creator account required"});const upload=await createVideoUploadUrl(user.id,body.data.contentType);const video=await prisma.video.create({data:{creatorId:user.id,title:body.data.title,description:body.data.description??"",allowDownload:body.data.allowDownload,status:"UPLOADING",sourceKey:upload.key}});return reply.code(201).send({videoId:video.id,uploadUrl:upload.url,expiresIn:900});});
 app.post("/:id/complete-upload",async(req,reply)=>{const user=await identity(req.headers.authorization);if(!user)return reply.code(401).send({error:"Authentication required"});const video=await prisma.video.findFirst({where:{id:(req.params as {id:string}).id,creatorId:user.id,status:"UPLOADING"}});if(!video?.sourceKey)return reply.code(404).send({error:"Upload not found"});let head;try{head=await s3.send(new HeadObjectCommand({Bucket:env.S3_BUCKET,Key:video.sourceKey}));}catch{return reply.code(409).send({error:"Uploaded object is not available yet"});}if(!head.ContentLength||head.ContentLength<1)return reply.code(400).send({error:"Uploaded file is empty"});if(head.ContentLength>5*1024*1024*1024)return reply.code(413).send({error:"Video exceeds current 5 GB upload limit"});await prisma.video.update({where:{id:video.id},data:{status:"PROCESSING"}});try{await mediaQueue.add("transcode-video",{videoId:video.id,sourceKey:video.sourceKey},{jobId:video.id,removeOnComplete:100,removeOnFail:500});}catch(error){await prisma.video.update({where:{id:video.id},data:{status:"FAILED"}});req.log.error({err:error,videoId:video.id},"Could not queue video processing");return reply.code(503).send({error:"Video processing queue is unavailable. Please retry the upload."});}return {videoId:video.id,status:"PROCESSING"};});
 app.get("/:id/hls/master.m3u8",async(req,reply)=>{
  const video=await prisma.video.findFirst({where:{id:(req.params as {id:string}).id,status:"READY",visibility:"PUBLIC"}});
  if(!video?.hlsMasterKey)return reply.code(404).send({error:"Video is not available"});
  const object=await s3.send(new GetObjectCommand({Bucket:env.S3_BUCKET,Key:video.hlsMasterKey}));
  const playlist=await object.Body?.transformToString();
  if(!playlist)return reply.code(404).send({error:"HLS playlist is missing"});
  const rewritten=playlist.split(/\r?\n/).map(line=>{
   const match=line.trim().match(/^(144|240|360|480|720|1080|1440|2160)p\/index\.m3u8$/);
   return match? `/v1/videos/${video.id}/hls/${match[1]}p/index.m3u8`:line;
  }).join("\n");
  return reply.header("content-type","application/vnd.apple.mpegurl").header("cache-control","no-store").send(rewritten);
 });
 app.get("/:id/hls/:rendition/index.m3u8",async(req,reply)=>{
  const params=req.params as {id:string;rendition:string};
  const video=await prisma.video.findFirst({where:{id:params.id,status:"READY",visibility:"PUBLIC"}});
  if(!video)return reply.code(404).send({error:"Video is not available"});
  if(!/^(144|240|360|480|720|1080|1440|2160)p$/.test(params.rendition))return reply.code(400).send({error:"Invalid rendition"});
  const key=`processed/${video.id}/${params.rendition}/index.m3u8`;
  let playlist:string;
  try{const object=await s3.send(new GetObjectCommand({Bucket:env.S3_BUCKET,Key:key}));playlist=await object.Body?.transformToString()??"";}catch{return reply.code(404).send({error:"HLS rendition is missing"});}
  if(!playlist)return reply.code(404).send({error:"HLS rendition is empty"});
  const lines=await Promise.all(playlist.split(/\r?\n/).map(async line=>{
   const segment=line.trim();
   if(!segment||segment.startsWith("#"))return line;
   if(!/^\d{5}\.ts$/.test(segment))return "";
   return getSignedUrl(publicS3,new GetObjectCommand({Bucket:env.S3_BUCKET,Key:`processed/${video.id}/${params.rendition}/${segment}`}),{expiresIn:604800});
  }));
  return reply.header("content-type","application/vnd.apple.mpegurl").header("cache-control","no-store").send(lines.join("\n"));
 });
 app.get("/:id/playback",async(req,reply)=>{const video=await prisma.video.findFirst({where:{id:(req.params as {id:string}).id,status:"READY",visibility:"PUBLIC"}});if(!video?.hlsMasterKey)return reply.code(404).send({error:"Video is not available"});return {videoId:video.id,playbackUrl:`/v1/videos/${video.id}/hls/master.m3u8`,expiresIn:null};});
 app.get("/",async()=>{const items=await prisma.video.findMany({where:{status:"READY",visibility:"PUBLIC"},select:{id:true,title:true,description:true,thumbnailKey:true,durationSeconds:true,createdAt:true,creator:{select:{handle:true,displayName:true}}},orderBy:{createdAt:"desc"},take:30});return Promise.all(items.map(async video=>({id:video.id,title:video.title,description:video.description,thumbnailUrl:video.thumbnailKey?await getSignedUrl(publicS3,new GetObjectCommand({Bucket:env.S3_BUCKET,Key:video.thumbnailKey}),{expiresIn:3600}):null,durationSeconds:video.durationSeconds,createdAt:video.createdAt,creator:video.creator})));});
}
