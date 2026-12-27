#!/bin/sh
# tf3d/player.js'yi yeniden üretir. Gerekenler: Node 18+, internet (npm).
# Kullanım (repo kökünden): sh tools/tf3d/build-player.sh
set -e
ROOT=$(cd "$(dirname "$0")/../.." && pwd)
WORK=$(mktemp -d)
cd "$WORK"
npm init -y >/dev/null
npm i --silent three@0.188.0 esbuild@0.25
cp "$ROOT"/tools/tf3d/player/*.ts .
npx esbuild entry.ts --bundle --format=esm --minify --target=es2020,safari15 --legal-comments=eof --banner:js="/* TalktoFit 3D Exercises web oynatıcısı (MIT, © 2026 Mustafa Cihat Aykaş) + three.js (MIT). Üretilen dosya: sh tools/tf3d/build-player.sh */" --outfile="$ROOT/tf3d/player.js"
rm -rf "$WORK"
