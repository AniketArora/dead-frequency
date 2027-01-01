#!/bin/sh
# Fetches the CC0 Poly Haven ground sets used on Station 07 and packs each into two WebP files:
#   <name>-albedo.webp  rgb colour, alpha roughness (lossy)
#   <name>-relief.webp  red and green the OpenGL normal's x and y, blue ambient occlusion, alpha height (lossless)
# Requires curl and ffmpeg with libwebp. Sources land in the ignored assets/.cache/polyhaven-ground.
set -eu
cd "$(dirname "$0")/.."
cache=assets/.cache/polyhaven-ground
mkdir -p "$cache" public/textures/runtime
for pair in asphalt_02:asphalt road_damaged:potholes cracked_concrete:slab; do
  id=${pair%%:*}; name=${pair##*:}
  base=https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/$id/${id}
  for map in diff nor_gl rough ao disp; do
    [ -f "$cache/${id}_$map.jpg" ] || curl -sf "${base}_${map}_1k.jpg" -o "$cache/${id}_$map.jpg" \
      || curl -sf "https://dl.polyhaven.org/file/ph-assets/Textures/png/1k/$id/${id}_${map}_1k.png" -o "$cache/${id}_$map.jpg"
  done
  ffmpeg -loglevel error -y -i "$cache/${id}_diff.jpg" -i "$cache/${id}_rough.jpg" \
    -filter_complex "[1]format=gray,setsar=1[r];[0]setsar=1[c];[c][r]alphamerge,format=yuva420p" -c:v libwebp -quality 84 "public/textures/runtime/$name-albedo.webp"
  # gbrap planes are green, blue, red, alpha.
  ffmpeg -loglevel error -y -i "$cache/${id}_nor_gl.jpg" -i "$cache/${id}_ao.jpg" -i "$cache/${id}_disp.jpg" \
    -filter_complex "[0]format=gbrp,setsar=1[n];[1]format=gray,setsar=1[a];[2]format=gray,setsar=1[h];[n][a][h]mergeplanes=map0s=0:map0p=0:map1s=1:map1p=0:map2s=0:map2p=2:map3s=2:map3p=0:format=gbrap,scale=512:512:flags=lanczos" \
    -c:v libwebp -lossless 1 -compression_level 6 "public/textures/runtime/$name-relief.webp"
done
ls -la public/textures/runtime/*-albedo.webp public/textures/runtime/*-relief.webp
