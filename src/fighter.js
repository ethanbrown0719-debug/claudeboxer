// A complete boxer: body, face, hair, gear, damage and wetness, driven by a Motion (or a ragdoll)
import { THREE, clamp, lerp, smooth, damp, noise1, Rng } from './core.js';
import { ArmView } from './arm-view.js';
import { sculptSurface } from './sculpt.js';
import { SkinSet, skinMat } from './body.js';
import { BODY_DV } from './skin.js';
import { buildFace } from './face.js';
import { buildHair } from './hair.js';
import { Gear } from './gear.js';
import { Skeleton, B, C } from './rig.js';
import { Motion } from './anim.js';
const V3 = THREE.Vector3,
  V4 = THREE.Vector4;
export class Fighter {
  static async create(gfx, As, look, opt = {}) {
    const A = As.body,
      sh = A.shape(look.id, look.bd),
      lod = gfx.Q.lod,
      hide = (x, y, z) => !(y < 0.286 || (y > 0.615 && y < 1.043 && Math.abs(x) < 0.24));
    const surface = sculptSurface(A, sh, look);
    const gh = A.geo('head', surface, lod),
      gb = A.geo('body', surface, lod, hide),
      set = new SkinSet(gfx, A, gh, gb, look, gfx.Q.tex);
    set.full = { body: A.geo('body', surface, 1) };
    await set.compose();
    set.full.body.dispose();
    return new Fighter(gfx, As, look, sh, gh, gb, set, opt);
  }
  constructor(gfx, As, look, sh, gh, gb, set, opt) {
    const A = As.body;
    this.g = gfx;
    this.A = A;
    this.look = look;
    this.set = set;
    this.sh = sh;
    this.skel = new Skeleton(sh.heads, look.k);
    this.armView = new ArmView(this.skel);
    this.k = look.k;
    this.grp = new THREE.Group();
    this.shg = new THREE.Group();
    const S = (this.shared = {
      uBone: { value: this.skel.uni },
      uPec: { value: this.skel.pec },
      uScale: { value: look.k },
      uMo: { value: Array.from({ length: 8 }, () => new V4()) },
      uBlink: { value: new V4(0.12, 0.12, 0, 0) },
      uCaps: { value: Array.from({ length: 36 }, () => new V4()) },
      uCapN: { value: 0 },
      uCapSelf: { value: 0 },
      uFlex: { value: 0 },
      uWet: { value: new V4(0.12, 0.4, 0.05, 0.1) },
      uSk: { value: new V4(1.17, 0.63, 0.92, 1.15) },
    });
    const mh = skinMat(gfx, A, set, 'head', S),
      mb = skinMat(gfx, A, set, 'body', S);
    this.mats = [mh, mb];
    for (const [geo, m, p] of [
      [gh, mh, 'head'],
      [gb, mb, 'body'],
    ]) {
      const o = new THREE.Mesh(geo, m);
      o.frustumCulled = false;
      this.grp.add(o);
      const d = new THREE.Mesh(geo, gfx.depthMat(m.uniforms, BODY_DV, p === 'head' ? { FACE: 1 } : {}));
      d.frustumCulled = false;
      this.shg.add(d);
    }
    this.face = buildFace(gfx, A, sh, S, look, gh);
    this.grp.add(this.face.grp);
    this.hair = buildHair(gfx, A, sh, S, look, set, gfx.Q.lod, gfx.Q.lod ? 7 : gfx.Q.dof ? 14 : 10);
    this.grp.add(this.hair);
    this.gear = new Gear(gfx, As.gear, A, sh, look, S, this.skel, { low: !gfx.Q.cloth });
    this.grp.add(this.gear.grp);
    this.shg.add(this.gear.shg);
    this.mo = new Motion(this.skel, { southpaw: look.southpaw, seed: opt.seed || 1 });
    this.rng = new Rng(opt.seed * 77 + 5);
    gfx.scene.add(this.grp);
    gfx.shScene.add(this.shg);
    this.ex = {};
    this.exT = { browDown: 0.35, squint: 0.12 };
    this.blinkT = 1;
    this.blink = 0;
    this.ko = 0;
    this.gz = [0, 0];
    this.swell = { L: 0, R: 0, M: 0 };
    this.bleeds = []; // open cuts and nosebleeds: where the blood runs from and how far it has come
    this.sweat = 0.15;
    this.pain = 0;
    this.jawT = 0;
    this.jaw = 0;
    this.flush = 0.1;
    this.lookAt = null;
    this.capsules();
  }
  dispose() {
    this.g.scene.remove(this.grp);
    this.g.shScene.remove(this.shg);
    this.grp.traverse(o => {
      o.geometry?.dispose();
      o.material?.dispose?.();
    });
    for (const t of [this.set.alb.head, this.set.alb.body, this.set.dyn.head, this.set.dyn.body, this.set.hair]) t.dispose();
  }
  get visible() {
    return this.grp.visible;
  }
  set visible(v) {
    this.grp.visible = this.shg.visible = v;
  }
  head(o, up) {
    return this.mo.head(o, up);
  }
  capsules() {
    const original = this.mo.capsules();
    const view = this.drawPose;
    if (!view || view === this.skel) return (this.caps = original);
    // Only occlusion and projected shadows use the visual capsules.
    const caps = this.shadeCaps ??= original.map(c => ({ ...c }));
    for (let i = 0; i < 2; i++) {
      const u = i ? 15 : 7;
      for (let j = 0; j < 2; j++) {
        const c = caps[i * 2 + j];
        c.a = view.pw[u + j];
        c.b = view.pw[u + j + 1];
      }
    }
    return (this.caps = caps);
  }
  setCaps(list) {
    const CP = this.shared.uCaps.value;
    let n = 0;
    for (const [c, w] of list) {
      if (n >= 18) break;
      CP[n * 2].set(c.a[0], c.a[1], c.a[2], c.r);
      CP[n * 2 + 1].set(c.b[0], c.b[1], c.b[2], w);
      n++;
    }
    this.shared.uCapN.value = n;
  }
  expr(o, k = 1) {
    for (const n in o) this.ex[n] = Math.max(this.ex[n] || 0, o[n] * k);
  }
  sync(dt, opp, replayAngles) {
    const pose = this.drawPose = this.armView.update(this.mo, replayAngles);
    this.shared.uBone.value = pose.uni;
    this.shared.uPec.value = pose.pec;
    this.gear.update(dt, pose);
    const m = this.mo,
      S = this.shared,
      t = m.t;
    // blink, gaze, expression
    this.blinkT -= dt;
    if (this.blinkT < 0) {
      this.blinkT = this.rng.range(1.2, 4.2);
      this.bk = 0.16;
    }
    this.bk = Math.max(0, (this.bk || 0) - dt);
    let bl = this.bk > 0 ? Math.sin((1 - this.bk / 0.16) * Math.PI) : 0;
    this.pain = Math.max(0, this.pain - dt * 2.6);
    const E = this.ex,
      T = { browDown: 0.3, squint: 0.1, ...this.exT };
    const tired = m.tired;
    // Tension and breathing only drive the expression morphs.
    const breath = Math.sin(t * (2.2 + 2.7 * tired) + m.seed);
    if (!T.browUp && !this.ko) {
      T.browDown = Math.max(T.browDown, .62 + .07 * breath);
      T.squint = Math.max(T.squint, .30 + .12 * tired + .04 * breath);
      T.jaw = Math.max(T.jaw || 0, (.010 + .115 * tired) * (1 + breath));
    }
    T.blow = Math.max(T.blow || 0, (0.5 + 0.5 * Math.sin(t * lerp(2.3, 5.6, tired) + m.seed)) * tired * 0.65);
    T.jaw = Math.max(T.jaw || 0, tired * 0.16, this.jawT);
    T.squint = Math.max(T.squint, this.pain * 0.9);
    T.swL = this.swell.L;
    T.swR = this.swell.R;
    T.swM = this.swell.M;
    if (m.act && m.act.t < m.act.a.th * m.act.ts + 0.1) {
      T.teeth = 0.35;
      T.browDown = 0.7;
      T.blow = 0.5;
    }
    if (this.ko > 0) {
      T.browDown = 0;
      T.squint = 0;
      T.jaw = Math.max(T.jaw, 0.35 * this.ko);
      T.teeth = 0;
    }
    const names = Object.keys(this.A.exIndex);
    for (const n of names) {
      const cur = E[n] || 0,
        tg = T[n] || 0;
      E[n] = damp(cur, tg, tg > cur ? 22 : 9, dt);
    }
    const top = names
        .filter(n => E[n] > 0.004)
        .sort((a, b) => E[b] - E[a])
        .slice(0, 8),
      M = S.uMo.value;
    for (let i = 0; i < 8; i++) {
      const n = top[i];
      if (n) M[i].set(this.A.exIndex[n], E[n], 0, 0);
      else M[i].set(0, 0, 0, 0);
    }
    this.face.jaw.value.x = E.jaw || 0;
    const lid = 0.19 + this.ko * 0.72 + tired * 0.06;
    bl = Math.max(bl, this.pain * 0.85);
    S.uBlink.value.set(clamp(lerp(lid, 1, bl) + this.swell.L * 0.62), clamp(lerp(lid, 1, bl) + this.swell.R * 0.62), 0, 0);
    let vergence = 0, gx = 0,
      gy = 0;
    const tgt = this.lookAt || (opp && opp.headPos());
    if (tgt && this.ko < 0.5) {
      const h = this.headPos(),
        R = this.skel.Rw[5],
        dx = tgt[0] - h[0],
        dy = tgt[1] - h[1],
        dz = tgt[2] - h[2],
        x = R[0] * dx + R[3] * dy + R[6] * dz,
        y = R[1] * dx + R[4] * dy + R[7] * dz,
        z = R[2] * dx + R[5] * dy + R[8] * dz;
      // Converge on the opponent at close range. Only the eye shader reads this.
      vergence = clamp(Math.atan2(this.face.eye.uEyeC.value.x * this.k, Math.max(z, .4)), 0, .068);
      gx = clamp(Math.atan2(x, Math.max(z, 0.05)), -0.55, 0.55);
      gy = clamp(Math.atan2(y, Math.hypot(x, z)), -0.4, 0.35);
    } else if (this.ko >= 0.5) gy = 0.35;
    const sac = noise1(t * 2.7, m.seed) * 0.013;
    this.gz[0] = damp(this.gz[0], gx + sac, 24, dt);
    this.gz[1] = damp(this.gz[1], gy, 24, dt);
    this.face.eye.uGaze.value.set(this.gz[0] - vergence, this.gz[1], this.gz[0] + vergence, this.gz[1]);
    this.face.eye.uEyeP.value.set(.445 + .015 * breath, .05 + tired * .16, 0, this.sweat);
    const s = this.sweat;
    S.uWet.value.set(clamp(s * 0.85), 0.35 + s * 0.35, clamp(s * 0.62 - 0.04), this.flush);
    this.gear.trunks.dirt.value.z = clamp(s * 0.9 - 0.2);
    this.gear.dirt.value.z = 0.08 + s * 0.2;
    this.set.flush();
    for (const x of this.mats) x.uniformsNeedUpdate = true;
  }
  headPos() {
    return this.head(this._h || (this._h = new Float32Array(3)));
  }
}
