set -euo pipefail
for ((i=0;i<COUNT;i+=48)); do printf "file 'cut-%04d.mp4'\n" "$i"; done > cuts.txt
duration=$(awk -v n="$COUNT" 'BEGIN{printf "%.6f",n/24}')
ffmpeg -v error -y -xerror -f concat -safe 1 -i cuts.txt -i reels/mix.m4a -map 0:v -map 1:a -c copy -t "$duration" -movflags +faststart alesia-cycles.mp4
height=720
if [[ "$ALESIA_PROFILE" == master ]]; then height=1080; fi
test "$(ffprobe -v error -select_streams v:0 -show_entries stream=height -of csv=p=0 alesia-cycles.mp4)" = "$height"
test "$(ffprobe -v error -select_streams v:0 -count_frames -show_entries stream=nb_read_frames -of csv=p=0 alesia-cycles.mp4)" = "$COUNT"
ffmpeg -v error -xerror -i alesia-cycles.mp4 -map 0:v -map 0:a -f null -
