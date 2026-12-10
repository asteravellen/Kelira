import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { DeleteObjectCommand, GetObjectCommand, HeadObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Queue } from "bullmq";
import { Redis } from "ioredis";
import { prisma } from "../server.js";
import { makeIdentity } from "../lib/identity.js";
import type { IdentityLookup } from "../lib/identity.js";
import { checkUploadedObject,MAX_UPLOAD_BYTES } from "../lib/policy.js";
import { parsePaging,searchTokens,videoWhere } from "../lib/query.js";
import { createVideoUploadUrl,publicS3,s3 } from "../lib/storage.js";
import { env } from "../env.js";
const identity:IdentityLookup=header=>makeIdentity(prisma)(header);
export const redis=new Redis(env.REDIS_URL,{maxRetriesPerRequest:null});
const mediaQueue=new Queue("media-processing",{connection:redis});
export async function videoRoutes(app:FastifyInstance){
 app.addHook("onClose",async()=>{await mediaQueue.close();await redis.quit();});
 app.post("/upload-intent",async(req,reply)=>{const user=await identity(req.headers.authorization);if(!user)return reply.code(401).send({error:"Authentication required"});const body=z.object({title:z.string().min(1).max(120),description:z.string().max(5000).optional(),contentType:z.enum(["video/mp4","video/quicktime","video/webm"]),allowDownload:z.boolean().default(false),fileSize:z.number().int().positive().max(MAX_UPLOAD_BYTES)}).safeParse(req.body);if(!body.success)return reply.code(400).send({error:"Invalid upload request"});if(user.role!=="CREATOR"&&user.role!=="ADMIN")return reply.code(403).send({error:"Creator account required"});const upload=await createVideoUploadUrl(user.id,body.data.contentType);const video=await prisma.video.create({data:{creatorId:user.id,title:body.data.title,description:body.data.description??"",allowDownload:body.data.allowDownload,status:"UPLOADING",sourceKey:upload.key,expectedFileSize:body.data.fileSize==null?null:BigInt(body.data.fileSize)}});return reply.code(201).send({videoId:video.id,uploadUrl:upload.url,expiresIn:900});});
 app.post("/:id/complete-upload",async(req,reply)=>{const user=await identity(req.headers.authorization);if(!user)return reply.code(401).send({error:"Authentication required"});const video=await prisma.video.findFirst({where:{id:(req.params as {id:string}).id,creatorId:user.id}});if(video?.status==="PROCESSING")return {videoId:video.id,status:"PROCESSING"};if(video?.status==="READY")return {videoId:video.id,status:"READY"};if(!video||video.status!=="UPLOADING"||!video.sourceKey)return reply.code(404).send({error:"Upload not found or is no longer completable"});let head;try{head=await s3.send(new HeadObjectCommand({Bucket:env.S3_BUCKET,Key:video.sourceKey}));}catch{return reply.code(409).send({error:"Uploaded object is not available yet"});}const check=checkUploadedObject({contentLength:head.ContentLength,contentType:head.ContentType,expectedContentLength:video.expectedFileSize==null?null:Number(video.expectedFileSize)});if(!check.ok){await s3.send(new DeleteObjectCommand({Bucket:env.S3_BUCKET,Key:video.sourceKey})).catch(()=>undefined);await prisma.video.update({where:{id:video.id},data:{status:"FAILED"}});return reply.code(check.status).send({error:check.error});}const claimed=await prisma.video.updateMany({where:{id:video.id,status:"UPLOADING"},data:{status:"PROCESSING"}});if(claimed.count===0){const latest=await prisma.video.findFirst({where:{id:video.id,creatorId:user.id}});if(latest?.status==="PROCESSING"||latest?.status==="READY")return {videoId:video.id,status:latest.status};return reply.code(409).send({error:"Upload state changed. Refresh your creator studio and try again."});}try{await mediaQueue.add("transcode-video",{videoId:video.id,sourceKey:video.sourceKey},{jobId:video.id,attempts:3,backoff:{type:"exponential",delay:30_000},removeOnComplete:100,removeOnFail:500});}catch(error){await prisma.video.updateMany({where:{id:video.id,status:"PROCESSING"},data:{status:"UPLOADING"}});req.log.error({err:error,videoId:video.id},"Could not queue video processing");return reply.code(503).send({error:"Upload is stored, but the processing queue is unavailable. Retry processing without uploading the file again."});}return {videoId:video.id,status:"PROCESSING"};});
 app.post("/:id/retry-processing",{config:{rateLimit:{max:5,timeWindow:"1 minute"}}},async(req,reply)=>{
  const user=await identity(req.headers.authorization);
  if(!user)return reply.code(401).send({error:"Authentication required"});
  if(user.role!=="CREATOR"&&user.role!=="ADMIN")return reply.code(403).send({error:"Creator account required"});
  const id=(req.params as {id:string}).id;
  const video=await prisma.video.findFirst({where:{id,creatorId:user.id}});
  if(!video)return reply.code(404).send({error:"Video not found"});
  if(video.status==="PROCESSING")return {videoId:video.id,status:"PROCESSING"};
  if(video.status==="READY")return {videoId:video.id,status:"READY"};
  if(video.status!=="FAILED")return reply.code(409).send({error:"Only failed videos can be retried."});
  if(!video.sourceKey)return reply.code(410).send({error:"The original upload is no longer stored. Upload the video again."});
  let head;
  try{head=await s3.send(new HeadObjectCommand({Bucket:env.S3_BUCKET,Key:video.sourceKey}));}
  catch{return reply.code(410).send({error:"The original upload is no longer available in storage. Upload the video again."});}
  const check=checkUploadedObject({contentLength:head.ContentLength,contentType:head.ContentType,expectedContentLength:video.expectedFileSize==null?null:Number(video.expectedFileSize)});
  if(!check.ok)return reply.code(check.status).send({error:check.error});
  const claimed=await prisma.video.updateMany({where:{id:video.id,status:"FAILED",sourceKey:video.sourceKey},data:{status:"PROCESSING"}});
  if(claimed.count===0){
   const latest=await prisma.video.findFirst({where:{id:video.id,creatorId:user.id}});
   if(latest?.status==="PROCESSING"||latest?.status==="READY")return {videoId:video.id,status:latest.status};
   return reply.code(409).send({error:"Video state changed. Refresh Creator Studio and try again."});
  }
  try{
   await mediaQueue.add("transcode-video",{videoId:video.id,sourceKey:video.sourceKey},{jobId:`retry-${video.id}-${Date.now()}`,attempts:3,backoff:{type:"exponential",delay:30_000},removeOnComplete:100,removeOnFail:500});
  }catch(error){
   await prisma.video.updateMany({where:{id:video.id,status:"PROCESSING"},data:{status:"FAILED"}});
   req.log.error({err:error,videoId:video.id},"Could not queue video processing retry");
   return reply.code(503).send({error:"Could not queue processing. Your original upload is still stored; try again."});
  }
  return {videoId:video.id,status:"PROCESSING",retried:true};
 });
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
 app.get("/mine",async(req,reply)=>{
  const user=await identity(req.headers.authorization);
  if(!user)return reply.code(401).send({error:"Authentication required"});
  if(user.role!=="CREATOR"&&user.role!=="ADMIN")return reply.code(403).send({error:"Creator account required"});
  const query=req.query as Record<string,unknown>;
  const {limit,offset}=parsePaging(query);
  const [videos,total,groups]=await Promise.all([
   prisma.video.findMany({where:{creatorId:user.id},select:{id:true,title:true,description:true,status:true,visibility:true,thumbnailKey:true,durationSeconds:true,createdAt:true,updatedAt:true},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:offset,take:limit}),
   prisma.video.count({where:{creatorId:user.id}}),
   prisma.video.groupBy({by:["status"],where:{creatorId:user.id},_count:{_all:true}})
  ]);
  const counts={total,ready:0,processing:0,failed:0,uploading:0,draft:0};
  for(const group of groups){
   const key=group.status.toLowerCase() as keyof typeof counts;
   if(key in counts && key!=="total")counts[key]=group._count._all;
  }
  const items=await Promise.all(videos.map(async video=>({
   id:video.id,title:video.title,description:video.description,status:video.status,visibility:video.visibility,
   thumbnailUrl:video.thumbnailKey?await getSignedUrl(publicS3,new GetObjectCommand({Bucket:env.S3_BUCKET,Key:video.thumbnailKey}),{expiresIn:3600}):null,
   durationSeconds:video.durationSeconds,createdAt:video.createdAt,updatedAt:video.updatedAt
  })));
  return {items,total,counts};
 });
 app.get("/",async(req)=>{const query=req.query as Record<string,unknown>;const {limit,offset}=parsePaging(query);const items=await prisma.video.findMany({where:videoWhere(searchTokens(query.q)),select:{id:true,title:true,description:true,thumbnailKey:true,durationSeconds:true,createdAt:true,creator:{select:{handle:true,displayName:true}}},orderBy:[{createdAt:"desc"},{id:"desc"}],skip:offset,take:limit});return Promise.all(items.map(async video=>({id:video.id,title:video.title,description:video.description,thumbnailUrl:video.thumbnailKey?await getSignedUrl(publicS3,new GetObjectCommand({Bucket:env.S3_BUCKET,Key:video.thumbnailKey}),{expiresIn:3600}):null,durationSeconds:video.durationSeconds,createdAt:video.createdAt,creator:video.creator})));});
}
