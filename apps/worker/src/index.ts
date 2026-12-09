import "dotenv/config";
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createWriteStream } from "node:fs";
import { tmpdir } from "node:os";
import { join, basename } from "node:path";
import { spawn } from "node:child_process";
import { pipeline } from "node:stream/promises";
import { Readable } from "node:stream";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { PrismaClient } from "@prisma/client";
import { Worker } from "bullmq";
import IORedis from "ioredis";

const required=["S3_ENDPOINT","S3_BUCKET","S3_ACCESS_KEY_ID","S3_SECRET_ACCESS_KEY","DATABASE_URL"];
for(const key of required) if(!process.env[key]) throw new Error(`Missing required environment variable: ${key}`);
const bucket=process.env.S3_BUCKET!;
const credentials={accessKeyId:process.env.S3_ACCESS_KEY_ID!,secretAccessKey:process.env.S3_SECRET_ACCESS_KEY!};
const s3=new S3Client({region:process.env.S3_REGION??"auto",endpoint:process.env.S3_ENDPOINT,forcePathStyle:true,credentials});
const publicS3=process.env.S3_PUBLIC_ENDPOINT?new S3Client({region:process.env.S3_REGION??"auto",endpoint:process.env.S3_PUBLIC_ENDPOINT,forcePathStyle:true,credentials}):s3;
const prisma=new PrismaClient();
const redis=new IORedis(process.env.REDIS_URL??"redis://localhost:6379",{maxRetriesPerRequest:null});
const profiles=[{height:144,bandwidth:180000,video:"120k"},{height:240,bandwidth:350000,video:"250k"},{height:360,bandwidth:650000,video:"500k"},{height:480,bandwidth:1100000,video:"900k"},{height:720,bandwidth:2500000,video:"2200k"},{height:1080,bandwidth:5000000,video:"4500k"},{height:1440,bandwidth:9000000,video:"8000k"},{height:2160,bandwidth:18000000,video:"16000k"}];
function run(command:string,args:string[]){return new Promise<void>((resolve,reject)=>{const child=spawn(command,args,{stdio:["ignore","ignore","pipe"]});let stderr="";child.stderr.on("data",chunk=>{stderr+=chunk.toString();if(stderr.length>12000)stderr=stderr.slice(-12000)});child.on("error",reject);child.on("close",code=>code===0?resolve():reject(new Error(`${command} exited ${code}: ${stderr}`)));});}
async function probe(path:string){return new Promise<{width:number;height:number;duration:number}>((resolve,reject)=>{const child=spawn("ffprobe",["-v","error","-select_streams","v:0","-show_entries","stream=width,height:format=duration","-of","json",path]);let out="";let err="";child.stdout.on("data",x=>out+=x.toString());child.stderr.on("data",x=>err+=x.toString());child.on("error",reject);child.on("close",code=>{if(code!==0)return reject(new Error(err||"ffprobe failed"));try{const data=JSON.parse(out);const stream=data.streams?.[0];if(!stream?.width||!stream?.height)throw new Error("No video stream found");resolve({width:stream.width,height:stream.height,duration:Number(data.format?.duration??0)});}catch(e){reject(e);}});});}
async function uploadFile(key:string,path:string,type:string){const {stat}=await import("node:fs/promises");const info=await stat(path);await s3.send(new PutObjectCommand({Bucket:bucket,Key:key,Body:createReadStream(path),ContentLength:info.size,ContentType:type,CacheControl:"public, max-age=31536000, immutable"}));}
function createReadStream(path:string){return createReadStreamNode(path);}
import { createReadStream as createReadStreamNode } from "node:fs";
async function processVideo(videoId:string,sourceKey:string){
 const dir=await mkdtemp(join(tmpdir(),"kelira-"));
 try{
  const source=join(dir,"source");const object=await s3.send(new GetObjectCommand({Bucket:bucket,Key:sourceKey}));
  if(!object.Body)throw new Error("Source object has no body");
  await pipeline(object.Body as Readable,createWriteStream(source));
  const meta=await probe(source);const variants=profiles.filter(p=>p.height<=meta.height);
  if(!variants.length)throw new Error("Source resolution is below minimum supported 144p");
  const outputRoot=join(dir,"hls");await mkdir(outputRoot,{recursive:true});
  const masterLines=["#EXTM3U","#EXT-X-VERSION:3"];
  for(const profile of variants){
   const variantDir=join(outputRoot,String(profile.height));await mkdir(variantDir,{recursive:true});
   const playlist=join(variantDir,"index.m3u8");
   await run("ffmpeg",["-y","-i",source,"-map","0:v:0","-map","0:a:0?","-vf",`scale=-2:${profile.height}:force_original_aspect_ratio=decrease`,"-c:v","libx264","-preset","veryfast","-profile:v","main","-b:v",profile.video,"-maxrate",profile.video,"-bufsize",String(Math.round(profile.bandwidth/1000*2))+"k","-c:a","aac","-b:a","128k","-ac","2","-f","hls","-hls_time","6","-hls_playlist_type","vod","-hls_flags","independent_segments","-hls_segment_filename",join(variantDir,"%05d.ts"),playlist]);
   const variantKey=`processed/${videoId}/${profile.height}p`;
   for(const file of await readdir(variantDir)){
    if(file.endsWith(".ts"))await uploadFile(`${variantKey}/${file}`,join(variantDir,file),"video/mp2t");
   }
   let playlistText=await readFile(playlist,"utf8");
   const segmentNames=(await readdir(variantDir)).filter(x=>x.endsWith(".ts"));
   for(const name of segmentNames){const url=await getSignedUrl(publicS3,new GetObjectCommand({Bucket:bucket,Key:`${variantKey}/${name}`}),{expiresIn:21600});playlistText=playlistText.replaceAll(name,url);}
   await writeFile(playlist,playlistText);
   const playlistKey=`${variantKey}/index.m3u8`;
   await uploadFile(playlistKey,playlist,"application/vnd.apple.mpegurl");
   const playlistUrl=await getSignedUrl(publicS3,new GetObjectCommand({Bucket:bucket,Key:playlistKey}),{expiresIn:21600});
   const outHeight=profile.height;
   const outWidth=Math.min(meta.width,Math.round(meta.width*outHeight/meta.height/2)*2);
   masterLines.push(`#EXT-X-STREAM-INF:BANDWIDTH=${profile.bandwidth},RESOLUTION=${outWidth}x${outHeight}`,playlistUrl);
  }
  const master=join(outputRoot,"master.m3u8");await writeFile(master,masterLines.join("\n")+"\n");
  const thumb=join(dir,"thumbnail.jpg");await run("ffmpeg",["-y","-ss","1","-i",source,"-frames:v","1","-vf","scale=640:-2","-q:v","3",thumb]);
  const masterKey=`processed/${videoId}/master.m3u8`;const thumbKey=`processed/${videoId}/thumbnail.jpg`;
  await uploadFile(masterKey,master,"application/vnd.apple.mpegurl");await uploadFile(thumbKey,thumb,"image/jpeg");
  await prisma.video.update({where:{id:videoId},data:{status:"READY",hlsMasterKey:masterKey,thumbnailKey:thumbKey,durationSeconds:Math.max(0,Math.round(meta.duration))}});
  console.info("Processed video",videoId,"source",meta.width+"x"+meta.height,"renditions",variants.map(x=>x.height+"p").join(", "));
 }finally{await rm(dir,{recursive:true,force:true});}
}
const worker=new Worker("media-processing",async job=>{if(job.name!=="transcode-video")throw new Error(`Unknown media job: ${job.name}`);await processVideo(String(job.data.videoId),String(job.data.sourceKey));},{connection:redis,concurrency:2});
worker.on("completed",job=>console.info("Media job completed",job.id));worker.on("failed",async(job,error)=>{console.error("Media job failed",job?.id,error);if(job?.data?.videoId)await prisma.video.updateMany({where:{id:String(job.data.videoId),status:"PROCESSING"},data:{status:"FAILED"}});});
async function shutdown(){await worker.close();await redis.quit();await prisma.$disconnect();process.exit(0);}
process.on("SIGINT",()=>void shutdown());process.on("SIGTERM",()=>void shutdown());
console.info("Kelira FFmpeg HLS worker ready.");
