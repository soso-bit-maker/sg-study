#!/bin/sh
# 全部のテストを同時に動かす。使い方： sh tests/all.sh （playwright が必要。教材は ../sg-study-data を使う）
cd "$(dirname "$0")" || exit 1
node ../tools/build-offline.mjs "${SG_DATA:-../../sg-study-data}" >/dev/null || exit 1
node ../tools/check.mjs "${SG_DATA:-../../sg-study-data}" || exit 1
T=$(mktemp -d); for f in *.js; do [ "$f" = lib.js ] || { node "$f" > "$T/$f" 2>&1; echo $? > "$T/$f.rc"; } & done; wait
for f in "$T"/*.js; do echo "== $(basename "$f")：$(tail -1 "$f")"; grep -E "^(FAIL|CRASH)" "$f"; done
cat "$T"/*.rc | grep -qv '^0$' && exit 1; exit 0
