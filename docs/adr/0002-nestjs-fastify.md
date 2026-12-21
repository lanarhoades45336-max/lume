# 0002 — NestJS on Fastify

**Status:** accepted

**Context:** the API needs modular boundaries, dependency injection for tests, and predictable
throughput for feed reads.

**Decision:** NestJS with the Fastify adapter. Modules per domain (`auth`, `users`, `posts`,
`social`, `media`, `search`, `health`). Fastify roughly doubles request throughput over Express at
the same code shape, and the adapter keeps Nest's DI and guards.

**Consequences:** plugins are Fastify-first (`@fastify/static`, `@fastify/cors`). Express middleware
is not available; cross-cutting work uses guards and interceptors.
