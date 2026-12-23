#!/bin/bash
# Check and package every MyPlayer into dist/<NameWithoutSpaces>.myplayer.
#   tools/release.sh                 package only
#   tools/release.sh --publish TAG   package, then create a GitHub release TAG with the files attached
# Needs the Pine Player app's authoring scripts (.claude/skills/pine-myplayer/scripts), which the app installs here.
set -euo pipefail
cd "$(dirname "$0")/.."
PACK=".claude/skills/pine-myplayer/scripts/pack_myplayer.py"
[ -f "$PACK" ] || { echo "missing $PACK - open Pine Player once so it installs the authoring scripts"; exit 1; }
rm -rf dist && mkdir -p dist
for d in */; do
  d="${d%/}"
  [ -f "$d/manifest.json" ] || continue
  out="dist/$(echo "$d" | tr -d ' ').myplayer"
  python3 "$PACK" "$d" -o "$out" >/dev/null || { echo "FAILED: $d"; exit 1; }
  ver=$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1]))["version"])' "$d/manifest.json")
  printf '%-18s %-8s %s\n' "$d" "$ver" "$out"
done
if [ "${1:-}" = "--publish" ]; then
  tag="${2:?usage: tools/release.sh --publish TAG}"
  gh release create "$tag" dist/*.myplayer --title "$tag" --notes-file - <<NOTES
Download a \`.myplayer\` file and double-click it to install it in Pine Player.
Installing a newer version of the same MyPlayer updates it and keeps its settings.
NOTES
fi
