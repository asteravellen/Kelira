export const UPLOAD_CONTENT_TYPES = ["video/mp4", "video/quicktime", "video/webm"] as const;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024 * 1024;

/** Which role a user gets from POST /v1/auth/become-creator (null = not allowed on this deployment). Never demotes an ADMIN. */
export function nextCreatorRole(current: string, selfServe: boolean): "CREATOR" | "ADMIN" | null {
  if (current === "ADMIN") return "ADMIN";
  if (current === "CREATOR") return "CREATOR";
  return selfServe ? "CREATOR" : null;
}

const PLACEHOLDER = /^(replace|change|your|example|secret|password|test|dev|local)/i;
export function jwtSecretProblem(secret: string): string | null {
  if (secret.length < 32) return "must be at least 32 characters long";
  if (PLACEHOLDER.test(secret)) return "looks like a placeholder; generate one with `openssl rand -base64 48`";
  if (new Set(secret).size < 10) return "has too little variety to be a random secret";
  return null;
}
/** Production refuses to start with a weak secret; other environments only warn so the example .env still works locally. */
export function assertJwtSecret(secret: string, nodeEnv: string, warn: (message: string) => void = console.warn): void {
  const problem = jwtSecretProblem(secret);
  if (!problem) return;
  if (nodeEnv === "production") throw new Error(`JWT_SECRET ${problem}`);
  warn(`[kelira] JWT_SECRET ${problem}. This is only allowed outside production.`);
}

export type UploadCheck = { ok: true } | { ok: false; status: number; error: string };
export function checkUploadedObject(head: { contentLength?: number; contentType?: string; expectedContentLength?: number | null }): UploadCheck {
  if (!head.contentLength || head.contentLength < 1) return { ok: false, status: 400, error: "Uploaded file is empty" };
  if (head.contentLength > MAX_UPLOAD_BYTES) return { ok: false, status: 413, error: "Video exceeds current 5 GB upload limit" };
  if (head.expectedContentLength != null && head.contentLength !== head.expectedContentLength) return { ok: false, status: 400, error: "Uploaded file size does not match the declared upload size" };
  const type = head.contentType?.toLowerCase() ?? "";
  if (!(UPLOAD_CONTENT_TYPES as readonly string[]).includes(type)) return { ok: false, status: 415, error: "Uploaded file type is not supported" };
  return { ok: true };
}
