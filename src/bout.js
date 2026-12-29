// Rules of the bout: clock, rounds, knockdowns, the referee, judges and the walk between corners. Runs headless too.
import { clamp, lerp, smooth, wrap, Rng } from './core.js';
import { Combat } from './combat.js';
import { POSE } from './poses.js';
export const CORNER = [
    { x: -2.05, z: 2.05, yaw: Math.PI * 0.75 },
    { x: 2.05, z: -2.05, yaw: -Math.PI * 0.25 },
  ],
  NEUT = [
    { x: 2.12, z: 2.12, yaw: -Math.PI * 0.75 },
    { x: -2.12, z: -2.12, yaw: Math.PI * 0.25 },
  ];
export class RefCtl {
  // referee movement and signals
  constructor(mo) {
    this.mo = mo;
    this.v = [0, 0];
    this.tx = 0;
    this.tz = -1.6;
    this.side = -1;
    this.look = null;
    this.sig = null;
    this.sigT = 0;
    this.mode = 'work';
    this.room = 1.3;
    this.stuck = 0;
    this.was = [9, 9]; // distance to each boxer a step ago
    if (mo) {
      mo.grab = null;
      mo.gw = [0, 0];
      mo.setBase('ref', 0);
      mo.root.x = 0;
      mo.root.z = -1.7;
      mo.plant();
    }
  }
  signal(p, t = 0.7, blend = 0.22) {
    if (!this.mo) return;
    this.mo.setBase(p, blend);
    this.sig = p;
    this.sigT = t;
  }
  step(dt, b) {
    const m = this.mo;
    if (!m) return;
    const [A, Z] = b.C.f,
      mx = (A.root.x + Z.root.x) / 2,
      mz = (A.root.z + Z.root.z) / 2,
      dx = Z.root.x - A.root.x,
      dz = Z.root.z - A.root.z,
      d = Math.hypot(dx, dz) || 1;
    let tx = this.tx,
      tz = this.tz,
      face = null,
      vmax = 1.7;
    if (this.mode === 'work') {
      // stay on the far side of the action from the camera, about two metres off
      const ax = dx / d,
        az = dz / d;
      let nx = -az,
        nz = ax;
      if (nx * b.cam[0] + nz * b.cam[1] > 0) {
        nx = -nx;
        nz = -nz;
      }
      const rx = m.root.x - mx,
        rz = m.root.z - mz,
        u = rx * ax + rz * az,
        w = rx * nx + rz * nz,
        put = (p, q) => [mx + ax * p + nx * q, mz + az * p + nz * q],
        ok = q => Math.abs(q[0]) < 2.6 && Math.abs(q[1]) < 2.6;
      if (!this.lat || u * this.lat < -0.35) this.lat = u < 0 ? -1 : 1;
      let q = put(this.lat * 1.15, 1.65 + Math.max(0, 0.9 - d) * 0.2);
      vmax = 2.3;
      if (!ok(q)) {
        const e = d / 2 + 1.3,
          near = put(this.lat * e, 0.6),
          far = put(-this.lat * e, 0.6);
        q = near;
        if (!ok(near) && ok(far)) {
          q = far;
          this.lat = -this.lat;
        }
      } // no room behind them: stand off one end
      // how much space to leave: less when boxed in and in the camera's way
      const pace = Math.hypot(this.v[0], this.v[1]);
      this.stuck = w < 0.45 && pace < 0.7 ? this.stuck + dt : Math.max(0, this.stuck - dt * 0.7);
      this.room = this.stuck > 0.45 ? 0.95 : 1.3;
      if (w < 0.45) {
        const e = d / 2 + 1.15;
        vmax = 3.1;
        q = Math.abs(u) < e - 0.2 ? put(this.lat * e * 1.1, Math.min(w, 0.2)) : put(this.lat * e, 1.1);
      } // wrong side: round the nearer end
      tx = clamp(q[0], -2.6, 2.6);
      tz = clamp(q[1], -2.6, 2.6);
      face = [mx, mz];
      if (Math.hypot(tx - m.root.x, tz - m.root.z) < 0.28) {
        tx = m.root.x;
        tz = m.root.z;
      }
    } else if (this.mode === 'go') {
      face = this.face;
      vmax = this.vmax || 2.0;
    }
    // never walk through a boxer
    let ex = tx - m.root.x,
      ez = tz - m.root.z;
    const el = Math.hypot(ex, ez),
      sp = Math.min(vmax, el * 2.4);
    if (el > 0.02) {
      ex = (ex / el) * sp;
      ez = (ez / el) * sp;
    }
    const work = this.mode === 'work';
    for (const f of [A, Z]) {
      if (f.free) continue;
      const qx = m.root.x - f.root.x,
        qz = m.root.z - f.root.z,
        q = Math.hypot(qx, qz) || 1,
        was = this.was[f.i],
        come = clamp((was - q) / dt, 0, 3); // how fast this boxer closes in
      this.was[f.i] = q;
      const need = f.state === 'down' ? 0.85 : work ? this.room + come * 0.22 : 1.05;
      if (q < need) {
        const w = Math.min((need - q) * (work ? 5 : 3.4), 3.2);
        ex += (qx / q) * w;
        ez += (qz / q) * w;
        // backed against the ropes: slip out along them
        if (work && Math.abs(m.root.x) > 2.35 && qx * m.root.x > 0) ez += w * 1.1 * Math.sign(tz - m.root.z || 1);
        if (work && Math.abs(m.root.z) > 2.35 && qz * m.root.z > 0) ex += w * 1.1 * Math.sign(tx - m.root.x || 1);
        if (this.mode === 'go' && el > 0.6) {
          ex += (-qz / q) * 0.9 * Math.sign(-qz * (tx - m.root.x) + qx * (tz - m.root.z) || 1);
          ez += (qx / q) * 0.9 * Math.sign(-qz * (tx - m.root.x) + qx * (tz - m.root.z) || 1);
        }
      }
    }
    const top = Math.hypot(ex, ez) / 3.3;
    if (work && top > 1) {
      ex /= top;
      ez /= top;
    }
    const k = 1 - Math.exp(-dt * (work ? 7 : 5));
    this.v[0] += (ex - this.v[0]) * k;
    this.v[1] += (ez - this.v[1]) * k;
    const r = m.root;
    let yaw = r.yaw;
    const v = Math.hypot(this.v[0], this.v[1]);
    if (face && (el < 1.4 || this.mode === 'work')) yaw = Math.atan2(face[0] - r.x, face[1] - r.z);
    else if (v > 0.3) yaw = Math.atan2(this.v[0], this.v[1]);
    r.yaw += wrap(yaw - r.yaw) * (1 - Math.exp(-dt * 6));
    m.move(this.v[0], this.v[1], dt);
    for (const f of [A, Z]) {
      if (f.free || f.state === 'down') continue;
      const qx = r.x - f.root.x,
        qz = r.z - f.root.z,
        q = Math.hypot(qx, qz) || 1e-3,
        gap = 0.62 - q;
      if (gap > 0) {
        const g = Math.min(gap, dt * 4);
        r.x += (qx / q) * g;
        r.z += (qz / q) * g;
      }
    }
    if (Math.abs(r.x) > 2.75 && r.x * this.v[0] > 0) this.v[0] = 0;
    if (Math.abs(r.z) > 2.75 && r.z * this.v[1] > 0) this.v[1] = 0;
    r.x = clamp(r.x, -2.75, 2.75);
    r.z = clamp(r.z, -2.75, 2.75);
    if (this.sigT > 0) {
      this.sigT -= dt;
      if (this.sigT <= 0) {
        m.setBase(this.rest || 'ref', 0.35);
        this.sig = null;
      }
    }
    m.update(dt);
    this.at = el;
  }
  to(x, z, face, v) {
    this.mode = 'go';
    this.tx = x;
    this.tz = z;
    this.face = face;
    this.vmax = v;
  }
}
export class Bout {
  constructor(a, b, o = {}) {
    // o: rounds, secs, seed, on(event), refMo, brains[2], opt
    this.o = { rounds: 3, secs: 90, three: true, dmg: 1, intro: true, ...o };
    this.rng = new Rng((o.seed || 1) * 57 + 9);
    this.on = o.on || (() => {});
    this.C = new Combat(a, b, { seed: o.seed, dmg: this.o.dmg, on: (n, e) => this.event(n, e), rope: o.rope, env: o.env });
    this.brains = o.brains || [null, null];
    this.ref = new RefCtl(o.refMo || null);
    this.cam = [0, 1];
    this.round = 0;
    this.clock = this.o.secs;
    this.phase = 'idle';
    this.t = 0;
    this.cards = [[], [], []];
    this.judge = [
      { d: 1, p: 1, j: 1, a: 1 },
      { d: 0.8, p: 1.3, j: 0.7, a: 1.2 },
      { d: 1.1, p: 0.8, j: 1.35, a: 0.8 },
    ];
    this.result = null;
    this.down = null;
    this.time = 0;
    for (const f of [a, b]) f.reset();
    this.C.live = false;
    this.toCorners(true);
    for (const f of this.C.f) f.state = 'wait';
  }
  get f() {
    return this.C.f;
  }
  event(n, e) {
    if (n === 'knockdown') this.onDown(e.by, e.on, e);
    this.on(n, e);
  }
  toCorners(snap) {
    this.f.forEach((f, i) => {
      const c = CORNER[i];
      f.free = true;
      if (snap) {
        Object.assign(f.root, { x: c.x, z: c.z, yaw: c.yaw, y: 0 });
        f.vel = [0, 0];
        f.mo.plant();
        f.go = null;
      } else f.go = { x: c.x, z: c.z, yaw: c.yaw, v: 1.25 };
    });
  }
  setPhase(p) {
    this.phase = p;
    this.t = 0;
    this.sub = 0;
    this.on('phase', { phase: p, bout: this });
  }
  // ---- flow
  startIntro() {
    this.f.forEach(f => {
      f.state = 'wait';
      f.mo.setBase('loose', 0.3);
    });
    this.ref.mode = 'go';
    this.ref.to(0, 0, [0, 3]);
    this.setPhase('intro');
  }
  startRound() {
    this.round++;
    this.clock = this.o.secs;
    this.f.forEach((f, i) => {
      f.state = 'wait';
      f.roundDowns = 0;
      f.rd = f.newStats();
      f.free = true;
      f.mo.setBase('loose', 0.5);
      f.go = { ...CORNER[i], v: 1 };
      f.unanswered = 0;
      f.q.length = 0;
    });
    const far = this.cam[0] + this.cam[1] > 0 ? -0.95 : 0.95; // off centre, on the far side from the camera
    this.ref.to(far, far, [-far * 3, -far * 3], 1.6);
    this.setPhase('ready');
  }
  bell() {
    this.f.forEach(f => {
      f.state = 'fight';
      f.free = false;
      f.go = null;
      f.mo.setBase('guard', 0.3);
      f.seen0 = false;
      f.lastHit = 9;
      f.lastThrow = 9;
    });
    this.ref.mode = 'work';
    this.ref.signal('refGo', 0.55);
    this.C.live = true;
    this.setPhase('fight');
    this.on('bell', { n: 1, round: this.round });
  }
  endRound() {
    this.C.live = false;
    this.on('bell', { n: 3, round: this.round, end: true });
    this.f.forEach((f, i) => {
      f.state = 'wait';
      f.q.length = 0;
      f.cmd.block = 0;
      f.cmd.lean = [0, 0];
      f.rounds.push(f.rd);
      f.mo.setBase('loose', 0.5);
      f.free = true;
      f.go = null;
      void i;
    });
    this.score();
    this.ref.signal('refSplit', 1.0);
    this.ref.mode = 'work';
    this.setPhase('roundEnd');
  }
  score() {
    const [a, b] = this.f,
      A = a.rd,
      B = b.rd;
    this.cards.forEach((c, i) => {
      const w = this.judge[i],
        v = s => s.dmg * 0.55 * w.d + s.pL * 1.6 * w.p + s.jL * 0.8 * w.j + s.bL * 0.5 + s.thrown * 0.035 * w.a + s.slipped * 0.3;
      const x = v(A),
        y = v(B),
        n = (this.rng.next() - 0.5) * 3.2,
        m = x - y + n;
      let sa = 10,
        sb = 10;
      if (Math.abs(x - y) < 1.2 && x + y < 9 && !A.kd && !B.kd) {
      } else if (m >= 0) sb = 9;
      else sa = 9;
      if (A.kd > B.kd) {
        if (sb > sa) {
          sa = 10;
          sb = 10;
        }
        sb = Math.min(sb, 10) - (A.kd - B.kd);
        if (sa === 9) sa = 10;
      } else if (B.kd > A.kd) {
        if (sa > sb) {
          sa = 10;
          sb = 10;
        }
        sa = Math.min(sa, 10) - (B.kd - A.kd);
        if (sb === 9) sb = 10;
      }
      if (Math.abs(x - y) > 44 && Math.min(x, y) < Math.max(x, y) * 0.3 && A.kd === B.kd) {
        if (m > 0) sb = Math.min(sb, 8);
        else sa = Math.min(sa, 8);
      }
      c.push([Math.max(6, sa), Math.max(6, sb)]);
    });
  }
  totals() {
    return this.cards.map(c => c.reduce((s, r) => [s[0] + r[0], s[1] + r[1]], [0, 0]));
  }
  rest() {
    // recovery between rounds
    this.f.forEach((f, i) => {
      const s = f.s;
      f.head = Math.min(100, f.head + (100 - f.head) * lerp(0.14, 0.26, s.heart));
      f.body = Math.min(100, f.body + 7 + 6 * s.sta);
      f.cap = Math.min(100, f.cap + lerp(12, 24, s.sta));
      f.sta = Math.min(f.cap, f.sta + 60);
      f.stun = 0;
      f.rock = 0;
      f.sw.L *= 0.9;
      f.sw.R *= 0.9;
      f.go = { ...CORNER[i], v: 1.35 };
    });
    this.ref.to(-1.9, -1.9, [0, 0], 1.3);
    this.ref.rest = 'stand';
    this.setPhase('corner');
  }
  onDown(by, on, e) {
    this.placed = false;
    if (this.phase !== 'fight') return;
    this.C.live = false;
    this.down = on;
    this.stander = by;
    this.count = 0;
    this.cT = 0;
    this.risen = false;
    this.will = 0;
    on.free = true;
    by.state = 'wait';
    by.free = true;
    by.mo.setBase('loose', 0.5);
    const d2 = NEUT.map(
      n => Math.hypot(n.x - by.root.x, n.z - by.root.z) + (Math.hypot(n.x - on.root.x, n.z - on.root.z) < 1.3 ? 9 : 0),
    );
    by.go = { ...NEUT[d2[0] < d2[1] ? 0 : 1], v: 1.5 };
    void e;
    // can they get up? 1 = easily, 0 = no chance
    const h = on.head / 100,
      p = on.koed
        ? 0
        : clamp(0.3 + h * 0.85 + (on.s.heart - 0.7) * 0.5 - (on.downs - 1) * 0.1 - (e.e && e.e.power > 0.5 ? 0.05 : 0));
    on.upEase = p;
    const human = !this.brains[on.i];
    this.human = human;
    if (!human) {
      on.upAt = this.rng.next() < p * 1.1 + 0.1 && p > 0 ? clamp(Math.round(9.6 - p * 6.5 + this.rng.range(-1, 1)), 3, 9) : 99;
    } else on.upAt = 99;
    this.pushN = 0;
    this.setPhase('count');
    this.ref.mode = 'go';
  }
  push(i) {
    // player hammering a button to beat the count
    if (this.phase !== 'count' || !this.down || this.down.i !== i || this.risen || this.down.koed) return;
    const e = this.down.upEase;
    this.will = Math.min(1, this.will + lerp(0.03, 0.105, e));
    this.pushN++;
  }
  stepCount(dt) {
    const d = this.down,
      m = d.mo,
      rag = m.rag,
      R = this.ref;
    this.cT += dt;
    const settled = d.stT > 1.15;
    if (this.sub === 0) {
      // send the other boxer away first
      const px = d.root.x,
        pz = d.root.z;
      if (settled && !this.placed) {
        this.placed = true;
        const p = m.S.pw;
        d.root.x = clamp(p[0][0], -2.5, 2.5);
        d.root.z = clamp(p[0][2], -2.5, 2.5);
        d.root.yaw = Math.atan2(p[4][0] - p[0][0], p[4][2] - p[0][2]);
        m.feet.forEach(f => {
          f.t = 1;
        });
      }
      const hx = m.S.pw[5][0],
        hz = m.S.pw[5][2],
        cx = -hx,
        cz = -hz,
        cl = Math.hypot(cx, cz) || 1,
        off = Math.max(cl > 0.4 ? 1.15 : 1.1, 1.1);
      const ax = this.cam[0],
        az = this.cam[1];
      const side = Math.sign(ax * -cz + az * cx) || 1;
      let ox = (cx / cl) * 0.75 - (-cz / cl) * side * 0.75,
        oz = (cz / cl) * 0.75 - (cx / cl) * side * 0.75;
      const ol = Math.hypot(ox, oz) || 1;
      R.to(clamp(hx + (ox / ol) * off, -2.4, 2.4), clamp(hz + (oz / ol) * off, -2.4, 2.4), [hx, hz], 2.4);
      void px;
      void pz;
      if (this.cT > 1.55 && settled) {
        this.sub = 1;
        this.cT = 0.75;
      }
    } else if (this.sub === 1) {
      R.face = [m.S.pw[5][0], m.S.pw[5][2]];
      const prev = this.count;
      if (this.cT >= 1.0) {
        this.cT -= 1.0;
        this.count++;
        this.on('count', { n: this.count, who: d, up: this.risen });
        R.signal(this.count % 2 ? 'refUp' : 'refDn', 1.2, 0.2);
        if (this.count >= 10 && !this.risen) {
          d.koed = true;
          this.finish('KO', this.stander, d);
          return;
        }
        if (this.count === 4 && d.koed && this.rng.chance(0.45)) {
          this.finish('KO', this.stander, d, true);
          return;
        }
      }
      if (!this.risen) {
        const human = this.human;
        if (human) {
          if (this.will >= 1) {
            if (this.count >= 1) this.rise(d);
          } else this.will = Math.max(0, this.will - dt * lerp(0.16, 0.05, d.upEase));
        } else if (this.count >= d.upAt - 2 && prev === this.count && d.upAt < 90) this.rise(d);
      } else {
        this.riseT += dt;
        const q = this.riseT,
          sl = this.riseS;
        if (this.rs === 0 && q > 0.85 * sl) {
          m.setBase('kneel', 0.65 * sl);
          this.rs = 1;
        } else if (this.rs === 1 && q > 1.75 * sl) {
          m.setBase('rise', 0.45 * sl);
          this.rs = 2;
        } else if (this.rs === 2 && q > 2.25 * sl) {
          m.setBase('loose', 0.55 * sl);
          d.go = null;
          this.rs = 3;
          m.plant();
          this.on('risen', { who: d });
        } else if (this.rs === 3 && q > 2.9 * sl) this.rs = 4;
        if (this.rs === 4) {
          d.root.yaw +=
            wrap(
              Math.atan2(
                m.root.x > 0 ? (R.mo ? R.mo.root.x - d.root.x : -1) : R.mo ? R.mo.root.x - d.root.x : 1,
                R.mo ? R.mo.root.z - d.root.z : 0,
              ) - d.root.yaw,
            ) *
            (1 - Math.exp(-dt * 4));
          if (this.count >= 8) {
            // fit to continue?
            const maxed = this.o.three && d.roundDowns >= 3;
            if (maxed || (d.head < 5 && d.downs > 1)) {
              this.finish('TKO', this.stander, d);
              return;
            }
            this.sub = 2;
            this.cT = 0;
            R.signal('refGo', 0.9);
            this.on('boxon', {});
          }
        }
      }
    } else {
      // wave them back together
      if (this.cT < dt * 1.5) {
        for (const f of this.f) f.go = null;
        d.state = 'wait';
        this.stander.go = {
          x: lerp(this.stander.root.x, d.root.x, 0.35),
          z: lerp(this.stander.root.z, d.root.z, 0.35),
          yaw: Math.atan2(d.root.x - this.stander.root.x, d.root.z - this.stander.root.z),
          v: 1.6,
        };
      }
      if (this.cT > 0.75) {
        d.head = Math.min(100, Math.max(d.head, 12) + 7 + 8 * d.s.heart);
        d.stun = 24;
        d.rock = 0;
        d.sta = Math.max(d.sta, Math.min(d.cap, 45));
        for (const f of this.f) {
          f.state = 'fight';
          f.free = false;
          f.go = null;
          f.mo.setBase('guard', 0.35);
          f.seen0 = false;
          f.q.length = 0;
        }
        this.down = null;
        this.C.live = true;
        this.ref.mode = 'work';
        const t = this.t;
        this.phase = 'fight';
        this.t = t;
        this.on('resume', {});
      }
    }
  }
  rise(d) {
    const m = d.mo;
    this.risen = true;
    this.riseT = 0;
    this.rs = 0;
    this.riseS = lerp(1.25, 0.88, d.upEase);
    m.rag.on = false;
    m.ragW = 1;
    m.ragD = 0.95 * this.riseS;
    m.rag.lastOK = false;
    m.setBase('fours', 0);
    d.state = 'rise';
    d.vel = [0, 0];
    d.kv = [0, 0];
    m.tired = 0.8;
    this.on('rising', { who: d });
  }
  finish(how, win, lose, wave) {
    this.C.live = false;
    this.result = {
      how,
      win: win ? win.i : -1,
      lose: lose ? lose.i : -1,
      round: this.round,
      time: this.o.secs - this.clock,
      wave,
    };
    if (how !== 'DEC') {
      this.ref.signal('refStop', 1.2, 0.18);
      this.wv = 0;
      for (const f of this.f) if (f.rounds.length < this.round) f.rounds.push(f.rd);
    }
    if (win) {
      win.state = 'wait';
      win.free = true;
      win.go = null;
      win.mo.setBase('win', 0.45);
    }
    if (lose && lose.state !== 'down' && how === 'TKO') {
      lose.state = 'wait';
      lose.free = true;
      lose.go = null;
      lose.mo.setBase('lose', 0.8);
    }
    this.setPhase('over');
    this.on('over', this.result);
  }
  decision() {
    const T = this.totals();
    let a = 0,
      b = 0;
    for (const [x, y] of T) {
      if (x > y) a++;
      else if (y > x) b++;
    }
    const w = a > b ? 0 : b > a ? 1 : -1,
      sp = a && b ? 'split decision' : a === 3 || b === 3 ? 'unanimous decision' : w < 0 ? 'draw' : 'majority decision';
    const R = {
      how: 'DEC',
      kind: w < 0 ? (a || b ? 'split draw' : 'draw') : sp,
      win: w,
      lose: w < 0 ? -1 : 1 - w,
      round: this.round,
      cards: T,
      time: this.o.secs,
    };
    this.pending = R;
    this.f.forEach((f, i) => {
      f.state = 'wait';
      f.free = true;
      f.mo.setBase('stand', 0.8);
      f.go = { x: i ? 0.64 : -0.64, z: 0.3, yaw: 0, v: 1.15 };
    });
    this.ref.rest = 'stand';
    this.ref.to(0, 0.18, [0, 4], 1.3);
    this.ref.face = [0, 6];
    this.setPhase('decision');
  }
  // the referee holds the near wrist of both men (boxer 0 stands on his right)
  holdWrists() {
    const m = this.ref.mo;
    if (!m || m.grab) return;
    const at = (f, e, w) => {
      const p = f.mo.S.pw,
        o = [0, 0, 0];
      return () => {
        for (let i = 0; i < 3; i++) o[i] = p[w][i] + (p[e][i] - p[w][i]) * 0.38;
        return o;
      };
    };
    m.gw = [0, 0];
    m.grab = [at(this.f[1], 16, 17), at(this.f[0], 8, 9)];
  }
  announce() {
    const R = this.pending;
    this.result = R;
    if (R.win >= 0) {
      const w = this.f[R.win],
        l = this.f[R.lose];
      w.mo.setBase((R.win === 0) === w.mo.m > 0 ? 'win1L' : 'win1', 0.55);
      l.mo.setBase('lose', 0.8);
      if (this.ref.mo) {
        this.holdWrists();
        this.ref.mo.setBase(R.win ? 'refRaise' : 'refRaiseR', 0.55);
        this.ref.sigT = 0;
      } /* the arm next to the referee goes up */
    } else for (const f of this.f) f.mo.setBase('stand', 0.5);
    this.setPhase('over');
    this.on('over', R);
  }
  step(dt) {
    this.t += dt;
    this.time += dt;
    const [a, b] = this.f;
    for (let i = 0; i < 2; i++)
      if (this.brains[i]) {
        this.brains[i].step(dt);
      }
    this.C.step(dt);
    this.ref.step(dt, this);
    switch (this.phase) {
      case 'intro':
        if (this.t > (this.o.introT || 16.5) || this.skip) {
          this.skip = false;
          this.startRound();
        }
        break;
      case 'ready':
        if (this.t > (this.o.readyT || 1.6)) this.bell();
        break;
      case 'fight': {
        const p = this.clock;
        this.clock = Math.max(0, this.clock - dt);
        if (p > 10 && this.clock <= 10) this.on('ten', {});
        if (this.clock <= 0) {
          this.endRound();
          break;
        } // referee steps in when a hurt boxer is no longer answering
        for (const f of this.f)
          if (f.state === 'fight' && f.unanswered >= 9 && f.head < 14 && f.lastThrow > 1.6 && f.lastHit < 0.3) {
            f.free = true;
            this.finish('TKO', this.f[1 - f.i], f);
            break;
          }
        break;
      }
      case 'count':
        this.stepCount(dt);
        break;
      case 'roundEnd':
        if (this.t > 1.5) {
          if (this.round >= this.o.rounds) this.decision();
          else this.rest();
        }
        break;
      case 'corner':
        this.f.forEach((f, i) => {
          if (f.go && f.go.done && f.mo.g1 !== POSE.sit) {
            f.go = null;
            f.mo.setBase('sit', 0.7);
            f.root.yaw = CORNER[i].yaw;
          }
          if (f.mo.g1 === POSE.sit) f.sta = Math.min(f.cap, f.sta + dt * 12);
        });
        if (this.t > (this.o.restT || 9) || this.skip) {
          this.skip = false;
          this.ref.rest = 'ref';
          this.startRound();
        }
        break;
      case 'decision':
        if (this.t > 1 && this.f.every(f => !f.go || f.go.done)) this.holdWrists();
        if (this.t > (this.o.decT || 5.5) || this.skip) {
          this.skip = false;
          this.announce();
        }
        break;
      case 'over':
        if (this.result.how !== 'DEC') {
          this.wv += dt;
          if (this.wv > 0.5 && this.wv < 2.6) {
            const k = Math.floor((this.wv - 0.5) / 0.42);
            if (k !== this.wk) {
              this.wk = k;
              this.ref.signal(k % 2 ? 'refStop' : 'refOpen', 0.8, 0.2);
            }
          }
        }
        break;
    }
  }
}
void smooth;
