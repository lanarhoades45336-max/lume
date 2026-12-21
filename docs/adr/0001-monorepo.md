# 0001 — pnpm workspaces + Turborepo

**Status:** accepted

**Context:** five runnable surfaces share Zod schemas, storage code and design tokens. Separate
repositories would need published packages and version choreography for a young product.

**Decision:** one repository, pnpm workspaces, Turborepo task graph. Apps depend on packages through
the workspace protocol; `turbo` runs `build`, `typecheck` and `test` in dependency order.

**Consequences:** one lockfile and one CI matrix. Native projects (Xcode, Gradle) live under `apps/`
but are not pnpm packages; they consume generated token files from `packages/design-tokens/dist`.
