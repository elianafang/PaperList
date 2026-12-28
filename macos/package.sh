#!/bin/zsh
# Assemble a local desktop build from source.
# Usage: macos/package.sh empty-output-directory [sign]
set -euo pipefail
out=$1
project=$(cd "$(dirname "$0")/.." && pwd)
cd "$project"
version=$(/usr/bin/python3 -B -c 'from updates import VERSION,version_key;version_key(VERSION);print(VERSION)')
mkdir -p "$out"
app="$out/PaperList.app"
test ! -e "$app"
mkdir -p "$app/Contents/MacOS" "$app/Contents/Resources"
cp macos/Info.plist "$app/Contents/"
cp macos/PaperList.icns "$app/Contents/Resources/"
site="$app/Contents/Resources/Site"
mkdir -p "$site/static"
cp app.py achievements.py sources.py cv_export.py updates.py "$site/"
cp static/*.{css,js,html,svg} "$site/static/"
plutil -replace CFBundleShortVersionString -string "$version" "$app/Contents/Info.plist"
plutil -replace CFBundleVersion -string "$version" "$app/Contents/Info.plist"
targetArch=$(uname -m)
cachePath="$out/Modules"
swiftc -module-cache-path "$cachePath" -target "$targetArch-apple-macosx14.0" -O macos/{Exports,main}.swift -o "$app/Contents/MacOS/PaperList"
swiftc -module-cache-path "$cachePath" -target "$targetArch-apple-macosx14.0" -O macos/{Signature,InstallUpdate,UpdateKey}.swift -o "$app/Contents/MacOS/PaperListUpdate"
clang -fobjc-arc -Wall -Wextra -Werror -O2 -mmacosx-version-min=14.0 -framework AppKit cvpdf.m -o "$app/Contents/MacOS/PaperListPDF"
for binary in "$app/Contents/MacOS/PaperListPDF" "$app/Contents/MacOS/PaperListUpdate" "$app"; do
  codesign --force --sign - --timestamp=none "$binary"
done
codesign --verify --deep --strict "$app"
if [[ ${2:-} == sign ]]; then
  key="$HOME/Library/Application Support/PaperList Release/ed25519.key"
  test -f "$key"
  swiftc -module-cache-path "$cachePath" -O macos/{Signature,SignRelease}.swift -o "$out/sign"
  "$out/sign" public "$key" | cmp - macos/UpdateKey.swift
  zip="$out/PaperList-v$version-macOS.zip"
  ditto -c -k --norsrc --noextattr --noacl --keepParent "$app" "$zip"
  "$out/sign" sign "$key" "$version" "$zip"
fi
echo "PaperList v$version ($targetArch) built in $out"
