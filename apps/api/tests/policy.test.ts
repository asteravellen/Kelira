import test from "node:test";
import assert from "node:assert/strict";
import { assertJwtSecret, checkUploadedObject, jwtSecretProblem, nextCreatorRole } from "../src/lib/policy.ts";
import { parseCommentBody, parsePaging, searchTokens, videoWhere } from "../src/lib/query.ts";

test("become-creator never demotes an admin and honours invite-only mode", () => {
  assert.equal(nextCreatorRole("ADMIN", true), "ADMIN");
  assert.equal(nextCreatorRole("ADMIN", false), "ADMIN");
  assert.equal(nextCreatorRole("CREATOR", false), "CREATOR");
  assert.equal(nextCreatorRole("USER", true), "CREATOR");
  assert.equal(nextCreatorRole("USER", false), null);
});
test("the .env.example JWT placeholder is rejected in production and only warns elsewhere", () => {
  const placeholder = "replace-with-a-random-secret-at-least-32-characters-long";
  assert.ok(placeholder.length >= 32, "it passes the old length-only check");
  assert.match(jwtSecretProblem(placeholder)!, /placeholder/);
  assert.throws(() => assertJwtSecret(placeholder, "production"), /JWT_SECRET/);
  const warnings: string[] = [];
  assertJwtSecret(placeholder, "development", (m) => warnings.push(m));
  assert.equal(warnings.length, 1);
  assert.equal(jwtSecretProblem("short"), "must be at least 32 characters long");
  assert.equal(jwtSecretProblem("a".repeat(40)), "has too little variety to be a random secret");
  assert.equal(jwtSecretProblem("q8Zr3kV9xLm2PfT7wYb5Nc1HsJd6GaE4uXo0RtKiBvQ="), null);
  assert.doesNotThrow(() => assertJwtSecret("q8Zr3kV9xLm2PfT7wYb5Nc1HsJd6GaE4uXo0RtKiBvQ=", "production"));
});
test("uploaded object checks: empty, oversize, wrong type", () => {
  assert.deepEqual(checkUploadedObject({ contentLength: 0, contentType: "video/mp4" }), { ok: false, status: 400, error: "Uploaded file is empty" });
  assert.equal((checkUploadedObject({ contentLength: 5 * 1024 ** 3 + 1, contentType: "video/mp4" }) as { status: number }).status, 413);
  assert.equal((checkUploadedObject({ contentLength: 10, contentType: "application/zip" }) as { status: number }).status, 415);
  assert.equal((checkUploadedObject({ contentLength: 10 }) as { status: number }).status, 415);
  assert.deepEqual(checkUploadedObject({ contentLength: 5 * 1024 ** 3, contentType: "Video/MP4" }), { ok: true });
  assert.deepEqual(checkUploadedObject({ contentLength: 100, contentType: "video/mp4", expectedContentLength: 100 }), { ok: true });
  assert.deepEqual(checkUploadedObject({ contentLength: 99, contentType: "video/mp4", expectedContentLength: 100 }), { ok: false, status: 400, error: "Uploaded file size does not match the declared upload size" });
});
test("paging is clamped and defaults are safe", () => {
  assert.deepEqual(parsePaging({}), { limit: 30, offset: 0 });
  assert.deepEqual(parsePaging({ limit: "999", offset: "5000" }), { limit: 50, offset: 1000 });
  assert.deepEqual(parsePaging({ limit: "-1", offset: "abc" }), { limit: 30, offset: 0 });
  assert.deepEqual(parsePaging({ limit: "0" }), { limit: 30, offset: 0 });
  assert.deepEqual(parsePaging({ limit: "12", offset: "24" }), { limit: 12, offset: 24 });
});
test("search tokens and the Prisma where clause", () => {
  assert.deepEqual(searchTokens("  Pasta @Mira, home!! "), ["Pasta", "Mira", "home"]);
  assert.deepEqual(searchTokens(undefined), []);
  assert.deepEqual(searchTokens(["x"]), []);
  assert.equal(searchTokens("a b c d e f g h").length, 6);
  assert.equal(searchTokens("x".repeat(500))[0].length, 64);
  assert.deepEqual(videoWhere([]), { status: "READY", visibility: "PUBLIC" });
  const where = videoWhere(["pasta", "mira"]) as { status: string; visibility: string; AND: { OR: unknown[] }[] };
  assert.equal(where.status, "READY"); assert.equal(where.visibility, "PUBLIC");
  assert.equal(where.AND.length, 2);
  assert.equal(where.AND[0].OR.length, 4);
  assert.deepEqual(where.AND[0].OR[0], { title: { contains: "pasta", mode: "insensitive" } });
});
test("comment body parsing", () => {
  assert.equal(parseCommentBody({ body: "  hi " }), "hi");
  for (const bad of [null, {}, { body: "" }, { body: 3 }, { body: "x".repeat(1001) }]) assert.equal(parseCommentBody(bad), null);
});
