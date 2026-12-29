// Opponent brain. It sees the fight through a reaction delay and acts through the same commands a player has.
import { clamp, lerp, smooth, Rng, wrap } from './core.js';
import { PUNCH } from './anim.js';
const J = 'jab',
  X = 'cross',
  LH = 'lhook',
  RH = 'rhook',
  LU = 'lupper',
  RU = 'rupper',
  OV = 'over';
const b = t => t + '!'; // ! = to the body
// combinations: [needs range (m), weight per style, punches...]
export const COMBOS = [
  { r: 1.42, w: { out: 9, box: 7, press: 5, slug: 3, count: 5 }, s: [J] },
  { r: 1.42, w: { out: 7, box: 4, press: 3, slug: 1, count: 2 }, s: [J, J] },
  { r: 1.38, w: { out: 6, box: 7, press: 5, slug: 4, count: 4 }, s: [J, X] },
  { r: 1.36, w: { out: 3, box: 4, press: 3, slug: 1, count: 1 }, s: [J, J, X] },
  { r: 1.3, w: { out: 2, box: 5, press: 5, slug: 4, count: 3 }, s: [J, X, LH] },
  { r: 1.36, w: { out: 2, box: 3, press: 3, slug: 1, count: 2 }, s: [b(J)] },
  { r: 1.34, w: { out: 2, box: 3, press: 3, slug: 2, count: 2 }, s: [J, b(X)] },
  { r: 1.36, w: { out: 2, box: 2, press: 1, slug: 3, count: 4 }, s: [X] },
  { r: 1.18, w: { out: 1, box: 3, press: 4, slug: 5, count: 4 }, s: [X, LH] },
  { r: 1.1, w: { out: 1, box: 3, press: 5, slug: 5, count: 3 }, s: [LH] },
  { r: 1.08, w: { out: 0, box: 2, press: 5, slug: 4, count: 2 }, s: [b(LH), LH] },
  { r: 1.06, w: { out: 0, box: 2, press: 4, slug: 3, count: 2 }, s: [RU, LH] },
  { r: 1.06, w: { out: 0, box: 2, press: 4, slug: 3, count: 1 }, s: [b(LH), b(RH)] },
  { r: 1.05, w: { out: 0, box: 2, press: 4, slug: 4, count: 2 }, s: [b(RH), LH, X] },
  { r: 1.3, w: { out: 0, box: 1, press: 1, slug: 4, count: 1 }, s: [OV] },
  { r: 1.34, w: { out: 1, box: 1, press: 2, slug: 4, count: 1 }, s: [J, OV] },
  { r: 1.05, w: { out: 0, box: 2, press: 4, slug: 3, count: 2 }, s: [LU, X] },
  { r: 1.05, w: { out: 0, box: 1, press: 3, slug: 3, count: 1 }, s: [b(LH), RU, LH] },
  { r: 1.28, w: { out: 1, box: 3, press: 3, slug: 2, count: 2 }, s: [J, X, b(LH), LH] },
  { r: 1.24, w: { out: 0, box: 2, press: 3, slug: 2, count: 1 }, s: [X, LH, X] },
];
export const STYLE = {
  out: { d: 1.34, ag: 0.62, mv: 1.0, blk: 0.75, slip: 1.15, lean: 1.1 },
  box: { d: 1.18, ag: 0.8, mv: 0.75, blk: 1.0, slip: 1.0, lean: 1 },
  press: { d: 0.98, ag: 1.18, mv: 0.45, blk: 0.95, slip: 0.95, lean: 0.8 },
  slug: { d: 1.06, ag: 0.98, mv: 0.45, blk: 0.72, slip: 0.6, lean: 0.6 },
  count: { d: 1.26, ag: 0.5, mv: 0.8, blk: 1.05, slip: 1.35, lean: 1.25 },
};
export const LEVEL = [
  { rt: 0.42, def: 0.34, ag: 0.62, combo: 0.35, cnt: 0.2 },
  { rt: 0.32, def: 0.56, ag: 0.82, combo: 0.62, cnt: 0.45 },
  { rt: 0.245, def: 0.76, ag: 1.0, combo: 0.88, cnt: 0.75 },
  { rt: 0.185, def: 0.93, ag: 1.12, combo: 1.0, cnt: 1.0 },
];
export class Brain {
  constructor(me, opp, style = 'box', level = 1, seed = 5) {
    this.me = me;
    this.op = opp;
    this.st = STYLE[style] || STYLE.box;
    this.sn = style;
    this.L = LEVEL[level];
    this.r = new Rng(seed * 991 + 7);
    this.t = 0;
    this.plan = [];
    this.wait = 0.8;
    this.circ = this.r.chance(0.5) ? 1 : -1;
    this.ct = 1;
    this.seen = null;
    this.resp = 0;
    this.guard = 0;
    this.low = 0;
    this.lean = [0, 0];
    this.leanT = 0;
    this.mood = 1;
    this.moodT = 3;
    this.cool = 0;
    this.back = 0;
    this.cd = 0;
    this.dT = 0;
    this.dOff = 0;
  }
  step(dt) {
    const me = this.me,
      op = this.op,
      L = this.L,
      S = this.st,
      r = this.r,
      c = me.cmd;
    this.t += dt;
    if (me.state !== 'fight') {
      c.mx = c.mz = 0;
      c.block = 0;
      c.lean[0] = c.lean[1] = 0;
      this.plan.length = 0;
      return;
    }
    const dx = op.root.x - me.root.x,
      dz = op.root.z - me.root.z,
      d = Math.hypot(dx, dz) || 1,
      fx = dx / d,
      fz = dz / d,
      k = me.mo.k / 1.08;
    this.moodT -= dt;
    if (this.moodT < 0) {
      this.moodT = r.range(2.5, 6);
      this.mood = r.range(0.55, 1.45);
    }
    this.cool -= dt;
    this.back -= dt;
    this.guard -= dt;
    this.leanT -= dt;
    this.cd -= dt;
    const hurt = me.rock > 0,
      opHurt = op.rock > 0,
      tired = me.sta < 26,
      spent = me.sta < 14;
    // notice an incoming punch once the reaction time has passed, then decide once
    const oa = op.mo.act;
    if (oa && !oa.seenBy) oa.seenBy = this.t;
    if (oa && oa !== this.seen && op.state === 'fight') {
      const age = oa.t + (oa.H?.ch || 0) * 0.4,
        rt = L.rt * (hurt ? 1.5 : 1) * (tired ? 1.15 : 1) * lerp(1.12, 0.86, me.s.def) * (this.guard > 0 ? 0.7 : 1),
        th = oa.a.th * oa.ts;
      void age;
      const el = this.t - oa.seenBy;
      const inR = d < op.reach(oa.type) + 0.32;
      if (!oa.read) oa.read = r.chance(0.42 * L.def * S.slip) ? 0.12 : 0.55;
      if (el >= rt * oa.read && inR) {
        this.seen = oa;
        const time = th - oa.t,
          late = clamp((0.115 - time) / 0.115);
        const p = L.def * lerp(0.72, 1.12, me.s.def) * (1 - late * 0.72) * (op.comboN > 2 ? 0.92 : 1) * (hurt ? 0.75 : 1);
        if (r.chance(clamp(p, 0, 0.93))) this.defend(oa, d, time, hurt, tired);
      }
    }
    // ---- range and footwork
    let want = S.d * k;
    if (this.sn === 'press' || this.sn === 'slug') want -= 0.04;
    if (tired) want += 0.22;
    if (opHurt) want = 0.96 * k;
    if (hurt) want = 1.75;
    if (this.back > 0) want = Math.max(want, 1.62);
    if (this.plan.length) want = Math.min(want, 1.0 * k);
    if (me.head < 30 && op.head > 45 && this.sn !== 'slug') want += 0.12;
    want += Math.sin(this.t * 0.7 + (this.r.s % 7)) * 0.05;
    this.dT -= dt;
    if (this.dT < 0) {
      this.dT = r.range(0.5, 1.6);
      this.dOff = r.range(-0.1, 0.14);
    }
    want += this.dOff;
    this.ct -= dt;
    if (this.ct < 0) {
      this.ct = r.range(1.1, 3.4);
      const away = op.mo.m > 0 ? 1 : -1;
      this.circ = r.chance(0.66) ? away : -away;
    }
    let f = clamp((d - want) * 2.6, -1, 1);
    if (Math.abs(d - want) < 0.06) f = 0;
    let lat = this.circ * S.mv * 0.55 * (this.plan.length ? 0.25 : 1) * (tired ? 0.6 : 1);
    if (hurt) lat = this.circ * 0.7;
    let mx = fx * f + fz * lat,
      mz = fz * f - fx * lat;
    const ex = Math.abs(me.root.x) > 1.95,
      ez = Math.abs(me.root.z) > 1.95;
    if (ex || ez) {
      // work off the ropes
      const cx = -me.root.x,
        cz = -me.root.z,
        cl = Math.hypot(cx, cz) || 1,
        w = f < 0 || hurt ? 1.0 : 0.45;
      mx += (cx / cl) * w;
      mz += (cz / cl) * w;
      const side = Math.sign(cx * fz - cz * fx) || 1;
      mx += fz * side * 0.45 * w;
      mz -= fx * side * 0.45 * w;
    }
    const ml = Math.hypot(mx, mz);
    if (ml > 1) {
      mx /= ml;
      mz /= ml;
    }
    c.mx = mx;
    c.mz = mz;
    // ---- offence
    const ag =
      S.ag *
      L.ag *
      this.mood *
      (tired ? 0.42 : 1) *
      (spent ? 0.3 : 1) *
      (opHurt ? 2.6 : 1) *
      (hurt ? 0.35 : 1) *
      lerp(1, 1.3, clamp(me.behind || 0)) *
      (op.whiff > 0 ? 1.8 : 1) *
      (op.sta < 20 ? 1.35 : 1);
    if (!this.plan.length && this.cool <= 0 && this.leanT <= 0) {
      if (r.chance(dt * ag * 0.66) && d < 1.62 * k) this.attack(d / k, opHurt);
    }
    if (this.plan.length) {
      this.wait -= dt;
      const p = this.plan[0];
      if (this.wait <= 0 && d < me.reach(p.type) + 0.4) {
        me.throw(
          p.type,
          p.body,
          p.pow
            ? (() => {
                const t0 = me.clock;
                return () => me.clock - t0 < p.pow;
              })()
            : null,
        );
        this.plan.shift();
        this.wait = p.gap;
        if (!this.plan.length) {
          this.cool = lerp(1.35, 0.42, clamp(ag * 0.8)) * r.range(0.6, 1.5);
          if (this.sn === 'out' || this.sn === 'count' || r.chance(0.35)) this.back = r.range(0.35, 0.8);
        }
      } else if (this.wait < -1.0) {
        this.plan.length = 0;
      }
    }
    // ---- guard and head
    const rest = !me.mo.act;
    if (this.guard > 0) {
      c.block = 1;
      c.low = this.low;
    } else {
      c.block = hurt || (d < 1.15 * k && rest && !this.plan.length && r.chance(0.0)) ? 1 : 0;
      c.low = 0;
      if (hurt) c.block = 1;
    }
    if (this.leanT > 0) {
      c.lean[0] = this.lean[0];
      c.lean[1] = this.lean[1];
      if (c.block && !hurt) c.block = 0;
    } else {
      const idle = Math.sin(this.t * 2.1 + 1) * 0.16 * S.lean;
      c.lean[0] = d < 1.7 ? idle : 0;
      c.lean[1] = 0;
    }
  }
  defend(oa, d, time, hurt, tired) {
    const S = this.st,
      r = this.r,
      me = this.me,
      t = oa.type,
      body = oa.body;
    const sk = S.slip * lerp(0.6, 1.3, me.s.def) * (tired ? 0.6 : 1) * (hurt ? 0.4 : 1),
      str = t === 'jab' || t === 'cross' || t === 'over';
    if (this.plan.length && r.chance(lerp(0.75, 0.22, this.L.def))) return;
    this.plan.length = 0;
    const canMove = time > 0.055;
    if (!body && canMove && r.chance(0.34 * sk)) {
      // head movement
      const fromLead = oa.a.h === 0;
      if (str) {
        const s = (fromLead ? 1 : -1) * this.op.mo.m;
        this.lean = r.chance(0.22) ? [0, -1] : [s * (r.chance(0.85) ? -1 : 1), 0.12];
      } else if (t.includes('hook')) this.lean = r.chance(0.68) ? [r.range(-0.3, 0.3), 1] : [0, -1];
      else this.lean = [0, -1];
      this.leanT = r.range(0.3, 0.42);
      if (r.chance(this.L.cnt * (this.sn === 'count' ? 0.92 : 0.55))) this.counter(oa);
      return;
    }
    if (canMove && r.chance(0.16 * S.mv)) {
      this.back = 0.4;
      return;
    }
    if (r.chance(0.9 * S.blk)) {
      this.guard = Math.max(this.guard, r.range(0.26, 0.55) + (this.op.comboN > 1 ? 0.2 : 0));
      this.low = body ? 1 : 0;
      if (r.chance(this.L.cnt * 0.3)) this.counter(oa, 0.3);
    }
  }
  counter(oa, wait = 0.16) {
    const r = this.r,
      opts = [[X], [LH], [X, LH], [RU], [J, X]];
    const s = oa.body ? [RU, LH] : r.pick(opts);
    this.set(s, wait, 0.1);
  }
  attack(dk, finish) {
    const n = [];
    let W = 0;
    for (const c of COMBOS) {
      const w = c.w[this.sn] || 0;
      if (!w || dk > c.r + 0.16) continue;
      let q = w * (c.s.length > 2 ? this.L.combo : 1) * (dk < 1.05 && c.r > 1.33 ? 0.45 : 1);
      if (finish) q *= c.s.length;
      n.push([c, q]);
      W += q;
    }
    if (!W) return;
    let x = this.r.next() * W;
    for (const [c, q] of n) {
      x -= q;
      if (x <= 0) {
        let s = c.s;
        if (finish && this.r.chance(0.6)) s = [...s, ...this.r.pick([[LH], [X], [RU, LH], [X, LH]])];
        if (!finish && this.r.chance(this.L.def * 0.7)) {
          const o = this.op.cmd,
            hi = this.op.mo.block > 0.5;
          if (hi && !o.low)
            s = s.map((q, i) => (i > 0 && !q.endsWith('!') && !q.startsWith('over') && this.r.chance(0.45) ? q + '!' : q));
          else if (hi && o.low) s = s.map(q => q.replace('!', ''));
        }
        this.set(s, 0, finish ? 0.06 : 0.12);
        return;
      }
    }
  }
  set(s, wait, pw) {
    this.plan = s.map((q, i) => {
      const body = q.endsWith('!') ? 1 : 0,
        type = body ? q.slice(0, -1) : q,
        a = PUNCH[type];
      return {
        type,
        body,
        gap: a.th * 0.95 + this.r.range(0.0, 0.075) + (this.L.rt - 0.2) * 0.25,
        pow: a.dmg > 10 && this.r.chance(pw) ? this.r.range(0.15, 0.4) : 0,
        i,
      };
    });
    this.wait = wait;
  }
}
void smooth;
void wrap;
