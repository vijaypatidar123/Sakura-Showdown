#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
encoder=${FFMPEG:-ffmpeg}
set --
for i in 0 1 2; do
  set -- "$@" -framerate 60 -i ".qa/clip$i/%03d.jpg" -f f32le -ar 48000 -ac 1 -i ".qa/clip$i/audio.f32"
done
"$encoder" -hide_banner -nostdin -loglevel error "$@" -filter_complex '[0:v][1:a][2:v][3:a][4:v][5:a]concat=n=3:v=1:a=1[v][mix];[mix]afade=in:st=0:d=0.12,afade=out:st=14.7:d=0.3[a]' -map '[v]' -map '[a]' -c:v libx264 -threads 4 -crf 19 -preset fast -pix_fmt yuv420p -c:a aac -b:a 144k -movflags +faststart -metadata title="Sakura Showdown | VS Computer" -y release/Gameplay.mp4
