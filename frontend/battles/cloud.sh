#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
key=$(sha256sum alesia.cpp score.mp3 titles.raw.gz render.sh | sha256sum | cut -c1-24)
cache="../.next/cache/nurauto-battles"
mkdir -p "$cache" ../public/battles
if [[ ! -s "$cache/$key/alesia.mp4" || ! -s "$cache/$key/alesia.jpg" ]]; then
  echo "Rendering Alesia 3D • 1440 frames"
  tmp=$(mktemp -d "$cache/job-XXXXXX")
  bash render.sh "$tmp"
  mv "$tmp" "$cache/$key"
fi
cp "$cache/$key"/alesia.{jpg,mp4} ../public/battles/
echo "Alesia ready"
ls -lh ../public/battles
