#!/usr/bin/env bash
# Package Blender camera cuts on the build host, never on the viewer's laptop.
set -euo pipefail
cd "$(dirname "$0")"
dest=${1:-../public/battles}
mkdir -p "$dest"
temp=$(mktemp -d)
trap 'rm -rf "$temp"' EXIT
if command -v ffmpeg >/dev/null; then enc=ffmpeg
else
 npm install --prefix "$temp" --ignore-scripts --no-audit --no-fund @ffmpeg-installer/linux-x64@4.1.0
 enc="$temp/node_modules/@ffmpeg-installer/linux-x64/ffmpeg"
fi
for start in 0 68 118 178 220 276 321 360 400 432 474 516 561 604 641 675; do
 test -s "reels/$start.mp4"
 printf "file '%s/reels/%s.mp4'\n" "$PWD" "$start" >> "$temp/cuts"
done
"$enc" -v error -xerror -nostdin -f concat -safe 0 -i "$temp/cuts" -i reels/mix.m4a -map 0:v -map 1:a -c copy -metadata title="Alesia | 52 BC" -movflags +faststart -t 60 "$temp/alesia.mp4"
"$enc" -v error -xerror -nostdin -i "$temp/alesia.mp4" -vf scale=854:480,setsar=1 -c:v libx264 -preset veryfast -threads 2 -crf 24 -maxrate 1050k -bufsize 1600k -c:a aac -b:a 96k -movflags +faststart -t 60 "$temp/alesia-480.mp4"
"$enc" -v error -nostdin -ss 0.95 -i "$temp/alesia.mp4" -frames:v 1 -q:v 2 "$temp/alesia.jpg"
for name in alesia.mp4 alesia-480.mp4; do
 test "$(wc -c < "$temp/$name")" -gt 1000000
 "$enc" -v error -xerror -nostdin -i "$temp/$name" -map 0:v -map 0:a -progress "$temp/$name.status" -f null -
 grep -Eq '^frame= *1440$' "$temp/$name.status"
done
cp "$temp"/alesia{.mp4,-480.mp4,.jpg} "$dest/"
echo "Alesia Blender • two validated 1440-frame exports"
ls -lh "$dest"
