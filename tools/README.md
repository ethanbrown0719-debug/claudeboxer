# Tools

| Command | What it does |
|---|---|
| `node tools/serve.mjs [port]` | Serves the game on this computer. |
| `node tools/test/presentation.mjs` | Checks fighter geometry, dialogue selection and voice cue coverage. |
| `node tools/test/arm-view.mjs` | Checks glove centers, arm lengths, close-range strikes and slow-motion replays in both stances. |
| `node tools/test/saves.mjs` | Saved progress, against a stand-in account. |
| `node tools/test/falls.mjs [falls] [seed]` | Drops boxers and checks that no body ends up in an impossible shape. |
| `node tools/test/fights.mjs [bouts] [rounds] [seed]` | Computer against computer, to see how bouts end. |
| `node tools/test/reach.mjs [open\|guard] [southpaw] [high\|low]` | What each punch does at each distance. |
| `node tools/test/controls.mjs [keys\|touch]` | Presses every control in the real page. |
| `node tools/test/knockout.mjs [folder]` | Knockout, replay, result and rematch in the real page, with screenshots if you name a folder. |
| `node tools/test/record.mjs <prefix> [seconds]`, then `python3 tools/test/loudness.py <prefix>` | Records a bout and measures the mix. The first half minute is the introduction. |
| `node tools/portraits.mjs [name ...]` | Takes the menu pictures of the boxers. |
| `python3 tools/manifest.py` | Lists the files the loading bar counts. |

The page tests need Playwright with Chromium.

## Rebuilding the assets

You only need this to change the models, textures or sound. The finished files are in `assets/`.

Put the downloads in `.work/dl` (or set `LINEAL_WORK` to another folder that holds `dl/`):

| Folder | Download |
|---|---|
| `dl/hbm/x/` | Blender Studio's [human base meshes bundle 1.4.1](https://download.blender.org/demo/asset-bundles/human-base-meshes/human-base-meshes-bundle-v1.4.1.zip), unpacked |
| `dl/mh/mpfb/` | The [MPFB 2.0.18 add-on](https://extensions.blender.org/add-ons/mpfb/), unpacked. Only its CC0 data folder is used. |
| `dl/mh/sys/` | The [MakeHuman system assets](https://files1.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip), unpacked |
| `dl/fonts/` | `Anton-Regular.ttf` and `BarlowCondensed-Medium.ttf`, `-SemiBold.ttf`, `-Bold.ttf` from [Google Fonts](https://github.com/google/fonts/tree/main/ofl) |

The recordings are fetched by `tools/sound/get.py`. The scripts need Python with numpy, scipy, Pillow, bpy, libigl, embreex, fonttools, brotli, soundfile, plus a C compiler, ffmpeg, fluidsynth and the FluidR3 GM soundfont.

```bash
tools/art/build.sh
```

```bash
tools/sound/build.sh
```

The five broadcast voices are pre-rendered. Keep `assets/snd/ring.mp3`, `assets/snd/talk.mp3` and `tools/sound/voicelines.json` together. Each cue lists the start time, duration in seconds and spoken text. The build preserves both MP3s and rebuilds the JavaScript offsets from that cue sheet. The older Kokoro scripts (`lines.py`, `voice.py` and `pack.py`) are historical and would overwrite the new recordings if run directly.
