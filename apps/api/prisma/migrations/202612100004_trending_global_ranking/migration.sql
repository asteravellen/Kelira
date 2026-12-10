-- Support the seven-day engagement aggregates used by the global Trending query.
CREATE INDEX "VideoView_viewedAt_videoId_idx" ON "VideoView"("viewedAt", "videoId");
CREATE INDEX "VideoLike_createdAt_videoId_idx" ON "VideoLike"("createdAt", "videoId");
CREATE INDEX "Comment_createdAt_videoId_idx" ON "Comment"("createdAt", "videoId");
