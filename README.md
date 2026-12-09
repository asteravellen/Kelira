# Reelo

A video platform built from the ground up. Reelo aims to provide a familiar, polished video experience across web and Android, with creator tools and viewer features designed as first-class parts of the product.

## Current status

The repository starts with the Reelo web foundation and an interactive homepage prototype. Video playback, accounts, uploads, transcoding, live streaming, offline downloads, and the Android app are not implemented yet. The current homepage uses demonstration content only.

## Requirements

- Node.js 20.9+
- npm 10+

## Run locally

```bash
npm install
npm run dev
```

Open http://localhost:3000.

## Build

```bash
npm run build
npm run start
```

## Project structure

```text
apps/
  web/          Next.js web application

docs/            Architecture and deployment notes
`
```

## Product principles

- Free for viewers and creators; no advertising or subscriptions.
- Familiar video-platform navigation with an original Reelo visual identity.
- Adaptive streaming quality, including up to 4K when the source and processing capacity support it.
- Offline downloads and MP4 export only when creator permissions and applicable rights allow them.
- Clear privacy, safety, moderation, and copyright workflows.

## Infrastructure note

A production video platform requires separate capacity for object storage, transcoding, delivery/CDN, databases, moderation, and live streaming. These operating costs must be planned; "free to users" does not mean unlimited free infrastructure.

## Developer

hiraarty cinta crawla
