# 0006 — HLS ladder over progressive MP4

**Status:** accepted

**Context:** clips must start fast on mobile networks and play in Safari, AVPlayer and ExoPlayer
without a custom demuxer.

**Decision:** FFmpeg produces fMP4 HLS renditions (360p/540p/720p/1080p as the source allows) with a
master playlist and a poster frame. The web uses hls.js with a native fallback; iOS uses AVPlayer;
Android uses Media3.

**Consequences:** more storage and processing time than a single MP4, but adaptive bitrate and
near-universal playback. Renditions are filtered by source height, so nothing is upscaled.
