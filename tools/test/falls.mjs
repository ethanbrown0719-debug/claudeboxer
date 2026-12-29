// Drops boxers from random moments of random punches and checks that no body ends up in an impossible shape:
// node tools/test/falls.mjs [falls] [seed]
import { DT, motion } from './headless.mjs';
import { PUNCH } from '../../src/anim.js';
import { Ragdoll } from '../../src/ragdoll.js';
import { Rng } from '../../src/core.js';

const N = +process.argv[2] || 60,
  rng = new Rng(+process.argv[3] || 5),
  types = Object.keys(PUNCH).filter(t => PUNCH[t].h !== undefined);
const FALL = {
  fold: { tone: 0.3, toneT: 0.55, legs: 0.1 },
  drop: { tone: 0.22, toneT: 0.3, legs: 0.2 },
  stagger: { tone: 0.45, toneT: 0.55, legs: 0.42 },
  timber: { tone: 0.95, toneT: 0.85, legs: 0.8 },
};
const ARM = [
  { shoulder: 7, elbow: 8, hand: 9, side: 1 },
  { shoulder: 15, elbow: 16, hand: 17, side: -1 },
];
const seen = {
  'shoulder raised past its limit': 0,
  'arm far behind the back': 0,
  'glove inside the head': 0,
  'still moving at the end': 0,
  'position lost': 0,
};

for (let n = 0; n < N; n++) {
  const m = motion(n + 1, rng.chance(0.3)),
    S = m.S;
  m.rag = new Ragdoll(S);
  for (let i = 0; i < 60; i++) m.update(DT);
  if (rng.chance(0.7)) {
    const r = m.root;
    m.punch(rng.pick(types), 0, () => [r.x + Math.sin(r.yaw) * 1.1, 1.6, r.z + Math.cos(r.yaw) * 1.1]);
    for (let i = Math.floor(rng.range(2, 60)); i > 0; i--) m.update(DT);
  }
  const a = m.root.yaw + Math.PI + rng.range(-1.6, 1.6),
    d = [Math.sin(a), rng.chance(0.3) ? 0.55 : 0.12, Math.cos(a)],
    l = Math.hypot(...d);
  for (const h of m.hand) {
    h.a = null;
    h.w = 0;
  }
  m.act = null;
  m.rag.start({
    dir: d.map(v => v / l),
    power: (rng.chance(0.8) ? 0.72 : 0.5) * rng.range(0.45, 1.3),
    at: rng.chance(0.85) ? 'head' : 'body',
    ...FALL[rng.pick(Object.keys(FALL))],
  });
  let up = 0,
    back = 0,
    glove = 9,
    speed = 0,
    last = null;
  for (let i = 0; i < 480; i++) {
    m.update(DT);
    if (!Number.isFinite(S.pw[5][0])) {
      seen['position lost']++;
      break;
    }
    const R = S.Rw[3],
      Q = S.Rw[5],
      face = [0, 1, 2].map(j => S.pw[5][j] + (Q[j * 3 + 1] * 0.1 + Q[j * 3 + 2] * 0.03) * S.k);
    if (i > 120)
      for (const { shoulder, elbow, hand } of ARM) {
        const v = [0, 1, 2].map(j => S.pw[elbow][j] - S.pw[shoulder][j]),
          q = 1 / Math.hypot(...v);
        up = Math.max(up, (R[1] * v[0] + R[4] * v[1] + R[7] * v[2]) * q);
        back = Math.min(back, (R[2] * v[0] + R[5] * v[1] + R[8] * v[2]) * q);
        const g = [0, 1, 2].map(j => S.pw[hand][j] + ((S.pw[hand][j] - S.pw[elbow][j]) / S.lf) * 0.1 * S.k);
        glove = Math.min(glove, Math.hypot(g[0] - face[0], g[1] - face[1], g[2] - face[2]));
      }
    const e = [...S.pw[8]];
    if (i > 400 && last) speed = Math.max(speed, Math.hypot(e[0] - last[0], e[1] - last[1], e[2] - last[2]) / DT);
    last = e;
  }
  if (up > 0.88) seen['shoulder raised past its limit']++;
  if (back < -0.6) seen['arm far behind the back']++;
  if (glove < 0.15) seen['glove inside the head']++;
  if (speed > 0.08) seen['still moving at the end']++;
}
const limit = { 'glove inside the head': Math.ceil(N * 0.06) }; // a glove may rest against the face
let bad = 0;
for (const [k, v] of Object.entries(seen)) {
  const ok = v <= (limit[k] || 0);
  if (!ok) bad++;
  console.log(`${ok ? 'pass' : 'FAIL'}  ${k}: ${v} of ${N}`);
}
process.exitCode = bad ? 1 : 0;
