#!/bin/bash
# usage: grab.sh video out.png t1 t2 ...
v=$1; o=$2; shift 2; tmp=$(mktemp -d); i=0
for t in "$@"; do ffmpeg -nostdin -loglevel error -ss $t -i $v -frames:v 1 -vf "scale=360:-1,drawtext=text='$t':x=5:y=5:fontsize=22:fontcolor=red" $tmp/$(printf %02d $i).png; i=$((i+1)); done
ffmpeg -nostdin -loglevel error -y -i $tmp/%02d.png -vf tile=${#@}x1 $o 2>/dev/null || ffmpeg -nostdin -loglevel error -y -pattern_type glob -i "$tmp/*.png" -vf tile=$i"x1" $o
