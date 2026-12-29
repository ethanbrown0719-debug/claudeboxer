// Standalone checks for the render-only geometry and the broadcast.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { unpack } from '../../src/core.js';
import { BodyAssets } from '../../src/body.js';
import { sculptSurface } from '../../src/sculpt.js';
import { ROSTER } from '../../src/roster.js';
import { RING, TALK } from '../../src/sounds.js';

const read = path => JSON.parse(fs.readFileSync(new URL('../../' + path, import.meta.url)));
const mesh = read('assets/geo/fighter.json');
const assets = new BodyAssets();
assets.meta = mesh.meta;
for (const m of [mesh.meta.heads, mesh.meta.tails, ...Object.values(mesh.meta.joints)])
  if (m.length === 22) m.push(m[7], m[15]);
assets.a = await unpack(mesh);
assets.prep();

for (const { look, id } of ROSTER) {
  const shape = assets.shape(look.id, look.bd);
  const before = structuredClone(shape);
  const surface = sculptSurface(assets, shape, look);
  assert.deepEqual(shape, before, id + ' changed source geometry');
  assert.deepEqual(surface.heads, before.heads);
  assert.notEqual(surface.p, shape.p);
  assert.equal(surface.p.length, shape.p.length);
  assert.ok(surface.p.some((v, i) => v !== shape.p[i]));
  assert.ok(surface.p.every(Number.isFinite) && surface.n.every(Number.isFinite));
  assert.ok(RING['r.' + id + '.name']);
  for (const kind of ['land', 'jab', 'hurt', 'kd', 'att', 'body', 'win'])
    assert.ok(TALK['n.' + id + '.' + kind], id + ' missing ' + kind);
}

const cues = read('tools/sound/voicelines.json');
for (const [file, table] of Object.entries({ ring: RING, talk: TALK })) {
  assert.deepEqual(Object.keys(cues[file]), Object.keys(table));
  let end = 0;
  for (const [id, [start, len, line]] of Object.entries(cues[file])) {
    assert.deepEqual(table[id], [start, len], id);
    assert.ok(start >= end && len > 0 && line.trim(), id);
    end = start + len;
  }
}
for (let i = 1; i <= 10; i++) assert.ok(RING['f.' + i][1] < 1);

globalThis.window = {};
const { Audio } = await import('../../src/audio.js');
class TestAudio extends Audio {
  async load() {}
  get now() { return 10; }
  get ok() { return true; }
  shot(file, segment) {
    assert.equal(file, 'talk');
    assert.ok(segment);
    return { end: this.now + segment[1] };
  }
  drop() {}
}
const audio = new TestAudio({ voice: 1, com: true });
audio.inArena = 1;
audio.B.talk = {};
const booth = audio.booth;
const game = { specs: ROSTER.slice(0, 2) };
const by = { i: 0, mo: { m: 1 }, rd: { jL: 6, bL: 6, landed: 12 }, roundDowns: 0 };
const on = { ...by, i: 1 };
function hit(where, str, expected, reverse = false) {
  booth.stop();
  booth.quiet = 10;
  const event = { by, on, type: 'jab', where, str, combo: 1, power: 0 };
  if (reverse) Object.assign(event, { by: on, on: by, type: 'cross' });
  const before = structuredClone(event);
  booth.event('hit', event, game);
  assert.deepEqual(event, before);
  assert.equal(booth.next?.k, expected);
}
hit('head', .8, 'a.repeat');
hit('body', .8, 'a.downstairs');
by.roundDowns = 1;
hit('head', 1, 'a.rally');
hit('head', .8, 'a.answer', true);
booth.stop();
audio.set.com = false;
assert.equal(booth.say('c.intro', 1), false);
console.log(ROSTER.length, 'fighters and', Object.keys(TALK).length + Object.keys(RING).length, 'voice cues passed');
