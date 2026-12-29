#!/bin/bash
# Rebuilds everything in assets/geo, assets/skin, assets/tex and assets/font from the downloads listed in tools/README.md,
# in the order the steps depend on each other. The game does not need this: the results are already in assets/.
#   LINEAL_WORK  folder with the downloads (dl/) that also takes the intermediate results (work/); default .work
#   SKIP_CROWD=1 leaves out the crowd, which is the slowest part (it renders 96 pictures with Blender)
set -euo pipefail
cd "$(dirname "$0")/../.."
export LINEAL_WORK="${LINEAL_WORK:-$PWD/.work}"
W="$LINEAL_WORK/work"
mkdir -p "$W/crowd" assets/geo assets/skin assets/tex assets/font
step() { echo "== $*"; python3 "tools/art/$1.py" "${@:2}" > "$W/$1.log" 2>&1 || { tail -5 "$W/$1.log"; echo "stopped at $1"; exit 1; }; }

# body: base mesh, texture layout, muscle sculpt, skeleton
step export_hbm "$LINEAL_WORK/dl/hbm/x/human-base-meshes-bundle-v1.4.1/human_base_meshes_bundle.blend" "$W/hbm.npz"
step unwrap -0.02
step headuv
step headslim
step pack
step export_uv
step sculpt 0.5 1.1 0.35 a
step reg
step nicp
step rig
step posetest
step veins
step split

# surface: light, relief and skin colour baked into textures
step aobake
step regbody
for part in head body; do
  step bake1 $part
  step bake2 $part
  step texshared $part
done
cp assets/tex/body_n.jpg "$W/body_n0.jpg"
step anatomy 1.0
step skins

# faces, eyelids, shoulders, then the packed boxer
step morphs
step lids
step shoulder
step export_geo
step lashes

# clothes, gloves, boots, ring and small surface detail
step cloth
step glove
step boot
step tiles
step tattoos
step canvas
step fonts

if [ -z "${SKIP_CROWD:-}" ]; then
  step nologo
  for c in $(seq 0 23); do step crowd "$c" $((c + 1)); done
  step atlas
fi
python3 tools/manifest.py
