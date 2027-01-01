#!/bin/bash
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd -P)"
out="$1"
clang="$(command -v "${CLANG:-clang-19}")"
wgpu="$("$ROOT/desktop/wgpu-linux.sh")"
stage="$(mktemp -d)"
trap 'rm -rf "$stage"' EXIT
export PATH="$ROOT/.toolchain/bin:$PATH"

lib="$stage/usr/lib/ai-usage-tracker"
install -d "$stage/DEBIAN" "$lib" "$stage/usr/bin" "$stage/usr/share/applications" "$stage/usr/share/icons/hicolor/scalable/apps"
cd "$ROOT/desktop/app"
mkdir -p build
BLOOD_CC="$clang" blood build tracker.background.main -o build/tracker-background
BLOOD_CC="$wgpu/bin/wgpu-clang" blood build tracker.desktop.main -o build/tracker-desktop
install -m 755 build/tracker-background build/tracker-desktop "$lib/"
install -m 644 "$wgpu/lib/libwgpu_native.so" "$lib/"
install -m 644 "$ROOT/desktop/icon/icon.svg" "$stage/usr/share/icons/hicolor/scalable/apps/ai-usage-tracker.svg"
ln -s ../lib/ai-usage-tracker/tracker-desktop "$stage/usr/bin/ai-usage-tracker"

cat > "$stage/usr/share/applications/ai-usage-tracker.desktop" <<'DESKTOP'
[Desktop Entry]
Type=Application
Name=AI Usage Tracker
Comment=Track AI coding tool usage
Exec=ai-usage-tracker
Icon=ai-usage-tracker
Terminal=false
Categories=Development;
DESKTOP

cat > "$stage/DEBIAN/control" <<CONTROL
Package: ai-usage-tracker
Version: ${VERSION:-0.1.0}
Architecture: amd64
Maintainer: dimsmaul <97804178+dimsmaul@users.noreply.github.com>
Depends: libc6 (>= 2.39), libwayland-client0, libxkbcommon0, libxcb1, libxcb-randr0, libfreetype6, libharfbuzz0b, libfontconfig1, libdbus-1-3, libvulkan1, mesa-vulkan-drivers | vulkan-icd, fonts-dejavu-core, systemd
Recommends: libglib2.0-bin
Section: devel
Priority: optional
Homepage: https://github.com/dimsmaul/tracker
Description: AI usage tracker for the desktop
 Tracks Claude Code and Codex usage and sends it to your tracker server.
CONTROL

dpkg-deb --root-owner-group --build "$stage" "$out"
