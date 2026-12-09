# Kelira

A video platform being built for web and Android, with viewer features and creator tools as first-class parts of the product.

## Product promise
- Free for viewers and creators; no advertising or subscriptions.
- Watch without an account; sign in to interact, subscribe, upload, or manage a channel.
- Adaptive streaming up to 4K only when the source and processed renditions support it.
- Offline downloads and MP4 export only when creator permissions and applicable rights allow them.

## Repository status
The web app now reads the public video feed from the API and includes registration/login, creator activation, and direct-to-object-storage upload flow. The backend includes Fastify, Prisma/PostgreSQL, JWT auth, signed upload intents, upload verification, Redis/BullMQ processing, and an FFmpeg worker that creates HLS renditions. HLS playlists are served through the API so segment URLs are refreshed instead of embedding short-lived URLs in stored playlists. The API and worker can run locally through Docker Compose with MinIO. This is an actively developing platform: production playback UI, moderation, comments/likes/subscriptions, live streaming, Shorts, Android client, and download delivery are not complete.

## Local setup
1. Copy `.env.example` to `.env` and replace all placeholder credentials. Set `NEXT_PUBLIC_API_URL` to the API origin that the browser can reach (for local Docker Compose, `http://localhost:4000`).
2. Start PostgreSQL, Redis, MinIO, API, and the FFmpeg worker: `docker compose up -d --build`. The API container applies the checked-in Prisma migration on startup.
3. Install web dependencies: `npm install`.
4. Start the web app: `npm run dev`.
5. Open MinIO Console at http://localhost:9001 (local credentials: minioadmin / minioadmin).

API defaults to http://localhost:4000. Health check: `GET /health`.

## Workspaces
- `apps/web` — Next.js web application
- `apps/api` — Fastify API, Prisma schema, authentication and upload intents
- `apps/worker` — BullMQ + FFmpeg HLS transcoding worker
- `apps/android` — Android implementation target (placeholder)
- `docs` — architecture, deployment, backend implementation notes

## Production infrastructure
A real video platform needs paid capacity for private object storage, transcoding, delivery/CDN, databases, moderation, and live distribution. Free to users does not mean unlimited free infrastructure.

## Developer
hiraarty cinta crawla
