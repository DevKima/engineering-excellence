#!/usr/bin/env bash
# usage: clone.sh owner/name
set -u
here="$(cd "$(dirname "$0")" && pwd)"; full="$1"; d="repos/${full//\//__}"; mkdir -p repos
[ -f "$d/.done" ] && exit 0
rm -rf "$d"
git clone --depth 1 --filter=blob:none --no-checkout --quiet "https://github.com/$full.git" "$d" 2>/dev/null || { echo "FAIL clone $full"; exit 0; }
git -C "$d" sparse-checkout set --no-cone --stdin < "$here/sparse.txt" 2>/dev/null
git -C "$d" -c core.longpaths=true checkout --quiet 2>/dev/null || { echo "FAIL checkout $full"; exit 0; }
git -C "$d" rev-parse HEAD > "$d/.sha" && touch "$d/.done" && echo "ok $full"
