// Skeleton solver. A pose is a flat Float32Array of "boxer channels"; solve() turns it into 22 global bone transforms.
// Frame: +Y up, fighter faces +Z, fighter's left is +X. Rotations stored row-major 3x3 deltas from the rest pose.
import { clamp } from './core.js';
export const B = {};
export const BN = [
  'hips',
  'spine1',
  'spine2',
  'chest',
  'neck',
  'head',
  'clavL',
  'uparmL',
  'foreL',
  'handL',
  'thighL',
  'calfL',
  'footL',
  'toeL',
  'clavR',
  'uparmR',
  'foreR',
  'handR',
  'thighR',
  'calfR',
  'footR',
  'toeR',
  'shL',
  'shR',
]; // sh* = shoulder swing helpers (no twist)
BN.forEach((n, i) => (B[n] = i));
// pose channel layout
export const C = {
  px: 0,
  py: 1,
  pz: 2,
  pyaw: 3,
  ppit: 4,
  prol: 5,
  syaw: 6,
  spit: 7,
  srol: 8,
  hyaw: 9,
  hpit: 10,
  hrol: 11,
  cLr: 12,
  cLp: 13,
  cRr: 14,
  cRp: 15,
  hL: 16,
  eL: 19,
  tL: 20,
  wLf: 21,
  wLd: 22,
  hR: 23,
  eR: 26,
  tR: 27,
  wRf: 28,
  wRd: 29,
  fL: 30,
  fLy: 33,
  fLh: 34,
  fR: 35,
  fRy: 38,
  fRh: 39,
  kL: 40,
  kR: 41,
  fmL: 42,
  fmR: 43,
  N: 44,
};
const cap = (x, m, w) => (x < m - w ? x : m - w * Math.exp((m - w - x) / w)); // soft upper limit m, starting w below it
export const newPose = () => new Float32Array(C.N);
const cos = Math.cos,
  sin = Math.sin,
  sqrt = Math.sqrt;
export function mul(o, a, b) {
  // o = a*b, 3x3 row-major (o may not alias)
  const a0 = a[0],
    a1 = a[1],
    a2 = a[2],
    a3 = a[3],
    a4 = a[4],
    a5 = a[5],
    a6 = a[6],
    a7 = a[7],
    a8 = a[8],
    b0 = b[0],
    b1 = b[1],
    b2 = b[2],
    b3 = b[3],
    b4 = b[4],
    b5 = b[5],
    b6 = b[6],
    b7 = b[7],
    b8 = b[8];
  o[0] = a0 * b0 + a1 * b3 + a2 * b6;
  o[1] = a0 * b1 + a1 * b4 + a2 * b7;
  o[2] = a0 * b2 + a1 * b5 + a2 * b8;
  o[3] = a3 * b0 + a4 * b3 + a5 * b6;
  o[4] = a3 * b1 + a4 * b4 + a5 * b7;
  o[5] = a3 * b2 + a4 * b5 + a5 * b8;
  o[6] = a6 * b0 + a7 * b3 + a8 * b6;
  o[7] = a6 * b1 + a7 * b4 + a8 * b7;
  o[8] = a6 * b2 + a7 * b5 + a8 * b8;
  return o;
}
export function eulYXZ(o, y, x, z) {
  // Ry*Rx*Rz
  const cy = cos(y),
    sy = sin(y),
    cx = cos(x),
    sx = sin(x),
    cz = cos(z),
    sz = sin(z);
  o[0] = cy * cz + sy * sx * sz;
  o[1] = -cy * sz + sy * sx * cz;
  o[2] = sy * cx;
  o[3] = cx * sz;
  o[4] = cx * cz;
  o[5] = -sx;
  o[6] = -sy * cz + cy * sx * sz;
  o[7] = sy * sz + cy * sx * cz;
  o[8] = cy * cx;
  return o;
}
export const app = (o, R, v) => {
  const x = v[0],
    y = v[1],
    z = v[2];
  o[0] = R[0] * x + R[1] * y + R[2] * z;
  o[1] = R[3] * x + R[4] * y + R[5] * z;
  o[2] = R[6] * x + R[7] * y + R[8] * z;
  return o;
};
export const appT = (o, R, v) => {
  const x = v[0],
    y = v[1],
    z = v[2];
  o[0] = R[0] * x + R[3] * y + R[6] * z;
  o[1] = R[1] * x + R[4] * y + R[7] * z;
  o[2] = R[2] * x + R[5] * y + R[8] * z;
  return o;
};
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  sub = (o, a, b) => ((o[0] = a[0] - b[0]), (o[1] = a[1] - b[1]), (o[2] = a[2] - b[2]), o),
  add = (o, a, b) => ((o[0] = a[0] + b[0]), (o[1] = a[1] + b[1]), (o[2] = a[2] + b[2]), o),
  len = a => sqrt(dot(a, a)),
  nrm = (o, a = o) => {
    const l = 1 / Math.max(len(a), 1e-9);
    o[0] = a[0] * l;
    o[1] = a[1] * l;
    o[2] = a[2] * l;
    return o;
  },
  set = (o, x, y, z) => ((o[0] = x), (o[1] = y), (o[2] = z), o),
  mad = (o, a, b, s) => ((o[0] = a[0] + b[0] * s), (o[1] = a[1] + b[1] * s), (o[2] = a[2] + b[2] * s), o),
  copy = (o, a) => ((o[0] = a[0]), (o[1] = a[1]), (o[2] = a[2]), o),
  dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const cross = (o, a, b) => {
  const x = a[1] * b[2] - a[2] * b[1],
    y = a[2] * b[0] - a[0] * b[2],
    z = a[0] * b[1] - a[1] * b[0];
  o[0] = x;
  o[1] = y;
  o[2] = z;
  return o;
};
const v = () => new Float32Array(3),
  m = () => new Float32Array(9);
const _x = v(),
  _y = v(),
  _z = v();
export function frame(o, d, n) {
  nrm(_y, d);
  const k = dot(n, _y);
  set(_x, n[0] - k * _y[0], n[1] - k * _y[1], n[2] - k * _y[2]);
  nrm(_x);
  cross(_z, _x, _y);
  o[0] = _x[0];
  o[1] = _y[0];
  o[2] = _z[0];
  o[3] = _x[1];
  o[4] = _y[1];
  o[5] = _z[1];
  o[6] = _x[2];
  o[7] = _y[2];
  o[8] = _z[2];
  return o;
}
export const mulT = (o, a, b) => {
  // a * b^T
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) o[i * 3 + j] = a[i * 3] * b[j * 3] + a[i * 3 + 1] * b[j * 3 + 1] + a[i * 3 + 2] * b[j * 3 + 2];
  return o;
};
export function m2q(q, R, o = 0) {
  const t = R[0] + R[4] + R[8];
  let x, y, z, w;
  if (t > 0) {
    const s = 0.5 / sqrt(t + 1);
    w = 0.25 / s;
    x = (R[7] - R[5]) * s;
    y = (R[2] - R[6]) * s;
    z = (R[3] - R[1]) * s;
  } else if (R[0] > R[4] && R[0] > R[8]) {
    const s = 2 * sqrt(1 + R[0] - R[4] - R[8]);
    w = (R[7] - R[5]) / s;
    x = 0.25 * s;
    y = (R[1] + R[3]) / s;
    z = (R[2] + R[6]) / s;
  } else if (R[4] > R[8]) {
    const s = 2 * sqrt(1 + R[4] - R[0] - R[8]);
    w = (R[2] - R[6]) / s;
    x = (R[1] + R[3]) / s;
    y = 0.25 * s;
    z = (R[5] + R[7]) / s;
  } else {
    const s = 2 * sqrt(1 + R[8] - R[0] - R[4]);
    w = (R[3] - R[1]) / s;
    x = (R[2] + R[6]) / s;
    y = (R[5] + R[7]) / s;
    z = 0.25 * s;
  }
  q[o] = x;
  q[o + 1] = y;
  q[o + 2] = z;
  q[o + 3] = w;
  return q;
}
export function q2m(R, x, y, z, w) {
  const n = 1 / sqrt(x * x + y * y + z * z + w * w);
  x *= n;
  y *= n;
  z *= n;
  w *= n;
  R[0] = 1 - 2 * (y * y + z * z);
  R[1] = 2 * (x * y - z * w);
  R[2] = 2 * (x * z + y * w);
  R[3] = 2 * (x * y + z * w);
  R[4] = 1 - 2 * (x * x + z * z);
  R[5] = 2 * (y * z - x * w);
  R[6] = 2 * (x * z - y * w);
  R[7] = 2 * (y * z + x * w);
  R[8] = 1 - 2 * (x * x + y * y);
  return R;
}
const _qa = new Float32Array(4),
  _qb = new Float32Array(4);
export function slerpM(o, A, Bm, t) {
  m2q(_qa, A);
  m2q(_qb, Bm);
  let s = _qa[0] * _qb[0] + _qa[1] * _qb[1] + _qa[2] * _qb[2] + _qa[3] * _qb[3] < 0 ? -1 : 1;
  return q2m(
    o,
    _qa[0] * (1 - t) + _qb[0] * t * s,
    _qa[1] * (1 - t) + _qb[1] * t * s,
    _qa[2] * (1 - t) + _qb[2] * t * s,
    _qa[3] * (1 - t) + _qb[3] * t * s,
  );
}
export function axisRot(o, a, t) {
  const c = cos(t),
    s = sin(t),
    k = 1 - c,
    x = a[0],
    y = a[1],
    z = a[2];
  o[0] = c + x * x * k;
  o[1] = x * y * k - z * s;
  o[2] = x * z * k + y * s;
  o[3] = y * x * k + z * s;
  o[4] = c + y * y * k;
  o[5] = y * z * k - x * s;
  o[6] = z * x * k - y * s;
  o[7] = z * y * k + x * s;
  o[8] = c + z * z * k;
  return o;
}

export function swing(o, a, b) {
  // shortest rotation a -> b (unit vectors)
  const x = a[1] * b[2] - a[2] * b[1],
    y = a[2] * b[0] - a[0] * b[2],
    z = a[0] * b[1] - a[1] * b[0],
    c = dot(a, b),
    k = 1 / Math.max(1 + c, 0.02);
  o[0] = x * x * k + c;
  o[1] = x * y * k - z;
  o[2] = x * z * k + y;
  o[3] = x * y * k + z;
  o[4] = y * y * k + c;
  o[5] = y * z * k - x;
  o[6] = x * z * k - y;
  o[7] = y * z * k + x;
  o[8] = z * z * k + c;
  return o;
}
export class Skeleton {
  constructor(heads, k = 1) {
    // k = body scale; mesh stays in unscaled rest space, all joint maths is in real metres
    this.k = k;
    if (heads.length < 24) heads = [...heads, heads[7], heads[15]];
    this.h0 = heads.map(h => new Float32Array(h));
    this.p0 = heads.map(h => new Float32Array([h[0] * k, h[1] * k, h[2] * k]));
    this.R = BN.map(() => m());
    this.p = BN.map(() => v());
    this.Rw = BN.map(() => m());
    this.pw = BN.map(() => v());
    this.pec = { x: 0, y: 0 };
    this.uni = new Float32Array(24 * 16); // rows [R|t] + quat per bone, world space
    const P = this.p0,
      d = (a, b) => dist(P[B[a]], P[B[b]]);
    this.lu = d('uparmL', 'foreL');
    this.lf = d('foreL', 'handL');
    this.lt = d('thighL', 'calfL');
    this.lc = d('calfL', 'footL');
    this.rest = {};
    for (const s of 'LR') {
      const u = sub(v(), P[B['fore' + s]], P[B['uparm' + s]]),
        f = sub(v(), P[B['hand' + s]], P[B['fore' + s]]),
        n = cross(v(), u, f);
      const t = sub(v(), P[B['calf' + s]], P[B['thigh' + s]]),
        c = sub(v(), P[B['foot' + s]], P[B['calf' + s]]),
        h = new Float32Array([1, 0, 0]);
      const g = sub(v(), P[B['foot' + s]], P[B['toe' + s]]);
      this.rest[s] = {
        u: frame(m(), u, n),
        f: frame(m(), f, n),
        t: frame(m(), t, h),
        c: frame(m(), c, h),
        fy: Math.atan2(-g[0], -g[2]),
        g,
      };
    }
    this.tl = ['L', 'R'].map(s => {
      const h = P[B['hand' + s]],
        f = P[B['fore' + s]];
      const q = sub(v(), h, f);
      return nrm(q);
    });
    this.headTop = 1.684;
    this.over = { L: { w: 0, p: v() }, R: { w: 0, p: v() } };
    this.reachL = this.reachR = 0;
    this.lock = {};
    this.hg = { L: v(), R: v() };
    this.shd = { L: v(), R: v() };
  }
  // P: pose channels; root: {x,z,yaw,y}
  solve(P, root) {
    const R = this.R,
      p = this.p,
      p0 = this.p0,
      T =
        this._t ||
        (this._t = {
          a: m(),
          b: m(),
          c: m(),
          d: m(),
          v1: v(),
          v2: v(),
          v3: v(),
          v4: v(),
          v5: v(),
          v6: v(),
          S: v(),
          E: v(),
          W: v(),
          down: new Float32Array([0, -1, -0.3]),
          hd: m(),
        });
    const child = (b, a) => {
      sub(T.v1, p0[b], p0[a]);
      app(T.v2, R[a], T.v1);
      add(p[b], p[a], T.v2);
    };
    const K = this.k;
    set(p[0], p0[0][0] + P[0] * K, p0[0][1] + P[1] * K, p0[0][2] + P[2] * K);
    eulYXZ(R[0], P[3], P[4], P[5]);
    const seg = [
      [1, 0, 0.22],
      [2, 1, 0.34],
      [3, 2, 0.44],
    ];
    for (const [b, a, k] of seg) {
      child(b, a);
      eulYXZ(T.a, P[6] * k, P[7] * k, P[8] * k);
      mul(R[b], R[a], T.a);
    }
    child(4, 3);
    eulYXZ(T.hd, P[9], P[10], P[11]);
    slerpM(R[4], R[3], T.hd, 0.5);
    child(5, 4);
    R[5].set(T.hd);
    for (const s of 'LR') {
      const L = s === 'L',
        g = L ? 1 : -1,
        c = L ? 6 : 14,
        u = c + 1,
        f = c + 2,
        h = c + 3,
        hi = L ? C.hL : C.hR,
        r = this.rest[s];
      child(c, 3);
      eulYXZ(T.a, -g * P[L ? C.cLp : C.cRp], 0, g * P[L ? C.cLr : C.cRr]);
      mul(R[c], R[3], T.a);
      child(u, c);
      // hand target : guard hands follow the head (root orientation); fm blends to a chest-frame position for hanging / celebrating arms. Overrides are root-space
      const fm = P[L ? C.fmL : C.fmR];
      set(T.v3, P[hi] * K, P[hi + 1] * K, P[hi + 2] * K);
      add(T.W, p[5], T.v3);
      if (fm > 0) {
        app(T.v4, R[3], T.v3);
        for (let i = 0; i < 3; i++) T.W[i] += (p[4][i] + T.v4[i] - T.W[i]) * fm;
      }
      let tuck = 0;
      if (fm < 1) {
        // when the trunk turns under the head a guarding glove rides with its own shoulder, so the elbow stays down and off the chest
        sub(T.v1, T.W, p[u]);
        appT(T.v2, R[3], T.v1);
        const x = (-g * T.v2[0]) / K,
          y = T.v2[1] / K,
          z = T.v2[2] / K,
          t = clamp(x / 0.12),
          q = t * t * (3 - 2 * t) * (1 - fm) * K;
        tuck = q / K;
        if (q > 0) {
          set(T.v1, -g * (cap(x, 0.17, 0.05) - x) * q, (cap(y, 0.09, 0.03) - y) * q, (cap(z, 0.18, 0.05) - z) * q);
          app(T.v2, R[3], T.v1);
          add(T.W, T.W, T.v2);
        }
      }
      copy(this.hg[s], T.W);
      const o = this.over[s];
      if (o.w > 0) {
        T.W[0] += (o.p[0] - T.W[0]) * o.w;
        T.W[1] += (o.p[1] - T.W[1]) * o.w;
        T.W[2] += (o.p[2] - T.W[2]) * o.w;
      }
      copy(T.S, p[u]);
      copy(this.shd[s], T.S);
      sub(T.v5, T.W, T.S);
      let D = len(T.v5),
        mx = this.lu + this.lf;
      const soft = mx * 0.93;
      if (D > soft) D = soft + (mx * 0.998 - soft) * (1 - Math.exp(-(D - soft) / (mx * 0.998 - soft)));
      D = Math.max(D, 0.13);
      nrm(T.v5);
      const cA = clamp((this.lu * this.lu + D * D - this.lf * this.lf) / (2 * this.lu * D), -1, 1),
        a1 = this.lu * cA,
        hgt = this.lu * sqrt(Math.max(0, 1 - cA * cA));
      app(T.v6, R[3], T.down);
      let k = dot(T.v6, T.v5);
      mad(T.v6, T.v6, T.v5, -k);
      nrm(T.v6);
      cross(T.v3, T.v5, T.v6);
      let sw = P[L ? C.eL : C.eR];
      sw += (Math.max(sw, 0.66) - sw) * tuck * (1 - o.w);
      const ss = sin(sw) * g,
        cs = cos(sw);
      set(T.v4, T.v6[0] * cs + T.v3[0] * ss, T.v6[1] * cs + T.v3[1] * ss, T.v6[2] * cs + T.v3[2] * ss);
      for (let i = 0; i < 3; i++) {
        T.E[i] = T.S[i] + T.v5[i] * a1 + T.v4[i] * hgt;
        T.W[i] = T.S[i] + T.v5[i] * D;
      }
      sub(T.v1, T.E, T.S);
      sub(T.v2, T.W, T.E);
      cross(T.v3, T.v5, T.v4); // stable hinge = axis x pole
      set(T.v3, -T.v3[0], -T.v3[1], -T.v3[2]);
      frame(T.a, T.v1, T.v3);
      mulT(R[u], T.a, r.u);
      frame(T.a, T.v2, T.v3);
      mulT(R[f], T.a, r.f);
      copy(p[f], T.E);
      copy(p[h], T.W);
      {
        const w = L ? 22 : 23;
        sub(T.v6, p0[f], p0[u]);
        nrm(T.v6);
        app(T.v4, R[3], T.v6);
        nrm(T.v6, T.v1);
        swing(T.a, T.v4, T.v6);
        mul(T.b, T.a, R[3]);
        slerpM(R[w], T.b, R[u], 0.28);
        copy(p[w], p[u]);
      }
      // forearm pronation: half lives in the forearm, the rest at the wrist, then wrist flexion / deviation
      const tw = P[L ? C.tL : C.tR] * g;
      nrm(T.v2);
      axisRot(T.b, T.v2, tw * 0.5);
      mul(T.c, T.b, R[f]);
      axisRot(T.b, T.v2, tw * 0.5);
      mul(T.d, T.b, T.c);
      R[f].set(T.c);
      const wf = P[L ? C.wLf : C.wRf],
        wd = P[L ? C.wLd : C.wRd] * g;
      if (wf || wd) {
        axisRot(T.b, T.v3, wf);
        mul(T.c, T.b, T.d);
        cross(T.v6, T.v3, T.v2);
        axisRot(T.b, nrm(T.v6), wd);
        mul(R[h], T.b, T.c);
      } else R[h].set(T.d);
      // leg : foot channel gives the ball of the foot; heel lift pivots about it
      const th = L ? 10 : 18,
        ca = th + 1,
        fo = th + 2,
        to = th + 3,
        fi = L ? C.fL : C.fR;
      child(th, 0);
      const fy = P[fi + 3],
        lift = P[fi + 4];
      eulYXZ(T.a, fy, lift, 0);
      eulYXZ(T.b, -r.fy, 0, 0);
      mul(R[fo], T.a, T.b);
      eulYXZ(R[to], fy - r.fy, Math.min(0, lift), 0);
      set(T.v3, P[fi] * K, P[fi + 1] * K + p0[to][1], P[fi + 2] * K);
      app(T.v4, R[fo], r.g);
      add(T.W, T.v3, T.v4);
      copy(T.S, p[th]);
      sub(T.v5, T.W, T.S);
      D = len(T.v5);
      mx = this.lt + this.lc;
      const s2 = mx * 0.97;
      if (D > s2) D = s2 + (mx * 0.999 - s2) * (1 - Math.exp(-(D - s2) / (mx * 0.999 - s2)));
      nrm(T.v5);
      const cL = clamp((this.lt * this.lt + D * D - this.lc * this.lc) / (2 * this.lt * D), -1, 1),
        l1 = this.lt * cL,
        kh = this.lt * sqrt(Math.max(0, 1 - cL * cL));
      const ky = fy * 0.62 + P[3] * 0.38 + P[L ? C.kL : C.kR] * g;
      set(T.v6, sin(ky), 0, cos(ky));
      if (P[4] > 0.7 || P[4] < -0.5 || Math.abs(P[5]) > 0.7) {
        set(T.v4, sin(ky - P[3]), 0, cos(ky - P[3]));
        app(T.v6, R[0], T.v4);
      }
      k = dot(T.v6, T.v5);
      mad(T.v6, T.v6, T.v5, -k);
      nrm(T.v6);
      for (let i = 0; i < 3; i++) {
        T.E[i] = T.S[i] + T.v5[i] * l1 + T.v6[i] * kh;
        T.W[i] = T.S[i] + T.v5[i] * D;
      }
      sub(T.v1, T.E, T.S);
      sub(T.v2, T.W, T.E);
      cross(T.v3, T.v6, T.v5);
      frame(T.a, T.v1, T.v3);
      mulT(R[th], T.a, r.t);
      frame(T.a, T.v2, T.v3);
      mulT(R[ca], T.a, r.c);
      copy(p[ca], T.E);
      copy(p[fo], T.W);
      app(T.v4, R[fo], r.g);
      sub(p[to], p[fo], T.v4);
    }
    this.world(root);
    return this;
  }
  world(root) {
    // root transform, then pack uniforms
    const cy = cos(root.yaw),
      sy = sin(root.yaw),
      y0 = root.y || 0;
    for (let b = 0; b < 24; b++) {
      const r = this.R[b],
        q = this.p[b],
        w = this.Rw[b],
        o = this.pw[b];
      o[0] = cy * q[0] + sy * q[2] + root.x;
      o[1] = q[1] + y0;
      o[2] = -sy * q[0] + cy * q[2] + root.z;
      for (let j = 0; j < 3; j++) {
        w[j] = cy * r[j] + sy * r[6 + j];
        w[3 + j] = r[3 + j];
        w[6 + j] = -sy * r[j] + cy * r[6 + j];
      }
    }
    this.pack();
  }
  pack() {
    const u = this.uni,
      k = this.k;
    {
      const R = this.Rw[3];
      for (let s = 0; s < 2; s++) {
        const a = this.pw[s ? 15 : 7],
          b = this.pw[s ? 16 : 8],
          x = b[0] - a[0],
          y = b[1] - a[1],
          z = b[2] - a[2],
          l = 1 / (Math.hypot(x, y, z) || 1),
          dx = (R[0] * x + R[3] * y + R[6] * z) * l * (s ? -1 : 1),
          dz = (R[2] * x + R[5] * y + R[8] * z) * l;
        this.pec[s ? 'y' : 'x'] = clamp((0.42 - dx) * 1.5) * clamp((dz - 0.1) * 1.6);
      }
    }
    for (let b = 0; b < 24; b++) {
      const w = this.Rw[b],
        o = this.pw[b],
        h = this.p0[b],
        i = b * 16;
      for (let j = 0; j < 3; j++) {
        u[i + j * 4] = w[j * 3] * k;
        u[i + j * 4 + 1] = w[j * 3 + 1] * k;
        u[i + j * 4 + 2] = w[j * 3 + 2] * k;
        u[i + j * 4 + 3] = o[j] - (w[j * 3] * h[0] + w[j * 3 + 1] * h[1] + w[j * 3 + 2] * h[2]);
      }
      m2q(u, w, i + 12);
    }
  }
  // world position of a point given in rest space, rigidly attached to bone b
  point(o, b, x, y, z) {
    const u = this.uni,
      i = b * 16;
    for (let j = 0; j < 3; j++) o[j] = u[i + j * 4] * x + u[i + j * 4 + 1] * y + u[i + j * 4 + 2] * z + u[i + j * 4 + 3];
    return o;
  }
}
// swap a pose between orthodox and southpaw
const _sw = new Float32Array(C.N),
  NEG = [C.px, C.pyaw, C.prol, C.syaw, C.srol, C.hyaw, C.hrol, C.hL, C.hR, C.fL, C.fR, C.fLy, C.fRy],
  PAIRS = [
    [C.cLr, C.cRr, 2],
    [C.hL, C.hR, 7],
    [C.fL, C.fR, 5],
    [C.kL, C.kR, 1],
    [C.fmL, C.fmR, 1],
  ];
export function mirrorPose(o, P) {
  _sw.set(P);
  for (const [a, b, n] of PAIRS)
    for (let i = 0; i < n; i++) {
      _sw[a + i] = P[b + i];
      _sw[b + i] = P[a + i];
    }
  for (const i of NEG) _sw[i] = -_sw[i];
  o.set(_sw);
  return o;
}
// orthodox guard, pose channels in metres / radians
export function guardPose(P = newPose()) {
  P.fill(0);
  P[C.py] = -0.062;
  P[C.pz] = -0.02;
  P[C.pyaw] = -0.62;
  P[C.ppit] = 0.1;
  P[C.syaw] = -0.05;
  P[C.spit] = 0.22;
  P[C.hyaw] = -0.06;
  P[C.hpit] = 0.1;
  P[C.cLr] = 0.1;
  P[C.cLp] = 0.26;
  P[C.cRr] = 0.08;
  P[C.cRp] = 0.16;
  P.set([0.057, -0.15, 0.322], C.hL);
  P[C.eL] = -0.24;
  P[C.tL] = 0.7;
  P.set([-0.112, -0.176, 0.112], C.hR);
  P[C.eR] = 0.62;
  P[C.tR] = 0.55;
  P.set([0.145, 0, 0.3], C.fL);
  P[C.fLy] = -0.38;
  P[C.fLh] = 0.06;
  P.set([-0.155, 0, -0.27], C.fR);
  P[C.fRy] = -0.86;
  P[C.fRh] = 0.42;
  return P;
}
