#!/bin/zsh
# Exercises a real bundle swap and relaunch with a distinct test identity and disposable key.
set -euo pipefail
cd "$(dirname "$0")/.."
root=$(mktemp -d /private/tmp/PaperList-upgrade-test.XXXXXXXX)
export PL_TEST_INSTALL="$root/install"
mkdir -p "$root"/{install,payload,download}
old="$root/install/PaperList.app"
next="$root/payload/PaperList.app"
mkdir -p "$old/Contents/MacOS" "$old/Contents/Resources/Site"
touch "$old/Contents/Resources/Site/app.py"
cat > "$root/mock.m" <<'EOF'
#import <AppKit/AppKit.h>
int main(){ @autoreleasepool {
  NSApplication *a=[NSApplication sharedApplication];
  [a setActivationPolicy:NSApplicationActivationPolicyAccessory];
  NSBundle *b=NSBundle.mainBundle;
  NSURL *url=[[b.bundleURL URLByDeletingLastPathComponent] URLByAppendingPathComponent:[b objectForInfoDictionaryKey:@"CFBundleShortVersionString"]];
  [[NSString stringWithFormat:@"%d",NSProcessInfo.processInfo.processIdentifier] writeToURL:url atomically:YES encoding:NSUTF8StringEncoding error:nil];
  [a run];
}}
EOF
cat > "$old/Contents/Info.plist" <<'EOF'
<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
<key>CFBundleShortVersionString</key><string>0.1.1</string>
<key>CFBundleIdentifier</key><string>work.pilab.paperlist.updatetest</string>
<key>CFBundleExecutable</key><string>PaperList</string>
<key>LSUIElement</key><true/>
<key>CFBundlePackageType</key><string>APPL</string>
</dict></plist>
EOF
clang -fobjc-arc -framework AppKit "$root/mock.m" -o "$old/Contents/MacOS/PaperList"
cacheDir="${PL_TEST_CACHE:-$root/Modules}"
swiftc -module-cache-path "$cacheDir" macos/{Signature,SignRelease}.swift -o "$root/sign"
"$root/sign" init "$root/fixture.key" > "$root/TestKey.swift"
helper="$old/Contents/MacOS/PaperListUpdate"
swiftc -module-cache-path "$cacheDir" -D UPDATE_TEST macos/{Signature,InstallUpdate}.swift "$root/TestKey.swift" -o "$helper"
codesign -f -s - "$helper"
codesign -f -s - "$old"
ditto "$old" "$next"
plutil -replace CFBundleShortVersionString -string 0.1.2 "$next/Contents/Info.plist"
codesign -f -s - "$next"
zip="$root/download/update.zip"
ditto -c -k --keepParent "$next" "$zip"
"$root/sign" sign "$root/fixture.key" 0.1.2 "$zip"
function stop_test_hosts() {
  for f in "$root"/install/0.1.*(N); do
    local proc=$(cat "$f")
    if [[ "$(ps -p "$proc" -o comm= || true)" == "$old/Contents/MacOS/PaperList" ]]; then
      kill -TERM "$proc"
    fi
  done
}
trap stop_test_hosts EXIT
open -n -g "$old"
for i in {1..80};do [[ -f "$root/install/0.1.1" ]] && break;sleep 0.1; done
pid=$(cat "$root/install/0.1.1")
function install_fixture() {
  "$helper" "$pid" "$root/download" "$1"
}
if install_fixture 0.1.0;then exit 2;fi
if install_fixture 0.1.3;then exit 3;fi
cp "$zip.sig" "$root/valid.sig"
printf 'invalid' > "$zip.sig"
if install_fixture 0.1.2;then exit 4;fi
cp "$root/valid.sig" "$zip.sig"
kill -0 "$pid"
install_fixture 0.1.2 || { stop_test_hosts; exit 5; }
test "$(plutil -extract CFBundleShortVersionString raw "$old/Contents/Info.plist")" = 0.1.2
test -f "$root/install/0.1.2"
test "$(cat "$root/install/0.1.2")" != "$pid"
codesign --verify --strict --deep "$old"
stop_test_hosts
echo "PASS: downgrade, mismatched release and bad signature rejected; signed 0.1.1 to 0.1.2 swap and restart verified"
