#!/usr/bin/env bash
# Run inside an already allocated GPU workspace. Does not provision or bill a server.
set -euo pipefail
cd "$(dirname "$0")"
export ALESIA_FPS=24 ALESIA_GPU=1 ALESIA_PROFILE=master
count=${1:-1}
[[ "$count" =~ ^[1-9][0-9]{0,3}$ && "$count" -le 1440 ]]
for name in blender ffmpeg ffprobe;do command -v "$name";done
work="gpu-v6-$count"
mkdir -p "$work/frames"
for f in alesia6.py LeePerrySmith.glb Map-COL.jpg Infinite-Level_02_Tangent_SmoothUV.jpg face.obj;do
  cp "$f" "$work/"
done
cd "$work"
for ((i=0;i<count;i+=48));do
  end=$((i+48)); if ((end>count));then end=$count;fi
  blender -b --python-exit-code 1 -P alesia6.py -- "$i" "$end"
done
ffmpeg -y -xerror -framerate 24 -start_number 0 -i frames/f%04d.png -i ../reels/mix.m4a -map 0:v -map 1:a -c:v libx264 -pix_fmt yuv420p -preset medium -crf 16 -c:a copy -movflags +faststart -t "$(awk -v n="$count" 'BEGIN {printf "%.6f",n/24}')" -metadata comment="Adapted head scan: Infinite by Lee Perry-Smith, CC BY 3.0 https://creativecommons.org/licenses/by/3.0/" alesia-gpu.mp4
test "$(ffprobe -v error -select_streams v:0 -count_frames -show_entries stream=width,height,nb_read_frames -of csv=p=0 alesia-gpu.mp4)" = "1920,1080,$count"
