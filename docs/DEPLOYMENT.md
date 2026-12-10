# Deployment notes

## Web application

The initial deployable surface is the Next.js web app in `apps/web`.

- Runtime: Node.js 22.6 or newer (use Node.js 22 LTS across CI, web, API, and worker).
- Install command: `npm install`
- Build command: `npm run build`
- Start command: `npm run start`
- Expected port: `3000`
- The Next.js server binds to `0.0.0.0`.

Set the hosting platform's port/environment configuration if it injects a port dynamically. Do not hardcode production secrets in source files.

## Environment

Copy `.env.example` to a local `.env.local` for development. The web app reads videos, comments, likes and subscriptions from the Kelira API, so `NEXT_PUBLIC_API_URL` must point to a reachable API. The API needs PostgreSQL, Redis and S3-compatible storage; the worker also needs FFmpeg/ffprobe. Set a real `JWT_SECRET` (`openssl rand -base64 48`) — production refuses to start with a placeholder. Apply Prisma migrations with `npm run db:migrate` (or let the API Docker image run `prisma migrate deploy`) before accepting traffic.

## EthioDeploy

Use the repository root as the project root so the root npm workspace scripts are detected. Configure the Node.js runtime and the install/build/start commands above if the platform asks for them. The exact dashboard labels may differ by deployment version.

The web app can deploy independently of the API and worker (set `NEXT_PUBLIC_API_URL` and the API's `APP_ORIGIN` to match, since CORS only allows that origin). Production video upload and playback must not use the web container's local filesystem as permanent storage; connect durable object storage and a CDN in a later infrastructure phase.

## Before production

- Add a lockfile by running `npm install` and commit `package-lock.json`.
- Run `npm run build` on the target Node.js runtime.
- Configure HTTPS and the canonical public URL.
- Configure the platform liveness probe to `/health` and readiness probe to `/ready`; readiness requires PostgreSQL and Redis to respond.
- Apply all migrations before deploying the API. The auth token-version migration enables global session revocation. Authenticated clients can call `POST /v1/auth/logout-all` to revoke all existing sessions for that account; clients should then clear their locally stored token and sign in again. Existing tokens remain valid until revoked or expired.
- Add monitoring, structured logs, health checks, backups, and error reporting.
- Configure object storage, database, queue, and CDN before enabling real uploads.
