# 0005 — Multipart upload through the API

**Status:** accepted (revisit for production presigning)

**Context:** a 60 s 1080p clip is 60–120 MB. Buffering it inside the API process would spike memory
and block the event loop.

**Decision:** the client splits the file into 5 MiB parts. `POST /v1/media/uploads` returns the part
count and per-part URLs. Parts are streamed to the storage driver at their byte offset; `complete`
verifies sizes and enqueues processing. The storage package exposes `beginMultipart`/`putPart` so an
S3 driver can swap in presigned URLs without touching the API.

**Consequences:** resumable per part, bounded memory. In production the same flow uses S3 presigned
URLs and the API stops proxying bytes entirely.
