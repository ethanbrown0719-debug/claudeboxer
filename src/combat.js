// Boxing simulation: movement, punches with swept contact, guard, damage, stamina, knockdowns. No rendering in here, it also runs headless.
import { clamp, lerp, smooth, damp, wrap, Rng } from './core.js';
import { PUNCH } from './anim.js';
import { Ragdoll } from './ragdoll.js';
import { B } from './rig.js';
const V = () => new Float32Array(3),
  LIM = 2.66,
  HK = 0.114,
  BK = 0.5; // HK/BK: share of an impact that turns into lasting damage
const HEADC = [0, 1.605, 0.035],
  AX = [0.076, 0.112, 0.098];
export const FAR = { x: 0, z: 0 };
// closest point between p and capsule c ; returns distance to the axis
export function capDist(p, c, o) {
  const ax = c.a[0],
    ay = c.a[1],
    az = c.a[2],
    dx = c.b[0] - ax,
    dy = c.b[1] - ay,
    dz = c.b[2] - az,
    l = dx * dx + dy * dy + dz * dz || 1e-9,
    t = clamp(((p[0] - ax) * dx + (p[1] - ay) * dy + (p[2] - az) * dz) / l);
  o[0] = ax + dx * t;
  o[1] = ay + dy * t;
  o[2] = az + dz * t;
  return Math.hypot(p[0] - o[0], p[1] - o[1], p[2] - o[2]);
}
export class Boxer {
  constructor(mo, spec, i, rng) {
    this.mo = mo;
    this.spec = spec;
    this.i = i;
    this.rng = rng || new Rng(i + 3);
    const s = (this.s = { pow: 70, spd: 70, chin: 70, sta: 70, def: 70, foot: 70, acc: 70, heart: 70, ...spec.stats });
    for (const k in s) s[k] = s[k] / 100;
    mo.rag = new Ragdoll(mo.S);
    this.cmd = { mx: 0, mz: 0, lean: [0, 0], block: 0, low: 0 };
    this.q = [];
    this.vel = [0, 0];
    this.kv = [0, 0];
    this.seen = V();
    this.seenB = V();
    this.seen0 = false;
    this.g0 = [V(), V()];
    this.gv = [V(), V()];
    this.gt = V();
    this.reset();
  }
  reset() {
    Object.assign(this, {
      head: 100,
      body: 100,
      sta: 100,
      cap: 100,
      stun: 0,
      rock: 0,
      state: 'fight',
      downs: 0,
      roundDowns: 0,
      stT: 0,
      lastThrow: 9,
      lastHit: 9,
      unanswered: 0,
      comboN: 0,
      comboT: 0,
      cuts: { L: 0, R: 0 },
      sw: { L: 0, R: 0, M: 0 },
      nose: 0,
      whiff: 0,
      flinch: 0,
      go: null,
      dizzy: 0,
      koed: false,
      hot: 0,
    });
    this.tot = this.newStats();
    this.rd = this.newStats();
    this.rounds = [];
    this.q.length = 0;
  }
  newStats() {
    return {
      thrown: 0,
      landed: 0,
      jT: 0,
      jL: 0,
      pT: 0,
      pL: 0,
      bL: 0,
      hL: 0,
      dmg: 0,
      blocked: 0,
      slipped: 0,
      kd: 0,
      best: 0,
      counters: 0,
    };
  }
  get root() {
    return this.mo.root;
  }
  get up() {
    return this.state === 'fight';
  }
  get speedF() {
    const t = smooth(5, 55, this.sta);
    return lerp(0.7, 1, t) * lerp(0.93, 1.1, this.s.spd) * (this.rock > 0 ? 0.8 : 1);
  }
  get powerF() {
    return lerp(0.6, 1, smooth(0, 60, this.sta)) * lerp(0.74, 1.24, this.s.pow) * (this.rock > 0 ? 0.8 : 1);
  }
  reach(type) {
    return (PUNCH[type].reach * this.mo.k) / 1.08;
  }
  throw(type, body = 0, held = null) {
    // held(): still pressing the button -> loads up the punch
    if (this.state !== 'fight') return false;
    if (this.q.length >= 2) this.q.shift();
    this.q.push({ type, body, held, age: 0 });
    return true;
  }
  throwP(type, body, held) {
    // like throw(), but the caller may still turn it into a body shot while it is loading
    if (!this.throw(type, body, held)) return null;
    const p = this.q[this.q.length - 1];
    p.toBody = () => {
      if (p.body) return;
      p.body = 1;
      const H = p.H;
      if (H && H.t / H.ts < H.a.th * 0.55) {
        H.body = 1;
        if (this.mo.act && this.mo.act.H === H) this.mo.act.body = 1;
      } else if (H) p.body = 0;
    };
    p.toOver = () => {
      const H = p.H,
        A = this.mo.act;
      if (p.type !== 'cross') return;
      if (!H) p.type = 'over';
      else if (A && A.H === H && H.t / H.ts < H.a.th * 0.5) {
        p.type = H.type = A.type = 'over';
        H.a = A.a = PUNCH.over;
        this.mo.carry.set(this.mo.del);
        this.mo.cT = 0;
      }
    };
    return p;
  }
  start(p, opp, fx) {
    const a = PUNCH[p.type],
      mo = this.mo,
      o = opp;
    const cost = a.cost * (p.body ? 1.08 : 1) * lerp(1.18, 0.86, this.s.sta);
    this.sta = Math.max(0, this.sta - cost);
    this.lastThrow = 0;
    this.tot.thrown++;
    this.rd.thrown++;
    const j = p.type === 'jab';
    this.tot[j ? 'jT' : 'pT']++;
    this.rd[j ? 'jT' : 'pT']++;
    const side = (a.h ? -1 : 1) * mo.m,
      aim = V(),
      noise = (1.05 - this.s.acc) * 0.055 * (this.rock > 0 ? 2.2 : 1) * (this.sta < 25 ? 1.5 : 1),
      nx = this.rng.gauss() * noise,
      ny = this.rng.gauss() * noise;
    const st = p.type === 'jab' || p.type === 'cross' || p.type === 'over',
      up = p.type === 'lupper' || p.type === 'rupper';
    const fn = () => {
      const r = this.root,
        cy = Math.cos(r.yaw),
        sy = Math.sin(r.yaw);
      let lx = 0,
        ly = 0,
        lz = 0;
      const s = p.body ? this.seenB : this.seen;
      if (p.body) {
        lx = st ? 0 : side * (up ? 0.03 : 0.1);
        ly = st ? 0.02 : up ? -0.02 : -0.05;
      } else {
        lx = st ? 0 : side * (up ? 0.005 : 0.055);
        ly = st ? (p.type === 'over' ? 0.03 : 0.0) : up ? -0.055 : -0.012;
      }
      lx += nx;
      ly += ny;
      aim[0] = s[0] + cy * lx + sy * lz;
      aim[1] = s[1] + ly;
      aim[2] = s[2] - sy * lx + cy * lz;
      return aim;
    };
    const sp = this.speedF * (p.quick ? 1.08 : 1),
      H = mo.punch(p.type, p.body ? 1 : 0, fn, sp, 0);
    p.H = H;
    H.held = p.held;
    H.hold = !!(p.held && p.held());
    H.type = p.type;
    H.body = p.body ? 1 : 0;
    H.landed = null;
    H.warm = 0;
    H.counter = false;
    H.missed = false;
    H.born = this.clock;
    this.cur = H;
    this.comboT = 0.55;
    this.comboN++;
    // step in to make the range
    const dx = o.root.x - this.root.x,
      dz = o.root.z - this.root.z,
      d = Math.hypot(dx, dz),
      need = d - this.reach(p.type) * (p.body ? 0.95 : 1) + 0.03;
    const T = a.th / sp;
    if (need > 0 && need < 0.52) {
      const v = Math.min((need / T) * 1.15, 2.7 * lerp(0.85, 1.12, this.s.foot));
      this.dash = { x: (dx / d) * v, z: (dz / d) * v, t: T * 1.0 };
    } else this.dash = { x: (dx / d) * 0.25, z: (dz / d) * 0.25, t: T * 0.8 };
    if (p.type === 'lhook') {
      const v = ((0.11 * mo.k) / T) * mo.m,
        w = this.root.yaw;
      this.dash.x += Math.cos(w) * v;
      this.dash.z -= Math.sin(w) * v;
    } /* step outside to hook round the guard */
    fx.emit('throw', { by: this, type: p.type, body: p.body });
  }
  canStart(p) {
    const mo = this.mo,
      a = PUNCH[p.type];
    if (mo.act && !mo.act.feint) {
      const A = mo.act;
      if (A.t / A.ts < A.a.th + (a.h === A.a.h ? 0.135 : 0.028)) return false;
    }
    return !mo.hand[a.h].a || mo.hand[a.h].t / mo.hand[a.h].ts > mo.hand[a.h].a.th + 0.12;
  }
  step(dt, opp, fx) {
    const mo = this.mo,
      c = this.cmd,
      r = this.root;
    this.clock = (this.clock || 0) + dt;
    this.lastThrow += dt;
    this.lastHit += dt;
    this.stT += dt;
    this.comboT -= dt;
    if (this.comboT < 0) this.comboN = 0;
    this.whiff = Math.max(0, this.whiff - dt);
    this.flinch = Math.max(0, this.flinch - dt);
    this.hot = Math.max(0, this.hot - dt * 0.25);
    // what this boxer can track of the opponent: slightly behind reality, so head movement beats punches
    const h = opp.mo.head(this.gt, 0.07, 0.06);
    const lag = lerp(6.0, 9.5, this.s.acc);
    if (!this.seen0) {
      this.seen.set(h);
      this.seen0 = true;
    }
    for (let i = 0; i < 3; i++) this.seen[i] += (h[i] - this.seen[i]) * (1 - Math.exp(-dt * (i === 1 ? lag * 0.85 : lag)));
    {
      const S = opp.mo.S,
        p = S.pw[B.spine2],
        R = S.Rw[B.spine2];
      for (let i = 0; i < 3; i++) {
        const w = p[i] + (R[i * 3 + 1] * 0.055 + R[i * 3 + 2] * 0.085) * opp.mo.k;
        this.seenB[i] += (w - this.seenB[i]) * (1 - Math.exp(-dt * 10));
      }
    }
    const fight = this.state === 'fight';
    if (fight) {
      // stamina
      const idle = this.lastThrow > 0.55,
        mv = Math.hypot(c.mx, c.mz);
      let rg = idle ? 13.5 : 3.0;
      rg *= (c.block ? 0.55 : 1) * (1 - mv * 0.28) * lerp(0.72, 1.22, this.s.sta) * lerp(0.45, 1, this.body / 100);
      this.cap = Math.max(28, lerp(this.cap, 34 + this.body * 0.66, dt * 0.08));
      this.sta = Math.min(this.cap, this.sta + rg * dt);
      this.stun = Math.max(0, this.stun - dt * lerp(11, 19, this.s.chin) * (this.rock > 0 ? 0.5 : 1));
      if (this.rock > 0) {
        this.rock -= dt;
        if (this.rock <= 0) {
          this.stun *= 0.35;
          fx.emit('recover', { who: this });
        }
      }
      // queued punches
      for (const p of this.q) p.age += dt;
      while (this.q.length && this.q[0].age > 0.62) this.q.shift();
      if (this.q.length && this.flinch <= 0 && this.canStart(this.q[0])) this.start(this.q.shift(), opp, fx);
      for (const H of mo.hand) if (H.a && H.hold && (!H.held || !H.held())) H.hold = false;
    }
    // guard and head movement
    const busy = mo.act && !mo.act.feint && mo.act.t / mo.act.ts < mo.act.a.th + 0.12;
    const rk = this.rock > 0 ? 1 : 0;
    mo.blockT = fight && c.block && !busy ? lerp(1, 0.72, rk) : 0;
    mo.lowT = c.low && c.block ? 1 : 0;
    mo.leanT[0] = fight ? clamp(c.lean[0], -1, 1) * mo.m * (busy ? 0.55 : 1) * lerp(1, 0.5, rk) : 0;
    mo.leanT[1] = fight ? clamp(c.lean[1], -1, 1) * (busy ? 0.5 : 1) * lerp(1, 0.5, rk) : 0;
    mo.tired = damp(mo.tired, clamp(1 - (this.sta - 8) / 62) * 0.95, 1.6, dt);
    mo.rock = damp(mo.rock, fight ? clamp(this.rock * 1.4) * clamp(0.55 + this.stun / 160, 0.55, 1) : 0, rk ? 7 : 3, dt);
    // movement
    const dx = opp.root.x - r.x,
      dz = opp.root.z - r.z,
      d = Math.hypot(dx, dz) || 1,
      fx_ = dx / d,
      fz = dz / d;
    let wx = 0,
      wz = 0,
      yaw = r.yaw;
    if (fight) {
      // cmd is world-space x/z, length <= 1
      const fwd = c.mx * fx_ + c.mz * fz,
        lat = c.mx * fz - c.mz * fx_;
      const base =
        lerp(1.35, 1.95, this.s.foot) *
        lerp(0.66, 1, smooth(0, 50, this.sta)) *
        (busy ? 0.5 : 1) *
        (c.block ? 0.72 : 1) *
        (rk ? 0.52 : 1) *
        (Math.abs(c.lean[0]) + Math.abs(c.lean[1]) > 0.3 ? 0.6 : 1);
      const sf = base * (fwd > 0 ? 1.02 : 0.92),
        sl = base * 0.92;
      wx = fx_ * fwd * sf + fz * lat * sl;
      wz = fz * fwd * sf - fx_ * lat * sl;
      if (this.dash && this.dash.t > 0) {
        this.dash.t -= dt;
        wx += this.dash.x;
        wz += this.dash.z;
      }
      yaw = Math.atan2(dx, dz);
      const e = wrap(yaw - r.yaw);
      r.yaw += e * (1 - Math.exp(-dt * (rk ? 5 : 11)));
    } else if (this.go) {
      const g = this.go,
        gx = g.x - r.x,
        gz = g.z - r.z,
        gd = Math.hypot(gx, gz);
      if (gd > 0.05) {
        const v = Math.min(g.v || 1.2, gd * 2.6);
        wx = (gx / gd) * v;
        wz = (gz / gd) * v;
      }
      const ty = gd > 0.45 && !g.face ? Math.atan2(gx, gz) : (g.yaw ?? r.yaw);
      r.yaw += wrap(ty - r.yaw) * (1 - Math.exp(-dt * 6));
      g.done = gd < 0.12 && Math.abs(wrap((g.yaw ?? r.yaw) - r.yaw)) < 0.2;
    }
    const ac = fight ? 15 : 7;
    this.vel[0] = damp(this.vel[0], wx, ac, dt);
    this.vel[1] = damp(this.vel[1], wz, ac, dt);
    this.kv[0] = damp(this.kv[0], 0, 6.5, dt);
    this.kv[1] = damp(this.kv[1], 0, 6.5, dt);
    let vx = this.vel[0] + this.kv[0],
      vz = this.vel[1] + this.kv[1];
    if (this.state === 'down' && mo.rag.on) vx = vz = 0;
    mo.move(vx, vz, dt); // ropes
    this.rope = 0;
    if (!this.free)
      for (const k of ['x', 'z']) {
        const v = r[k],
          a = Math.abs(v),
          l = LIM;
        if (a > l - 0.16) {
          const pen = a - (l - 0.16);
          this.rope = Math.max(this.rope, clamp(pen / 0.16));
          fx.rope && fx.rope(k, Math.sign(v), k === 'x' ? r.z : r.x, pen, this);
          if (a > l) {
            r[k] = Math.sign(v) * l;
          } else r[k] -= Math.sign(v) * pen * dt * 3.0;
        }
      }
    mo.env = fx.env;
    mo.update(dt); // glove velocities for contact
    for (let i = 0; i < 2; i++) {
      const g = mo.glove(this.gt, i);
      for (let j = 0; j < 3; j++) {
        const v = (g[j] - this.g0[i][j]) / dt;
        this.gv[i][j] = v;
      }
    }
    mo.capsules();
  }
  after() {
    for (let i = 0; i < 2; i++) this.mo.glove(this.g0[i], i);
  }
  // rest-space point on the face hit from a given world direction (for bruises, cuts, swelling)
  facePoint(dir) {
    const R = this.mo.S.Rw[5],
      x = -(R[0] * dir[0] + R[3] * dir[1] + R[6] * dir[2]),
      y = -(R[1] * dir[0] + R[4] * dir[1] + R[7] * dir[2]),
      z = -(R[2] * dir[0] + R[5] * dir[1] + R[8] * dir[2]),
      l = 1 / Math.hypot(x / AX[0], y / AX[1], z / AX[2]);
    return { p: [HEADC[0] + x * l, HEADC[1] + y * l, HEADC[2] + z * l], n: [x, y, z] };
  }
}
export class Combat {
  constructor(a, b, opt = {}) {
    this.f = [a, b];
    this.rng = new Rng(opt.seed || 11);
    this.on = opt.on || (() => {});
    this.env = opt.env || {};
    this.fx = { emit: (n, e) => this.on(n, e), rope: opt.rope, env: opt.env };
    this.t = 0;
    this.sf = 1;
    this.live = true;
    this.diff = opt.dmg || 1;
    this.p = V();
    this.cp = V();
  }
  step(dt) {
    this.t += dt;
    const [a, b] = this.f;
    a.step(dt, b, this.fx);
    b.step(dt, a, this.fx);
    if (this.live) {
      this.contacts(a, b, dt);
      this.contacts(b, a, dt);
    }
    this.separate(a, b);
    a.after();
    b.after();
  }
  separate(a, b) {
    if (a.state === 'down' || b.state === 'down' || a.free || b.free) return;
    const dx = b.root.x - a.root.x,
      dz = b.root.z - a.root.z,
      d = Math.hypot(dx, dz) || 1e-3,
      m = (0.7 * (a.mo.k + b.mo.k)) / 2.16;
    if (d < m) {
      const e = (m - d) * 0.5,
        nx = dx / d,
        nz = dz / d;
      const ra = Math.max(Math.abs(a.root.x), Math.abs(a.root.z)) > 2.55 ? 0.15 : 1,
        rb = Math.max(Math.abs(b.root.x), Math.abs(b.root.z)) > 2.55 ? 0.15 : 1,
        s = ra + rb;
      a.root.x -= (nx * e * 2 * ra) / s;
      a.root.z -= (nz * e * 2 * ra) / s;
      b.root.x += (nx * e * 2 * rb) / s;
      b.root.z += (nz * e * 2 * rb) / s;
    }
  }
  contacts(a, d, dt) {
    if (d.state === 'down') return;
    const ma = a.mo,
      md = d.mo,
      caps = md.caps,
      gr = 0.064 * ma.k,
      p = this.p,
      cp = this.cp;
    for (let h = 0; h < 2; h++) {
      const H = ma.hand[h];
      if (!H.a) continue;
      const T = H.t / H.ts,
        th = H.a.th;
      if (H.done) continue;
      if (T < th * 0.5) continue;
      if (T > th + 0.05) {
        H.done = true;
        if (!H.missed) {
          H.missed = true;
          this.miss(a, d, H);
        }
        continue;
      }
      const g1 = ma.glove(this.g1 || (this.g1 = V()), h),
        g0 = a.g0[h],
        v = a.gv[h],
        sp = Math.hypot(v[0], v[1], v[2]) || 1,
        dir = [v[0] / sp, v[1] / sp, v[2] / sp];
      let done = false;
      const blk = md.block > 0.42 && (d.cmd.low ? H.body : true);
      for (let s = 1; s <= 3 && !done; s++) {
        for (let j = 0; j < 3; j++) p[j] = g0[j] + ((g1[j] - g0[j]) * s) / 3;
        // guard first: solid when blocking, otherwise the gloves get nudged aside and only a square meeting counts
        let gb = -1,
          gd = 9;
        for (const i of [4, 5, 1, 3]) {
          const lead = i === 4 || i === 1,
            hi = md.m > 0 ? (lead ? 0 : 1) : lead ? 1 : 0;
          if (md.hand[hi].a && md.hand[hi].w > 0.5) continue;
          const q = capDist(p, caps[i], cp) - gr - caps[i].r * (blk ? 1.12 : i > 3 ? 0.3 : 0.22);
          if (q < 0 && q < gd) {
            gd = q;
            gb = i;
          }
          if (i > 3) {
            const ov = gr + caps[i].r - capDist(p, caps[i], cp);
            if (ov > 0) {
              const n = [cp[0] - p[0], cp[1] - p[1], cp[2] - p[2]],
                l = Math.hypot(...n) || 1;
              this.nudge(md, hi, (n[0] / l) * ov * 0.5, (n[1] / l) * ov * 0.5, (n[2] / l) * ov * 0.5);
            }
          }
        }
        const hd = capDist(p, caps[8], cp) - gr - caps[8].r;
        let hit = null;
        if (hd < 0) hit = 'head';
        const b1 = capDist(p, caps[7], cp) - gr - caps[7].r,
          b0 = capDist(p, caps[6], cp) - gr - caps[6].r;
        if (!hit && H.body && (b1 < -0.012 || b0 < -0.012)) hit = 'body';
        if (!hit && !H.body && b1 < (H.type.includes('upper') ? -0.1 : -0.035) && p[1] > md.S.pw[3][1] - 0.02) hit = 'chest';
        if (gb >= 0 && (blk || !hit)) {
          done = true;
          this.blocked(a, d, H, h, dir, sp, blk, p);
        } else if (hit) {
          done = true;
          this.land(a, d, H, h, dir, sp, hit, p, gb >= 0);
        }
      }
      if (done) for (let j = 0; j < 3; j++) a.gv[h][j] *= 0.1;
    }
  }
  nudge(m, h, x, y, z) {
    const c = Math.cos(m.root.yaw),
      s = Math.sin(m.root.yaw),
      q = m.hp[h];
    const lx = (c * x - s * z) * m.m,
      lz = s * x + c * z;
    const l = 0.13;
    q.x[0] = clamp(q.x[0] + lx, -l, l);
    q.x[1] = clamp(q.x[1] + y, -l, l);
    q.x[2] = clamp(q.x[2] + lz, -l, 0.05);
  }
  miss(a, d, H) {
    a.sta = Math.max(0, a.sta - H.a.cost * 0.45);
    if (H.a.dmg > 6) {
      a.whiff = 0.32;
    }
    const near = Math.hypot(a.root.x - d.root.x, a.root.z - d.root.z) < a.reach(H.type) + 0.22,
      dodged = near && (Math.abs(d.mo.lean[0]) > 0.35 || Math.abs(d.mo.lean[1]) > 0.35);
    if (dodged) {
      d.tot.slipped++;
      d.rd.slipped++;
      d.edge = 0.75;
    }
    this.on('miss', { by: a, on: d, type: H.type, near, dodged });
  }
  base(a, H, sp) {
    const A = H.a;
    return A.dmg * a.powerF * (1 + (H.power || 0) * 0.42) * clamp(sp / A.vr, 0.62, 1.18);
  }
  blocked(a, d, H, h, dir, sp, full, p) {
    const base = this.base(a, H, sp),
      str = base / 13;
    a.mo.contact(H, dir, 0.012);
    d.tot.blocked++;
    d.rd.blocked++;
    a.unans = 0;
    const brk = full ? lerp(0.2, 0.08, d.s.def) * lerp(1.7, 1, smooth(0, 40, d.sta)) : 0.34;
    const D = base * brk * this.diff;
    d.sta = Math.max(0, d.sta - base * (full ? 0.52 : 0.3));
    if (H.body) d.body = Math.max(0, d.body - D * BK * 0.8);
    else {
      d.head = Math.max(1, d.head - D * HK * 0.8);
      d.stun += D * 1.8;
    }
    d.mo.blockReact(dir, 0.5 + str * 0.9);
    d.kv[0] += dir[0] * str * 0.55;
    d.kv[1] += dir[2] * str * 0.55;
    a.kv[0] -= dir[0] * 0.12;
    a.kv[1] -= dir[2] * 0.12;
    d.lastHit = Math.min(d.lastHit, 0.4);
    this.on('block', { by: a, on: d, type: H.type, h, p: [...p], dir, str, full, body: H.body, D });
  }
  land(a, d, H, h, dir, sp, where, p, grazed) {
    const md = d.mo,
      cp = this.cp,
      head = where === 'head';
    capDist(p, md.caps[head ? 8 : where === 'body' ? 6 : 7], cp);
    const n = [cp[0] - p[0], cp[1] - p[1], cp[2] - p[2]],
      nl = Math.hypot(...n) || 1;
    for (let i = 0; i < 3; i++) n[i] /= nl;
    const sq = clamp(dir[0] * n[0] + dir[1] * n[1] + dir[2] * n[2]); // how square the punch lands
    let D = this.base(a, H, sp) * lerp(0.42, 1.06, smooth(0.15, 0.92, sq)) * (grazed ? 0.62 : 1);
    if (where === 'chest') D *= 0.35;
    const da = d.mo.act,
      mid = da && !da.feint && da.t / da.ts > da.a.th * 0.35 && da.t / da.ts < da.a.th + 0.015,
      counter = head && (mid || d.whiff > 0 || a.edge > 0);
    if (counter) D *= mid ? 1.24 : 1.18;
    const into = Math.max(0, -(d.vel[0] * dir[0] + d.vel[1] * dir[2]));
    D *= 1 + Math.min(0.25, into * 0.12);
    if (d.rope > 0.5) D *= 1.05;
    D *= this.diff * lerp(0.94, 1.06, this.rng.next());
    // where on the head
    let zone = 'body',
      fp = null;
    if (head) {
      const e = [n[0] * 0.55 + dir[0] * 0.45, n[1] * 0.55 + dir[1] * 0.45, n[2] * 0.55 + dir[2] * 0.45];
      fp = d.facePoint(e);
      const y = fp.n[1],
        x = fp.n[0];
      zone =
        H.type.includes('upper') || y < -0.28
          ? 'chin'
          : Math.abs(x) > 0.62
            ? 'temple'
            : y > 0.45
              ? 'forehead'
              : Math.abs(x) > 0.22
                ? x > 0
                  ? 'eyeL'
                  : 'eyeR'
                : 'nose';
      D *= zone === 'chin' ? 1.14 : zone === 'temple' ? 1.1 : zone === 'forehead' ? 0.8 : 1;
    }
    const c = lerp(1.34, 0.72, d.s.chin),
      str = D / 12;
    const jab = H.type === 'jab';
    for (const s of [a.tot, a.rd]) {
      s.landed++;
      s[jab ? 'jL' : 'pL']++;
      s[head ? 'hL' : 'bL']++;
      s.dmg += D;
      s.best = Math.max(s.best, D);
      if (counter) s.counters++;
    }
    a.edge = 0;
    a.hot = Math.min(1, a.hot + 0.12);
    d.lastHit = 0;
    d.unanswered++;
    a.unanswered = 0;
    let ev = null;
    if (head) {
      d.head = Math.max(0, d.head - D * HK * c);
      d.stun += D * 1.46 * c * (1 + (1 - d.head / 100) * 1.7) * (d.sta < 25 ? 1.2 : 1);
      this.damage(d, fp, zone, D, dir);
    } else {
      const b = where === 'chest' ? 0.4 : 1,
        liver = !H.a.h === a.mo.m > 0 && H.type.includes('hook');
      d.body = Math.max(0, d.body - D * BK * b * lerp(1.2, 0.8, d.s.sta));
      d.sta = Math.max(0, d.sta - D * 1.15 * b);
      d.cap = Math.max(28, d.cap - D * 0.33 * b);
      if (d.body < 34 && D > 10 && liver && this.rng.chance(lerp(0.35, 0.08, d.s.heart))) ev = 'bodykd';
      d.stun += D * 0.7;
    }
    const kick = head ? (H.type.includes('upper') ? 0.55 : 1) : 0.55;
    a.mo.contact(H, dir, (head ? 0.055 : 0.025) * clamp(str, 0.4, 1.4));
    md.hitReact(dir, clamp(str * 1.02, 0.22, 1.75) * (head ? 1 : 0.9), !head, (H.a.h ? -1 : 1) * (jab ? 0.3 : 1));
    d.kv[0] += dir[0] * str * 1.05 * kick;
    d.kv[1] += dir[2] * str * 1.05 * kick;
    if (D > 5.5) {
      d.flinch = clamp(0.05 + str * 0.13, 0.05, 0.24);
      if (d.mo.act && d.mo.act.t / d.mo.act.ts < d.mo.act.a.th * 0.55 && D > 8) this.cancel(d);
    }
    // hurt?
    if (head && !ev) {
      if (d.stun >= 100 || d.head <= 0) {
        if (d.head <= 0 || D > 15.5 || d.stun > 150 || (d.rock > 0 && D > 8)) ev = 'kd';
        else ev = 'rock';
      } else if (d.rock > 0 && D > 7.5 && this.rng.chance(clamp((D - 7) / 16 + (1 - d.head / 100) * 0.25))) ev = 'kd';
    }
    const e = {
      by: a,
      on: d,
      type: H.type,
      h,
      p: [...p],
      cp: [...cp],
      dir,
      n,
      str,
      D,
      sq,
      where,
      zone,
      counter,
      power: H.power || 0,
      speed: sp,
      fp,
      kd: ev === 'kd' || ev === 'bodykd',
      rock: ev === 'rock',
      combo: a.comboN,
    };
    if (ev === 'rock') {
      d.rock = lerp(3.6, 2.0, d.s.heart) + (1 - d.head / 100) * 1.2;
      d.stun = 78;
    }
    this.on('hit', e);
    if (e.kd) this.knockdown(a, d, e);
  }
  cancel(d) {
    const mo = d.mo;
    for (const H of mo.hand)
      if (H.a && !H.done && H.t < H.a.th * H.ts) {
        H.done = true;
        H.stop = 1;
        H.missed = true;
        H.fw = [0, 0, 0];
        H.t = (H.a.th + 0.055) * H.ts;
        H.pk = H.pk || V();
        H.pk.set(H.w > 0.1 ? H.p : H.from);
      }
    if (mo.act) {
      mo.act.t = Math.max(mo.act.t, (mo.act.a.th + 0.1) * mo.act.ts);
    }
    d.q.length = 0;
  }
  damage(d, fp, zone, D, dir) {
    const s = d.sw,
      x = fp.p[0];
    if (zone === 'eyeL' || (zone === 'temple' && x > 0)) {
      s.L = Math.min(1, s.L + D * 0.011);
    } else if (zone === 'eyeR' || (zone === 'temple' && x < 0)) s.R = Math.min(1, s.R + D * 0.011);
    if (zone === 'chin' || zone === 'nose') s.M = Math.min(1, s.M + D * 0.008);
    if (zone === 'nose') d.nose = Math.min(1, d.nose + D * 0.012);
    const cut = D > 9 && this.rng.chance((D - 8) * 0.012 * (1 + (s.L + s.R) * 0.8));
    if (cut && (zone.startsWith('eye') || zone === 'temple')) {
      const k = x > 0 ? 'L' : 'R';
      if (d.cuts[k] < 1) {
        d.cuts[k] = Math.min(1, d.cuts[k] + 0.5);
        fp.cut = k;
      }
    }
    void dir;
  }
  knockdown(a, d, e) {
    const mo = d.mo,
      big = clamp(e.D / 16, 0.45, 1.3);
    d.state = 'down';
    d.stT = 0;
    d.downs++;
    d.roundDowns++;
    for (const s of [a.tot, a.rd]) s.kd++;
    d.q.length = 0;
    a.q.length = 0;
    for (const H of mo.hand) {
      H.a = null;
      H.w = 0;
    }
    mo.act = null;
    d.kv[0] *= 0.6;
    d.kv[1] *= 0.6;
    const up = e.type.includes('upper');
    const dir = [e.dir[0], up ? 0.55 : 0.12, e.dir[2]],
      l = Math.hypot(...dir);
    d.koed = d.head <= 0;
    const style =
      e.where !== 'head'
        ? 'fold'
        : d.koed && big > 0.8
          ? this.rng.pick(['timber', 'timber', 'drop'])
          : this.rng.pick(['drop', 'stagger', 'fold']);
    const st = {
      fold: { tone: 0.3, toneT: 0.55, legs: 0.1 },
      drop: { tone: 0.22, toneT: 0.3, legs: 0.2 },
      stagger: { tone: 0.45, toneT: 0.55, legs: 0.42 },
      timber: { tone: 0.95, toneT: 0.85, legs: 0.8 },
    }[style];
    mo.rag.start({
      dir: dir.map(v => v / l),
      power: (e.where === 'head' ? 0.72 : 0.5) * big,
      at: e.where === 'head' ? 'head' : 'body',
      ...st,
    });
    d.fallStyle = style;
    this.on('knockdown', { by: a, on: d, e });
  }
}
