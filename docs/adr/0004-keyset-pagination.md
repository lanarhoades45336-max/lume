# 0004 — Keyset pagination

**Status:** accepted

**Context:** the feed is infinite scroll over a growing table. Offset pagination degrades linearly
and duplicates rows when posts arrive between pages.

**Decision:** the cursor is the base64 of `(createdAt, id)`. Queries use
`WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT n+1`; the extra row
decides `nextCursor`.

**Consequences:** stable pages under concurrent inserts and O(1) cost per page with the composite
index. Cursors are opaque; clients must not construct them.
