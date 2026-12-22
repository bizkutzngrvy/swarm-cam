#!/bin/bash
# Render every sample picture, grade it, write out/*.jpg, out/iron-meridian.webm, out/sheet.jpg.
# Usage, from tools/render: bash make_all.sh [pictures|clip|sheet|all]   (default all)
# Needs Blender (free) and ffmpeg. Set BLENDER and FFMPEG if they are not on the path.
# Writes work/ and out/ next to this file. Copy out/*.jpg and out/iron-meridian.webm into package/sample/pictures/.
set -e
R="$(cd "$(dirname "$0")" && pwd)"
cd "$R"
B="${BLENDER:-blender}"
FF="${FFMPEG:-ffmpeg}"
mkdir -p work out
step="${1:-all}"
blend() { echo "== $1"; "$B" -b --factory-startup -P "$1" -- "${@:2}" 2>&1 | grep -E "RENDER_TIME|Error|Traceback" || true; }
grade() { python3 grade.py "$@"; }
if [ "$step" = all ] || [ "$step" = pictures ]; then
  blend iron_meridian.py still work/im_still.png;  grade im work/im_still.png out/iron-meridian.jpg
  blend iron_meridian.py flash work/im_flash.png;  grade im work/im_flash.png out/iron-meridian-2.jpg
  blend cloud_climb.py work/cc.png;                grade cc work/cc.png out/cloud-climb.jpg
  blend lantern_keepers.py work/lk.png;            grade lk work/lk.png out/the-lantern-keepers.jpg
  blend ops_hive.py work/oh.png;                   grade oh work/oh.png out/ops-hive.jpg
  blend foundry_props.py a work/fp_a.png;          grade fpa work/fp_a.png out/foundry-props.jpg
  blend foundry_props.py b work/fp_b.png;          grade fpb work/fp_b.png out/foundry-props-2.jpg
  blend low_tide_beats.py work/lt.png;             grade lt work/lt.png out/low-tide-beats.jpg
  blend kite_studio.py work/ks.png;                grade ks work/ks.png out/kite-studio.jpg
  blend ember_drift.py work/ed.png;                grade ed work/ed.png out/ember-drift.jpg
fi
if [ "$step" = all ] || [ "$step" = clip ]; then
  rm -rf work/clipframes; mkdir -p work/clipframes
  blend iron_meridian.py clip work/clipframes
  FC=$(python3 grade.py fc im)
  "$FF" -y -loglevel error -framerate 24 -i work/clipframes/f_%04d.png -filter_complex "$FC" -map "[vout]" -r 24 \
     -c:v libvpx-vp9 -b:v 0 -crf 33 -row-mt 1 -an out/iron-meridian.webm
fi
if [ "$step" = all ] || [ "$step" = sheet ]; then
  cd out
  "$FF" -y -loglevel error -i iron-meridian.jpg -i iron-meridian-2.jpg -i cloud-climb.jpg -i the-lantern-keepers.jpg \
    -i ops-hive.jpg -i foundry-props.jpg -i foundry-props-2.jpg -i low-tide-beats.jpg -i kite-studio.jpg -i ember-drift.jpg \
    -filter_complex "[0][1][2][3][4][5][6][7][8][9]xstack=inputs=10:fill=black:layout=0_0|w0_0|w0+w1_0|0_h0|w0_h0|w0+w1_h0|0_h0+h1|w0_h0+h1|w0+w1_h0+h1|0_h0+h1+h2,scale=1920:-2" \
    -frames:v 1 -q:v 4 sheet.jpg || true
fi
ls -l out 2>/dev/null || ls -l
