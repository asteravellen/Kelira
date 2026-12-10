# Kelira

Kelira is an independent, creator-first video platform. This monorepo contains a Next.js web app, Fastify API, PostgreSQL/Prisma data layer, and a Redis/BullMQ + FFmpeg media worker.

## Product direction

- A calm video experience without ads or viewer subscriptions.
- Public videos can be browsed without signing in; accounts are required for social actions and creator tools.
- Uploaded videos are transcoded to adaptive HLS renditions up to the supported source resolution.
- The web app is mobile-first and responsive. An Android client is only a scaffold at this stage.

## Implemented

### Web
- Home feed and server-backed video search.
- Watch page with HLS playback, quality selection, comments, likes, creator subscriptions, share, save, and add-to-playlist actions.
- Email/password registration and login, persisted sessions, and server-side session revalidation.
- Creator activation, Creator Studio, upload progress/error states, and processing status.
- Library with watch history and saved videos.
- Trending page using seven-day views, likes, comments, and recency.
- Private/public playlists, playlist detail pages, and add/remove video controls.
- Responsive desktop sidebar, mobile navigation, loading/error/empty states.

### API and media pipeline
- Fastify API with Zod validation, rate limits, Helmet, CORS, JWT authentication, Argon2 password hashing, and database-backed role checks.
- Prisma/PostgreSQL models for users, videos, subscriptions, likes, comments, watch history, saved videos, views, and playlists.
- Video upload intents, signed S3-compatible uploads, server-side object metadata/size validation, and queued processing.
- BullMQ worker using FFmpeg/ffprobe to generate HLS playlists, segments, and thumbnails.
- API-served HLS playlists with signed segment URLs.
- Creator profile metadata, video detail, social actions, library, trending, and playlist endpoints.

## Not implemented / not production-verified

- Shorts, live streaming, and a public creator/channel page with a creator's full video catalogue.
- Moderation/reporting, copyright takedown, abuse review, and creator analytics beyond the current Studio status counts.
- Password reset, email verification, OAuth, and token revocation/session management.
- Multipart/resumable uploads; current upload flow is a single signed PUT with a 5 GB maximum.
- Production browser QA and end-to-end verification against live PostgreSQL, Redis, object storage, CDN, and FFmpeg infrastructure.
- A production-ready Android client, downloads, and offline playback.

A green CI build confirms automated tests, Prisma client generation, workspace builds, and web lint only. It does not prove that production infrastructure is configured or that real uploads/playback work in a deployed environment.

## Repository layout

- `apps/web` — Next.js frontend
- `apps/api` — Fastify API, Prisma schema, and migrations
- `apps/worker` — BullMQ + FFmpeg media worker
- `apps/android` — Android project scaffold
- `docs` — architecture, backend, deployment, and media-pipeline notes
- `tests` — media-pipeline tests

## Local development

Requirements: Node.js 22.6 or newer, npm, and Docker with Docker Compose.

1. Copy `.env.example` to `.env` and replace the placeholder JWT secret. Set `NEXT_PUBLIC_API_URL` to an API origin reachable by the browser (for local Compose, typically `http://localhost:4000`).
2. Start PostgreSQL, Redis, MinIO, API, and worker:

   ```bash
   docker compose up -d --build
   ```

3. Install dependencies and apply database migrations:

   ```bash
   npm install
   npm run db:generate
   npm run db:migrate
   ```

4. Start the web app:

   ```bash
   npm run dev
   ```

5. The local MinIO console is available at `http://localhost:9001`.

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

“Free to use” does not mean infrastructure is cost-free. Object storage, transcoding, database capacity, bandwidth/CDN delivery, and moderation can incur operating costs at scale. Configure, secure, and verify these services before accepting real user uploads.
