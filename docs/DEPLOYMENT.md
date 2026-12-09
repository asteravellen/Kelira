# Deployment notes

## Web application

The initial deployable surface is the Next.js web app in `apps/web`.

- Runtime: Node.js 20.9 or newer (Node.js 22 LTS is a good deployment target).
- Install command: `npm install`
- Build command: `npm run build`
- Start command: `npm run start`
- Expected port: `3000`
- The Next.js server binds to `0.0.0.0`.

Set the hosting platform's port/environment configuration if it injects a port dynamically. Do not hardcode production secrets in source files.

## Environment

Copy `.env.example` to a local `.env.local` for development. The current homepage prototype does not require secrets or a database.

## EthioDeploy

Use the repository root as the project root so the root npm workspace scripts are detected. Configure the Node.js runtime and the install/build/start commands above if the platform asks for them. The exact dashboard labels may differ by deployment version.

The web prototype can deploy independently. Production video upload and playback must not use the web container's local filesystem as permanent storage; connect durable object storage and a CDN in a later infrastructure phase.

## Before production

- Add a lockfile by running `npm install` and commit `package-lock.json`.
- Run `npm run build` on the target Node.js runtime.
- Configure HTTPS and the canonical public URL.
- Add monitoring, structured logs, health checks, backups, and error reporting.
- Configure object storage, database, queue, and CDN before enabling real uploads.
