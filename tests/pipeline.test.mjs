// Integration check of the media pipeline contract: worker ffmpeg output  <->  API playlist rewriting.
// Needs ffmpeg + ffprobe on PATH; skipped otherwise. The ffmpeg arguments mirror apps/worker/src/index.ts
// (a source-drift test below fails if the worker changes the flags this test depends on).
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, existsSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const workerSrc = readFileSync(join(root, "apps/worker/src/index.ts"), "utf8");
const apiSrc = readFileSync(join(root, "apps/api/src/routes/videos.ts"), "utf8");
const has = (cmd) => spawnSync(cmd, ["-version"]).status === 0;
const hasFfmpeg = has("ffmpeg") && has("ffprobe");
const sh = (cmd, args) => { const r = spawnSync(cmd, args, { encoding: "utf8" }); assert.equal(r.status, 0, `${cmd} failed: ${r.stderr?.slice(-400)}`); return r.stdout; };
const pick = (finder) => { const m = apiSrc.match(finder); assert.ok(m, "regex literal not found in API source"); return new Function(`return ${m[1]}`)(); };
const literal = (src, startsWith) => { const m = src.match(new RegExp(`(\\/\\^${startsWith}[^\\n]*?\\$\\/)`)); assert.ok(m, "regex literal not found in API source"); return new Function(`return ${m[1]}`)(); };

test("worker source still uses the flags this contract test depends on", () => {
  for (const needle of ['"-hls_segment_filename"', "%05d.ts", "${profile.height}p/index.m3u8", '"-hls_playlist_type","vod"', "processed/${videoId}/master.m3u8"])
    assert.ok(workerSrc.includes(needle), `worker no longer contains ${needle}`);
});

test("ffmpeg HLS output matches what the API rewrites and signs", { skip: !hasFfmpeg && "ffmpeg/ffprobe not installed" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "kelira-test-"));
  try {
    const source = join(dir, "source.mp4");
    sh("ffmpeg", ["-y", "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30:duration=4", "-f", "lavfi", "-i", "sine=frequency=440:duration=4", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", source]);
    const probe = JSON.parse(sh("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height:format=duration", "-of", "json", source]));
    assert.equal(probe.streams[0].height, 720);

    const profiles = [{ height: 144, bandwidth: 180000, video: "120k" }, { height: 360, bandwidth: 650000, video: "500k" }, { height: 720, bandwidth: 2500000, video: "2200k" }, { height: 1080, bandwidth: 5000000, video: "4500k" }];
    const variants = profiles.filter((p) => p.height <= probe.streams[0].height);
    assert.deepEqual(variants.map((v) => v.height), [144, 360, 720], "never upscales above source height");

    const master = ["#EXTM3U", "#EXT-X-VERSION:3"];
    for (const p of variants) {
      const out = join(dir, "hls", String(p.height)); mkdirSync(out, { recursive: true });
      sh("ffmpeg", ["-y", "-i", source, "-map", "0:v:0", "-map", "0:a:0?", "-vf", `scale=-2:${p.height}:force_original_aspect_ratio=decrease`, "-c:v", "libx264", "-preset", "veryfast", "-profile:v", "main", "-b:v", p.video, "-maxrate", p.video, "-bufsize", String(Math.round(p.bandwidth / 1000 * 2)) + "k", "-c:a", "aac", "-b:a", "128k", "-ac", "2", "-f", "hls", "-hls_time", "6", "-hls_playlist_type", "vod", "-hls_flags", "independent_segments", "-hls_segment_filename", join(out, "%05d.ts"), join(out, "index.m3u8")]);
      const playlist = readFileSync(join(out, "index.m3u8"), "utf8");
      assert.match(playlist, /#EXT-X-ENDLIST/, "VOD playlist is closed");
      const segments = readdirSync(out).filter((f) => f.endsWith(".ts"));
      assert.ok(segments.length >= 1);
      const segmentRegex = literal(apiSrc, "\\\\d\\{5\\}\\\\\\.ts");
      for (const s of segments) assert.match(s, segmentRegex, "segment filename accepted by API signer");
      for (const line of playlist.split("\n").filter((l) => l && !l.startsWith("#"))) assert.match(line, segmentRegex, "every playlist URI would be signed, none dropped");
      const seg = JSON.parse(sh("ffprobe", ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=height", "-of", "json", join(out, segments[0])]));
      assert.equal(seg.streams[0].height, p.height, `${p.height}p segment has the right height`);
      master.push(`#EXT-X-STREAM-INF:BANDWIDTH=${p.bandwidth},RESOLUTION=${Math.round(p.height * 16 / 9 / 2) * 2}x${p.height}`, `${p.height}p/index.m3u8`);
    }

    const variantRegex = pick(/(\/\^\([\d|]+\)p\\\/index\\\.m3u8\$\/)/);
    const renditionRegex = pick(/(\/\^\([\d|]+\)p\$\/)/);
    const rewritten = master.map((line) => { const m = line.trim().match(variantRegex); return m ? `/v1/videos/VID/hls/${m[1]}p/index.m3u8` : line; });
    assert.deepEqual(rewritten.filter((l) => l.startsWith("/v1/")), ["/v1/videos/VID/hls/144p/index.m3u8", "/v1/videos/VID/hls/360p/index.m3u8", "/v1/videos/VID/hls/720p/index.m3u8"]);
    for (const r of variants) assert.match(`${r.height}p`, renditionRegex, "rendition accepted by variant route");

    const thumb = join(dir, "thumbnail.jpg");
    sh("ffmpeg", ["-y", "-ss", "1", "-i", source, "-frames:v", "1", "-vf", "scale=640:-2", "-q:v", "3", thumb]);
    assert.ok(existsSync(thumb));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
