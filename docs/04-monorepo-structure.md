# 04 — Monorepo Structure

## Tree

```
lume/
├── apps/
│   ├── api/                  NestJS + Fastify API, Prisma schema and migrations
│   │   ├── prisma/           schema.prisma, migrations/, seed.ts
│   │   ├── scripts/          export-openapi.ts
│   │   └── src/              main.ts, app.module.ts, modules/*, common/*
│   ├── web/                  Next.js App Router client
│   │   ├── app/(app)/        feed, explore, post, profile, upload, notifications, settings
│   │   ├── app/(auth)/       login, register
│   │   ├── app/api/          auth routes + same-origin API proxy
│   │   ├── components/       client and server components
│   │   └── lib/              session, server fetch, client fetch, formatting
│   ├── workers/              BullMQ consumers (media, notifications), FFmpeg wrapper
│   ├── ios/                  SwiftUI app (XcodeGen project.yml)
│   └── android/              Kotlin + Compose app (Gradle KTS)
├── packages/
│   ├── design-tokens/        DTCG tokens → CSS / TS / Swift / Kotlin
│   ├── shared/               Zod schemas, domain types, pure rules
│   ├── storage/              Storage port + filesystem and S3 drivers
│   ├── api-client/           Typed HTTP client over the OpenAPI surface
│   ├── motion/               Spring and easing presets (web)
│   └── config/               Shared tsconfig bases
├── docs/                     Ten specification documents + ADRs
├── infra/
│   ├── docker/               Dockerfiles and compose file
│   ├── k8s/                  Kustomize base + overlays
│   └── scripts/              start-all.sh
├── tools/                    Verification harness (verify.mjs)
├── fixtures/                 Licensed sample media + credits
└── scripts/                  dev.sh, kill-port.py
```

## Dependency rule

```
apps/*  ──►  packages/*
packages/shared  ──►  (nothing)
packages/storage ──►  shared
packages/api-client ──► shared
packages/design-tokens ──► (nothing; build-time only)
```

- An app never imports from another app.
- A package never imports from an app.
- `shared` is the leaf: schemas and pure functions only, no I/O, no Nest, no React.
- Platform packages (`design-tokens`) are consumed at build time and produce artifacts; no runtime
  dependency on the token JSON.

## Task graph

`turbo.json` declares `build` → `^build`, `typecheck` and `test` depend on upstream builds. Root
scripts:

| Script | Effect |
|---|---|
| `pnpm build` | Builds every package and app in dependency order |
| `pnpm typecheck` | `tsc --noEmit` per TypeScript project |
| `pnpm test` | Vitest per package |
| `pnpm tokens` | Regenerates CSS/TS/Swift/Kotlin from tokens |
| `pnpm tokens:check` | Fails when generated outputs are stale |
| `pnpm verify` | Runs the end-to-end harness in `tools/verify.mjs` |

## Native projects

- iOS: `cd apps/ios && xcodegen generate` (XcodeGen reads `project.yml`); the token Swift file is
  referenced from `packages/design-tokens/dist/ios/`.
- Android: `cd apps/android && ./gradlew :app:assembleDebug`; the token Kotlin source directory is
  added through `sourceSets["main"].java.srcDir("../../packages/design-tokens/dist/android")`.

Both native apps point at `http://localhost:12002` (iOS simulator) or `http://10.0.2.2:12002`
(Android emulator). A device build takes the LAN address through the build configuration.

## Conventions

- TypeScript strict, no `any` in exported signatures.
- Zod schemas live in `packages/shared/src/schemas` and are shared by API and clients.
- Error shape is always `{ code, message, details? }`.
- File names: `kebab-case.ts`, React components `PascalCase.tsx`.
- Commits: Conventional Commits (`commitlint` configured).
