#!/bin/sh
# Requires ffmpeg and the Basis Universal encoder (basisu 1.15).
set -eu
cd "$(dirname "$0")/.."
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
for name in asphalt dune fog yard; do
  file="public/textures/runtime/$name"
  ffmpeg -loglevel error -i "$file.webp" -vf vflip "$temp/$name.png"
  basisu -ktx2 -mipmap -q 200 -comp_level 1 -file "$temp/$name.png" -output_file "$file.ktx2"
done
