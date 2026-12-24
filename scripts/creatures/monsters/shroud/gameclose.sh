#!/bin/bash
# gameshot.sh <shroud|follower> <out prefix> [quality] [day|night]; one Chrome at a time, own server on a free port
exec 9>/root/chrome.lock; flock 9; cd /home/user/hollow; P=3217; HOLLOW_TEST_PORT=$P node scripts/qa-server.js & S=$!; sleep 1.5
timeout 500 node /root/m/shroud/s/gameclose.js $P "$@"; kill $S
