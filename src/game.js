// Match presentation: connects the simulation (bout) with boxers, referee, arena, effects, camera, sound and interface.
import { THREE, clamp, lerp, damp, smooth, Rng, wrap } from './core.js';
import { Fighter } from './fighter.js';
import { Person } from './person.js';
import { Boxer } from './combat.js';
import { Brain } from './ai.js';
import { Bout, CORNER } from './bout.js';
import { Director } from './camera.js';
import { Fx } from './fx.js';
import { POSE } from './poses.js';
import { B } from './rig.js';
const V3 = THREE.Vector3,
  H = 1 / 120,
  CAP_ALL = [13, 14, 11, 12, 9, 10, 6, 7, 8, 0, 1, 2, 3, 4, 5],
  CAP_REF = CAP_ALL.slice(0, 13);
const REF = {
  skin: ['middleage_caucasian', 'middleage_caucasian', 0],
  tone: [1.0, 0.8, 0.7, 0.7],
  hair: [0.012, 0.01, 0.03, 0.85],
  hairS: [0, 0, 0.6, 0.6],
  hairC: [0.16, 0.15, 0.14],
  beard: [0.0008, 0.25, 1, 0],
  beardC: [0.12, 0.11, 0.1],
  brow: [1, 1, 0, 0],
  id: { caucasian: 1, old: 0.7, fat: 0.25, noseLong: 0.3 },
  bd: { heavy: 0.35 },
  k: 1.05,
  shirt: '#a9bccb',
  trousers: '#0d0d10',
  bow: '#0a0a0c',
  hands: '#b9c4cc',
};
const stub = new Proxy({}, { get: () => () => {} });
export class Game {
  constructor(gfx, As, arena, { audio = stub, ui = stub } = {}) {
    this.g = gfx;
    this.As = As;
    this.ar = arena;
    this.au = audio;
    this.ui = ui;
    this.dir = new Director(gfx, arena);
    this.fx = new Fx(gfx, arena);
    this.acc = 0;
    this.ts = 1;
    this.slow = null;
    this.pause = false;
    this.t = 0;
    this.rec = null;
    this.rep = null;
    this.hum = [null, null];
    this.dripT = 0;
    this.rng = new Rng(5);
    this.wetT = 0;
  }
  async load(specs, o = {}) {
    // specs: two roster entries
    const at = async p => {
      o.onStep && o.onStep(p);
      await new Promise(r => setTimeout(r, 0));
    };
    this.belt = o.belt ?? -1;
    this.unload();
    await at(0.05);
    const mk = (s, i) =>
      Fighter.create(this.g, this.As, { ...s.look, k: s.k || s.look.k, southpaw: !!s.southpaw }, { seed: i + 1 });
    this.v = [await mk(specs[0], 0)];
    await at(0.4);
    this.v[1] = await mk(specs[1], 1);
    await at(0.75);
    if (!this.refV) this.refV = await Person.create(this.g, this.As, REF, { seed: 9 });
    this.refV.visible = true;
    const [a, b] = this.v;
    this.specs = specs;
    const A = (this.a = new Boxer(a.mo, specs[0], 0, new Rng(3))),
      Z = (this.b = new Boxer(b.mo, specs[1], 1, new Rng(4)));
    const L = o.level ?? 1;
    const br = o.brains
      ? o.brains(A, Z)
      : [
          o.human?.[0] ? null : new Brain(A, Z, specs[0].style, o.levels?.[0] ?? L, 11),
          o.human?.[1] ? null : new Brain(Z, A, specs[1].style, o.levels?.[1] ?? L, 23),
        ];
    const env = {
      rope: (ax, s, u, y, pen) => {
        this.ar.push(
          ax === 0 ? (s > 0 ? 1 : 3) : s > 0 ? 0 : 2,
          clamp((ax === 0 ? (s > 0 ? -u : u) : s > 0 ? u : -u) / 6.1 + 0.5),
          pen,
          y,
          2,
        );
      },
    };
    this.bout = new Bout(A, Z, {
      rounds: o.rounds || 3,
      secs: o.secs || 90,
      seed: o.seed || 7,
      dmg: o.dmg || 1,
      refMo: this.refV.mo,
      brains: br,
      env,
      rope: (ax, s, u, pen, who) => {
        const side = ax === 'x' ? (s > 0 ? 1 : 3) : s > 0 ? 0 : 2,
          f = ax === 'x' ? (s > 0 ? -u : u) : s > 0 ? u : -u;
        this.ar.push(side, clamp(f / 6.1 + 0.5), pen * 0.9, 1.15, 0);
        if (pen > 0.1 && who.ropeS !== this.bout.time) this.au.play('rope', 0.25, 0);
      },
      on: (n, e) => this.event(n, e),
    });
    this.f = [A, Z];
    this.ar.clearDecals();
    this.fx.clear();
    this.rec = new Recorder([a.skel, b.skel, this.refV.skel], [a, b]);
    this.ar.jumbo({});
    this.reGear = true;
    for (const v of this.v) {
      v.mo.update(H);
      v.sync(0, null);
      v.gear.trunks.first = true;
      for (let i = 0; i < 30; i++) v.gear.update(1 / 60);
    }
    this.dir.shot = null;
    this.dir.snap = true;
    this.dir.az = 0;
    this.lastHit = null;
    this.lastKD = 0;
    this.hitN = 0;
    this.held = false;
    this.replayAt = 0;
    this.ko = null;
    this.flashT = 0;
    this.acc = 0;
    this.synced = false;
    this.solo = o.human && o.human[0] !== o.human[1] ? (o.human[0] ? 0 : 1) : -1;
    return this;
  }
  unload() {
    if (this.v) for (const v of this.v) v.dispose();
    if (this.sv) {
      this.sv.dispose();
      this.sv = null;
    }
    this.v = null;
    this.bout = null;
    this.rep = null;
    this.slow = null;
  }
  // ---- menu backdrop: one boxer alone in the ring, loosening up and shadow boxing
  async showcase(spec, at = [0, 0, 0], still = false) {
    // still: hands low and no shadow boxing, so the face can be seen
    const v = await Fighter.create(
      this.g,
      this.As,
      { ...spec.look, k: spec.k || spec.look.k, southpaw: !!spec.southpaw },
      { seed: 3 },
    );
    this.unload();
    if (this.refV) this.refV.visible = false;
    this.sv = v;
    this.sp = spec;
    const r = v.mo.root;
    r.x = at[0];
    r.z = at[2];
    r.yaw = at[1];
    v.mo.setBase(still ? 'poster' : 'guard', 0);
    v.mo.plant();
    this.ar.clearDecals();
    this.fx.clear();
    this.ar.jumbo({});
    for (let i = 0; i < 12; i++) v.mo.update(H);
    v.sync(0, null);
    v.gear.trunks.first = true;
    for (let i = 0; i < 40; i++) v.gear.update(1 / 60);
    this.st = { t: 0, next: still ? 9e9 : 1.6, q: [], home: [...at], still };
    v.sweat = 0.2;
    this.dir.shot = null;
    this.dir.snap = true;
    return this;
  }
  showFrame(dt) {
    const v = this.sv,
      m = v.mo,
      S = this.st,
      r = m.root,
      D = this.dir,
      rg = this.rng;
    S.t += dt;
    S.next -= dt;
    const T = S.home;
    S.mvT = (S.mvT || 0) - dt;
    if (S.mvT < 0) {
      S.mvT = rg.range(1.2, 2.6);
      S.mv = S.still ? [0, 0] : [rg.range(-0.3, 0.3), rg.range(-0.22, 0.22)];
    }
    const tx = T[0] + S.mv[0],
      tz = T[2] + S.mv[1],
      ex = tx - r.x,
      ez = tz - r.z,
      l = Math.hypot(ex, ez),
      sp = Math.min(0.55, l * 2.2);
    m.move(l > 0.04 ? (ex / l) * sp : 0, l > 0.04 ? (ez / l) * sp : 0, dt);
    if (S.next < 0 && !S.q.length) {
      S.q = rg
        .pick([
          ['jab'],
          ['jab', 'jab'],
          ['jab', 'cross'],
          ['jab', 'cross', 'lhook'],
          ['cross', 'lhook', 'cross'],
          ['lupper', 'cross'],
          ['jab', 'cross', 'lhook', 'rupper'],
          ['slip', 'cross', 'lhook'],
          ['slip', 'jab'],
        ])
        .slice();
      S.next = rg.range(1.8, 3.6);
      S.w = 0;
    }
    if (S.q.length) {
      S.w -= dt;
      if (S.w <= 0) {
        const p = S.q.shift();
        if (p === 'slip') {
          S.lean = 0.32;
          S.w = 0.3;
        } else {
          const k = v.k,
            cy = Math.cos(r.yaw),
            sy = Math.sin(r.yaw),
            up = p.includes('upper'),
            hk = p.includes('hook'),
            z = (hk ? 0.6 : up ? 0.52 : 0.92) * k,
            y = (up ? 1.42 : 1.53) * k;
          m.punch(p, 0, () => [r.x + sy * z, y, r.z + cy * z], 0.96, 0);
          this.au.whoosh({ by: { i: 0, root: r }, type: p, show: 1 }, this);
          S.w = p === 'jab' ? 0.24 : 0.3;
        }
      }
    }
    S.lean = Math.max(0, (S.lean || 0) - dt);
    m.leanT[0] = S.lean > 0 ? 0.8 * m.m : S.still ? 0 : Math.sin(S.t * 1.7) * 0.13;
    m.leanT[1] = S.lean > 0 ? 0.25 : 0;
    m.tired = 0.1;
    for (let n = dt; n > 0; n -= H) m.update(Math.min(H, n));
    const c = this.g.cam.position;
    v.lookAt = [c.x, c.y - 0.06, c.z];
    v.exT = { browDown: 0.34, squint: 0.14 };
    v.capsules();
    v.setCaps(v.caps.slice(0, 6).map(q => [q, 0.9]));
    v.sync(dt, null);
    const FC = this.g.M.floor.uniforms;
    let n = 0;
    for (const q of v.caps) {
      FC.uCaps.value[n * 2].set(q.a[0], q.a[1], q.a[2], q.r);
      FC.uCaps.value[n * 2 + 1].set(q.b[0], q.b[1], q.b[2], 1);
      n++;
    }
    FC.uN.value = n;
    const q = v.skel.pw[3];
    if (!D.shot)
      D.play(t => {
        const a = r0(T[1]) + Math.sin(t * 0.16) * 0.3,
          R = this.asp < 1 ? 3.15 : 2.75;
        return {
          p: new V3(T[0] + Math.sin(a) * R, 1.42, T[2] + Math.cos(a) * R),
          l: new V3(T[0], this.asp < 1 ? 1.22 : 1.3, T[2]),
          fov: S.still ? (this.asp < 1 ? 44 : 34) : (this.asp < 1 ? 38 : 30),
          aper: S.still ? 1.15 : .57,
          hand: 1,
          focus: S.still ? new V3(q[0], 1.3, q[2]) : new V3(...v.headPos()),
        };
      });
    D.update(dt || 1e-5, q, q, this.asp);
    const ar = this.ar;
    ar.exT = 0.18;
    ar.stT = 0;
    ar.ex.value.w = damp(ar.ex.value.w, 0.22, 2, dt);
    ar.update(dt || 1e-5, this.g.cam, D.focus);
    this.fx.step(dt);
    this.au.frame(dt, this);
    this.g.render(dt);
  }
  // ---- events from the simulation
  event(n, e) {
    const D = this.dir,
      au = this.au,
      ui = this.ui,
      ar = this.ar;
    ui.event(n, e, this);
    au.event(n, e, this);
    switch (n) {
      case 'throw':
        au.whoosh(e, this);
        {
          const v = this.v[e.by.i];
          v.exT = { ...v.exT };
        }
        break;
      case 'block': {
        const s = e.str;
        au.impact('block', e, this);
        this.v[e.by.i].gear.punch(e.by.mo.m > 0 ? e.h : 1 - e.h, 0.5 + s * 0.35);
        D.shake(0.05 + s * 0.06, e.dir);
        ar.exT = Math.max(ar.exT, 0.3);
        break;
      }
      case 'hit':
        this.onHit(e);
        break;
      case 'miss':
        if (e.near) au.play('crowd_ooh_s', e.dodged ? 0.35 : 0.12, 0);
        break;
      case 'rock':
        break;
      case 'knockdown': {
        D.shake(0.8, e.e.dir);
        this.slowmo(0.22, 0.85, 0.5);
        au.knockdown(e, this);
        ar.exT = 1;
        ar.stT = 1;
        this.flashT = 2.2;
        this.v[e.on.i].ko = 0.6;
        this.lastKD = this.rec.n;
        this.held = false;
        const o = e.on,
          c = [o.root.x, 0.8, o.root.z],
          az = D.az;
        if (!D.reduce)
          D.play(
            t => {
              const p = this.v[o.i].skel.pw,
                k = smooth(0.1, 1.15, t),
                hx = lerp(p[3][0], p[5][0], 0.4),
                hz = lerp(p[3][2], p[5][2], 0.4),
                hy = Math.max(0.32, lerp(p[3][1], p[5][1], 0.35)),
                R = lerp(4.3, 3.1, k) * (this.asp < 1 ? 1.12 : 1),
                q = az + 0.3 * k;
              void c;
              return {
                p: new V3(hx + Math.sin(q) * R, lerp(1.5, 0.85, k), hz + Math.cos(q) * R),
                l: new V3(hx, lerp(1.08, hy + 0.12, k), hz),
                fov: this.asp < 1 ? 46 : 36,
                aper: 1,
              };
            },
            1.9,
            0.35,
          );
        break;
      }
      case 'count':
        au.count(e.n, e.up);
        break;
      case 'rising':
        this.v[e.who.i].ko = 0;
        ar.stT = 0.8;
        au.play('crowd_rise', 0.8, 0);
        break;
      case 'risen':
        au.play('crowd_cheer', 0.8, 0);
        break;
      case 'boxon':
        au.voice('ref_box');
        break;
      case 'resume':
        D.stop();
        break;
      case 'bell':
        au.bell(e.n);
        ar.exT = e.end ? 0.7 : 0.8;
        if (e.end) for (const v of this.v) v.exT = {};
        break;
      case 'ten':
        au.play('clapper', 0.8, 0);
        break;
      case 'recover':
        break;
      case 'phase':
        this.onPhase(e.phase);
        break;
      case 'over':
        this.onOver(e);
        break;
    }
  }
  onHit(e) {
    const D = this.dir,
      au = this.au,
      ar = this.ar,
      s = e.str,
      d = e.on,
      v = this.v[d.i],
      w = this.v[e.by.i],
      head = e.where === 'head';
    au.impact(head ? 'head' : 'body', e, this);
    w.gear.punch(e.by.mo.m > 0 ? e.h : 1 - e.h, 0.55 + s * 0.5);
    const big = e.D > 11 || e.kd || e.rock;
    D.shake(0.07 + s * 0.16 + (big ? 0.12 : 0), e.dir);
    if (big) D.punch(0.35 + s * 0.3);
    v.pain = clamp(0.35 + s * 0.6);
    v.expr({ squint: 0.5 + s * 0.4, teeth: head ? 0.15 : 0.4, jaw: head ? 0.1 + s * 0.22 : 0.3, blow: head ? 0 : 0.5 });
    if (head) v.expr({ [e.dir[0] * v.skel.Rw[5][0] + e.dir[2] * v.skel.Rw[5][6] > 0 ? 'swR' : 'swL']: 0 });
    const cut = Math.max(d.cuts.L, d.cuts.R, d.nose * 0.7);
    if (e.kd || e.D > 11 || e.rock)
      ((this.lastHit = {
        by: e.by,
        on: e.on,
        type: e.type,
        h: e.h,
        D: e.D,
        str: s,
        where: e.where,
        cp: [...e.cp],
        dir: [...e.dir],
        kd: e.kd,
      }),
        (this.hitN = this.rec.n));
    const bl = head ? clamp(cut * 0.9 + (e.fp && e.fp.cut ? 0.8 : 0) + (d.sw.M > 0.5 ? 0.25 : 0)) : 0;
    if (head) this.fx.hit(e.cp, e.dir, clamp(s, 0.15, 1.7), clamp(0.25 + v.sweat * 0.9), bl);
    if (head && e.fp) {
      const p = e.fp.p,
        n = e.fp.n,
        r = lerp(0.022, 0.04, clamp(s)),
        R = v.skel.Rw[5],
        across = R[0] * e.dir[0] + R[3] * e.dir[1] + R[6] * e.dir[2],
        up = R[1] * e.dir[0] + R[4] * e.dir[1] + R[7] * e.dir[2];
      v.set.mark(
        'head',
        p,
        n,
        r,
        [0.045 + s * 0.075, 0.012 + s * 0.024, bl > 0.3 ? 0.12 + s * 0.12 : 0, 0.2],
        [0, across, up, 0],
      );
      if (e.fp.cut) this.openCut(v, e.fp.cut === 'L' ? 1 : -1, p[1] > 1.568);
      if (d.nose > 0.55 && !d.nb) {
        d.nb = 1;
        const q = this.rng.chance(0.5) ? 1 : -1;
        this.bleed(v, [q * 0.0072, 1.5272, 0.14], q * 0.3, 0.0012, 0.018, 0.2);
      }
      v.swell.L = clamp((d.sw.L - 0.25) * 1.2);
      v.swell.R = clamp((d.sw.R - 0.25) * 1.2);
      v.swell.M = clamp(d.sw.M - 0.3);
      if (bl > 0.4) {
        const gd = this.v[e.by.i].gear.dirt.value;
        gd.y = Math.min(0.7, gd.y + 0.03);
      }
    } else if (!head) {
      const S = v.skel,
        R = S.Rw[2],
        q = S.pw[2],
        k = S.k,
        dx = e.cp[0] - e.dir[0] * 0.12 - q[0],
        dy = e.cp[1] - q[1],
        dz = e.cp[2] - e.dir[2] * 0.12 - q[2];
      const loc = [
        (R[0] * dx + R[3] * dy + R[6] * dz) / k + S.h0[2][0],
        (R[1] * dx + R[4] * dy + R[7] * dz) / k + S.h0[2][1],
        (R[2] * dx + R[5] * dy + R[8] * dz) / k + S.h0[2][2],
      ];
      const l = Math.hypot(loc[0], loc[2] + 0.02) || 1,
        nx = loc[0] / l,
        nz = (loc[2] + 0.02) / l;
      v.set.mark('body', [nx * 0.135, loc[1], nz * 0.115 - 0.01], [nx, 0, nz], 0.05, [0.1 + s * 0.12, 0.01, 0, 0.2]);
    }
    ar.exT = Math.max(ar.exT, clamp(0.35 + s * 0.35 + (e.combo > 2 ? 0.15 : 0)));
    if (big) {
      ar.stT = Math.max(ar.stT, 0.45);
      this.flashT = Math.max(this.flashT || 0, 0.8);
    }
    if (e.rock && !this.slow) {
      this.slowmo(0.35, 0.3, 0.25);
      ar.stT = 1;
      ar.exT = 1;
    } else if (e.D > 14 && !this.slow && !e.kd) this.slowmo(0.45, 0.1, 0.12);
  }
  // a split eyebrow or cheekbone, with blood that starts to run
  openCut(v, q, brow) {
    const r = this.rng,
      at = brow ? [q * 0.0445, 1.5903, 0.112] : [q * 0.0525, 1.5475, 0.098],
      nrm = [q * 0.45, 0, 0.9];
    v.set.mark(
      'head',
      at,
      nrm,
      0.02,
      [0, 0, 1, 0],
      [1, brow ? -q * r.range(0.3, 0.55) : q * r.range(0.1, 0.5), r.range(0.007, 0.0105), 0],
    );
    this.bleed(
      v,
      [at[0] + q * 0.001, at[1] - 0.0005, at[2]],
      q,
      r.range(0.00125, 0.0016),
      brow ? r.range(0.1, 0.13) : 0.075,
      0.1,
    );
    this.bleed(
      v,
      [at[0] + q * 0.004, at[1] - 0.0015, at[2]],
      q * r.range(1.6, 2.1),
      0.001,
      brow ? r.range(0.035, 0.075) : 0.035,
      r.range(4, 9),
    );
  }
  bleed(v, p, side, w, max, wait) {
    v.bleeds.push({ p, side, w, max, len: 0, t: wait, seed: this.rng.range(1, 60) });
  }
  // blood creeps down the face while they box; the corner cleans it up and slows it down
  runBlood(v, dt, phase) {
    if (phase === 'fight' || phase === 'count')
      for (const f of v.bleeds) {
        f.t -= dt;
        if (f.t > 0 || f.len >= f.max) continue;
        f.t = this.rng.range(0.25, 0.9) + (f.len / f.max) * 0.6;
        f.len = Math.min(f.max, f.len + this.rng.range(0.003, 0.0095));
        v.set.mark('head', f.p, [Math.sign(f.side) * 0.45, 0, 0.9], f.w, [0, 0, 0.94, 0.5], [2, f.len, f.seed, f.side]);
      }
    else if (phase === 'corner') {
      v.towel = (v.towel || 0) - dt;
      if (v.towel > 0) return;
      v.towel = 0.35;
      this.tidy(v, 0.99, 0.74, 0.8);
    }
  }
  tidy(v, red, blood, wet) {
    v.set.wipe(red, 1, blood, wet);
    for (const f of v.bleeds)
      if (f.len) {
        f.len = 0;
        f.max = Math.max(0.014, f.max * 0.6);
        f.t = this.rng.range(12, 45);
      }
  }
  slowmo(s, hold, out) {
    if (this.dir.reduce) {
      s = Math.max(s, 0.6);
    }
    this.slow = { s, hold, out, t: 0 };
  }
  onPhase(p) {
    const D = this.dir,
      B_ = this.bout;
    if (p === 'intro') this.introCam();
    if (p === 'ready') {
      this.ui.round(B_.round);
      D.stop();
      D.snap = true;
      this.au.voice('round', this);
      this.ar.exT = 0.6;
      this.ar.stT = 0.2;
      for (const v of this.v) {
        v.ko = 0;
        v.exT = {};
        this.tidy(v, 0.9, 0.08, 0.5);
      }
    }
    if (p === 'fight') {
      D.stop();
    }
    if (p === 'roundEnd') {
      this.ar.stT = 0.3;
    }
    if (p === 'corner') this.cornerCam();
    if (p === 'count') {
      this.downT = 0;
    }
    if (p === 'decision') {
      this.ar.stT = 0.3;
      D.play(t => ({
        p: new V3(Math.sin(t * 0.05) * 0.6, 1.62, 4.4 - t * 0.06),
        l: new V3(0, this.asp < 1 ? 1.12 : 1.28, 0.2),
        fov: this.asp < 1 ? 55 : 30,
        aper: 0.8,
      }));
      const T = this.au.cards(B_.pending, this);
      if (T > 0) B_.o.decT = T;
    }
  }
  introCam() {
    const D = this.dir,
      f = this.f,
      port = () => this.asp < 1,
      P = this.au.introPlan(this) || [5, 9.5, 14, 16.5];
    let k = -1;
    this.bout.o.introT = P[3];
    this.au.introVoice(-1, this);
    D.play(t => {
      const T = (this.introT = t);
      if (T < P[0]) {
        const u = smooth(0, P[0], T);
        return {
          p: new V3(lerp(-7, -3, u), lerp(7.5, 3.2, u), lerp(11, 6.2, u)),
          l: new V3(0, lerp(2.6, 1, u), 0),
          fov: port() ? 60 : 42,
          aper: 0,
          hand: 0.2,
        };
      }
      const i = T < P[1] ? 0 : T < P[2] ? 1 : 2;
      if (i !== k) {
        k = i;
        D.cut();
        this.ui.intro(i, this);
        this.au.introVoice(i, this);
        if (i < 2) f[i].mo.setBase(i ? 'flex' : 'win1', 0.5);
        if (i > 0) f[i - 1].mo.setBase('loose', 0.6);
      }
      if (i < 2) {
        const r = f[i].root,
          q = ((T - P[i]) / (P[i + 1] - P[i])) * 4.5,
          a = r.yaw + (i ? -0.55 : 0.55) + q * (i ? 0.1 : -0.1),
          R = port() ? 2.5 : 2.15 - q * 0.05;
        return {
          p: new V3(r.x + Math.sin(a) * R, 1.42, r.z + Math.cos(a) * R),
          l: new V3(r.x, i ? 1.36 : 1.5, r.z),
          fov: port() ? 50 : i ? 36 : 40,
          aper: 1.1,
          hand: 1,
        };
      }
      return { p: new V3(0, 1.65, 5.6), l: new V3(0, 1.1, 0), fov: 34, aper: 0.6 };
    });
  }
  cornerCam() {
    const D = this.dir,
      f = this.f;
    let k = -1;
    const who = this.focusI ?? 0;
    D.play(t => {
      const i = t < 1.6 ? -1 : t < 5.4 ? who : 1 - who;
      if (i !== k) {
        k = i;
        if (t > 0.1) D.cut();
      }
      if (i < 0) {
        return {
          p: new V3(Math.sin(this.camAz0 || 0) * 5.4, 2.1, Math.cos(this.camAz0 || 0) * 5.4),
          l: new V3(0, 0.9, 0),
          fov: 38,
          aper: 0.3,
        };
      }
      const c = CORNER[i],
        a = c.yaw + (i ? -0.42 : 0.42) + Math.sin(t * 0.22) * 0.1,
        R = this.asp < 1 ? 2.7 : 2.25;
      return {
        p: new V3(c.x + Math.sin(a) * R, 1.28, c.z + Math.cos(a) * R),
        l: new V3(c.x, 1.02, c.z),
        fov: this.asp < 1 ? 44 : 34,
        aper: 1.1,
        hand: 1,
      };
    });
    this.camAz0 = D.az;
  }
  onOver(e) {
    const D = this.dir,
      au = this.au;
    this.ar.exT = 1;
    this.ar.stT = 1;
    this.flashT = 6;
    if (e.how === 'DEC') {
      au.official(e, this);
      au.play('crowd_roar', 1, e.win >= 0 ? 0.5 : 0);
      const w = e.win >= 0 ? this.f[e.win] : null;
      if (w)
        D.play(t => {
          const r = w.root,
            a = r.yaw + 0.3 * Math.cos(t * 0.14);
          return {
            p: new V3(r.x + Math.sin(a) * 2.9, 1.5, r.z + Math.cos(a) * 2.9),
            l: new V3(r.x * 0.6, 1.48, r.z),
            fov: this.asp < 1 ? 50 : 38,
            aper: 0.8,
            hand: 1,
          };
        });
    } else {
      au.bell(5);
      au.play('crowd_roar', 1, 0);
      au.play('air_horn', 0.4, 0.9);
      this.replayAt = e.how === 'KO' || e.how === 'TKO' ? 3.2 : 0;
      const w = this.f[e.win];
      this.wCam = () => {
        au.official(e, this);
        D.play(t => {
          const r = w.root,
            a = r.yaw + 0.55 * Math.cos(t * 0.16);
          return {
            p: new V3(r.x + Math.sin(a) * 2.7, 1.25, r.z + Math.cos(a) * 2.7),
            l: new V3(r.x, 1.53, r.z),
            fov: this.asp < 1 ? 50 : 39,
            aper: 0.9,
            hand: 1,
          };
        });
      };
      if (!this.replayAt) this.wCam();
      else {
        const o = this.f[e.lose];
        D.play(
          t => {
            const p = this.v[o.i].skel.pw[3],
              a = D.az + 0.5 + 0.5 * Math.sin(t * 0.12);
            return {
              p: new V3(p[0] + Math.sin(a) * 3.0, 1.35, p[2] + Math.cos(a) * 3.0),
              l: new V3(p[0], 0.55, p[2]),
              fov: this.asp < 1 ? 50 : 38,
              aper: 0.7,
              hand: 1,
            };
          },
          9e9,
          0.6,
        );
      }
    }
    this.ui.over(e, this);
  }
  startReplay() {
    const R = this.rec,
      kd = this.held && this.f[this.bout.result.lose]?.state === 'down';
    if (!R || this.bout.result.win < 0 || !(kd || (this.hitN && R.n - this.hitN < R.cap - 80))) {
      this.wCam && this.wCam();
      this.ui.replay(false);
      return;
    }
    R.useK = kd;
    this.fx.clear();
    const c = kd ? this.lastKD : this.hitN,
      L = this.f[this.bout.result.lose],
      W = this.f[this.bout.result.win];
    this.rep = { a: Math.max(0, c - 66), b: Math.min(R.n - 1, c + 100), f: Math.max(0, c - 66), pass: 0, c };
    this.ui.replay(true);
    this.au.booth?.replay?.();
    const ax = L.root,
      sd = this.dir.az;
    const mid = R.mid(c);
    const port = this.asp < 1,
      d0 = port ? 2.95 : 2.35,
      d1 = port ? 3.2 : 2.7,
      z0 = this.clearAngle(
        c,
        mid,
        d0,
        port ? [0.65, -0.65, 0.5, -0.5, 0.85, -0.85, 1.1, -1.1] : [1.15, -1.15, 1.35, -1.35, 0.92, -0.92, 1.7, -1.7],
        L.i,
      ),
      k0 = Math.sign(this.zOff),
      z1 = this.clearAngle(
        c,
        mid,
        d1,
        (port ? [0.7, 0.5, 2.4, 0.9, 2.6] : [1.3, 1.6, 1.0, 2.0, 2.3]).map(v => -v * k0),
        L.i,
      );
    void sd;
    const shots = [
      t => ({
        p: new V3(mid[0] + Math.sin(z0) * d0, 1.22, mid[2] + Math.cos(z0) * d0),
        l: new V3(mid[0], 1.32 - 0.55 * smooth(c - 6, c + 60, this.rep.f), mid[2]),
        fov: this.asp < 1 ? 50 : 38,
        aper: 1.1,
      }),
      t => ({
        p: new V3(mid[0] + Math.sin(z1 + t * 0.03) * d1, 2.2, mid[2] + Math.cos(z1 + t * 0.03) * d1),
        l: new V3(mid[0], 1.1 - 0.5 * smooth(c, c + 60, this.rep.f), mid[2]),
        fov: this.asp < 1 ? 50 : 38,
        aper: 0.8,
      }),
    ];
    void ax;
    void W;
    this.repShots = shots;
    this.dir.play(shots[0]);
    this.snapVis = true;
  }
  clearAngle(c, mid, dist, opts, loser) {
    // angles are measured from the loser's line of sight to the winner; take the first one the referee is not standing in
    const R = this.rec,
      w = 24 * 7,
      d = R.src,
      at = (f, i) => {
        const o = R.at(f) + i * w + 25;
        return [d[o], d[o + 2]];
      },
      lo = at(c - 6, loser),
      wi = at(c - 6, 1 - loser),
      base = Math.atan2(wi[0] - lo[0], wi[1] - lo[1]);
    let best = opts[0],
      low = 1e9;
    opts.forEach((off, k) => {
      const az = base + off,
        cx = mid[0] + Math.sin(az) * dist,
        cz = mid[2] + Math.cos(az) * dist,
        vx = (mid[0] - cx) / dist,
        vz = (mid[2] - cz) / dist;
      let s = k * 0.05;
      for (const f of [-50, -25, 0, 30, 70]) {
        const z = at(c + f, 2),
          dep = (z[0] - cx) * vx + (z[1] - cz) * vz,
          side = Math.abs((z[0] - cx) * vz - (z[1] - cz) * vx),
          dn = Math.min(
            ...[0, 1].map(i => {
              const q = at(c + f, i);
              return (q[0] - cx) * vx + (q[1] - cz) * vz;
            }),
          );
        if (dep > -0.3 && dep < dn + 0.2 && side < 0.5 + Math.max(0, dep) * 0.55) s += 1;
      }
      if (s < low) {
        low = s;
        best = off;
      }
    });
    this.zOff = best;
    return base + best;
  }
  endReplay() {
    if (!this.rep) return;
    this.rep = null;
    this.ui.replay(false);
    this.wCam && this.wCam();
    this.dir.cut();
    this.snapVis = true;
    this.fx.clear();
    this.rec.useK = false;
    this.rec.apply(this.rec.n - 1);
    this.reGear = true;
  }
  stepReplay(dt) {
    const r = this.rep,
      R = this.rec;
    const near = Math.abs(r.f - r.c + 4) < 14;
    r.f += dt * 60 * (near ? 0.22 : 0.62);
    if (r.f >= r.b) {
      r.pass++;
      if (r.pass > 1) {
        this.endReplay();
        return;
      }
      r.f = r.a;
      this.fx.clear();
      this.dir.play(this.repShots[r.pass]);
      this.reGear = true;
      this.snapVis = true;
    }
    R.apply(r.f);
    if (r.lf !== undefined && r.lf < r.c && r.f >= r.c && this.lastHit) {
      const e = this.lastHit;
      this.fx.hit(e.cp, e.dir, clamp(e.str, 0.6, 1.6), 1, e.bl || 0);
      this.au.impact('head', e, this);
    }
    r.lf = r.f;
  }
  // ---- frame
  input() {
    for (let i = 0; i < 2; i++) if (this.hum[i]) this.hum[i].apply(this.f[i], this.dir, this.bout);
  }
  frame(rdt) {
    const g = this.g,
      D = this.dir,
      B0 = this.bout;
    this.asp = g.w / g.h;
    let dt = Math.min(rdt, 0.05);
    if (this.sv) {
      this.showFrame(dt);
      return;
    }
    if (!B0) return;
    if (this.pause) dt = 0;
    if (this.slow) {
      const s = this.slow;
      s.t += dt;
      if (s.t > s.hold + s.out) this.slow = null;
      else this.ts = lerp(s.s, 1, smooth(s.hold, s.hold + s.out, s.t));
    }
    if (!this.slow) this.ts = damp(this.ts, 1, 14, dt);
    const st = dt * this.ts;
    this.t += dt;
    if (this.replayAt > 0 && dt > 0 && !this.rep) {
      this.replayAt -= dt;
      if (this.replayAt <= 0) this.startReplay();
    }
    if (this.rep) this.stepReplay(dt);
    else {
      B0.cam[0] = D.dirX || 0;
      B0.cam[1] = D.dirZ || 1;
      if (dt > 0) this.input();
      this.acc += st;
      let n = 0;
      while (this.acc >= H && n < 12) {
        this.acc -= H;
        B0.step(H);
        n++;
        this.rec.tick(H);
      }
      if (this.lastKD && !this.held && this.rec.n >= this.lastKD + 101) {
        this.rec.hold(this.lastKD - 66, this.lastKD + 100);
        this.held = true;
      }
      if (n >= 12) this.acc = 0;
    }
    const sd = this.rep ? dt * 0.4 : st;
    this.fx.step(sd);
    const [a, b] = this.v;
    if (sd > 0 || !this.synced) {
      if (this.reGear) {
        this.reGear = false;
        for (const v of this.v) for (let i = 0; i < 12; i++) v.gear.update(1 / 60);
      }
      a.sync(sd, b, this.rep ? this.rec.angles[0] : undefined);
      b.sync(sd, a, this.rep ? this.rec.angles[1] : undefined);
      this.refV.lookAt = B0.down ? this.v[B0.down.i].headPos() : a.headPos();
      this.refV.sync(sd);
      this.synced = true;
    }
    this.state(dt);
    this.occl();
    const pa = a.skel.pw[3],
      pb = b.skel.pw[3];
    D.fav = this.focusI;
    D.update(dt || 1e-5, pa, pb, this.asp);
    this.clearView(rdt);
    const ar = this.ar;
    ar.exT = Math.max(this.base, ar.exT - dt * 0.22);
    ar.stT = Math.max(B0.phase === 'over' ? 0.75 : 0, ar.stT - dt * 0.16);
    this.flashT = Math.max(0, (this.flashT || 0) - dt);
    ar.ex.value.w = damp(ar.ex.value.w, clamp(this.flashT) * 1 + 0.05 + (B0.phase === 'intro' ? 0.5 : 0), 3, dt);
    ar.update(dt || 1e-5, g.cam, D.focus);
    this.au.frame(dt, this);
    this.ui.frame(dt, this);
    g.render(dt);
  }
  clearView(dt) {
    // fade the referee while he stands between the lens and either boxer
    const c = this.g.cam.position,
      r = this.refV,
      m = r.mo.root;
    let hide = 0;
    for (const v of this.v) {
      const p = v.skel.pw[3],
        dx = p[0] - c.x,
        dz = p[2] - c.z,
        L = dx * dx + dz * dz || 1,
        t = ((m.x - c.x) * dx + (m.z - c.z) * dz) / L;
      if (t < -0.05 || t > 0.9) continue;
      const s = Math.hypot(m.x - c.x - dx * t, m.z - c.z - dz * t),
        w = 0.3 + 0.42 * Math.max(t, 0.3);
      hide = Math.max(hide, 1 - smooth(w, w + 0.22, s));
    }
    r.vis.value = this.snapVis ? 1 - hide : damp(r.vis.value, 1 - hide, hide > 1 - r.vis.value ? 14 : 6, Math.min(dt, 0.05));
    this.snapVis = false;
    if (r.shg.visible) r.grp.visible = r.vis.value > 0.05;
  }
  state(dt) {
    // slow changes: sweat, fatigue, expression by situation, dripping blood
    const B0 = this.bout;
    this.base = B0.phase === 'fight' ? 0.22 : B0.phase === 'corner' ? 0.1 : 0.2;
    for (let i = 0; i < 2; i++) {
      const f = this.f[i],
        v = this.v[i];
      const work = B0.phase === 'fight' ? 0.0075 + (1 - f.sta / 100) * 0.012 : B0.phase === 'corner' ? -0.012 : 0;
      v.sweat = clamp(v.sweat + work * dt, 0.1, 1);
      v.flush = clamp(0.08 + (1 - f.sta / 100) * 0.55 + v.sweat * 0.25);
      v.ko = f.state === 'down' ? (f.koed ? 1 : 0.55) : damp(v.ko, 0, 3, dt);
      if (f.rock > 0) v.exT = { jaw: 0.28, browUp: 0.3, browDown: 0 };
      else if (f.state === 'fight') v.exT = {};
      else if (B0.phase === 'over' && B0.result && B0.result.win === i)
        v.exT = { jaw: 0.5, teeth: 0.55, browUp: 0.3, browDown: 0 };
      else if (f.state === 'wait') v.exT = { browDown: 0.35 };
      v.gear.dirt.value.x = 0.3 + v.sweat * 0.3;
      this.runBlood(v, dt, B0.phase);
      const cu = Math.max(f.cuts.L, f.cuts.R);
      if (cu > 0.4 && B0.phase === 'fight') {
        f.dr = (f.dr || 0) - dt;
        if (f.dr <= 0) {
          f.dr = this.rng.range(0.5, 1.6);
          const h = v.headPos(),
            R = v.skel.Rw[5];
          this.fx.drip([h[0] + R[2] * 0.1, h[1] - 0.06, h[2] + R[8] * 0.1], 1);
        }
      }
      v.lookAt = null;
      if (B0.phase === 'corner' || B0.phase === 'decision' || B0.phase === 'over' || B0.phase === 'intro') {
        const c = this.g.cam.position;
        v.lookAt = B0.phase === 'corner' ? [0, 1.2, 0] : [c.x, c.y, c.z];
      }
    }
  }
  occl() {
    const FC = this.g.M.floor.uniforms,
      L = [...this.v, this.refV];
    let n = 0;
    for (const f of L) f.capsules();
    const [a, b] = this.v,
      r = this.refV;
    a.setCaps([...a.caps.slice(0, 6).map(c => [c, 0.9]), ...[...b.caps.slice(0, 6), b.caps[8], b.caps[6]].map(c => [c, 0.9])]);
    b.setCaps([...b.caps.slice(0, 6).map(c => [c, 0.9]), ...[...a.caps.slice(0, 6), a.caps[8], a.caps[6]].map(c => [c, 0.9])]);
    r.setCaps(r.caps.slice(0, 6).map(c => [c, 0.8]));
    for (const f of L)
      for (const i of f === r ? CAP_REF : CAP_ALL) {
        const c = f.caps[i];
        FC.uCaps.value[n * 2].set(c.a[0], c.a[1], c.a[2], c.r);
        FC.uCaps.value[n * 2 + 1].set(c.b[0], c.b[1], c.b[2], 1);
        n++;
      }
    FC.uN.value = n;
  }
}
const r0 = a => a;
export class Recorder {
  // rolling pose history for replays: 60 Hz, 9 s
  constructor(S, fighters) {
    this.S = S;
    this.fighters = fighters;
    this.angles = fighters.map(() => new Float32Array(2));
    this.cap = 540;
    this.w = 24 * 7 * S.length + 2 * fighters.length;
    this.d = new Float32Array(this.cap * this.w);
    this.n = 0;
    this.t = 0;
  }
  tick(dt) {
    this.t += dt;
    if (this.t < 1 / 60 - 1e-6) return;
    this.t -= 1 / 60;
    const o = (this.n % this.cap) * this.w;
    let i = o;
    for (const s of this.S)
      for (let b = 0; b < 24; b++) {
        const u = s.uni,
          q = b * 16 + 12,
          p = s.pw[b];
        this.d[i++] = u[q];
        this.d[i++] = u[q + 1];
        this.d[i++] = u[q + 2];
        this.d[i++] = u[q + 3];
        this.d[i++] = p[0];
        this.d[i++] = p[1];
        this.d[i++] = p[2];
      }
    for (const fighter of this.fighters) {
      fighter.armView.sample(fighter.mo, this.d, i);
      i += 2;
    }
    this.n++;
  }
  hold(a, b) {
    a = Math.max(0, a);
    this.ka = a;
    this.kb = b;
    const K = (this.K = new Float32Array((b - a + 1) * this.w));
    for (let f = a; f <= b; f++) {
      const o = (f % this.cap) * this.w;
      K.set(this.d.subarray(o, o + this.w), (f - a) * this.w);
    }
  }
  get src() {
    return this.useK ? this.K : this.d;
  }
  at(f) {
    if (this.useK) return Math.floor(clamp(f, this.ka, this.kb) - this.ka) * this.w;
    return (Math.floor(clamp(f, Math.max(0, this.n - this.cap), this.n - 1)) % this.cap) * this.w;
  }
  mid(f) {
    const o = this.at(f),
      w = 24 * 7,
      d = this.src,
      c = 3 * 7;
    return [(d[o + c + 4] + d[o + w + c + 4]) / 2, 1.2, (d[o + c + 6] + d[o + w + c + 6]) / 2];
  }
  apply(f) {
    const a = this.at(f),
      b = this.at(f + 1),
      t = f - Math.floor(f),
      d = this.src;
    let i = 0;
    for (const s of this.S) {
      for (let k = 0; k < 24; k++, i += 7) {
        let x = d[a + i],
          y = d[a + i + 1],
          z = d[a + i + 2],
          w = d[a + i + 3];
        const X = d[b + i],
          Y = d[b + i + 1],
          Z = d[b + i + 2],
          W = d[b + i + 3],
          g = x * X + y * Y + z * Z + w * W < 0 ? -1 : 1;
        x += (X * g - x) * t;
        y += (Y * g - y) * t;
        z += (Z * g - z) * t;
        w += (W * g - w) * t;
        const l = 1 / Math.hypot(x, y, z, w);
        x *= l;
        y *= l;
        z *= l;
        w *= l;
        const R = s.Rw[k];
        R[0] = 1 - 2 * (y * y + z * z);
        R[1] = 2 * (x * y - z * w);
        R[2] = 2 * (x * z + y * w);
        R[3] = 2 * (x * y + z * w);
        R[4] = 1 - 2 * (x * x + z * z);
        R[5] = 2 * (y * z - x * w);
        R[6] = 2 * (x * z - y * w);
        R[7] = 2 * (y * z + x * w);
        R[8] = 1 - 2 * (x * x + y * y);
        for (let j = 0; j < 3; j++) s.pw[k][j] = lerp(d[a + i + 4 + j], d[b + i + 4 + j], t);
      }
      s.pack();
    }
    for (const pair of this.angles)
      for (let j = 0; j < 2; j++, i++) pair[j] = d[a + i] + wrap(d[b + i] - d[a + i]) * t;
  }
}
void POSE;
void B;
void wrap;
