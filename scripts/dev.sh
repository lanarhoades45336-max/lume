#!/usr/bin/env bash
# Start API, workers and web in the background with pidfiles. Usage: scripts/dev.sh [api|workers|web|all|stop]
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
RUN="$ROOT/.run"
mkdir -p "$RUN"

start() {
  local name="$1" dir="$2" cmd="$3"
  local pidfile="$RUN/$name.pid"
  if [ -f "$pidfile" ] && kill -0 "$(cat "$pidfile")" 2>/dev/null; then
    echo "$name already running (pid $(cat "$pidfile"))"
    return 0
  fi
  ( cd "$dir" && nohup bash -c "exec $cmd" > "$RUN/$name.log" 2>&1 & echo $! > "$pidfile" )
  echo "started $name (pid $(cat "$pidfile"))"
}

stop_one() {
  local name="$1"
  local pidfile="$RUN/$name.pid"
  if [ -f "$pidfile" ]; then
    local pid; pid="$(cat "$pidfile")"
    kill "$pid" 2>/dev/null && echo "stopped $name"
    rm -f "$pidfile"
  fi
}

case "${1:-all}" in
  api) start api "$ROOT/apps/api" "node --env-file=.env dist/main.js" ;;
  workers) start workers "$ROOT/apps/workers" "node --env-file=.env dist/main.js" ;;
  web) start web "$ROOT/apps/web" "npx next start -p 12000" ;;
  all)
    start api "$ROOT/apps/api" "node --env-file=.env dist/main.js"
    start workers "$ROOT/apps/workers" "node --env-file=.env dist/main.js"
    ;;
  stop) stop_one api; stop_one workers; stop_one web ;;
  *) echo "usage: $0 [api|workers|web|all|stop]"; exit 1 ;;
esac
