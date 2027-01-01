#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
out=${1:-../public/battles}
mkdir -p "$out"
g++ -std=c++17 -O3 -Wno-narrowing alesia.cpp -o film
gzip -dc titles.raw.gz > titles.raw
if command -v ffmpeg >/dev/null; then enc=ffmpeg
else
  npm install --prefix /tmp/alesia-tools --ignore-scripts --no-audit --no-fund @ffmpeg-installer/linux-x64@4.1.0
  enc=/tmp/alesia-tools/node_modules/@ffmpeg-installer/linux-x64/ffmpeg
fi
./film 50 | "$enc" -loglevel error -y -f rawvideo -s 1280x720 -pix_fmt rgb24 -i - -frames:v 1 "$out/alesia.jpg"
./film | "$enc" -loglevel error -y -f rawvideo -s 1280x720 -pix_fmt rgb24 -r 24 -i - -i score.mp3 -t 60 -c:v libx264 -preset veryfast -threads 3 -crf 19 -pix_fmt yuv420p -c:a aac -b:a 128k -af 'afade=t=out:st=58:d=2' -movflags +faststart "$out/alesia.mp4"
