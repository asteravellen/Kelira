import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import { env } from "../env.js";
const credentials={accessKeyId:env.S3_ACCESS_KEY_ID,secretAccessKey:env.S3_SECRET_ACCESS_KEY};
export const s3=new S3Client({region:env.S3_REGION,endpoint:env.S3_ENDPOINT,forcePathStyle:true,credentials});
export const publicS3=env.S3_PUBLIC_ENDPOINT?new S3Client({region:env.S3_REGION,endpoint:env.S3_PUBLIC_ENDPOINT,forcePathStyle:true,credentials}):s3;
export async function createVideoUploadUrl(userId:string,contentType:string){const key=`originals/${userId}/${randomUUID()}`;const command=new PutObjectCommand({Bucket:env.S3_BUCKET,Key:key,ContentType:contentType});return {key,url:await getSignedUrl(publicS3,command,{expiresIn:900})};}
export async function signedThumbnailUrl(key:string){return getSignedUrl(publicS3,new GetObjectCommand({Bucket:env.S3_BUCKET,Key:key}),{expiresIn:3600});}
