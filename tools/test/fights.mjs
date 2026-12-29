// Computer against computer, to see how bouts end: node tools/test/fights.mjs [bouts] [rounds] [first seed]
import { DT, motion } from './headless.mjs';
import { Boxer } from '../../src/combat.js';
import { Brain } from '../../src/ai.js';
import { Bout } from '../../src/bout.js';

const N = +process.argv[2] || 4,
  rounds = +process.argv[3] || 6,
  first = +process.argv[4] || 0,
  STYLE = ['out', 'box', 'press', 'slug', 'count'],
  ends = {};
let downs = 0,
  got = 0,
  bad = 0;

for (let n = first; n < first + N; n++) {
  const A = new Boxer(motion(n + 1), {}, 0),
    B = new Boxer(motion(n + 4), {}, 1),
    log = [];
  const b = new Bout(A, B, {
    rounds,
    secs: 90,
    seed: n + 1,
    refMo: motion(n + 7),
    brains: [new Brain(A, B, STYLE[n % 5], 2, n), new Brain(B, A, STYLE[(n * 2 + 1) % 5], 2, n + 9)],
    on: (k, e) => {
      if (k === 'knockdown') {
        downs++;
        log.push(`${e.on.i ? 'blue' : 'red'} down in round ${b.round}`);
      }
      if (k === 'risen') got++;
    },
  });
  b.startRound();
  let t = 0;
  while (b.phase !== 'over' && t < rounds * 130 + 60) {
    b.step(DT);
    t += DT;
    const r = b.ref.mo.root;
    if (!Number.isFinite(r.x + A.root.x + B.root.x) || Math.max(Math.abs(r.x), Math.abs(r.z)) > 2.8) {
      bad++;
      break;
    }
  }
  const how = b.result ? b.result.how : 'unfinished';
  if (!b.result) bad++;
  ends[how] = (ends[how] || 0) + 1;
  console.log(
    `${STYLE[n % 5]} against ${STYLE[(n * 2 + 1) % 5]}: ${how}${b.result ? ` in round ${b.result.round}` : ''}${log.length ? `, ${log.join(', ')}` : ''}`,
  );
}
console.log(ends, `${downs} knockdowns, ${got} beat the count`, bad ? `FAIL ${bad} bouts broke` : 'pass');
process.exitCode = bad ? 1 : 0;
