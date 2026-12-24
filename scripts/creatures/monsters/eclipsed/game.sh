#!/bin/bash
# game.sh '<clip out.png dist turn time pitch side; ...>' : takes its turn with the other agent's Chrome
exec flock ~/chrome.lock bash -c 'cd ~/hollow; HOLLOW_TEST_PORT=3199 node scripts/qa-server.js > /tmp/qa_e.log 2>&1 & s=$!; sleep 3; timeout 280 node ~/m/eclipsed/tools/gshot2.js 3199 "$@"; kill $s' _ "$@"
