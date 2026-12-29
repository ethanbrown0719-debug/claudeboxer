// Boxer motion: stance, planted footwork, kinetic-chain punches, head movement, blocks, spring reactions.
// Everything is authored for an orthodox boxer in a local frame (x toward the lead side); southpaws are mirrored at the end.
import { clamp, lerp, smooth, Spring, noise1, wrap } from './core.js';
import { C, newPose, mirrorPose, B } from './rig.js';
import { POSE } from './poses.js';
const V = (...a) => new Float32Array(a.length ? a : 3),
  ph = (t, a, b) => clamp((t - a) / (b - a)),
  ss = x => x * x * (3 - 2 * x),
  sss = x => x * x * x * (x * (x * 6 - 15) + 10);
// load / drive amplitudes per channel, hand path arc, elbow swivel, forearm twist
const D = o => {
  const r = [];
  for (const k in o) {
    if (Array.isArray(o[k])) o[k].forEach((v, i) => r.push([C[k] + i, v]));
    else r.push([C[k], o[k]]);
  }
  return r;
};
export const PUNCH = {
  jab: {
    h: 0,
    th: 0.15,
    tr: 0.27,
    ld: D({ syaw: 0.06, pz: -0.012, eL: -0.1 }),
    dr: D({
      syaw: -0.32,
      pyaw: -0.14,
      spit: 0.05,
      pz: 0.07,
      px: 0.012,
      py: -0.016,
      cLp: 0.42,
      cLr: 0.2,
      hpit: 0.05,
      hrol: 0.05,
      fRh: 0.22,
      hR: [0.018, 0.03, -0.012],
    }),
    arc: [0.015, -0.025, 0],
    lo: [0, -0.01, -0.035],
    el: 0.3,
    tw: 1.45,
    fd: [0, 0, 1],
    cost: 2.1,
    dmg: 5.5,
    vr: 7.0,
    reach: 1.12,
    name: 'Jab',
  },
  cross: {
    h: 1,
    th: 0.195,
    tr: 0.34,
    ld: D({ pyaw: -0.1, syaw: -0.12, py: -0.022, pz: -0.03 }),
    dr: D({
      pyaw: 0.74,
      syaw: 0.64,
      spit: 0.1,
      px: 0.05,
      pz: 0.1,
      py: -0.03,
      srol: -0.06,
      cRp: 0.52,
      cRr: 0.22,
      hpit: 0.05,
      hrol: -0.07,
      fRy: 0.64,
      fRh: 0.42,
      kR: -0.25,
      hL: [0.005, 0.035, -0.085],
      eL: 0.15,
    }),
    arc: [-0.02, -0.02, 0],
    lo: [0, -0.012, -0.03],
    el: 0.3,
    tw: 1.45,
    fd: [0, 0, 1],
    cost: 3.8,
    dmg: 11,
    vr: 7.4,
    reach: 1.13,
    name: 'Cross',
  },
  lhook: {
    h: 0,
    th: 0.205,
    tr: 0.34,
    ld: D({ pyaw: 0.24, syaw: 0.32, px: 0.05, py: -0.035, srol: -0.09 }),
    dr: D({
      pyaw: -0.24,
      syaw: -0.3,
      px: 0.085,
      pz: 0.05,
      srol: 0.05,
      fLy: -0.6,
      fLh: 0.46,
      kL: -0.35,
      cLp: 0.3,
      cLr: 0.26,
      hrol: 0.07,
      hR: [0.02, 0.035, -0.01],
    }),
    arc: [0.26, -0.01, -0.02],
    lo: [0.15, -0.04, -0.1],
    el: 1.42,
    tw: 0.95,
    fd: [-0.8, 0, 0.6],
    cost: 4.2,
    dmg: 10.6,
    vr: 6.9,
    reach: 0.92,
    name: 'Lead hook',
  },
  rhook: {
    h: 1,
    th: 0.22,
    tr: 0.36,
    ld: D({ pyaw: -0.16, syaw: -0.22, px: -0.04, py: -0.03, srol: 0.07 }),
    dr: D({
      pyaw: 0.74,
      syaw: 0.88,
      px: 0.05,
      pz: 0.07,
      srol: -0.06,
      fRy: 0.64,
      fRh: 0.42,
      kR: -0.25,
      cRp: 0.34,
      cRr: 0.26,
      hrol: -0.07,
      hL: [0.005, 0.04, -0.09],
    }),
    arc: [-0.31, 0.0, -0.02],
    lo: [-0.14, -0.035, -0.1],
    el: 1.36,
    tw: 0.95,
    fd: [0.8, 0, 0.6],
    cost: 4.6,
    dmg: 11.8,
    vr: 8.0,
    reach: 0.94,
    name: 'Rear hook',
  },
  lupper: {
    h: 0,
    th: 0.215,
    tr: 0.35,
    ld: D({ pyaw: 0.16, syaw: 0.26, srol: -0.2, py: -0.085, spit: 0.1, px: 0.045 }),
    dr: D({
      pyaw: -0.26,
      syaw: -0.42,
      py: 0.035,
      spit: -0.09,
      srol: 0.1,
      cLr: 0.22,
      cLp: 0.18,
      fLh: 0.28,
      hR: [0.02, 0.035, -0.01],
    }),
    arc: [0.03, -0.3, 0.02],
    lo: [0.02, -0.2, -0.1],
    el: -0.05,
    tw: -0.95,
    fd: [0, 0.82, 0.57],
    cost: 4.4,
    dmg: 11.2,
    vr: 7.2,
    reach: 0.88,
    name: 'Lead uppercut',
  },
  rupper: {
    h: 1,
    th: 0.23,
    tr: 0.37,
    ld: D({ pyaw: -0.12, syaw: -0.22, srol: 0.22, py: -0.095, spit: 0.12, px: -0.04 }),
    dr: D({
      pyaw: 0.64,
      syaw: 0.62,
      py: 0.035,
      spit: -0.08,
      srol: -0.08,
      px: 0.04,
      pz: 0.07,
      fRy: 0.56,
      fRh: 0.45,
      kR: -0.25,
      cRr: 0.22,
      cRp: 0.24,
      hL: [0.005, 0.035, -0.085],
    }),
    arc: [-0.02, -0.32, 0.02],
    lo: [-0.02, -0.21, -0.09],
    el: -0.05,
    tw: -0.95,
    fd: [0, 0.82, 0.57],
    cost: 4.8,
    dmg: 12.6,
    vr: 7.4,
    reach: 0.9,
    name: 'Rear uppercut',
  },
  over: {
    h: 1,
    th: 0.285,
    tr: 0.42,
    ld: D({ pyaw: -0.2, syaw: -0.26, py: -0.05, pz: -0.04, srol: 0.1 }),
    dr: D({
      pyaw: 0.78,
      syaw: 0.82,
      spit: 0.24,
      srol: -0.22,
      px: 0.08,
      pz: 0.12,
      py: -0.07,
      fRy: 0.64,
      fRh: 0.46,
      kR: -0.25,
      cRp: 0.45,
      cRr: 0.32,
      hL: [0.005, 0.04, -0.09],
    }),
    arc: [-0.17, 0.22, -0.02],
    lo: [-0.05, 0.0, -0.1],
    el: 1.05,
    tw: 1.3,
    fd: [0.22, -0.42, 0.88],
    cost: 6.2,
    dmg: 17.5,
    vr: 6.4,
    reach: 1.08,
    name: 'Overhand',
  },
};
const BODYD = {
  jab: D({ py: -0.17, spit: 0.26, pz: 0.03 }),
  cross: D({ py: -0.18, spit: 0.27, pz: 0.03 }),
  lhook: D({ py: -0.15, srol: -0.13, spit: 0.2 }),
  rhook: D({ py: -0.15, srol: 0.12, spit: 0.2 }),
  lupper: D({ py: -0.1, spit: 0.1 }),
  rupper: D({ py: -0.1, spit: 0.1 }),
  over: D({ py: -0.12, spit: 0.16 }),
};
export class Motion {
  constructor(skel, opt = {}) {
    this.S = skel;
    this.k = skel.k;
    this.P = newPose();
    this.G = POSE.guard.P.slice();
    this.g0 = this.G.slice();
    this.g1 = POSE.guard;
    this.gT = 1;
    this.gD = 1;
    this.st = { ...POSE.guard.st };
    this.s0 = { ...this.st, L: [...this.st.L], R: [...this.st.R] };
    this.Q = newPose();
    this.m = opt.southpaw ? -1 : 1;
    this.root = { x: 0, z: 0, yaw: 0, y: 0 };
    this.vx = 0;
    this.vz = 0;
    this.t = opt.seed || 0;
    this.seed = (opt.seed || 1) * 13.7;
    this.act = null;
    this.carry = newPose();
    this.del = newPose();
    this.hand = [this.newHand(), this.newHand()];
    this.hp = [
      { x: V(), v: V() },
      { x: V(), v: V() },
    ];
    this.rag = null;
    this.ragW = 0;
    this.ragD = 0.9;
    this.tired = 0;
    this.block = 0;
    this.blockT = 0;
    this.low = 0;
    this.lowT = 0;
    this.lean = [0, 0];
    this.leanT = [0, 0];
    this.lv = [0, 0];
    this.rock = 0;
    this.hurtBody = 0;
    this.guardDrop = 0;
    this.styleP = newPose();
    this.fwd = 0;
    const s = (k, z) => new Spring(k, z);
    this.sp = {
      hy: s(150, 0.34),
      hp: s(150, 0.36),
      hr: s(150, 0.36),
      ty: s(95, 0.5),
      tp: s(95, 0.52),
      tr: s(95, 0.5),
      px: s(70, 0.6),
      pz: s(70, 0.6),
      py: s(110, 0.5),
      bl: s(260, 0.55),
      bz: s(260, 0.55),
      gx: s(120, 0.6),
      gy: s(90, 0.55),
    };
    this.feet = [this.newFoot(), this.newFoot()];
    this.shake = 0;
    this.pose2 = null;
    this.poseW = 0;
    this.moveAmt = 0;
    this.bounce = 1;
    this.plant();
  }
  newHand() {
    return { a: null, t: 0, w: 0, p: V(), from: V(), tgt: V(), cor: V(), el: 0, tw: 0, hit: false, stop: 0, fc: V() };
  }
  newFoot() {
    return { x: 0, z: 0, yaw: 0, st: 0, t: 1, d: 0.2, fx: 0, fz: 0, fy: 0, h: 0, up: 0 };
  }
  setBase(n, d = 0.35) {
    const b = typeof n === 'string' ? POSE[n] : n;
    if (this.g1 === b) return;
    this.g0.set(this.G);
    this.s0 = { ...this.st, L: [...this.st.L], R: [...this.st.R] };
    this.g1 = b;
    this.gT = 0;
    this.gD = d;
    if (d <= 0) {
      this.gT = 1;
      this.G.set(b.P);
      if (b.st) this.st = { ...b.st, L: [...b.st.L], R: [...b.st.R] };
    }
  }
  stepBase(dt) {
    if (this.gT >= 1) return;
    this.gT = Math.min(1, this.gT + dt / this.gD);
    const e = ss(this.gT),
      a = this.g0,
      b = this.g1.P;
    for (let i = 0; i < C.N; i++) this.G[i] = a[i] + (b[i] - a[i]) * e;
    const t = this.g1.st;
    if (t) {
      const s = this.s0,
        o = this.st;
      for (const n of ['yL', 'yR', 'thr', 'thr0', 'dur', 'lift', 'lead']) o[n] = lerp(s[n], t[n], e);
      for (const n of ['L', 'R']) for (let i = 0; i < 2; i++) o[n][i] = lerp(s[n][i], t[n][i], e);
      o.walk = t.walk ? e : (s.walk || 0) * (1 - e);
      o.box = t.box;
    }
  }
  get boxing() {
    return this.g1.st && this.g1.st.box;
  }
  // local (orthodox authored) <-> world
  toWorld(o, x, y, z) {
    const c = Math.cos(this.root.yaw),
      s = Math.sin(this.root.yaw),
      X = x * this.m;
    o[0] = c * X + s * z + this.root.x;
    o[1] = y + (this.root.y || 0);
    o[2] = -s * X + c * z + this.root.z;
    return o;
  }
  toLocal(o, w) {
    const c = Math.cos(this.root.yaw),
      s = Math.sin(this.root.yaw),
      dx = w[0] - this.root.x,
      dz = w[2] - this.root.z;
    o[0] = (c * dx - s * dz) * this.m;
    o[1] = w[1] - (this.root.y || 0);
    o[2] = s * dx + c * dz;
    return o;
  }
  plant() {
    for (let i = 0; i < 2; i++) {
      const f = this.feet[i],
        d = this.desired(i, 0);
      f.x = d[0];
      f.z = d[2];
      f.yaw = this.footYaw(i);
      f.t = 1;
      f.up = 0;
    }
  }
  footYaw(i) {
    return this.root.yaw + (i ? this.st.yR : this.st.yL) * this.m;
  }
  desired(i, lead) {
    const s = i ? this.st.R : this.st.L,
      w = 1 + this.rock * 0.18,
      o = this._d || (this._d = V());
    this.toWorld(o, s[0] * this.k * w, 0, s[1] * this.k);
    o[0] += this.vx * lead;
    o[2] += this.vz * lead;
    return o;
  }
  // ---- actions
  canPunch(h) {
    const H = this.hand[h];
    return !H.a || H.t > H.a.th * H.ts + 0.085;
  }
  punch(type, body, tgt, speed = 1, power = 0) {
    // tgt: function -> world contact point
    const a = PUNCH[type],
      H = this.hand[a.h],
      ts = (1 / speed) * (1 + power * 0.22);
    H.a = a;
    H.t = 0;
    H.ts = ts;
    H.body = body;
    H.fn = tgt;
    H.hit = false;
    H.done = false;
    H.stop = 0;
    H.cor.fill(0);
    H.power = power;
    const g = a.h ? this.S.hg[this.m > 0 ? 'R' : 'L'] : this.S.hg[this.m > 0 ? 'L' : 'R'];
    if (H.w > 0.02) H.from.set(H.p);
    else {
      H.from[0] = g[0] * this.m;
      H.from[1] = g[1];
      H.from[2] = g[2];
    }
    this.updTgt(H, 1);
    this.carry.set(this.del);
    this.cT = 0;
    H.hold = false;
    H.ch = 0;
    const near = smooth(0.5, 0.84, Math.hypot(H.tgt[0], H.tgt[2]) / this.k);
    /* short range, short turn: the shoulders cannot swing past a man standing chest to chest */ this.act = {
      a,
      t: 0,
      ts,
      body,
      type,
      power,
      H,
      amp: lerp(type === 'jab' ? 0.8 : 0.62, 1, near),
    };
    return H;
  }
  contact(H, dir, follow) {
    H.done = true;
    H.stop = 1;
    H.t = Math.max(H.t, H.a.th * H.ts);
    H.pk = H.pk || V();
    H.pk.set(H.p);
    const c = Math.cos(this.root.yaw),
      s = Math.sin(this.root.yaw);
    H.fw = [(c * dir[0] - s * dir[2]) * this.m * follow, dir[1] * follow, (s * dir[0] + c * dir[2]) * follow];
    if (this.act && this.act.H === H) this.act.t = Math.max(this.act.t, H.t);
  }
  feint(type) {
    const a = PUNCH[type];
    this.carry.set(this.del);
    this.cT = 0;
    this.act = { a, t: 0, ts: 1, body: 0, type, power: 0, feint: true };
  }
  updTgt(H, k) {
    const w = H.fn();
    const l = this._l || (this._l = V());
    this.toLocal(l, w);
    for (let i = 0; i < 3; i++) H.tgt[i] += (l[i] - H.tgt[i]) * k;
  }
  hitReact(dir, str, body, side) {
    // dir: world unit vector the glove travels, str ~0..1.6
    const c = Math.cos(this.root.yaw),
      s = Math.sin(this.root.yaw),
      dx = (c * dir[0] - s * dir[2]) * this.m,
      dz = s * dir[0] + c * dir[2],
      dy = dir[1],
      q = this.sp,
      r = str;
    if (body) {
      q.tp.kick(3.6 * r + 1.2 * -dz * r);
      q.tr.kick(-dx * 3.4 * r);
      q.py.kick(-0.75 * r);
      q.pz.kick(dz * 0.85 * r);
      q.px.kick(dx * 0.7 * r);
      q.hp.kick(2.0 * r);
      q.gy.kick(-1.6 * r);
      this.hurtBody = Math.min(1, this.hurtBody + r * 0.5);
    } else {
      q.hy.kick(dx * 13 * r + side * 2.2 * r);
      q.hp.kick(dz * 11.5 * r - Math.max(0, dy) * 13 * r);
      q.hr.kick(-dx * 9.5 * r);
      q.ty.kick(dx * 3.2 * r);
      q.tp.kick(dz * 3.0 * r - Math.max(0, dy) * 3 * r);
      q.tr.kick(-dx * 2.6 * r);
      q.pz.kick(dz * 1.0 * r);
      q.px.kick(dx * 0.85 * r);
      q.py.kick(-0.28 * r);
      q.gy.kick(-1.3 * r * smooth(0.4, 1, r));
    }
  }
  blockReact(dir, str) {
    const c = Math.cos(this.root.yaw),
      s = Math.sin(this.root.yaw),
      dx = (c * dir[0] - s * dir[2]) * this.m,
      dz = s * dir[0] + c * dir[2],
      q = this.sp;
    q.bz.kick(dz * 1.5 * str);
    q.bl.kick(dx * 1.3 * str);
    q.tp.kick(dz * 1.5 * str);
    q.ty.kick(dx * 1.4 * str);
    q.pz.kick(dz * 0.55 * str);
    q.hp.kick(dz * 2.2 * str);
  }
  // ---- per step
  update(dt) {
    this.t += dt;
    this.stepBase(dt);
    const P = this.P,
      G = this.G,
      t = this.t,
      k = this.k,
      sp = this.sp;
    const tired = this.tired;
    P.set(G);
    for (let i = 0; i < C.N; i++) P[i] += this.styleP[i];
    // idle rhythm : bounce on the balls of the feet, breathing, small guard motion
    const spd = Math.hypot(this.vx, this.vz);
    this.moveAmt += (clamp(spd / 1.1) - this.moveAmt) * Math.min(1, dt * 8);
    const bf = lerp(1.72, 1.25, tired) * (1 + this.moveAmt * 0.22),
      w = t * bf * 6.2832 + this.seed,
      amp =
        (this.bx = this.boxing ? Math.min(1, (this.bx ?? 1) + dt * 3) : Math.max(0.12, (this.bx ?? 1) - dt * 3)) *
        this.bounce *
        lerp(1, 0.45, tired) *
        (1 - this.block * 0.35) *
        (1 - this.rock);
    const bn = Math.sin(w);
    P[C.py] += bn * 0.0105 * amp - 0.01 * amp - tired * 0.018;
    P[C.pz] += Math.sin(w * 0.5) * 0.016 * amp;
    P[C.px] += Math.sin(w * 0.5 + 1.1) * 0.013 * amp;
    P[C.spit] += Math.sin(w + 0.8) * 0.012 * amp + tired * 0.1;
    P[C.hpit] += Math.sin(w + 1.9) * 0.01 * amp + tired * 0.05;
    P[C.srol] += Math.sin(w * 0.5 + 0.6) * 0.022 * amp;
    P[C.syaw] += Math.sin(w * 0.5 + 2.2) * 0.03 * amp;
    P[C.fLh] += Math.max(0, bn) * 0.09 * amp;
    P[C.fRh] += Math.max(0, bn) * 0.06 * amp;
    const br = Math.sin(t * lerp(2.3, 5.6, tired) + this.seed);
    P[C.cLr] += br * lerp(0.012, 0.055, tired);
    P[C.cRr] += br * lerp(0.012, 0.055, tired);
    P[C.spit] += br * lerp(0.006, 0.022, tired);
    P[C.hL] += noise1(t * 1.3, this.seed) * 0.014;
    P[C.hL + 1] += noise1(t * 1.6, this.seed + 1) * 0.016 + bn * 0.006 * amp - tired * 0.035;
    P[C.hL + 2] += noise1(t * 1.5, this.seed + 2) * 0.022;
    P[C.hR + 1] += noise1(t * 1.4, this.seed + 3) * 0.01 + bn * 0.005 * amp - tired * 0.025;
    P[C.hR + 2] += noise1(t * 1.2, this.seed + 4) * 0.01;
    // head movement (lean) : spring toward the stick
    for (let i = 0; i < 2; i++) {
      const a = (this.leanT[i] - this.lean[i]) * 260 - this.lv[i] * 25;
      this.lv[i] += a * dt;
      this.lean[i] += this.lv[i] * dt;
    }
    const lx = this.lean[0],
      lz = this.lean[1],
      ax = Math.abs(lx),
      dn = Math.max(0, lz),
      up = Math.max(0, -lz);
    P[C.srol] += -lx * 0.34;
    P[C.px] += lx * 0.085;
    P[C.syaw] += lx * 0.2 - 0;
    P[C.pyaw] += lx * 0.12;
    P[C.py] += -ax * 0.05 - dn * 0.235;
    P[C.spit] += ax * 0.1 + dn * 0.36 - up * 0.34;
    P[C.ppit] += dn * 0.18 - up * 0.06;
    P[C.pz] += -up * 0.105 + dn * 0.02;
    P[C.hrol] += -lx * 0.24;
    P[C.hpit] += -up * 0.16 + dn * 0.04;
    P[C.hL + 1] += dn * 0.03;
    P[C.fRh] += dn * 0.22 + Math.max(0, lx) * 0.12;
    P[C.fLh] += Math.max(0, -lx) * 0.16 + dn * 0.08;
    // blocks
    this.block += (this.blockT - this.block) * Math.min(1, dt * 22);
    this.low += (this.lowT - this.low) * Math.min(1, dt * 16);
    const b = this.block,
      lo = this.low;
    if (b > 0.001) {
      const mix = (i, v) => {
        P[i] += (v - P[i]) * b;
      };
      const y = -0.095 - lo * 0.1;
      mix(C.hL, 0.074 + lo * 0.008);
      mix(C.hL + 1, y - 0.012);
      mix(C.hL + 2, 0.198);
      mix(C.hR, -0.099 + lo * 0.008);
      mix(C.hR + 1, y - 0.015);
      mix(C.hR + 2, 0.13 - lo * 0.01);
      mix(C.eL, -0.02);
      mix(C.eR, 0.66 - lo * 0.16);
      mix(C.tL, 0.25);
      mix(C.tR, 0.2);
      P[C.spit] += b * (0.1 + lo * 0.17);
      P[C.hpit] += b * 0.1;
      P[C.cLr] += b * 0.16;
      P[C.cRr] += b * 0.16;
      P[C.py] -= b * (0.018 + lo * 0.055);
      P[C.syaw] += b * 0.1;
      P[C.pyaw] += b * 0.1;
    }
    // current punch : body channels
    const del = this.del;
    del.fill(0);
    if (this.act) {
      const A = this.act,
        a = A.a;
      const hd = A.H && A.H.hold && A.t / A.ts > a.th * 0.34;
      if (hd) {
        A.H.ch = Math.min(1, A.H.ch + dt / 0.42);
        A.power = Math.max(A.power, A.H.ch);
        if (A.H.ch >= 1) A.H.hold = false;
      } else A.t += dt;
      const T = A.t / A.ts,
        th = a.th,
        tl = th * 0.46,
        end = th + a.tr;
      const L = T < tl ? ss(T / tl) : 1 - ss(ph(T, tl, th * 0.95));
      const hip = T < th ? sss(ph(T, tl * 0.55, th * 0.97)) : 1 - ss(ph(T, th + 0.035, end));
      const f = A.feint ? 0.42 : (1 + (A.power || 0) * 0.22) * (A.amp ?? 1);
      for (const [i, v] of a.ld) del[i] += v * L * (A.feint ? 0.8 : 1 + (A.power || 0) * 0.5);
      for (const [i, v] of a.dr) del[i] += v * hip * f;
      if (A.body) {
        const q = T < th ? ss(ph(T, 0, th * 0.8)) : 1 - ss(ph(T, th + 0.06, end + 0.03));
        for (const [i, v] of BODYD[A.type]) del[i] += v * q;
      }
      if (T > end + 0.03) this.act = null;
    }
    if (this.cT !== undefined) {
      this.cT += dt;
      const q = 1 - ss(clamp(this.cT / 0.17));
      if (q > 0) for (let i = 0; i < C.N; i++) del[i] += this.carry[i] * q;
      else this.cT = undefined;
    }
    for (let i = 0; i < C.N; i++) P[i] += del[i];
    // hands on their punch paths (absolute positions in the local frame)
    for (let h = 0; h < 2; h++) this.stepHand(h, dt);
    // holding on to something: the referee with a boxer's wrist
    if (this.grab)
      for (let h = 0; h < 2; h++) {
        const g = this.grab[h],
          H = this.hand[h];
        this.gw[h] = clamp(this.gw[h] + (g ? dt : -dt) / 0.4);
        if (H.a || this.gw[h] <= 0) continue;
        if (g) {
          const w = g(),
            s = this.S.pw[(h === 0) === this.m > 0 ? B.uparmL : B.uparmR],
            d = Math.hypot(s[0] - w[0], s[1] - w[1], s[2] - w[2]) || 1,
            q = 0.085 / d;
          this.toLocal(H.p, [w[0] + (s[0] - w[0]) * q, w[1] + (s[1] - w[1]) * q, w[2] + (s[2] - w[2]) * q]);
        }
        H.w = ss(this.gw[h]);
      }
    // springs : impacts, stops, sway
    for (const n in sp) sp[n].step(dt);
    P[C.hyaw] += sp.hy.x;
    P[C.hpit] += sp.hp.x;
    P[C.hrol] += sp.hr.x;
    P[C.syaw] += sp.ty.x;
    P[C.spit] += sp.tp.x;
    P[C.srol] += sp.tr.x;
    P[C.px] += sp.px.x;
    P[C.pz] += sp.pz.x;
    P[C.py] += Math.min(0.03, sp.py.x);
    for (const i of [C.hL, C.hR]) {
      P[i] += sp.bl.x * 0.8;
      P[i + 2] += sp.bz.x * 0.8;
      P[i + 1] += sp.gy.x * 0.5;
    }
    this.hurtBody = Math.max(0, this.hurtBody - dt * 0.9);
    const hb = ss(this.hurtBody);
    P[C.spit] += hb * 0.16;
    P[C.py] -= hb * 0.035;
    P[C.eL] -= hb * 0.15;
    P[C.hR + 1] -= hb * 0.05;
    P[C.eR] -= hb * 0.2;
    // rocked : legs gone, guard drops
    if (this.rock > 0.001) {
      const r = this.rock,
        q = t * 5.1;
      P[C.py] -= r * (0.05 + 0.035 * Math.sin(q));
      P[C.px] += r * 0.075 * noise1(t * 1.9, this.seed + 8);
      P[C.pz] += r * 0.06 * noise1(t * 1.7, this.seed + 9) - r * 0.03;
      P[C.srol] += r * 0.2 * noise1(t * 1.6, this.seed + 10);
      P[C.spit] += r * (0.1 + 0.14 * noise1(t * 1.3, this.seed + 11));
      P[C.hrol] += r * 0.3 * noise1(t * 1.4, this.seed + 12);
      P[C.hpit] += r * 0.16;
      P[C.kL] -= r * (0.45 + 0.3 * Math.sin(q * 0.8));
      P[C.kR] -= r * (0.35 + 0.3 * Math.sin(q * 0.8 + 2));
      const g = r * (1 - b * 0.7);
      P[C.hL + 1] -= g * 0.12;
      P[C.hR + 1] -= g * 0.1;
      P[C.hL + 2] -= g * 0.03;
      P[C.eL] += g * 0.2;
    }
    if (this.guardDrop > 0.001) {
      const g = this.guardDrop;
      P[C.hL + 1] -= g * 0.22;
      P[C.hL + 2] += g * 0.02;
      P[C.eL] += g * 0.2;
      P[C.hR + 1] -= g * 0.06;
    }
    if (this.g1.st || this.gT < 1) this.footwork(dt); // full-body override pose (get-ups, celebrations, corner, walk-ins)
    if (this.pose2 && this.poseW > 0) {
      const q = this.poseW;
      for (let i = 0; i < C.N; i++) P[i] += (this.pose2[i] - P[i]) * q;
    }
    const S = this.S,
      OL = S.over.L,
      OR = S.over.R,
      H0 = this.hand[0],
      H1 = this.hand[1],
      [Lh, Rh] = this.m > 0 ? [H0, H1] : [H1, H0],
      u = 1 - this.poseW;
    OL.w = Lh.w * u;
    OR.w = Rh.w * u;
    OL.p[0] = Lh.p[0] * this.m;
    OL.p[1] = Lh.p[1];
    OL.p[2] = Lh.p[2];
    OR.p[0] = Rh.p[0] * this.m;
    OR.p[1] = Rh.p[1];
    OR.p[2] = Rh.p[2];
    for (let h = 0; h < 2; h++) {
      const q = this.hp[h],
        c = h ? C.hR : C.hL;
      for (let j = 0; j < 3; j++) {
        const a = -q.x[j] * 210 - q.v[j] * 21;
        q.v[j] += a * dt;
        q.x[j] += q.v[j] * dt;
        P[c + j] += (q.x[j] / k) * (1 - P[h ? C.fmR : C.fmL]);
      }
    }
    if (this.m < 0) mirrorPose(this.Q, P);
    else this.Q.set(P);
    S.solve(this.Q, this.root);
    const rg = this.rag;
    if (rg) {
      if (rg.on) {
        rg.step(dt, this.env);
        rg.apply(1);
      } else if (this.ragW > 0) {
        this.ragW = Math.max(0, this.ragW - dt / this.ragD);
        rg.apply(ss(this.ragW));
      } else rg.track(dt);
    }
  }
  stepHand(h, dt) {
    const H = this.hand[h],
      P = this.P;
    if (!H.a) {
      H.w = 0;
      return;
    }
    const a = H.a,
      k = this.k;
    if (!(H.hold && H.t / H.ts > a.th * 0.34)) H.t += dt;
    else H.power = Math.max(H.power, H.ch);
    const T = H.t / H.ts,
      th = a.th,
      tl = th * 0.4,
      end = th + a.tr,
      sd = this.m > 0 ? (h ? 'R' : 'L') : h ? 'L' : 'R',
      g = this.S.hg[sd],
      G = [g[0] * this.m, g[1], g[2]];
    const ei = h ? C.eR : C.eL,
      ti = h ? C.tR : C.tL;
    if (T < th * 0.72) this.updTgt(H, 1 - Math.exp(-dt * 26));
    else if (T < th) this.updTgt(H, 1 - Math.exp(-dt * 7));
    // wrist goal so that the front of the glove lands on the target
    const sh = this.S.shd[sd],
      fd = a.fd,
      W = this._w || (this._w = V()),
      b = fd;
    let fx = b[0],
      fy = b[1],
      fz = b[2];
    if (a.fd[0] === 0 && a.fd[1] === 0) {
      fx = H.tgt[0] - sh[0] * this.m;
      fy = H.tgt[1] - sh[1];
      fz = H.tgt[2] - sh[2];
      const l = Math.hypot(fx, fy, fz) || 1;
      fx /= l;
      fy /= l;
      fz /= l;
    }
    {
      /* steer by where the forearm really points, so the knuckles arrive on the mark at any range */ const q = ss(
          ph(T, th * 0.45, th * 0.85),
        ),
        a0 = this.S.p[sd === 'L' ? B.foreL : B.foreR],
        a1 = this.S.p[sd === 'L' ? B.handL : B.handR];
      let ux = (a1[0] - a0[0]) * this.m,
        uy = a1[1] - a0[1],
        uz = a1[2] - a0[2];
      const n = Math.hypot(ux, uy, uz) || 1;
      ux = lerp(fx, ux / n, q);
      uy = lerp(fy, uy / n, q);
      uz = lerp(fz, uz / n, q);
      const l = Math.hypot(ux, uy, uz) || 1;
      fx = ux / l;
      fy = uy / l;
      fz = uz / l;
    }
    const gl = 0.152 * k;
    W[0] = H.tgt[0] - fx * gl + H.cor[0];
    W[1] = H.tgt[1] - fy * gl + H.cor[1];
    W[2] = H.tgt[2] - fz * gl + H.cor[2];
    if (H.stop && T < th + 0.055) {
      const e = ss(ph(T, th, th + 0.055));
      for (let i = 0; i < 3; i++) H.p[i] = H.pk[i] + H.fw[i] * e;
      H.w = 1;
      H.ext = 1;
      P[ei] = a.el;
      P[ti] = a.tw;
      if (T + dt / H.ts >= th + 0.055) H.pk.set(H.p);
    } else if (T < th + 0.03) {
      // load, then accelerate into the target
      const l = ss(ph(T, 0, tl)),
        x = ph(T, tl * 0.55, th),
        e = Math.pow(x, 2.05),
        F = H.from,
        s0 = [
          lerp(F[0], G[0], l * 0.5) + a.lo[0] * k * l,
          lerp(F[1], G[1], l * 0.5) + (a.lo[1] - (H.body ? 0.1 : 0)) * k * l,
          lerp(F[2], G[2], l * 0.5) + a.lo[2] * k * l,
        ],
        u = 1 - e,
        ov = H.stop ? 0 : ph(T, th, th + 0.03) * 0.045;
      for (let i = 0; i < 3; i++) {
        const c = lerp(s0[i], W[i], 0.52) + a.arc[i] * k;
        H.p[i] = u * u * s0[i] + 2 * u * e * c + e * e * W[i];
      }
      H.p[0] += fx * ov * k;
      H.p[1] += fy * ov * k;
      H.p[2] += fz * ov * k;
      H.w = ss(ph(T, 0, tl * 0.5));
      H.ext = e;
      const q = ss(ph(T, tl * 0.7, th * 0.96));
      P[ei] += (a.el - P[ei]) * q;
      P[ti] += (a.tw - P[ti]) * Math.pow(q, 1.4);
      H.pk = H.pk || V();
      H.pk.set(H.p);
    } else {
      const x = ph(T, th + (H.stop ? 0.055 : 0.03), end),
        e = 1 - ss(x),
        arc = Math.sin(x * Math.PI);
      for (let i = 0; i < 3; i++) H.p[i] = lerp(G[i], H.pk[i], e) - (i === 1 ? 0.025 * k * arc : 0);
      H.p[0] += a.arc[0] * 0.3 * k * arc;
      H.w = 1 - ss(ph(T, end - 0.09, end));
      H.ext = e;
      P[ei] += (a.el - P[ei]) * Math.pow(e, 0.8);
      P[ti] += (a.tw - P[ti]) * e;
      if (T >= end) {
        H.a = null;
        H.w = 0;
        H.ext = 0;
      }
    }
  }
  head(o, up = 0.085, fw = 0.028) {
    const S = this.S,
      R = S.Rw[5],
      p = S.pw[5],
      k = this.k;
    for (let i = 0; i < 3; i++) o[i] = p[i] + (R[i * 3 + 1] * up + R[i * 3 + 2] * fw) * k;
    return o;
  }
  capsules() {
    // contact, occlusion and floor-shadow volumes: 0/1 left upper/fore, 2/3 right, 4/5 gloves L/R, 6/7 torso, 8 head, 9/10 thighs, 11/12 shins, 13/14 feet
    const S = this.S,
      k = this.k,
      c = this.caps || (this.caps = Array.from({ length: 15 }, () => ({ a: V(), b: V(), r: 0 }))),
      p = S.pw;
    const set = (i, a, b, r) => {
      c[i].a.set(a);
      c[i].b.set(b);
      c[i].r = r * k;
    };
    const t = this._t || (this._t = V()),
      u = this._u || (this._u = V());
    set(0, p[7], p[8], 0.048);
    set(1, p[8], p[9], 0.04);
    set(2, p[15], p[16], 0.048);
    set(3, p[16], p[17], 0.04);
    for (const [i, h, b] of [
      [4, 0, 9],
      [5, 1, 17],
    ]) {
      const R = S.Rw[b],
        tl = S.tl[h];
      for (let j = 0; j < 3; j++) {
        const d = R[j * 3] * tl[0] + R[j * 3 + 1] * tl[1] + R[j * 3 + 2] * tl[2];
        t[j] = p[b][j] + d * 0.055 * k;
        u[j] = p[b][j] + d * 0.115 * k;
      }
      set(i, t, u, 0.062);
    }
    set(6, p[0], p[3], 0.135);
    set(7, p[3], p[4], 0.14);
    this.head(t, 0.06);
    this.head(u, 0.1);
    set(8, t, u, 0.092);
    set(9, p[10], p[11], 0.08);
    set(10, p[18], p[19], 0.08);
    set(11, p[11], p[12], 0.056);
    set(12, p[19], p[20], 0.056);
    for (const [i, f] of [
      [13, 12],
      [14, 20],
    ]) {
      for (let j = 0; j < 3; j++) {
        const d = p[f + 1][j] - p[f][j];
        t[j] = p[f][j] - d * 0.3;
        u[j] = p[f][j] + d * 1.25;
      }
      t[1] = Math.min(t[1], p[f][1]) - 0.03 * k;
      u[1] = Math.max(u[1], 0.028 * k);
      set(i, t, u, 0.043);
    }
    return c;
  }
  // glove centre in world space (h: 0 lead, 1 rear)
  glove(o, h, d = 0.105) {
    const S = this.S,
      L = this.m > 0 ? !h : !!h,
      b = L ? B.handL : B.handR,
      R = S.Rw[b],
      p = S.pw[b],
      r0 = S.p0[b],
      tl = S.tl[L ? 0 : 1];
    for (let i = 0; i < 3; i++) o[i] = p[i] + (R[i * 3] * tl[0] + R[i * 3 + 1] * tl[1] + R[i * 3 + 2] * tl[2]) * d * this.k;
    void r0;
    return o;
  }
  footwork(dt) {
    const P = this.P,
      sp = Math.hypot(this.vx, this.vz),
      k = this.k,
      F = this.feet,
      busy = F[0].t < 1 || F[1].t < 1;
    const l = this._f || (this._f = V());
    const err = i => {
      const d = this.desired(i, this.st.lead),
        f = F[i];
      const e = Math.hypot(d[0] - f.x, d[2] - f.z),
        y = Math.abs(wrap(this.footYaw(i) - f.yaw));
      return e + y * 0.16;
    };
    let e0 = err(0),
      e1 = err(1);
    const Z = this.st,
      wk = Z.walk || 0,
      thr = sp > 0.15 ? lerp(Z.thr, clamp(sp * 0.17, 0.1, 0.27), wk) : Z.thr0;
    if (!busy && !(this.act && this.act.t < this.act.a.th * this.act.ts * 0.9 && Math.max(e0, e1) < 0.22)) {
      if (sp > 0.15) {
        for (const i of [0, 1]) {
          const s = i ? this.st.R : this.st.L,
            o = this._d2 || (this._d2 = V());
          this.toWorld(o, s[0], 0, s[1]);
          const q = (o[0] - this.root.x) * this.vx + (o[2] - this.root.z) * this.vz;
          if (i) e1 += clamp(q * 0.35, -0.06, 0.06);
          else e0 += clamp(q * 0.35, -0.06, 0.06);
        }
      }
      const i = e0 > e1 ? 0 : 1;
      if ((i ? e1 : e0) > thr) {
        const f = F[i];
        f.t = 0;
        f.fx = f.x;
        f.fz = f.z;
        f.fy = f.yaw;
        f.d = lerp(clamp(Z.dur - sp * 0.055, 0.12, Z.dur), clamp(0.46 - sp * 0.1, 0.24, 0.42), wk) * (1 + this.tired * 0.15);
        f.h = clamp(Z.lift + (i ? e1 : e0) * 0.11, 0.02, lerp(0.055, 0.075, wk));
        this.onStep && this.onStep(i, sp);
      }
    }
    for (let i = 0; i < 2; i++) {
      const f = F[i];
      const far = err(i) > 0.42;
      if (f.t < 1) {
        f.t = Math.min(1, f.t + (dt / f.d) * (far ? 1.5 : 1));
        const d = this.desired(i, Z.lead * (1 - f.t) + lerp(0.035, 0.16, wk)),
          e = ss(f.t);
        f.x = lerp(f.fx, d[0], e);
        f.z = lerp(f.fz, d[2], e);
        f.yaw = f.fy + wrap(this.footYaw(i) - f.fy) * e;
        f.up = Math.sin(f.t * Math.PI) * f.h;
        if (f.t >= 1) {
          f.up = 0;
          this.onLand && this.onLand(i, f.x, f.z, sp);
        }
      } else if (far) {
        f.t = 0;
        f.fx = f.x;
        f.fz = f.z;
        f.fy = f.yaw;
        f.d = 0.13;
        f.h = 0.04;
      }
      this.toLocal(l, [f.x, 0, f.z]);
      const c = i ? C.fR : C.fL;
      if (!this.g1.st) continue;
      P[c] = l[0] / k;
      P[c + 1] = f.up / k;
      P[c + 2] = l[2] / k;
      const st = f.t < 1 ? Math.sin(f.t * Math.PI) : 0;
      P[c + 3] += wrap(f.yaw - this.footYaw(i)) * this.m;
      P[c + 4] +=
        st * lerp(0.16, 0.32, wk) +
        (wk && f.t >= 1 ? wk * clamp((-l[2] / k) * 1.7 - 0.12, 0, 0.75) * Math.min(1, sp * 1.5) : 0) -
        wk * (f.t < 1 ? smooth(0.55, 0.95, f.t) * 0.55 : 0) * Math.min(1, sp);
    }
    if (wk && !this.freeArms) {
      const a = clamp((P[C.fL + 2] - P[C.fR + 2]) * 0.75, -0.3, 0.3) * wk * Math.min(1, sp * 1.2) * this.m;
      const q = P[C.fmL] > 0.5 ? 1 : 0.35;
      P[C.hL + 2] -= a * q;
      P[C.hR + 2] += a * q;
      P[C.syaw] -= a * 0.5;
      P[C.pyaw] += a * 0.25;
      P[C.py] -= Math.abs(a) * 0.12;
    }
    if (!this.g1.st) return; // floor poses place their own feet and hips
    // pelvis stays between the feet
    const mx = (P[C.fL] + P[C.fR]) * 0.5,
      mz = (P[C.fL + 2] + P[C.fR + 2]) * 0.5;
    P[C.px] += clamp(mx * 0.55, -0.1, 0.1);
    P[C.pz] += clamp((mz - 0.015) * 0.55, -0.12, 0.12);
  }
  move(vx, vz, dt) {
    this.vx = vx;
    this.vz = vz;
    this.root.x += vx * dt;
    this.root.z += vz * dt;
  }
}
