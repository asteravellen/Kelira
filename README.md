# Kelira

Kelira is an independent video platform project for web, with an Android client planned. The repository is a monorepo containing the Next.js frontend, Fastify API, and background media-processing worker.

## Product direction

- A calm, creator-first video experience without ads or viewer subscriptions.
- Public videos can be browsed without signing in; an account is required for social actions and creator tools.
- Adaptive HLS playback is generated from the uploaded source, up to the source resolution and supported rendition profiles.
- Download and offline access are not currently exposed as finished product features.

## Current implementation

### Web app
- Next.js App Router application with responsive desktop and mobile navigation.
- Home feed connected to the public video API.
- Search with server-side query and pagination.
- Watch page with HLS playback, video details, likes, comments, and creator subscription actions.
- Email/password registration and login, saved-session validation, creator activation, and video upload UI.
- Creator upload flow supports MP4, MOV/QuickTime, and WebM, with a 5 GB client-side size check.

### API and media pipeline
- Fastify API with Prisma and PostgreSQL.
- JWT-based authentication and role checks.
- Video listing, search, detail, upload-intent, upload completion, creator profile, likes, comments, and subscriptions endpoints.
- S3-compatible object storage for source and processed media.
- Redis + BullMQ worker using FFmpeg/ffprobe to generate HLS renditions and thumbnails.
- HLS playlists are served through the API so segment URLs can be resolved/refreshed.

### Not implemented yet
- Trending rankings and view-count analytics.
- Library/history, saved videos, and playlists.
- Shorts and live streaming.
- Full moderation/reporting workflows.
- A production-ready Android client.
- Download/offline delivery.
- Production browser QA and end-to-end verification against live PostgreSQL, Redis, and object storage.

Treat this list as the current repository scope, not a promise that every production infrastructure integration is already configured.

## Repository layout

- `apps/web` — Next.js frontend
- `apps/api` — Fastify API, Prisma schema, and migrations
- `apps/worker` — BullMQ + FFmpeg media worker
- `apps/android` — Android project scaffold
- `docs` — architecture, backend, deployment, and media-pipeline notes
- `tests` — media-pipeline tests

## Local development

Requirements: Node.js 22.6 or newer, npm, and Docker with Docker Compose.

1. Copy `.env.example` to `.env` and replace every placeholder with local values. Set `NEXT_PUBLIC_API_URL` to an API origin reachable by the browser (for local Docker Compose, typically `http://localhost:4000`).
2. Start the database, Redis, MinIO, API, and worker:

   ```bash
   docker compose up -d --build
   ```

3. Install dependencies:

   ```bash
   npm install
   ```

4. Generate the Prisma client and run the web app:

   ```bash
   npm run db:generate
   npm run dev
   ```

5. Open the MinIO console at `http://localhost:9001` when using the local Compose stack.

The API health endpoint is `GET /health` (default local API origin: `http://localhost:4000`).

## Useful scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Start the web app |
| `npm run dev:api` | Start the API |
| `npm run dev:worker` | Start the media worker |
| `npm run build` | Build web, API, and worker workspaces |
| `npm run lint` | Lint the web app |
| `npm test` | Run the automated test suite |

## Production note

“Free to use” does not mean infrastructure is cost-free. Object storage, transcoding, database capacity, bandwidth/CDN delivery, and moderation may incur operating costs at scale. Configure and verify these services before accepting real user uploads.
