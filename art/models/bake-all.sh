#!/bin/bash
# Builds models and texture sets in Blender, one at a time. Usage: bash art/models/bake-all.sh [names...]   Then: node scripts/pack.mjs <name>
cd "$(dirname "$0")/../.." || exit 1
for n in ${@:-astronaut tex_ship tex_gate tex_garden kit leviathan needle suitkit relay gate rocks garden}; do
  if [ "$n" = astronaut ]; then set -- art/models/build.py -- astronaut 2048; else set -- "art/models/$n.py"; fi
  /Applications/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1 -P "$@" 2>&1 | grep -E "Error|line [0-9]|tris" | sed "s/^/$n: /"
done
