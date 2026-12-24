#!/bin/bash
# weights.sh <dir> : the free model weights, about 31 GB, six at a time (about 4 minutes). Pictures: Z-Image-Turbo (Apache-2.0)
# with Qwen3-4B (Apache-2.0) as its reader. 3D: Pixal3D and TRELLIS.2 (MIT). Run it again to finish a broken download.
mkdir -p "$1"; cd "$1"; H=https://huggingface.co; P=$H/vegax87/Pixal3D/resolve/main; T=$H/ilintar/trellis2-gguf/resolve/main
( echo $H/unsloth/Z-Image-Turbo-GGUF/resolve/main/z-image-turbo-BF16.gguf; echo $H/unsloth/Qwen3-4B-GGUF/resolve/main/Qwen3-4B-Q8_0.gguf
  echo $H/Comfy-Org/z_image_turbo/resolve/main/split_files/vae/ae.safetensors
  for f in naf shape_flow_1024 shape_flow_512 ss_flow tex_flow_1024; do echo $P/pixal3d_$f.gguf; done
  for f in birefnet dinov3 shape_dec ss_dec tex_dec; do echo $T/$f.gguf; done ) | xargs -P 6 -I{} sh -c 'f=$(basename {}); [ -e $f.ok ] || { curl -sfL --retry 5 -C - -o $f {} && touch $f.ok; } || echo FAIL $f'
ls -la | grep -v '\.ok' | awk '{print $5,$9}'
