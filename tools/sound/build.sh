#!/bin/bash
# Rebuilds assets/snd and src/sounds.js. The game does not need this: the results are already in assets/.
# Needs ffmpeg, fluidsynth with the FluidR3 GM soundfont, and the Kokoro speech model (see tools/README.md).
set -euo pipefail
cd "$(dirname "$0")/../.."
export LINEAL_WORK="${LINEAL_WORK:-$PWD/.work}"
mkdir -p "$LINEAL_WORK/snd/v"
python3 tools/sound/get.py   # recordings
python3 tools/sound/sfx.py   # punches, footwork, bell
python3 tools/sound/crowd.py # crowd bed and reactions
python3 tools/sound/music.py # score
python3 tools/sound/lines.py # what the commentators, corner and announcer say
python3 tools/sound/voice.py "$LINEAL_WORK/snd/lines.json" "$LINEAL_WORK/snd/v"
python3 tools/sound/pack.py  # speech, and src/sounds.js
python3 tools/manifest.py
