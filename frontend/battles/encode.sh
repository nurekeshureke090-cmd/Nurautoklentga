set -eu
start=$1
len=$2
fx=""
if [ "$start" = 0 ];then fx="fade=t=in:d=0.26,";fi
if [ "$start" = 675 ];then fx="fade=t=out:st=2.9:d=0.84,";fi
ffmpeg -nostdin -v error -y -framerate 12 -start_number "$start" -i post/%04d.png -filter_threads 2 -vf "trim=end_frame=$len,tpad=stop=3:stop_mode=clone,format=yuv420p,median=radius=1:planes=1,eq=contrast=1.09:saturation=0.94,hqdn3d=3:2.4:2.2:2,unsharp=5:5:0.56:3:3:0,minterpolate=fps=24:mi_mode=mci:mc_mode=obmc:me_mode=bidir:me=epzs:mb_size=16:search_param=12:scd=fdiff:scd_threshold=6,${fx}scale=1280:720:flags=lanczos,format=yuv420p" -frames:v $((len*2)) -an -c:v libx264 -threads 2 -crf 19 -maxrate 2350k -bufsize 2550k -preset fast -bf 0 -video_track_timescale 24000 "reels/$start.mp4"
