# gameshots.sh high|low prefix : six stills of the Drowned in the real game (the Heart), held in one frame of one clip, 1.6 m eyes, 2 to 3 m away
S='{"quality":"'$1'","scenes":['; sep=
add() { S="$S$sep{\"name\":\"$1\",\"view\":{\"x\":52.5,\"z\":70,\"yaw\":0,\"pitch\":$2},\"spawn\":[{\"type\":\"drowned\",\"ahead\":$3,\"side\":$4,\"yaw\":$5,\"clip\":\"$6\",\"time\":$7}]}"; sep=,; }
if [ "$1" = high ]; then add idle -0.22 2.5 -0.55 0 idle 1.7; add run -0.2 2.7 -0.5  0.25 run  0.27; add rear -0.02 2.3 -0.45 0 attack2  0.17; add lunge -0.12 2.2 -0.4 0 attack  0.3; add scream -0.05 2.4 -0.45 0 scream  0.9; add death -0.42 2.5 -0.55  0.3 death 1.89; else add idle -0.2 2.6 -0.5 0 idle  0.2; add run -0.18 2.9 -0.5  0.3 run  0.27; fi
node ~/heartshot.js 3999 ~/drowned/shots/g/$2 "$S]}"
