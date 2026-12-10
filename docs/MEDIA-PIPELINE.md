# Kelira media pipeline

The worker downloads a completed source object from private S3-compatible storage, probes its video dimensions/duration with ffprobe, then creates every rendition at or below the source height from 144p, 240p, 360p, 480p, 720p, 1080p, 1440p, and 2160p. It generates HLS VOD variant playlists and MPEG-TS segments, uploads them, rewrites segment/variant references to short-lived signed URLs, creates a master playlist and thumbnail, then marks the video READY.

## Run the worker
- Build the worker image with `docker build -f apps/worker/Dockerfile -t kelira-worker .` from repository root.
- Run it with `DATABASE_URL`, `REDIS_URL`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, and `S3_SECRET_ACCESS_KEY` configured.
- Keep the source bucket private. The worker and API need object read/write permissions.

## Upload lifecycle
1. Authenticated creator requests `POST /v1/videos/upload-intent`.
2. Client PUTs the file to the returned signed URL.
3. Client calls `POST /v1/videos/:id/complete-upload`.
4. API verifies the object exists and enqueues a BullMQ job.
5. Worker probes, transcodes, stores renditions, and changes status to READY (or FAILED after the configured retry attempts are exhausted).
6. If transcoding reaches FAILED, the owner can call `POST /v1/videos/:id/retry-processing` from Creator Studio. The API verifies ownership, confirms the retained source object still exists and matches the declared size/type, then atomically claims the failed record before enqueueing a fresh job. The original upload is not sent again.
7. Before a retry transcode, the worker removes the previous `processed/{videoId}/` prefix so stale segments from a partial earlier attempt cannot remain in storage.
8. Public ready video can request `GET /v1/videos/:id/playback` for an API-served master-playlist path. The API rewrites rendition playlists and signs each media segment URL for seven days when the rendition playlist is requested.

## Important limits
The current implementation uses one signed URL per upload (up to 5 GB) and MPEG-TS HLS. Signed segment URLs expire after seven days (the S3 SigV4 maximum); the playback URL is served by the API and does not expire. A production app should refresh playback manifests and use a CDN/tokenized delivery layer. The current worker is a first working pipeline, not a high-scale transcoding service. The worker retries transient transcode failures up to three times with exponential backoff. A recurring cleanup job runs every six hours: incomplete UPLOADING records older than 24 hours are marked FAILED and their source objects removed; FAILED records older than seven days have source and processed rendition objects removed while metadata is retained. Cleanup is best-effort and logs deletion failures. A failed video can only be retried while its original source object remains available; after the seven-day failed-media cleanup, the user must upload the source again. This is not a substitute for bucket lifecycle rules, upload quotas, malware scanning, sandboxed FFmpeg, metrics, and cost controls before public launch.
