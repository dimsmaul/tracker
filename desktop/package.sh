#!/bin/bash
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd -P)"
app="$ROOT/desktop/app/dist/AI Usage Tracker.app"

"$ROOT/scripts/build.sh" desktop blood build tracker.background.main -o build/tracker-background
"$ROOT/scripts/build.sh" desktop blood build tracker.desktop.main -o build/tracker-desktop

rm -rf "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp "$ROOT/desktop/icon/AppIcon.icns" "$app/Contents/Resources/"
cp "$ROOT/desktop/app/build/tracker-background" "$ROOT/desktop/app/build/tracker-desktop" "$app/Contents/MacOS/"

cat > "$app/Contents/Info.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>AI Usage Tracker</string>
  <key>CFBundleIdentifier</key>
  <string>io.cavos.ai-usage-tracker</string>
  <key>CFBundleExecutable</key>
  <string>tracker-desktop</string>
  <key>CFBundleIconFile</key>
  <string>AppIcon</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleShortVersionString</key>
  <string>${VERSION:-0.1.0}</string>
  <key>CFBundleVersion</key>
  <string>1</string>
  <key>NSHighResolutionCapable</key>
  <true/>
</dict>
</plist>
PLIST

codesign --force --sign - "$app/Contents/MacOS/tracker-background"
codesign --force --sign - "$app"
codesign --verify --deep --strict "$app"
echo "$app"
