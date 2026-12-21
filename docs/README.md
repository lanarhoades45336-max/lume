# Lume — specifications

Ten versioned documents plus architecture decision records.

| # | Document | Contents |
|---|---|---|
| 00 | [Brand](00-brand.md) | Name, tagline, positioning, voice, naming, marks |
| 01 | [PRD](01-PRD.md) | Problem, personas, scope, requirements, metrics, risks |
| 02 | [Design system](02-design-system.md) | Token source, foundations, state matrix, anatomy, motion |
| 03 | [Architecture](03-architecture.md) | Containers, API modules, data model, cache, failure boundaries |
| 04 | [Monorepo structure](04-monorepo-structure.md) | Tree, dependency rule, task graph, conventions |
| 05 | [User flows](05-user-flows.md) | Eight flows with edge-case tables |
| 06 | [API specification](06-api-spec.md) | Conventions, endpoints, error codes, examples |
| 07 | [Media pipeline](07-media-pipeline.md) | Upload, FFmpeg ladder, byte budgets, failure handling |
| 08 | [Roadmap](08-roadmap.md) | MVP, v1.0, v1.5 with exit criteria |
| 09 | [Quality bar](09-quality-bar.md) | Measured budgets, accessibility, tests, definition of done |

## Decision records

- [0001](adr/0001-monorepo.md) — pnpm + Turborepo
- [0002](adr/0002-nestjs-fastify.md) — NestJS on Fastify
- [0003](adr/0003-prisma-migrations.md) — Prisma with committed migrations
- [0004](adr/0004-keyset-pagination.md) — Keyset cursors
- [0005](adr/0005-multipart-upload.md) — Multipart upload through the API
- [0006](adr/0006-hls-ladder.md) — HLS ladder over progressive MP4
- [0007](adr/0007-refresh-rotation.md) — Rotating refresh tokens
- [0008](adr/0008-dtcg-tokens.md) — DTCG tokens with generated platform outputs
