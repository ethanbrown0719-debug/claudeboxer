// Plays a bout to a knockout in the real page and follows it through the count, the replay and the result:
// node tools/test/knockout.mjs [folder for screenshots]
import { open, report } from './page.mjs';

const R = report(),
  P = await open({ width: 844, height: 390, touch: true }),
  shots = process.argv[2],
  shot = async name => {
    if (!shots) return;
    await P.page.evaluate(() => lineal.G.frame(1 / 60));
    await P.page.screenshot({ path: `${shots}/${name}.png` });
  };
const now = () => {
  const G = lineal.G,
    B = G.bout;
  return {
    phase: B.phase,
    downs: G.f.map(f => f.downs),
    replay: !!G.rep,
    screen: lineal.ui.name,
    result: B.result && { how: B.result.how, win: B.result.win },
  };
};

await P.fight({ level: 2 });
await P.get(() => {
  // the computer takes over the player's corner, and the opponent has almost nothing left
  const G = lineal.G,
    Brain = G.bout.brains[1].constructor;
  G.hum[0] = null;
  G.bout.brains[0] = new Brain(G.a, G.b, 'press', 3, 5);
  G.b.head = 1;
  run(40, L => L.G.b.state === 'down');
  run(0.5);
});
let s = await P.get(now);
R.ok('the opponent goes down', s.downs[1] === 1, s);
await shot('down');
await P.get(() => run(25, L => L.G.bout.phase === 'over'));
s = await P.get(now);
R.ok('the referee ends it', s.result?.win === 0 && s.result.how !== 'DEC', s);
await P.get(() => {
  run(10, L => !!L.G.rep);
  run(1.5);
});
s = await P.get(now);
R.ok('the replay runs', s.replay, s);
await shot('replay');
await P.get(() => run(25, L => !L.G.rep));
s = await P.get(now);
R.ok('the replay ends by itself', !s.replay, s);
await P.page.waitForTimeout(1600);
await P.run(2);
s = await P.get(now);
R.ok('the result is shown', s.screen === 'result', s);
await shot('result');
await P.page.click('[data-a=restart]');
await P.page.waitForTimeout(400);
await P.idle();
await P.run(1);
s = await P.get(now);
R.ok('a rematch starts clean', s.screen !== 'result' && s.downs[0] + s.downs[1] === 0, s);
R.end(P.errors);
await P.close();
