#!/bin/sh
# Converts the approved assets into web media. Usage: sh tools/media.sh <assets dir>
A="$1"; F=/c/Users/uriya/fb-reels/bin/ffmpeg.exe; cd "$(dirname "$0")/.."
for n in 1 2 3 4 5 6 8 9; do
  $F -v error -y -i "$A/p$n.png" -c:v libwebp -quality 86 -compression_level 6 img/p$n-3840.webp
  $F -v error -y -i "$A/p$n.png" -vf "scale=1920:-2:flags=lanczos" -c:v libwebp -quality 84 -compression_level 6 img/p$n-1920.webp
done
# phone stills: native 4K crop centred on the bottle, 2480x2160 (no scaling)
for n in 1 2 3 4 5 6; do
  $F -v error -y -i "$A/p$n.png" -vf "crop=2480:2160:680:0" -c:v libwebp -quality 86 -compression_level 6 img/p$n-m.webp
done
# p9 / p8 phone crops for the sections
$F -v error -y -i "$A/p1.png" -vf "scale=1200:-2,crop=1200:630" -q:v 3 img/og.jpg
for k in 1 2 3 4; do
  mkdir -p film/k$k/d film/k$k/m
  $F -v error -y -i "$A/k$k.mp4" -vf "scale=1920:-2:flags=lanczos" -c:v libwebp -quality 80 -compression_level 5 film/k$k/d/%03d.webp
  $F -v error -y -i "$A/k$k.mp4" -vf "crop=1240:1080:340:0" -c:v libwebp -quality 78 -compression_level 5 film/k$k/m/%03d.webp
done
echo done
