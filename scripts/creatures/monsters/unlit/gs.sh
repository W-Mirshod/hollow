#!/bin/bash
exec flock ~/chrome.lock bash -c 'cd ~/hollow; HOLLOW_TEST_PORT=3199 node scripts/qa-server.js > /tmp/qa.log 2>&1 & s=$!; sleep 3; timeout 500 node /root/m/unlit/w/gs.js 3199 "$1"; kill $s' _ "$1"
