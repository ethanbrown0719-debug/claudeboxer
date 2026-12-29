# Lineal

A realistic 3D boxing game that runs in the browser. Eight fictional boxers, a packed arena, and one title: the man who beat the man.

![A bout in the arena](assets/ui/hero.jpg)

## Play it

You need [Node.js](https://nodejs.org) 22 or newer. There is nothing to install or build.

```bash
npm start
```

Then open http://127.0.0.1:8080. Any other static file server works too, and because every path is relative the folder can be hosted as it is, for example on GitHub Pages. Opening `index.html` straight from the disk does not work, because browsers block module scripts there.

The game needs a browser with WebGL 2 (current Chrome, Edge, Firefox or Safari). It picks a picture quality for the device, and Settings can change it.

## What is in it

- **Fight**: one bout against the computer, with four levels, one to twelve rounds and any two boxers.
- **Career**: start last in the rankings, win seven fights, and take the title from Solomon Vance. You pick a camp between fights.
- **Training camp**: ten short lessons that teach every control.
- **Two players**: one keyboard, or gamepads.
- **Ringside**: watch the computer fight itself.
- **Create a boxer**: face, build, hair, colours and style, for the career and single fights.

## Controls

| | Keyboard | Touch |
|---|---|---|
| Move | W A S D | Drag on the left side of the screen |
| Dart | Tap a direction twice | Tap twice and drag |
| Jab, cross | J, K | Jab, Cross |
| Hooks | U, I | Hook buttons |
| Uppercuts | N, M | Uppercut buttons |
| Overhand | O | Swipe up on Cross |
| Punch to the body | Shift with a punch | Swipe down on a punch |
| Load up a punch | Hold the key | Hold the button |
| Guard | Space | Guard |
| Slip, duck, pull back | Arrow keys | Drag Guard |
| Beat the count | Hammer any punch | Hammer the button |
| Pause | Esc | Pause at the top |

Gamepads work as well. The two player keys are listed in the game under Controls.

## Where things are

| Folder | What it holds |
|---|---|
| `src/` | The game, as plain JavaScript modules. `main.js` starts it. |
| `assets/` | Models, textures, skin, sound, fonts and menu pictures. |
| `vendor/` | three.js. |
| `tools/` | A local server, the tests, and the scripts that made the assets. |

`NOTES.md` explains how the parts work together. `CREDITS.md` lists every source and its licence.

## Tests

```bash
npm test
```

runs the rules, saves, falls and computer against computer bouts without a browser. The next command presses every control in the real page and plays a bout to a knockout. It needs Playwright with Chromium.

```bash
npm run test:page
```
