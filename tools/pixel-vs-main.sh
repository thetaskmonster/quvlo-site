#!/usr/bin/env bash
# Builds main's site (ae6e97e, the commit this switch was built on) once into a cache folder, builds this
# tree with the given environment, and compares the two dist/ folders. Exit 0 = identical.
#   tools/pixel-vs-main.sh                                   default build (no switch settings)
#   tools/pixel-vs-main.sh VITE_META_PIXEL_ENABLED=TRUE      any setting other than exactly "true" must stay off
#   tools/pixel-vs-main.sh --print-main-dir                  build main if needed and print where it is
set -euo pipefail
cd "$(dirname "$0")/.."
BASE=ae6e97e
main_dir="${TMPDIR:-/tmp}/quvlo-main-$BASE"
if [ ! -f "$main_dir/dist/index.html" ]; then
  rm -rf "$main_dir"; mkdir -p "$main_dir"
  git archive "$BASE" | tar -x -C "$main_dir"
  ln -s "$PWD/node_modules" "$main_dir/node_modules"
  (cd "$main_dir" && env -u VITE_META_PIXEL_ENABLED -u VITE_META_PIXEL_ID npx vite build --logLevel error)
fi
if [ "${1:-}" = "--print-main-dir" ]; then echo "$main_dir"; exit 0; fi
env -u VITE_META_PIXEL_ENABLED -u VITE_META_PIXEL_ID "$@" npx vite build --logLevel error
diff -rq "$main_dir/dist" dist && echo "identical to main $BASE: ${*:-(no settings)}"
