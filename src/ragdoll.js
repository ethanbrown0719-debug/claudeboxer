// Position-based ragdoll used for knockdowns. Works on world-space bone transforms, so it starts exactly from the animated pose.
import { clamp, lerp, smooth } from './core.js';
import { B, frame, mul, mulT, slerpM, swing, app, appT } from './rig.js';
export const PAR = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 0, 10, 11, 12, 3, 14, 15, 16, 0, 18, 19, 20, 7, 15];
const N = 20,
  P = {
    hL: 0,
    hR: 1,
    sp: 2,
    pf: 3,
    sL: 4,
    sR: 5,
    nk: 6,
    cf: 7,
    eL: 8,
    eR: 9,
    wL: 10,
    wR: 11,
    kL: 12,
    kR: 13,
    aL: 14,
    aR: 15,
    tL: 16,
    tR: 17,
    hd: 18,
    hf: 19,
  };
const RAD = [
    0.115, 0.115, 0.1, 0.1, 0.085, 0.085, 0.07, 0.1, 0.045, 0.045, 0.062, 0.062, 0.06, 0.06, 0.045, 0.045, 0.028, 0.028, 0.092,
    0.075,
  ],
  IM = [0.45, 0.45, 0.5, 0.7, 0.75, 0.75, 0.8, 0.7, 1.7, 1.7, 1.6, 1.6, 0.95, 0.95, 1.6, 1.6, 2.4, 2.4, 1.0, 1.2];
const v = () => new Float32Array(3),
  m = () => new Float32Array(9);
export class Ragdoll {
  constructor(S) {
    this.S = S;
    this.x = new Float32Array(N * 3);
    this.q = new Float32Array(N * 3);
    this.v = new Float32Array(N * 3);
    this.on = false;
    this.R = PAR.map(() => m());
    this.p = PAR.map(() => v());
    this.err = PAR.map(() => v());
    this.last = new Float32Array(N * 3);
    this.lastOK = false;
    this.nrm = [v(), v(), v(), v()];
    this.t = 0;
  }
  read(o) {
    // particle positions from the skeleton
    const S = this.S,
      k = S.k,
      W = S.pw,
      R = S.Rw,
      st = (i, a) => {
        o[i * 3] = a[0];
        o[i * 3 + 1] = a[1];
        o[i * 3 + 2] = a[2];
      },
      at = (i, b, x, y, z) => {
        const r = R[b],
          p = W[b];
        for (let j = 0; j < 3; j++) o[i * 3 + j] = p[j] + (r[j * 3] * x + r[j * 3 + 1] * y + r[j * 3 + 2] * z) * k;
      };
    st(0, W[10]);
    st(1, W[18]);
    st(2, W[2]);
    at(3, 0, 0, 0.03, 0.125);
    st(4, W[7]);
    st(5, W[15]);
    st(6, W[4]);
    at(7, 3, 0, 0.06, 0.15);
    st(8, W[8]);
    st(9, W[16]);
    const g = 0.1 * k;
    for (const [i, h, f, b] of [
      [10, 9, 8, 0],
      [11, 17, 16, 1],
    ]) {
      const d = Math.hypot(W[h][0] - W[f][0], W[h][1] - W[f][1], W[h][2] - W[f][2]);
      for (let j = 0; j < 3; j++) o[i * 3 + j] = W[h][j] + ((W[h][j] - W[f][j]) / d) * g;
    }
    st(12, W[11]);
    st(13, W[19]);
    st(14, W[12]);
    st(15, W[20]);
    st(16, W[13]);
    st(17, W[21]);
    at(18, 5, 0, 0.105, 0.015);
    at(19, 5, 0, 0.035, 0.125);
  }
  track(dt) {
    const t = this._t || (this._t = new Float32Array(N * 3));
    this.read(t);
    if (this.lastOK) for (let i = 0; i < N * 3; i++) this.v[i] += ((t[i] - this.last[i]) / dt - this.v[i]) * 0.5;
    this.last.set(t);
    this.lastOK = true;
  } // call while animated: keeps velocities ready
  dist(a, b, X = this.x) {
    return Math.hypot(X[a * 3] - X[b * 3], X[a * 3 + 1] - X[b * 3 + 1], X[a * 3 + 2] - X[b * 3 + 2]);
  }
  start(opt = {}) {
    // opt: dir (world), power, at 'head'|'body', tone, spin
    const S = this.S,
      k = S.k,
      x = this.x,
      V = this.v;
    this.read(x);
    this.on = true;
    this.t = 0;
    this.still = 0;
    this.lt = 0;
    this.tone0 = opt.tone ?? 0.35;
    this.toneT = opt.toneT ?? 0.35;
    this.legT = Math.max(0.02, opt.legs ?? 0.1);
    this.q.set(x);
    for (let i = 0; i < N * 3; i++) V[i] = clamp(V[i], -2.2, 2.2) * 0.8;
    const d = opt.dir || [0, 0, -1],
      pw = opt.power ?? 1,
      add = (i, s) => {
        V[i * 3] += d[0] * s;
        V[i * 3 + 1] += d[1] * s;
        V[i * 3 + 2] += d[2] * s;
      };
    if (opt.at === 'body') {
      add(3, 2.2 * pw);
      add(7, 1.4 * pw);
      add(2, 1.4 * pw);
      add(18, -0.4 * pw);
    } else {
      add(18, 4.6 * pw);
      add(19, 5.0 * pw);
      add(6, 1.7 * pw);
      add(7, 1.3 * pw);
      add(4, 1.1 * pw);
      add(5, 1.1 * pw);
      add(2, 0.55 * pw);
    }
    for (let i = 0; i < N; i++) V[i * 3 + 1] -= 0.25;
    const C = (this.cs = []),
      D = (a, b) => this.dist(a, b),
      rig = (l, s = 1) => {
        for (let i = 0; i < l.length; i++)
          for (let j = i + 1; j < l.length; j++) {
            const d = D(l[i], l[j]);
            C.push([l[i], l[j], d, d, s, 0]);
          }
      };
    rig([0, 1, 2, 3]);
    rig([4, 5, 6, 7]);
    rig([6, 18, 19]);
    const r = (a, b, lo, hi, s = 1) => C.push([a, b, lo, hi, s, 0]);
    const ds = D(2, 6);
    r(2, 6, ds * 0.93, ds * 1.02, 0.9);
    const tl = S.p0[7][1] - S.p0[10][1];
    r(0, 4, tl * 0.72, tl * 1.1, 0.5);
    r(1, 5, tl * 0.72, tl * 1.1, 0.5);
    r(0, 5, tl * 0.86, tl * 1.16, 0.5);
    r(1, 4, tl * 0.86, tl * 1.16, 0.5);
    r(3, 7, tl * 0.52, tl * 1.12, 0.5);
    r(2, 7, ds * 0.55, ds * 1.12, 0.5);
    const n = 0.165 * k;
    r(18, 4, n * 1.02, n * 1.85, 0.6);
    r(18, 5, n * 1.02, n * 1.85, 0.6);
    r(19, 7, 0.115 * k, 0.34 * k, 0.6);
    r(18, 7, 0.19 * k, 0.4 * k, 0.5);
    for (const [s, e, w] of [
      [4, 8, 10],
      [5, 9, 11],
    ]) {
      r(s, e, S.lu, S.lu);
      const f = S.lf + 0.1 * k;
      r(e, w, f, f);
      r(s, w, (S.lu + f) * 0.34, (S.lu + f) * 0.985, 0.8);
      r(w, 7, 0.15 * k, 9, 0.5);
      r(e, 7, 0.15 * k, 9, 0.4);
      r(w, 3, 0.16 * k, 9, 0.5);
    }
    for (const [h, kn, a, t, o] of [
      [0, 12, 14, 16, 1],
      [1, 13, 15, 17, 0],
    ]) {
      r(h, kn, S.lt, S.lt);
      r(kn, a, S.lc, S.lc);
      r(h, a, (S.lt + S.lc) * 0.36, (S.lt + S.lc) * 0.985, 0.9);
      const f = Math.hypot(S.p0[13][0] - S.p0[12][0], S.p0[13][1] - S.p0[12][1], S.p0[13][2] - S.p0[12][2]);
      r(a, t, f, f);
      r(kn, t, S.lc * 0.9, S.lc * 1.13, 0.5);
      r(kn, 3, S.lt * 0.52, S.lt * 1.1, 0.35);
      r(kn, o, S.lt * 0.92, 9, 0.4);
    }
    r(12, 13, 0.13 * k, 0.85, 0.5);
    r(14, 15, 0.11 * k, 1.05, 0.5);
    r(10, 11, 0.12 * k, 9, 0.5);
    // muscle tone: hold the pose of the moment, fading out
    for (const [a, b, s, q] of [
      [4, 10, 1],
      [5, 11, 1],
      [10, 7, 0.8],
      [11, 7, 0.8],
      [0, 14, 1.2, 2],
      [1, 15, 1.2, 2],
      [0, 4, 1],
      [1, 5, 1],
      [3, 7, 1],
      [18, 7, 1],
      [12, 13, 0.8],
      [2, 18, 0.7],
    ])
      C.push([a, b, D(a, b), D(a, b), s, q || 1]);
    // relation between particle frames and the bones at this instant
    const F = (this.F = {}),
      rel = (n, f, bones) => {
        const o = {};
        for (const b of bones) {
          const r = m(),
            R = S.Rw[b];
          for (let i = 0; i < 3; i++)
            for (let j = 0; j < 3; j++) r[i * 3 + j] = f[i] * R[j] + f[3 + i] * R[3 + j] + f[6 + i] * R[6 + j];
          o[b] = r;
        }
        F[n] = o;
      };
    this.nOK = false;
    this.limbInit();
    this.frames();
    const f = this.f;
    rel('pel', f.pel, [0]);
    rel('che', f.che, [3, 6, 14]);
    rel('hea', f.hea, [5]);
    rel('uL', f.uL, [7]);
    rel('fL', f.fL, [8, 9]);
    rel('uR', f.uR, [15]);
    rel('fR', f.fR, [16, 17]);
    rel('tL', f.tL, [10]);
    rel('cL', f.cL, [11]);
    rel('oL', f.oL, [12, 13]);
    rel('tR', f.tR, [18]);
    rel('cR', f.cR, [19]);
    rel('oR', f.oR, [20, 21]);
    this.hipOff = v();
    const ho = this.hipOff;
    const mid = [0, 1, 2].map(j => (x[j] + x[3 + j]) / 2),
      h = S.pw[0],
      R = f.pel;
    for (let i = 0; i < 3; i++) ho[i] = R[i] * (h[0] - mid[0]) + R[3 + i] * (h[1] - mid[1]) + R[6 + i] * (h[2] - mid[2]);
    this.write();
    for (let b = 0; b < 24; b++) for (let j = 0; j < 3; j++) this.err[b][j] = S.pw[b][j] - this.p[b][j];
  }
  limbInit() {
    const S = this.S;
    [
      [8, 0],
      [16, 1],
      [11, 2],
      [19, 3],
    ].forEach(([b, i]) => {
      const n = this.nrm[i],
        j = i < 2 ? B[i ? 'uparmR' : 'uparmL'] : B[i === 3 ? 'thighR' : 'thighL'],
        a = S.pw[j],
        e = S.pw[b],
        w = S.pw[b + 1],
        u = [e[0] - a[0], e[1] - a[1], e[2] - a[2]],
        f = [w[0] - e[0], w[1] - e[1], w[2] - e[2]];
      n[0] = u[1] * f[2] - u[2] * f[1];
      n[1] = u[2] * f[0] - u[0] * f[2];
      n[2] = u[0] * f[1] - u[1] * f[0];
      const l = Math.hypot(...n);
      if (l < 0.004) {
        const R = S.Rw[i < 2 ? 3 : 0];
        n[0] = R[0];
        n[1] = R[3];
        n[2] = R[6];
        if (i >= 2) {
          n[0] = R[0];
        }
      } else {
        n[0] /= l;
        n[1] /= l;
        n[2] /= l;
      }
    });
  }
  frames() {
    // orthonormal frames spanned by particles
    const x = this.x,
      f =
        this.f ||
        (this.f = {
          pel: m(),
          che: m(),
          hea: m(),
          uL: m(),
          fL: m(),
          uR: m(),
          fR: m(),
          tL: m(),
          cL: m(),
          oL: m(),
          tR: m(),
          cR: m(),
          oR: m(),
        }),
      d = this._d || (this._d = v()),
      n = this._n || (this._n = v()),
      e = this._e || (this._e = v()),
      D = (o, a, b) => {
        for (let j = 0; j < 3; j++) o[j] = x[b * 3 + j] - x[a * 3 + j];
        return o;
      };
    D(n, 1, 0);
    for (let j = 0; j < 3; j++) d[j] = x[6 + j] - (x[j] + x[3 + j]) / 2;
    frame(f.pel, d, n);
    D(n, 5, 4);
    for (let j = 0; j < 3; j++) d[j] = x[18 + j] - x[21 + j];
    {
      const nk = [0, 1, 2].map(j => x[18 + j] - (x[21 + j] * 0.5 + x[6 + j] * 0.5));
      for (let j = 0; j < 3; j++) d[j] = nk[j];
    }
    frame(f.che, n, d);
    D(d, 6, 18);
    D(n, 18, 19);
    frame(f.hea, d, n);
    [
      [4, 8, 10, 'uL', 'fL', 0],
      [5, 9, 11, 'uR', 'fR', 1],
      [0, 12, 14, 'tL', 'cL', 2],
      [1, 13, 15, 'tR', 'cR', 3],
    ].forEach(([a, b, c, u, w, i]) => {
      D(d, a, b);
      D(e, b, c);
      const N = this.nrm[i];
      n[0] = d[1] * e[2] - d[2] * e[1];
      n[1] = d[2] * e[0] - d[0] * e[2];
      n[2] = d[0] * e[1] - d[1] * e[0];
      const l = Math.hypot(...n),
        full = Math.hypot(...d) * Math.hypot(...e);
      const k = clamp((l / full - 0.06) / 0.18);
      if (l > 1e-6) {
        const s = n[0] * N[0] + n[1] * N[1] + n[2] * N[2] < 0 ? -1 : 1;
        for (let j = 0; j < 3; j++) N[j] += ((n[j] / l) * s - N[j]) * k;
        const q = Math.hypot(...N) || 1;
        for (let j = 0; j < 3; j++) N[j] /= q;
      }
      frame(f[u], d, N);
      frame(f[w], e, N);
    });
    [
      [14, 16, 'oL', 2],
      [15, 17, 'oR', 3],
    ].forEach(([a, b, o, i]) => {
      D(d, a, b);
      frame(f[o], d, this.nrm[i]);
    });
    return f;
  }
  write() {
    // bones from particles
    const R = this.R,
      p = this.p,
      f = this.frames(),
      F = this.F,
      S = this.S,
      p0 = S.p0,
      x = this.x,
      c = (b, fr, n) => mul(R[b], fr, F[n][b]);
    c(0, f.pel, 'pel');
    for (const b of [3, 6, 14]) c(b, f.che, 'che');
    c(5, f.hea, 'hea');
    c(7, f.uL, 'uL');
    c(8, f.fL, 'fL');
    c(9, f.fL, 'fL');
    c(15, f.uR, 'uR');
    c(16, f.fR, 'fR');
    c(17, f.fR, 'fR');
    c(10, f.tL, 'tL');
    c(11, f.cL, 'cL');
    c(12, f.oL, 'oL');
    c(13, f.oL, 'oL');
    c(18, f.tR, 'tR');
    c(19, f.cR, 'cR');
    c(20, f.oR, 'oR');
    c(21, f.oR, 'oR');
    slerpM(R[1], R[0], R[3], 0.28);
    slerpM(R[2], R[0], R[3], 0.64);
    slerpM(R[4], R[3], R[5], 0.5);
    for (const [w, u, fo, r0] of [
      [22, 7, 8, 0],
      [23, 15, 16, 1],
    ]) {
      const a = this._a || (this._a = v()),
        b = this._b || (this._b = v()),
        T = this._T || (this._T = m()),
        U = this._U || (this._U = m());
      let l = 0;
      for (let j = 0; j < 3; j++) {
        a[j] = p0[fo][j] - p0[u][j];
        l += a[j] * a[j];
      }
      l = Math.sqrt(l);
      for (let j = 0; j < 3; j++) a[j] /= l;
      app(b, R[3], a);
      app(a, R[u], a);
      swing(T, b, a);
      mul(U, T, R[3]);
      slerpM(R[w], U, R[u], 0.28);
      void r0;
    }
    const h = this.hipOff,
      G = f.pel;
    for (let i = 0; i < 3; i++) p[0][i] = (x[i] + x[3 + i]) / 2 + G[i * 3] * h[0] + G[i * 3 + 1] * h[1] + G[i * 3 + 2] * h[2];
    fk(p, R, p0); // put the chest where its particles are and let limbs follow their own particles
    const L = (b, i) => {
      for (let j = 0; j < 3; j++) p[b][j] = x[i * 3 + j];
    };
    L(7, 4);
    L(15, 5);
    L(22, 4);
    L(23, 5);
    L(8, 8);
    L(16, 9);
    L(11, 12);
    L(19, 13);
    L(12, 14);
    L(20, 15);
    L(13, 16);
    L(21, 17);
    for (const [b, u, k] of [
      [9, 8, S.lf],
      [17, 16, S.lf],
    ]) {
      const i = b === 9 ? 10 : 11,
        l = this.dist(i, b === 9 ? 8 : 9);
      for (let j = 0; j < 3; j++) p[b][j] = p[u][j] + ((x[i * 3 + j] - p[u][j]) / l) * k;
    }
    for (let j = 0; j < 3; j++) {
      const e = x[18 + j] - p[4][j];
      p[4][j] += e;
      p[3][j] += e;
      p[2][j] += e * 0.66;
      p[1][j] += e * 0.3;
      p[5][j] += e;
      p[6][j] += e;
      p[14][j] += e;
    }
  }
  shoulders() {
    // joint stops: an upper arm swings no further up, back or across the chest than a real shoulder allows
    const x = this.x,
      k = 0.16;
    let ax = x[12] - x[15],
      ay = x[13] - x[16],
      az = x[14] - x[17],
      l = 1 / (Math.hypot(ax, ay, az) || 1);
    ax *= l;
    ay *= l;
    az *= l;
    let ux = x[18] - (x[21] + x[6]) / 2,
      uy = x[19] - (x[22] + x[7]) / 2,
      uz = x[20] - (x[23] + x[8]) / 2;
    const d = ux * ax + uy * ay + uz * az;
    ux -= d * ax;
    uy -= d * ay;
    uz -= d * az;
    l = 1 / (Math.hypot(ux, uy, uz) || 1);
    ux *= l;
    uy *= l;
    uz *= l;
    const fx = ay * uz - az * uy,
      fy = az * ux - ax * uz,
      fz = ax * uy - ay * ux;
    for (const [s, e, w, g] of [
      [12, 24, 30, 1],
      [15, 27, 33, -1],
    ]) {
      const dx = x[e] - x[s],
        dy = x[e + 1] - x[s + 1],
        dz = x[e + 2] - x[s + 2],
        L = Math.hypot(dx, dy, dz) || 1;
      let X = ((dx * ax + dy * ay + dz * az) * g) / L,
        Y = (dx * ux + dy * uy + dz * uz) / L,
        Z = (dx * fx + dy * fy + dz * fz) / L;
      const lo = lerp(-0.45, -0.12, clamp(Y * 1.6 + 0.5));
      if (Y <= 0.56 && Z >= lo && X >= -0.34) continue;
      Y = Math.min(Y, 0.56);
      Z = Math.max(Z, lo);
      X = Math.max(X, -0.34);
      let q = Math.hypot(X, Y, Z);
      if (q < 0.3) {
        X += 0.3;
        Z += 0.3;
        q = Math.hypot(X, Y, Z);
      }
      X *= (g * L) / q;
      Y *= L / q;
      Z *= L / q;
      for (let j = 0; j < 3; j++) {
        const t =
          (j === 0 ? ax * X + ux * Y + fx * Z : j === 1 ? ay * X + uy * Y + fy * Z : az * X + uz * Y + fz * Z) -
          (j === 0 ? dx : j === 1 ? dy : dz);
        x[e + j] += t * k;
        x[w + j] += t * k;
        x[s + j] -= t * k * 0.25;
      }
    }
  }
  offHead(e, w) {
    // forearm and glove against the head
    const x = this.x,
      K = this.S.k,
      a = e * 3,
      b = w * 3,
      c = 54;
    let dx = x[b] - x[a],
      dy = x[b + 1] - x[a + 1],
      dz = x[b + 2] - x[a + 2];
    const t = clamp(
      ((x[c] - x[a]) * dx + (x[c + 1] - x[a + 1]) * dy + (x[c + 2] - x[a + 2]) * dz) / (dx * dx + dy * dy + dz * dz || 1),
    );
    dx = x[c] - x[a] - dx * t;
    dy = x[c + 1] - x[a + 1] - dy * t;
    dz = x[c + 2] - x[a + 2] - dz * t;
    const r = lerp(0.135, 0.16, smooth(0.55, 1, t)) * K,
      l = Math.hypot(dx, dy, dz) || 1e-6;
    if (l >= r) return;
    const f = ((r - l) / l) * 0.3,
      p = [dx * f, dy * f, dz * f];
    for (let j = 0; j < 3; j++) {
      x[c + j] += p[j] * 0.4;
      x[57 + j] += p[j] * 0.4;
      x[a + j] -= p[j] * (1 - t) * 0.9;
      x[b + j] -= p[j] * t * 0.9;
    }
  }
  step(dt, env) {
    // env: {rope(x,y,z,pen)}
    if (!this.on) return;
    if (this.lt > 2.6) {
      this.t += dt;
      this.speed = 0;
      this.still += dt;
      return 0;
    }
    /* at rest: hold the pose */ {
      const y = i => this.x[i * 3 + 1],
        hi = 0.36 * this.S.k;
      this.lt = Math.max(y(0), y(1), y(2), y(18)) < hi ? this.lt + dt : 0;
    }
    const cool = 1 - 0.96 * smooth(0.35, 1.2, this.lt);
    const n = 8,
      h = dt / n,
      x = this.x,
      V = this.v,
      q = this.q,
      cs = this.cs;
    this.t += dt;
    const tone = this.tone0 * clamp(1 - this.t / this.toneT),
      toneL = clamp(1 - (this.t / this.legT) ** 2) * 0.9,
      lim = 2.98;
    let mv = 0;
    for (let s = 0; s < n; s++) {
      for (let i = 0; i < N; i++) {
        const o = i * 3;
        V[o + 1] -= 9.81 * h;
        const d = 1 - h * 0.35;
        V[o] *= d;
        V[o + 1] *= d;
        V[o + 2] *= d;
        for (let j = 0; j < 3; j++) {
          q[o + j] = x[o + j];
          x[o + j] += V[o + j] * h;
        }
      }
      for (const c of cs) {
        const a = c[0] * 3,
          b = c[1] * 3,
          dx = x[b] - x[a],
          dy = x[b + 1] - x[a + 1],
          dz = x[b + 2] - x[a + 2],
          l = Math.hypot(dx, dy, dz) || 1e-6;
        let e;
        if (c[5]) {
          const tn = c[5] === 2 ? toneL : tone;
          if (tn < 0.01) continue;
          e = (l - c[2]) * Math.min(1, tn * c[4] * 0.25);
        } else {
          e = l < c[2] ? l - c[2] : l > c[3] ? l - c[3] : 0;
          if (!e) continue;
          e *= c[4];
        }
        const wa = IM[c[0]],
          wb = IM[c[1]],
          g = e / l / (wa + wb);
        x[a] += dx * g * wa;
        x[a + 1] += dy * g * wa;
        x[a + 2] += dz * g * wa;
        x[b] -= dx * g * wb;
        x[b + 1] -= dy * g * wb;
        x[b + 2] -= dz * g * wb;
      }
      this.shoulders();
      for (const [e, w] of [
        [8, 10],
        [9, 11],
      ])
        this.offHead(e, w);
      // knees and elbows only bend the right way
      for (const [hp, kn, an, sd] of [
        [0, 12, 14, 1],
        [1, 13, 15, 1],
      ]) {
        const mx = (x[hp * 3] + x[an * 3]) / 2 - x[kn * 3],
          my = (x[hp * 3 + 1] + x[an * 3 + 1]) / 2 - x[kn * 3 + 1],
          mz = (x[hp * 3 + 2] + x[an * 3 + 2]) / 2 - x[kn * 3 + 2];
        const fx = x[9] - x[6],
          fy = x[10] - x[7],
          fz = x[11] - x[8],
          fl = Math.hypot(fx, fy, fz) || 1;
        const dt2 = (mx * fx + my * fy + mz * fz) / fl;
        if (dt2 > 0.005) {
          const c = (dt2 - 0.005) * 0.22;
          x[kn * 3] += (fx / fl) * c;
          x[kn * 3 + 1] += (fy / fl) * c;
          x[kn * 3 + 2] += (fz / fl) * c;
        }
        void sd;
      }
      const K = this.S.k;
      for (let i = 0; i < N; i++) {
        const o = i * 3,
          r = RAD[i] * K;
        if (x[o + 1] < r) {
          const pen = r - x[o + 1];
          x[o + 1] += pen * 0.75;
          const fr = Math.min(1, 0.28 + pen * 40);
          x[o] += (q[o] - x[o]) * fr;
          x[o + 2] += (q[o + 2] - x[o + 2]) * fr;
        }
        for (const j of [0, 2]) {
          const w = x[o + j],
            y = x[o + 1];
          if (Math.abs(w) > lim - r && y > 0.2 && y < 1.5) {
            const pn = Math.abs(w) - (lim - r);
            x[o + j] -= Math.sign(w) * pn * 0.22;
            if (env && s === 0) env.rope(j, Math.sign(w), x[o + 2 - j], y, pn);
          }
          if (Math.abs(w) > 3.5) x[o + j] = Math.sign(w) * 3.5;
        }
      }
      if (cool < 1) for (let i = 0; i < N * 3; i++) x[i] = q[i] + (x[i] - q[i]) * cool; // once he is down, let the body come to rest
      for (let i = 0; i < N; i++) {
        const o = i * 3;
        for (let j = 0; j < 3; j++) V[o + j] = clamp((x[o + j] - q[o + j]) / h, -7, 7);
        if (x[o + 1] < RAD[i] * K + 0.004) {
          if (V[o + 1] > 0.4) V[o + 1] = 0.4;
          const d = 1 - 5 * h;
          V[o] *= d;
          V[o + 2] *= d;
        }
      }
    }
    for (let i = 0; i < N * 3; i++) mv = Math.max(mv, Math.abs(V[i]));
    this.speed = mv;
    this.still = mv < 0.35 ? this.still + dt : 0;
    this.write();
    return mv;
  }
  impact() {
    let e = 0;
    for (const i of [18, 4, 5, 2, 0, 1]) e = Math.max(e, -this.v[i * 3 + 1]);
    return e;
  }
  apply(w = 1) {
    // blend the ragdoll pose over the solved animation; limb lengths stay intact
    const S = this.S,
      R = S.Rw,
      p = S.pw,
      a = this._ap || (this._ap = [m(), PAR.map(() => v()), PAR.map(() => v())]),
      T = a[0],
      A = a[1];
    if (w >= 0.999) {
      for (let b = 0; b < 24; b++) {
        R[b].set(this.R[b]);
        p[b].set(this.p[b]);
        if (this.t < 0.25) {
          const k = 1 - this.t / 0.25;
          for (let j = 0; j < 3; j++) p[b][j] += this.err[b][j] * k;
        }
      }
      S.pack();
      return;
    }
    for (let b = 0; b < 24; b++) {
      slerpM(T, R[b], this.R[b], w);
      A[b].set(p[b]);
      R[b].set(T);
    }
    for (let j = 0; j < 3; j++) p[0][j] += (this.p[0][j] - p[0][j]) * w;
    fk(p, R, S.p0);
    let lo = 0;
    for (const [b, r] of [
      [9, 0.06],
      [17, 0.06],
      [11, 0.055],
      [19, 0.055],
      [12, 0.06],
      [20, 0.06],
      [5, 0.05],
      [8, 0.045],
      [16, 0.045],
      [0, 0.1],
      [3, 0.1],
    ])
      lo = Math.max(lo, r * S.k - p[b][1]);
    if (lo > 0) for (let b = 0; b < 24; b++) p[b][1] += lo;
    S.pack();
  }
}
export function fk(p, R, p0) {
  for (let b = 1; b < 24; b++) {
    const a = PAR[b];
    if (b >= 22) {
      p[b].set(p[a]);
      continue;
    }
    const r = R[a],
      x = p0[b][0] - p0[a][0],
      y = p0[b][1] - p0[a][1],
      z = p0[b][2] - p0[a][2];
    for (let j = 0; j < 3; j++) p[b][j] = p[a][j] + r[j * 3] * x + r[j * 3 + 1] * y + r[j * 3 + 2] * z;
  }
  return p;
}
void appT;
void mulT;
