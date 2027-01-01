#!/usr/bin/env bash
# Offline authoring with Blender. Distribution servers use the checked-in cuts.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p frames post reels
blender -b --python-exit-code 1 -P film.py -- 720
python3 grade.py 720
python3 sections.py
bash cloud.sh
