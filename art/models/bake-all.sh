#!/bin/bash
# Bakes every object, one at a time. Usage: bash art/models/bake-all.sh [names...]
cd "$(dirname "$0")/../.." || exit 1
size() { [ "$1" = rock ] && echo 1024 || echo 2048; }
for n in ${@:-astronaut ship rocket rock}; do
  /Applications/Blender.app/Contents/MacOS/Blender -b --python-exit-code 1 -P art/models/build.py -- "$n" "$(size "$n")" 2>&1 | grep -E "Error|line [0-9]|tris" | sed "s/^/$n: /"
done
