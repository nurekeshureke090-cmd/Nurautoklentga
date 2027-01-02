#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p frames v8-reels
export ALESIA_PIPE=1 ALESIA_FPS=24 ALESIA_PROFILE=${ALESIA_PROFILE:-online}
chunks=()
for ((i=0;i<1440;i+=48)); do
  path=$(printf 'v8-reels/%04d.mp4' "$i")
  if [[ ! -s $path ]]; then chunks+=("$i"); fi
done
if (( ${#chunks[@]} )); then
  python3 -u post8.py "${chunks[@]}" &
  post=$!
  blender -b --python-exit-code 1 -P alesia8.py -- chunks "${chunks[@]}" &
  render=$!
  trap 'kill "$post" "$render" 2>/dev/null || true' EXIT
  wait -n "$render" "$post"
  wait
  trap - EXIT
fi
bash cloud8.sh "${1:-exports}"
