# Kelira backend implementation

## Services
- `apps/api`: Fastify REST API, Prisma/PostgreSQL data access, JWT auth, signed object-storage upload intents.
- `apps/worker`: BullMQ media worker process. The queue consumer is a scaffold and intentionally fails jobs until the FFmpeg/HLS pipeline is configured.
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
- `GET /health`
- `POST /v1/auth/register`
- `POST /v1/auth/login`
- `POST /v1/auth/become-creator`
- `POST /v1/videos/upload-intent`
- `GET /v1/videos`

## Security / production blockers
The upload intent uses short-lived signed PUT URLs and private object keys. Before production, add multipart/resumable uploads, object ownership verification on completion, malware/media probing, quota enforcement, email verification, password reset, refresh-token rotation, CSRF strategy for browser sessions, moderation, copyright workflows, audit logs, and observability. Do not expose storage credentials to clients.

## Media pipeline status
FFmpeg transcoding, thumbnail generation, HLS master/variant playlists, 144p–2160p rendition selection, CDN delivery, and job enqueue on upload completion are not implemented yet. The worker deliberately does not mark media ready. Never advertise a rendition until the actual output exists and passes validation.

## Features not implemented yet
Live ingest/chat/distribution, Shorts-specific feed, offline device downloads, MP4 export permission enforcement, creator analytics/studio UI, subscription/comment/like write endpoints, and the Android application.
