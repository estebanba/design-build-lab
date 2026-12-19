#!/usr/bin/env bash
# workbench: start the back end and the front end together (apps/workbench/README.md).
#   ./dev.sh        back end :4200, front end :5430; Ctrl+C stops both
#   ./dev.sh stop   stop whatever still listens on those two ports
# Both listen on 127.0.0.1 only. Written for macOS (lsof); works on Linux with lsof installed.
set -uo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACK="$HERE/workbench-back"
FRONT="$HERE/workbench-front"
BACK_PORT=4200
FRONT_PORT=5430        # fixed in workbench-front/vite.config.ts (strictPort)

port_pids() { lsof -nP -iTCP:"$1" -sTCP:LISTEN -t 2>/dev/null; }

stop_port() {
    local pids; pids="$(port_pids "$1")"
    if [[ -z "$pids" ]]; then echo "port $1: nothing running"; return; fi
    echo "port $1: stopping $(echo $pids)"
    kill $pids 2>/dev/null
}

case "${1:-}" in
    stop) stop_port "$BACK_PORT"; stop_port "$FRONT_PORT"; exit 0 ;;
    "") ;;
    *) echo "usage: ./dev.sh [stop]"; exit 2 ;;
esac

command -v uv >/dev/null || { echo "uv is missing: the back end runs the lab's Python through it"; exit 1; }
for dir in "$BACK" "$FRONT"; do
    [[ -d "$dir/node_modules" ]] || { echo "missing $dir/node_modules: run npm install there first"; exit 1; }
done
for port in "$BACK_PORT" "$FRONT_PORT"; do
    if [[ -n "$(port_pids "$port")" ]]; then echo "port $port is taken; ./dev.sh stop frees it"; exit 1; fi
done

(cd "$BACK" && exec npm run dev 2>&1 | sed -u 's/^/[back] /') &
BACK_JOB=$!
(cd "$FRONT" && exec npm run dev 2>&1 | sed -u 's/^/[front] /') &
FRONT_JOB=$!

cleanup() {
    trap - INT TERM EXIT
    echo; echo "stopping back end and front end"
    stop_port "$BACK_PORT" >/dev/null; stop_port "$FRONT_PORT" >/dev/null
    kill "$BACK_JOB" "$FRONT_JOB" 2>/dev/null
    wait 2>/dev/null
}
trap cleanup INT TERM EXIT

echo "back end  http://127.0.0.1:$BACK_PORT/api"
echo "front end http://127.0.0.1:$FRONT_PORT  (Ctrl+C stops both)"
while kill -0 "$BACK_JOB" 2>/dev/null && kill -0 "$FRONT_JOB" 2>/dev/null; do sleep 1; done
echo "one part exited"
