# Kelira backend implementation

## Services
- `apps/api`: Fastify REST API, Prisma/PostgreSQL data access, JWT auth, signed object-storage upload intents.
- `apps/worker`: BullMQ media worker process. FFmpeg/ffprobe transcodes uploads into HLS renditions (144p up to the source height, never upscaled, max 2160p) and a thumbnail; ffmpeg must be on the worker's PATH.
- PostgreSQL: users, creator roles, videos, subscriptions, comments, likes.
- Redis: job queue and future rate-limit/session coordination.
- S3-compatible private object storage: original uploads and processed renditions.

## Local setup
1. Copy `.env.example` to `.env` and fill secrets and an S3-compatible endpoint/bucket.
2. Start PostgreSQL, Redis, MinIO, API, and FFmpeg worker: `docker compose up -d --build`.
3. API container applies the initial Prisma migration automatically.
4. Install web dependencies: `npm install`.
5. Run web: `npm run dev`.

For API-only local development, run `npm run db:generate --workspace @kelira/api` and `npm run dev:api` after starting PostgreSQL, Redis, and MinIO.

## API routes currently implemented
Auth is `Authorization: Bearer <jwt>`. The role is read from the database on every authenticated request, not from the token.

| Route | Auth | Notes |
|---|---|---|
| `GET /health` | – | |
| `POST /v1/auth/register` | – | 5/min per IP |
| `POST /v1/auth/login` | – | 10/min per IP |
| `POST /v1/auth/become-creator` | user | Open by default. Set `CREATOR_SELF_SERVE=false` for invite-only (403 unless an admin already set `role=CREATOR`). Never demotes an ADMIN. |
| `POST /v1/videos/upload-intent` | creator | Body: `title`, `description?`, `contentType`, `fileSize?` (≤ 5 GB), `allowDownload?` |
| `POST /v1/videos/:id/complete-upload` | creator (owner) | Verifies size and content type; deletes the object and marks the video FAILED if invalid. |
| `GET /v1/videos` | – | READY + PUBLIC only, newest first. Query: `q` (every word must match title, description or creator), `limit` (1–50, default 30), `offset` (0–1000). |
| `GET /v1/videos/:id` | optional | Detail: creator (+`subscriberCount`, `isSelf`), `likeCount`, `commentCount`, signed `thumbnailUrl`, and `viewer: {liked, subscribed}` when a token is sent. |
| `GET /v1/videos/:id/playback` | – | Returns the HLS master playlist path. |
| `GET /v1/videos/:id/hls/...` | – | Master and variant playlists; segments are signed S3 URLs. |
| `PUT` / `DELETE /v1/videos/:id/like` | user | Idempotent. Returns `{liked, likeCount}`. |
| `GET /v1/videos/:id/comments` | optional | `limit` (≤ 50), `offset`. Newest first; `mine` is set when a token is sent. |
| `POST /v1/videos/:id/comments` | user | Body `{body}` 1–1000 chars. |
| `DELETE /v1/videos/:id/comments/:commentId` | author or ADMIN | |
| `GET /v1/creators/:handle` | optional | Profile: `subscriberCount`, `videoCount`, `viewer`. |
| `PUT` / `DELETE /v1/creators/:handle/subscription` | user | Idempotent; you cannot subscribe to yourself. |

Search matches case-insensitively but not accent-insensitively on the server (PostgreSQL `ILIKE`), and results are ordered by date, not relevance.

## Security / production blockers
The upload intent uses short-lived signed PUT URLs and private object keys. Completion now verifies size and content type. The signed PUT itself cannot cap size, so an oversized object can still be written to storage before it is rejected and deleted: add a bucket lifecycle rule or switch to presigned POST with `content-length-range`. Before production, add multipart/resumable uploads, malware/media probing, quota enforcement, email verification, password reset, refresh-token rotation, CSRF strategy for browser sessions, moderation, copyright workflows, audit logs, and observability. Do not expose storage credentials to clients.

## Media pipeline status
FFmpeg transcoding, thumbnail generation, HLS master/variant playlists, rendition selection and job enqueue on upload completion are implemented (see `MEDIA-PIPELINE.md`). CDN delivery is not. Never advertise a rendition until the actual output exists and passes validation.

## Features not implemented yet
Live ingest/chat/distribution, Shorts-specific feed, offline device downloads, MP4 export permission enforcement, creator analytics/studio UI, view counts, playlists, saved videos, notifications, and the Android application.
