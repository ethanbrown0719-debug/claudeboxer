# Notes for whoever changes the code

There is no build step. Edit a file in `src/`, reload the page.

## How a frame is made

1. `input.js` turns keys, touches and gamepads into commands. `ai.js` produces the same commands, so the computer has no moves a player lacks.
2. `bout.js` steps the rules at a fixed 120 times a second: clock, count, referee, judges. It drives `combat.js` (punches, guard, damage, stamina) and `anim.js` (how a boxer moves).
3. `rig.js` turns each pose into 24 bone transforms. After a knockdown `ragdoll.js` takes over the bones until the boxer gets up.
4. `game.js` puts the result on screen: boxers (`fighter.js`), referee (`person.js`), ring (`arena.js`), sweat and blood (`fx.js`), camera (`camera.js`), sound (`audio.js`), interface (`ui.js`).
5. `gfx.js` draws it: shadow maps, scene in high dynamic range, contact shading, depth of field, bloom, film grade.

The rules, movement and falls never touch the page, so they also run in Node. That is what `tools/test/fights.mjs`, `falls.mjs` and `reach.mjs` use.

## Conventions

- Metres and seconds. The canvas is at y = 0.
- Punches and poses are written for an orthodox boxer, with +x toward the lead side. `mo.m` is -1 for a southpaw and mirrors everything.
- Bones: 0 pelvis, 1 and 2 spine, 3 chest, 4 neck, 5 head, 6 to 9 left collarbone, upper arm, forearm and hand, 10 to 13 left thigh, calf, foot and toes, 14 to 17 right arm, 18 to 21 right leg, 22 and 23 helpers that take the swing out of the shoulders.
- The skin is blended with rotation centres, so elbows and shoulders keep their volume. New geometry has to come with the attributes `aSki`, `aSkw` and `aCor`.
- Trunks are simulated cloth around a skinned guide shape (`Trunks` in `gear.js`). The cloth follows the swing of each thigh but not its twist, and each leg only collides with its own thigh.
  When a hip bends past about 50 degrees, `lap()` lays the spare cloth in a soft roll, because the solver would crumple it.
- Knocks, cuts and blood are painted into a texture that follows the skin (`DYN_F` in `body.js`). Blood runs down a little at a time from `runBlood()` in `game.js`, and the corner wipes it off between rounds.
- Things that fade when they block the view (ropes, corner pads, referee) use alpha to coverage. Their opacity is rounded to steps of one sample, `gfx.uni.uMs`, because other values come out as noise.
- Bouts in the page differ every time. `fights.mjs` repeats itself for the same seed, so judge balance over several seeds.

## Adding or changing things

- A boxer is one entry in `roster.js`: record, stats, style, build, face, skin, hair and colours. Then run `node tools/portraits.mjs <name>` for the menu picture.
- A punch is one entry in `PUNCH` in `anim.js`. Run `node tools/test/reach.mjs open` afterwards, and once with `guard high`.
- After adding or replacing a file in `assets/`, run `python3 tools/manifest.py`, or the loading bar will be wrong.
- Shader mistakes only show up when the page runs. The page tests report them.

## Saving

Progress is kept in the browser under `lineal.v1`. When the game is published as a claude.ai artifact with the `db` and `user` capabilities, `cloud.js` also keeps the career and the custom boxer with the player's account. Nothing is written there before the account's own copy has been read, and the later change wins. `tools/test/saves.mjs` covers the cases.

## Known limits

- Speed has not been measured on a real graphics card or phone. The game was developed on a machine that draws in software. It picks a quality for the device and lowers the resolution by itself when frames take too long.
- Small things in the picture: a thin dark line under the armpit at some angles, and a slight edge where short hair ends at the nape.
