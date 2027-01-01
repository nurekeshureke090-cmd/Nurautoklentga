set -euo pipefail
end=$((START+48))
if ((end>COUNT)); then end=$COUNT; fi
out=$(printf 'cut-%04d.mp4' "$START")
mkdir -p frames
export ALESIA_FPS=24
blender -b --python-exit-code 1 -P cinematic.py -- "$START" "$end"
ffmpeg -v error -xerror -y -framerate 24 -start_number "$START" -i frames/f%04d.png -frames:v "$((end-START))" -vf format=yuv420p -c:v libx264 -crf 16 -preset slow -bf 0 "$out"
