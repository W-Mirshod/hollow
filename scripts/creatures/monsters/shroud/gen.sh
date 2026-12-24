#!/bin/bash
. /root/env.sh; cd /root/m/shroud; exec 8>/root/heavy.lock; flock 8; echo "gen start $(date)"; $KIT/gen.sh /root/m/shroud/gen_cut.png /root/m/shroud/raw 1024; echo "gen end $? $(date)"
