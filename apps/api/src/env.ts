import "dotenv/config";
import { z } from "zod";
import { assertJwtSecret } from "./lib/policy.js";
const schema = z.object({ NODE_ENV:z.enum(["development","test","production"]).default("development"), PORT:z.coerce.number().default(4000), HOST:z.string().default("0.0.0.0"), DATABASE_URL:z.string().min(1), REDIS_URL:z.string().default("redis://localhost:6379"), JWT_SECRET:z.string().min(32), APP_ORIGIN:z.string().default("http://localhost:3000"), S3_ENDPOINT:z.string().url(), S3_PUBLIC_ENDPOINT:z.string().url().optional(), S3_REGION:z.string().default("auto"), S3_BUCKET:z.string().min(1), S3_ACCESS_KEY_ID:z.string().min(1), S3_SECRET_ACCESS_KEY:z.string().min(1), CREATOR_SELF_SERVE:z.enum(["true","false"]).default("true").transform(value=>value==="true") });
export const env=schema.parse(process.env);
assertJwtSecret(env.JWT_SECRET,env.NODE_ENV);