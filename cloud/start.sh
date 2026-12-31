#!/bin/bash
set -eu
umask 077
cd "$(dirname "$0")"
run="$PWD/.run"
set -a
. "$run/cloud.env"
set +a

start() {
  name=$1 port=$2 database=$3 web=$4
  if [ -f "$run/$name.pid" ] && ps -o command= -p "$(cat "$run/$name.pid")" | grep -q "$run/$name"; then
    kill "$(cat "$run/$name.pid")"
    sleep 1
  fi
  DATABASE_URL="${DATABASE_URL%/*}/$database" BIND_ADDR="127.0.0.1:$port" WEB_DIR="$web" \
    nohup "$run/$name" >"$run/$name.log" 2>&1 </dev/null &
  echo $! >"$run/$name.pid"
  sleep 1
  curl -sf -o /dev/null "http://127.0.0.1:$port/api/session" && echo "http://127.0.0.1:$port"
}

case "${1:-main}" in
main) start cloud 8090 tracker "$run/web" ;;
preview) start cloud-preview 8091 preview "$PWD/web/dist" ;;
*) echo "usage: cloud/start.sh [main|preview]" >&2; exit 64 ;;
esac
