# 07 — Media Pipeline

## Flow

```
client ──POST /v1/media/uploads──► API ──creates MediaAsset(status=uploading)──► Postgres
client ──PUT parts───────────────► API ──streams to storage──► storage/originals/<owner>/<media>/source.<ext>
client ──POST .../complete───────► API ──status=processing, enqueue media.process──► Redis/BullMQ
worker ──media.process───────────► FFmpeg ──► storage/media/<owner>/<media>/hls/…
worker ──updates rows────────────► Postgres (variants, poster, thumbhash, dominantColor, status=ready)
```

Parts are 5 MiB (`PART_SIZE = 5242880`). The API never concatenates media in memory: each part is
written at its byte offset. `complete` verifies every part exists and has the expected size, then
enqueues the job with `{ mediaId, ownerId }`.

## Image path

1. `sharp` reads the original and auto-rotates by EXIF.
2. Resize to a max edge of 2048 (no upscale) → `poster.jpg` (quality 82, mozjpeg).
3. `thumbhash` from a 100px thumbnail (base64 string, stored on the asset).
4. `dominantColor` from a 1×1 resize (`#rrggbb`).
5. Status `ready`; `variants` is empty for images.

## Video path

1. `ffprobe` reads duration, width, height, rotation, audio presence.
2. Duration > 60 s or > 512 MB → job fails with `duration_too_long` / `payload_too_large`.
3. Poster: first frame at `min(1s, duration/2)`, scaled to 1280 wide → `poster.jpg`.
4. Renditions (never upscale; ladder filtered by source height):

| Name | Height | Video bitrate | Max rate | Buffer | Audio |
|---|---|---|---|---|---|
| 360p | 360 | 700 kbps | 800 kbps | 1600 kbps | 96 kbps AAC |
| 540p | 540 | 1200 kbps | 1400 kbps | 2800 kbps | 128 kbps AAC |
| 720p | 720 | 2500 kbps | 2800 kbps | 5600 kbps | 128 kbps AAC |
| 1080p | 1080 | 5000 kbps | 5500 kbps | 11000 kbps | 160 kbps AAC |

5. Each rendition: H.264 High profile, `-preset veryfast`, keyframe interval 2 s, fMP4 HLS segments
   (`-hls_segment_type fmp4`, 4 s target, `independent_segments`).
6. Master playlist written last, so a player never sees a partial ladder:

```
#EXTM3U
#EXT-X-VERSION:7
#EXT-X-STREAM-INF:BANDWIDTH=800000,RESOLUTION=640x360,CODECS="avc1.64001f,mp4a.40.2"
360p/index.m3u8
…
```

7. Storyboard: one thumbnail every 2 s on a 5×N sprite sheet plus a WebVTT mapping (used by the
   seek preview).
8. Variants and the master key are written in one transaction, then `status=ready`.

## Byte budgets (60 s clip)

| Output | Budget |
|---|---|
| Original | ≤ 512 MB accepted; typical 1080p 60 s ≈ 60–120 MB |
| 360p | ≈ 5.5 MB |
| 540p | ≈ 9.5 MB |
| 720p | ≈ 19 MB |
| 1080p | ≈ 38 MB |
| Poster | ≤ 200 KB |
| Master + variant playlists | < 8 KB total |

## Failure handling

- Any FFmpeg non-zero exit marks the asset `failed` and records stderr's last 40 lines.
- Jobs retry 3× with exponential backoff (2 s, 8 s, 30 s); the final failure emits a notification to
  the owner.
- A worker boot sweep re-enqueues assets stuck in `processing` for > 15 minutes.
- Partial output directories are removed before a retry so segments never mix.

## Verification

`pnpm verify:media` (and `tools/verify.mjs`) assert:

- master playlist has ≥ 3 `#EXT-X-STREAM-INF` entries;
- every variant playlist referenced by the master exists and contains `#EXT-X-ENDLIST`;
- at least one `.m4s` segment per variant;
- `ffprobe` reports the expected duration ± 200 ms;
- poster responds `200` with `image/jpeg`.

Measured on the shipped fixture (`fixtures/sample.mp4`, 2,084,528 bytes, 6 s, 1280×720): 3 variants
(720p/540p/360p), 6.0 s duration, media `ready` after ~4 s of processing.
