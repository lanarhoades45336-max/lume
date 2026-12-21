# 0003 — Prisma with committed migrations

**Status:** accepted

**Context:** schema changes must be reviewable and replayable in CI and production.

**Decision:** `prisma migrate dev` locally; migration SQL committed under
`apps/api/prisma/migrations`. Deployments run `prisma migrate deploy`. Seeds are idempotent and
create three users and six posts for local work.

**Consequences:** no `db push` in shared environments. Every schema change ships with its SQL, so a
review reads the actual DDL.
