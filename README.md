# Kelira

A video platform being built for web and Android, with viewer features and creator tools as first-class parts of the product.

## Product promise
- Free for viewers and creators; no advertising or subscriptions.
- Watch without an account; sign in to interact, subscribe, upload, or manage a channel.
- Adaptive streaming up to 4K only when the source and processed renditions support it.
- Offline downloads and MP4 export only when creator permissions and applicable rights allow them.

## Repository status
The web experience currently contains a UI prototype. A real backend foundation has now been added: Fastify API, Prisma schema, PostgreSQL, JWT registration/login, creator-role activation, S3-compatible signed upload intents, Redis/BullMQ worker scaffold, and local Docker dependencies. The media worker intentionally does not process or publish video yet. Live, Shorts feed, full creator studio, Android Gradle app, HLS/FFmpeg pipeline, and download delivery remain future implementation work.

## Local setup
1. Copy `.env.example` to `.env` and replace all placeholder credentials.
2. Start PostgreSQL and Redis: `docker compose up -d`.
3. Install: `npm install`.
4. Generate Prisma: `npm run db:generate --workspace @kelira/api`.
5. Create/apply the initial database migration: `npx prisma migrate dev --schema apps/api/prisma/schema.prisma --name init`.
6. Start API: `npm run dev:api`.
7. Start web separately: `npm run dev`.

API defaults to http://localhost:4000. Health check: `GET /health`.

## Workspaces
- `apps/web` — Next.js web application
- `apps/api` — Fastify API, Prisma schema, authentication and upload intents
- `apps/worker` — BullMQ media-worker process scaffold
- `apps/android` — Android implementation target (placeholder)
- `docs` — architecture, deployment, backend implementation notes

## Production infrastructure
A real video platform needs paid capacity for private object storage, transcoding, delivery/CDN, databases, moderation, and live distribution. Free to users does not mean unlimited free infrastructure.

## Developer
hiraarty cinta crawla
