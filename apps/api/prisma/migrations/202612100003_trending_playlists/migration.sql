CREATE TABLE "Playlist" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL DEFAULT '',
  "visibility" TEXT NOT NULL DEFAULT 'PRIVATE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "Playlist_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "PlaylistVideo" (
  "id" TEXT NOT NULL,
  "playlistId" TEXT NOT NULL,
  "videoId" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  "addedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlaylistVideo_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "VideoView" (
  "id" TEXT NOT NULL,
  "videoId" TEXT NOT NULL,
  "userId" TEXT,
  "viewerKey" TEXT NOT NULL,
  "viewDate" TEXT NOT NULL,
  "viewedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "VideoView_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "Playlist_userId_updatedAt_idx" ON "Playlist"("userId", "updatedAt");
CREATE INDEX "Playlist_visibility_updatedAt_idx" ON "Playlist"("visibility", "updatedAt");
CREATE UNIQUE INDEX "PlaylistVideo_playlistId_videoId_key" ON "PlaylistVideo"("playlistId", "videoId");
CREATE UNIQUE INDEX "PlaylistVideo_playlistId_position_key" ON "PlaylistVideo"("playlistId", "position");
CREATE INDEX "PlaylistVideo_videoId_idx" ON "PlaylistVideo"("videoId");
CREATE UNIQUE INDEX "VideoView_videoId_viewerKey_viewDate_key" ON "VideoView"("videoId", "viewerKey", "viewDate");
CREATE INDEX "VideoView_videoId_viewedAt_idx" ON "VideoView"("videoId", "viewedAt");
CREATE INDEX "VideoView_viewDate_idx" ON "VideoView"("viewDate");
ALTER TABLE "Playlist" ADD CONSTRAINT "Playlist_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlaylistVideo" ADD CONSTRAINT "PlaylistVideo_playlistId_fkey" FOREIGN KEY ("playlistId") REFERENCES "Playlist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PlaylistVideo" ADD CONSTRAINT "PlaylistVideo_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VideoView" ADD CONSTRAINT "VideoView_videoId_fkey" FOREIGN KEY ("videoId") REFERENCES "Video"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "VideoView" ADD CONSTRAINT "VideoView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
