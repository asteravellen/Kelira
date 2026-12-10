# Kelira architecture

## Product surfaces

- Web: Next.js and TypeScript.
- Android: planned native Kotlin + Jetpack Compose application.
- API: planned TypeScript service for identity, channels, video metadata, comments, subscriptions, notifications, and creator tools.
- Workers: planned asynchronous jobs for media inspection, transcoding, thumbnails, captions, and moderation workflows.

## Video lifecycle

1. Creator requests an upload session.
2. API checks authentication, quota, file metadata, and creator permissions.
3. Client uploads directly to private object storage using a short-lived signed multipart/resumable upload URL.
4. API marks the source as uploaded and queues a processing job.
5. Worker probes the media, validates it, generates thumbnails, and transcodes supported renditions.
6. Worker creates an HLS master playlist and variant playlists, then marks the video ready.
7. Playback API issues authorized playback information; CDN delivers media segments close to viewers.

Never proxy large video bodies through the ordinary API server. Keep source files private until processing and policy checks finish.

## Quality ladder

The processing pipeline should generate only renditions supported by the uploaded source and available compute capacity. A target ladder can include 144p, 240p, 360p, 480p, 720p, 1080p, 1440p, and 2160p (4K). Adaptive playback selects a rendition based on bandwidth and player capability. The UI must not advertise a quality that has not actually been generated.

## Downloads

- Offline app downloads: app-managed files with expiry/authorization rules where required, storage management, pause/resume, and creator permission checks.
- MP4 export: direct file export only when the creator has enabled it and the platform has verified the relevant rights and policy requirements.
- Download jobs must use signed URLs and rate limits; never expose storage credentials.

## Core infrastructure

- PostgreSQL: durable relational data.
- Redis or a managed queue: caching, rate limits, and asynchronous job coordination.
- Object storage: original uploads, renditions, thumbnails, captions, and downloadable exports.
- CDN: HLS segments and permitted downloads.
- Media workers: isolated CPU/GPU-capable processing capacity.
- Live pipeline: separate ingest, transcoding/packaging, chat, and distribution services.

## Security and trust

- Validate MIME type and inspect actual media streams; do not trust file extensions.
- Enforce upload limits, quotas, signed URL expiry, and rate limits.
- Keep secrets server-side and rotate storage credentials.
- Add reporting, moderation queues, copyright/takedown handling, appeals, and audit logs before public uploads.
- Apply creator permissions consistently to playback, offline downloads, and MP4 export.
- Add account protection, privacy controls, age-appropriate safeguards, and abuse prevention.

## Important operational constraint

A no-ad, no-subscription product still has real costs: storage, transcoding, bandwidth, CDN delivery, live ingest, moderation, and support. Capacity limits and abuse controls are necessary. Do not promise unlimited uploads or downloads until a sustainable operating model exists.
