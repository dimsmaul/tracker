#!/bin/bash
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd -P)"
out="$1"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
ditto "$ROOT/desktop/app/dist/AI Usage Tracker.app" "$stage/AI Usage Tracker.app"
ln -s /Applications "$stage/Applications"
hdiutil create -volname "AI Usage Tracker" -srcfolder "$stage" -fs HFS+ -format UDZO -ov "$out"
hdiutil verify "$out"
