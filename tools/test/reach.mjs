// What every punch does to a standing target at each distance: node tools/test/reach.mjs [open|guard] [southpaw] [high|low]
// H lands on the head, B on the body, g is blocked, - misses. Four tries for each distance.
import { DT, motion } from './headless.mjs';
import { Boxer, Combat } from '../../src/combat.js';

const arg = process.argv.slice(2),
  pose = arg.includes('guard') ? 'guard' : 'open',
  southpaw = arg.includes('southpaw'),
  block = arg.find(a => a === 'high' || a === 'low'),
  dist = [0.72, 0.78, 0.84, 0.9, 0.96, 1.02, 1.08, 1.14, 1.2, 1.28, 1.36];

console.log(`target: ${pose}${southpaw ? ', southpaw' : ''}${block ? `, blocking ${block}` : ''}`);
console.log(' '.repeat(12) + dist.map(d => d.toFixed(2)).join('  '));
for (const body of [0, 1])
  for (const type of ['jab', 'cross', 'lhook', 'rhook', 'lupper', 'rupper', 'over']) {
    let row = (type + (body ? ' body' : '')).padEnd(12);
    for (const d of dist) {
      let cell = '';
      for (let s = 0; s < 4; s++) {
        const make = (i, left) => {
          const m = motion(s * 7 + i + 1, left);
          m.root.z = i ? d / 2 : -d / 2;
          m.root.yaw = i ? Math.PI : 0;
          m.plant();
          return new Boxer(m, { stats: {} }, i);
        };
        const A = make(0, false),
          Z = make(1, southpaw);
        let out = '';
        const C = new Combat(A, Z, {
          seed: s + 1,
          on: (t, e) => {
            if (out || !e || e.by !== A) return;
            if (t === 'hit') out = e.where === 'head' ? 'H' : 'B';
            else if (t === 'block') out = 'g';
            else if (t === 'miss') out = '-';
          },
        });
        if (block) {
          Z.cmd.block = 1;
          Z.cmd.low = block === 'low' ? 1 : 0;
        }
        for (let t = 0; t < 0.5 + s * 0.13; t += DT) {
          Z.mo.setBase(pose, 0);
          C.step(DT);
        }
        A.root.x = Z.root.x = 0;
        A.root.z = -d / 2;
        Z.root.z = d / 2;
        A.throw(type, body, null);
        for (let t = 0; t < 0.7 && !out; t += DT) C.step(DT);
        cell += out || '?';
      }
      row += cell.padEnd(6);
    }
    console.log(row);
  }
