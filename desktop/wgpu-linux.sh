#!/bin/bash
set -eu
ROOT="$(cd "$(dirname "$0")/.." && pwd -P)"
clang="$(command -v "${CLANG:-clang-19}")"
prefix="$ROOT/.cache/wgpu-native"

mkdir -p "$prefix/bin"
curl -fsSL "https://github.com/gfx-rs/wgpu-native/releases/download/v29.0.1.1/wgpu-linux-x86_64-release.zip" -o "$prefix/wgpu.zip"
echo "95a4d90c071005a98d03eab348beaa6b07e16eb00d1dcdb9f8348f75eb97ec5a  $prefix/wgpu.zip" | sha256sum -c - >&2
unzip -oq "$prefix/wgpu.zip" -d "$prefix"
cat > "$prefix/bin/wgpu-clang" <<WRAPPER
#!/bin/sh
exec "$clang" -DUI_LINUX_HAS_WGPU=1 -I"$prefix/include" -L"$prefix/lib" '-Wl,-rpath,\$ORIGIN' "\$@"
WRAPPER
chmod +x "$prefix/bin/wgpu-clang"
echo "$prefix"
