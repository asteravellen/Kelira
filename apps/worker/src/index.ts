import "dotenv/config";
import { Worker } from "bullmq";
import IORedis from "ioredis";
const connection=new IORedis(process.env.REDIS_URL??"redis://localhost:6379",{maxRetriesPerRequest:null});
const worker=new Worker("media-processing",async job=>{if(job.name!=="transcode-video")throw new Error(`Unknown media job: ${job.name}`);throw new Error("FFmpeg pipeline is not configured yet. Configure private source storage, ffprobe validation, rendition profiles, and HLS output before enabling production processing.");},{connection,concurrency:2});
worker.on("completed",job=>console.info("Media job completed",job.id));worker.on("failed",(job,error)=>console.error("Media job failed",job?.id,error));
console.info("Kelira media worker listening on media-processing queue.");