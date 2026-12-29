// Photographs the boxers in the ring for the menus, into assets/ui: node tools/portraits.mjs [name ...]
import path from 'node:path';
import { open } from './test/page.mjs';
import { ROOT } from './serve.mjs';
import { ROSTER } from '../src/roster.js';

const names = process.argv.length > 2 ? process.argv.slice(2) : ROSTER.map(b => b.id);
const P = await open({ width: 800, height: 1000, quality: 'ultra' });
await P.get(() => {
  for (const e of document.body.children) if (e.id !== 'c') e.style.visibility = 'hidden';
  lineal.g.post.grain = 0.10;
  const u = lineal.g.uni;
  u.uKeyC.value.set(9.2,8.25,7.05);
  u.uAmbT.value.set(.60,.64,.75);
  u.uFilC.value.set(2.25,2.9,4.3);
  u.uRimC.value.set(3.4,4.15,5.3);
  u.uCanvasC.value.set(.35,.37,.42);
  lineal.layout = () => {
    const D = lineal.G.dir;
    D.offT[0] = D.offT[1] = 0;
    D.cutOff = true;
  };
});
for (const id of names) {
  await P.page.evaluate(async who => {
    const G = lineal.G,
      boxer = lineal.boxer(who);
    await G.showcase(boxer);
    const v = G.sv,
      m = v.mo,
      still = n => {
        for (let i = 0; i < n; i++) {
          G.st.next = G.st.mvT = v.blinkT = 9; // no footwork and no blinking while the picture is taken
          G.st.mv = [0, 0];
          v.bk = 0;
          G.frame(1 / 60);
        }
      },
      aim = () => {
        const h = v.headPos(),
          r = m.root,
          y = r.yaw + (boxer.southpaw ? -0.35 : { marsh: .19, dolan: .43, vance: .08, adaru: .32, arriaga: .49, quaye: .25 }[who] ?? .27),
          k = v.k / 1.07;
        G.dir.portrait = {
          p: [r.x + Math.sin(y) * 2.75 * k, h[1] + .035, r.z + Math.cos(y) * 2.75 * k],
          l: [r.x, h[1] - 0.166 * k, r.z],
          f: [h[0],h[1],h[2]],
          fov: 17.5,
          aper: 0.52,
        };
      };
    m.setBase('poster', 0);
    const draw = G.g.render;
    G.g.render = () => {};
    v.sweat = .43;
    still(70);
    aim();
    still(16);
    G.g.render = draw;
    aim();
    still(1);
  }, id);
  const file = path.join(ROOT, 'assets/ui', `${id}.jpg`);
  await P.page.screenshot({ path: file, type: 'jpeg', quality: 92 });
  console.log(file);
}
for (const e of P.errors) console.log('page error:', e);
await P.close();
