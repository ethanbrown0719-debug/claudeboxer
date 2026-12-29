#!/bin/bash
# Rebuilds assets/snd and src/sounds.js. The game does not need this: the results are already in assets/.
# Needs ffmpeg, fluidsynth with the FluidR3 GM soundfont (see tools/README.md).
set -euo pipefail
cd "$(dirname "$0")/../.."
export LINEAL_WORK="${LINEAL_WORK:-$PWD/.work}"
mkdir -p "$LINEAL_WORK/snd"
python3 tools/sound/get.py   # recordings
python3 tools/sound/sfx.py   # punches, footwork, bell
python3 tools/sound/crowd.py # crowd bed and reactions
python3 tools/sound/music.py # score
# Preserve the mastered voice recordings and use their matching cue sheet.
python3 tools/sound/index.py
python3 tools/manifest.py
