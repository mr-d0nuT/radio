#!/bin/bash
# Fa mac/build/Ràdio.app (Apple Silicon) amb el Node oficial i el motor a dins.
set -euo pipefail
cd "$(dirname "$0")/.."
NODE="$(node -p process.execPath)"
[ "$(lipo -archs "$NODE")" = arm64 ] || { echo "Cal un Node per a Apple Silicon"; exit 1; }
APP="mac/build/Ràdio.app"
rm -rf mac/build
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/motor/web" mac/build/Radio.iconset
swiftc -O -target arm64-apple-macos13.5 mac/main.swift mac/carpetes.swift mac/actualitzacio.swift mac/midi.swift -o "$APP/Contents/MacOS/Radio"
cp "$NODE" "$APP/Contents/MacOS/node"
LLIC="$(dirname "$NODE")/../LICENSE"; [ ! -f "$LLIC" ] || cp "$LLIC" "$APP/Contents/Resources/LLICENCIA-node.txt"
cp mac/Info.plist "$APP/Contents/Info.plist"
cp -R tracks-engine mac/motor.mjs "$APP/Contents/Resources/motor/"
node --input-type=module -e "
import fs from 'node:fs'; import { fitxersDe } from './tracks-engine/web.mjs';
for (const f of new Set([...fitxersDe(fs.readFileSync('sw.js', 'utf8')), 'sw.js'])) fs.copyFileSync(f, process.argv[1] + '/' + f);
" "$APP/Contents/Resources/motor/web"
for m in 16 32 128 256; do
    sips -z $m $m icon-512.png --out mac/build/Radio.iconset/icon_${m}x${m}.png >/dev/null
    sips -z $((m*2)) $((m*2)) icon-512.png --out mac/build/Radio.iconset/icon_${m}x${m}@2x.png >/dev/null
done
iconutil -c icns mac/build/Radio.iconset -o "$APP/Contents/Resources/Radio.icns"
rm -r mac/build/Radio.iconset
codesign --force -s - "$APP"
codesign --verify --deep --strict "$APP"
ditto -c -k --keepParent "$APP" mac/build/Radio-Mac.zip
# Que obrir «Ràdio» no obri aquesta còpia en comptes de la d'Aplicacions
/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister -u "$PWD/$APP" 2>/dev/null || true
du -sh "$APP" mac/build/Radio-Mac.zip
