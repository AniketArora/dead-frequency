#!/bin/sh
# Builds the common dead: models and bakes the body in Blender, then splices it onto the rig and clips in
# assets/rigs/walker-rig.glb (the CC0 Mint walker as first packed for the game; its mesh is replaced).
# Needs blender, ffmpeg, python3 and node. Writes public/models/runtime/zombie.glb and zombie-lod.bin.
set -e
cache=assets/.cache/walker
mkdir -p "$cache"
blender -b --python scripts/make_walker.py -- assets/rigs/walker-rig.glb "$cache" 4200
ffmpeg -loglevel error -y -i "$cache/walker.png" -c:v libwebp -quality 86 "$cache/walker.webp"
python3 scripts/splice-body.py assets/rigs/walker-rig.glb "$cache/walker.json" "$cache/walker.webp" public/models/runtime/zombie.glb
node scripts/walker-lod.mjs
