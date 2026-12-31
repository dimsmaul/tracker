#!/bin/bash
set -u
ROOT="$(cd "$(dirname "$0")/.." && pwd -P)"
usage() {
  echo "usage: scripts/build.sh <cloud|desktop|spike> <command...>" >&2
  echo "       scripts/build.sh clean <cloud|desktop|spike>" >&2
  exit 64
}
[ $# -ge 2 ] || usage
if [ "$1" = clean ]; then comp=$2; [ $# -eq 2 ] || usage; else comp=$1; fi
case "$comp" in
  cloud) dir="$ROOT/cloud/server" ;;
  desktop) dir="$ROOT/desktop/app" ;;
  spike) dir="$ROOT/desktop/spike" ;;
  *) usage ;;
esac

mkdir -p "$ROOT/.cache/cargo" "$ROOT/.cache/home" "$ROOT/.cache/tmp"
if [ -z "${TRACKER_BUILD_LOCKED:-}" ]; then
  TRACKER_BUILD_LOCKED=1 exec /usr/bin/lockf -k -t 0 "$ROOT/.cache/build.lock" "$ROOT/scripts/build.sh" "$@"
fi
unset TRACKER_BUILD_LOCKED

if [ "$1" = clean ]; then
  rm -rf "$ROOT/.cache/home/$comp"
  [ -d "$dir" ] || exit 0
  find "$dir" \( -name fixtures -o -name dist \) -prune -o \( -type d \( -name target -o -name .blood -o -name build \) -prune -exec rm -rf {} + \)
  find "$dir" \( -name fixtures -o -name dist \) -prune -o -type f -perm +111 -print0 | while IFS= read -r -d '' f; do
    case "$(file -b "$f")" in Mach-O*) rm -f "$f" ;; esac
  done
  exit 0
fi
shift

free_pct() { memory_pressure -Q | awk -F': ' '/free percentage/ { print $2 + 0 }'; }

free=$(free_pct)
if [ -z "$free" ] || [ "$free" -lt 20 ]; then
  echo "build.sh: refusing to start, free memory ${free:-unknown}% is under 20%" >&2
  exit 69
fi
cd "$dir" || exit 66

export CARGO_BUILD_JOBS=2
export CARGO_HOME="$ROOT/.cache/cargo"
export BLOOD_TOOLCHAIN=local
export PATH="$ROOT/.toolchain/bin:$PATH"
if [ "$comp" != cloud ]; then
  export HOME="$ROOT/.cache/home/$comp"
  export TMPDIR="$ROOT/.cache/tmp"
  mkdir -p "$HOME"
fi

tree() {
  ps -axo pid=,ppid=,pgid=,rss= | awk -v top="$child" '
    { parent[$1] = $2; rss[$1] = $4; if ($3 == top || $1 == top) mine[$1] = 1 }
    END {
      do { grew = 0; for (p in parent) if (!(p in mine) && (parent[p] in mine)) { mine[p] = 1; grew = 1 } } while (grew)
      for (p in mine) { total += rss[p]; pids = pids " " p }
      print total + 0 pids
    }'
}

stop_tree() {
  local pids
  pids=$(tree | cut -s -d' ' -f2-)
  [ -n "$pids" ] || return 0
  kill -TERM $pids 2>/dev/null
  sleep 2
  kill -KILL $pids 2>/dev/null
}

set -m
nice "$@" </dev/null &
child=$!
set +m
trap 'stop_tree; exit 130' INT TERM HUP

start=$SECONDS
peak=0
lowest=$free
while kill -0 "$child" 2>/dev/null; do
  now=$(tree)
  now=${now%% *}
  [ "$now" -gt "$peak" ] && peak=$now
  free=$(free_pct)
  [ -n "$free" ] && [ "$free" -lt "$lowest" ] && lowest=$free
  if [ -n "$free" ] && [ "$free" -lt 8 ]; then
    echo "build.sh: free memory ${free}% is under 8%, stopping the build" >&2
    stop_tree
    break
  fi
  sleep 0.5
done
wait "$child"
rc=$?
stop_tree
echo "build.sh: exit $rc, peak memory $((peak / 1024)) MB, lowest free ${lowest}%, $((SECONDS - start))s" >&2
exit "$rc"
