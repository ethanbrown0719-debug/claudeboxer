// Run with node tools/test/arm-view.mjs
import assert from 'node:assert/strict';
import { motion, DT } from './headless.mjs';
import { Boxer, Combat } from '../../src/combat.js';
import { PUNCH } from '../../src/anim.js';
import { ArmView } from '../../src/arm-view.js';
import { app, dist, mad } from '../../src/rig.js';

globalThis.window = {};
const { Recorder } = await import('../../src/game.js');
const centre = (S, i) => {
  const b = i ? 17 : 9;
  return mad([], S.pw[b], app([], S.Rw[b], S.tl[i]), .105 * S.k);
};
let samples = 0, maxErr = 0, changed = 0;
const types = ['lhook','rhook','lupper','rupper','jab','cross','over'];
for (const type of types)
  for (const left of [false,true])
    for (const body of [false,true])
      for (const range of [.51, .68, .87, 1.11]) {
        const mo = motion(19, left), S = mo.S, armView = new ArmView(S);
        const rec = new Recorder([S], [{armView, mo}]);
        const yaw = left ? .73 : -.31;
        mo.root.yaw = yaw;
        mo.plant();
        for (let i = 0; i < 60; i++) mo.update(DT);
        const h = PUNCH[type].h, i = left ? 1-h : h, u = i ? 15 : 7;
        const curved = type.endsWith('hook') || type.endsWith('upper');
        const point = [Math.sin(yaw)*range, body ? 1.23 : 1.60, Math.cos(yaw)*range];
        const H = mo.punch(type, body, () => point, .99, range === .68 ? 1 : 0);
        let movement = 0;
        const elbows = [];
        for (let frame = 0; frame < 120; frame++) {
          mo.update(DT);
          if (range === .87 && !H.done && H.a && H.t > H.a.th * H.ts * .90)
            mo.contact(H, [Math.sin(yaw),0,Math.cos(yaw)], .032);
          const original = S.uni.slice(), before = mo.glove([], h);
          const V = armView.update(mo);
          rec.tick(DT);
          if (frame % 2) elbows.push(V.pw[u+1].slice());
          assert.deepEqual(S.uni, original);
          assert.deepEqual(mo.glove([], h), before);
          assert.deepEqual(V.pw[i ? 8 : 16], S.pw[i ? 8 : 16]);
          if (!curved || !H.a) assert.equal(V, S);
          assert.ok(V.uni.every(Number.isFinite));
          const error = dist(centre(V, i), before);
          assert.ok(error < 1e-6);
          maxErr = Math.max(maxErr, error);
          for (const b of [u, u+1])
            assert.ok(Math.abs(dist(V.pw[b], V.pw[b+1]) - dist(S.pw[b], S.pw[b+1])) < 1e-6);
          movement = Math.max(movement, dist(V.pw[u+1], S.pw[u+1]));
          samples++;
        }
        if (curved) {
          assert.ok(movement > .005, type + ' needs visible correction');
          changed++;
        }
        // Play back a held highlight after the live strike has ended.
        rec.hold(0, rec.n-1);
        rec.useK = true;
        for (let f = 0; f < rec.n; f++) {
          rec.apply(f);
          const pose = armView.update(mo, rec.angles[0]);
          assert.ok(dist(pose.pw[u+1], elbows[f]) < 1e-5, 'replay drift');
          rec.apply(f+.5);
          assert.ok(dist(centre(armView.update(mo, rec.angles[0]), i), mo.glove([],h)) < 1e-6);
        }
      }
// A close rear hook used to show the elbow passing the glove at contact.
// Run a real exchange, including the simulator's contact and follow-through.
for (const type of ['lhook', 'rhook', 'lupper', 'rupper']) {
  for (const range of [.58, .65, .72, .80, .90, 1.0]) {
    const a = new Boxer(motion(1), { stats: {} }, 0);
    const b = new Boxer(motion(2), { stats: {} }, 1);
    a.root.z = -range / 2;
    b.root.z = range / 2;
    b.root.yaw = Math.PI;
    a.mo.plant();
    b.mo.plant();
    let contacted = false;
    const combat = new Combat(a, b, { seed: 1, on: (name, e) => {
      if ((name === 'hit' || name === 'block') && e.by === a) contacted = true;
    } });
    for (let i = 0; i < 60; i++) {
      b.mo.setBase('open', 0);
      combat.step(DT);
    }
    a.root.x = b.root.x = 0;
    a.root.z = -range / 2;
    b.root.z = range / 2;
    a.throw(type, 0, null);
    for (let i = 0; i < 70 && !contacted; i++) combat.step(DT);
    assert.ok(contacted, type + ' at ' + range);
    const h = PUNCH[type].h, pose = new ArmView(a.mo.S).update(a.mo);
    const elbow = pose.pw[h ? 16 : 8], glove = centre(pose, h);
    assert.ok(glove[2] > elbow[2] + .07, type + ' elbow led at ' + range);
    if (type.endsWith('upper')) assert.ok(glove[1] > elbow[1] + .05);
  }
}
console.log({samples, changed, maxGloveErrorMetres: maxErr});
