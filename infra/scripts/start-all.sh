#!/usr/bin/env bash
# Start the whole stack for local development: API, workers, web.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

if [ ! -d node_modules ]; then
  pnpm install
fi

pnpm --filter @lume/shared build
pnpm --filter @lume/storage build
pnpm --filter @lume/api exec prisma migrate deploy
pnpm --filter @lume/api exec prisma generate
pnpm --filter @lume/api build
pnpm --filter @lume/workers build
pnpm --filter @lume/web build

bash scripts/dev.sh all
bash scripts/dev.sh web

echo "API      http://localhost:12002"
echo "Workers  http://localhost:12003/health"
echo "Web      http://localhost:12000"
