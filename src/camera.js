// Camera direction: the broadcast angle during rounds, plus scripted shots for the corner, counts, replays and the intro.
import { THREE, clamp, lerp, damp, fbm1, smooth, wrap } from './core.js';
const V3 = THREE.Vector3;
export class Director {
  constructor(gfx, arena) {
    this.g = gfx;
    this.ar = arena;
    this.dirX = 0;
    this.dirZ = 1;
    this.az = 0;
    this.azV = 0;
    this.p = new V3(0, 1.7, 5.2);
    this.l = new V3(0, 1.1, 0);
    this.fov = 32;
    this.d = 4.6;
    this.t = 0;
    this.sh = 0;
    this.kick = new V3();
    this.kv = new V3();
    this.zoom = 0;
    this.shot = null;
    this.shotT = 0;
    this.mid = new V3();
    this.reduce = false;
    this.pref = 1;
    this.h = 1.62;
    this.focus = new V3(0, 1.2, 0);
    this.off = [0, 0];
    this.offT = [0, 0];
    this.padW = 0;
    this.near = 0;
  }
  cut() {
    if (this.ar) this.ar.cut = true;
  }
  // play a scripted shot: f(t, dir) returns {p,l,fov,focus?,aper?,hand?}
  play(f, dur = 9e9, blend = 0) {
    this.shot = { f, dur, blend, p0: this.p.clone(), l0: this.l.clone(), f0: this.fov };
    this.shotT = 0;
    if (!blend) this.cut();
  }
  stop(blend = 0) {
    if (!this.shot) return;
    this.shot = null;
    if (!blend) {
      this.cut();
      this.snap = true;
    }
  }
  shake(a, d) {
    if (this.reduce) a *= 0.25;
    this.sh = Math.min(1, this.sh + a);
    if (d) {
      this.kv.x += d[0] * a * 1.1;
      this.kv.y += (d[1] || 0) * a * 0.6;
      this.kv.z += d[2] * a * 1.1;
    }
  }
  punch(a) {
    this.zoom = Math.max(this.zoom, a);
  }
  update(dt, a, b, asp) {
    // a, b: world positions [x,y,z] of both boxers' chests
    this.t += dt;
    const g = this.g,
      c = g.cam,
      P = g.post,
      port = asp < 1;
    const mx = (a[0] + b[0]) / 2,
      mz = (a[2] + b[2]) / 2,
      dx = b[0] - a[0],
      dz = b[2] - a[2],
      sep = Math.hypot(dx, dz);
    this.sh = Math.max(0, this.sh - dt * 2.6);
    this.zoom = damp(this.zoom, 0, 3.2, dt);
    this.kv.multiplyScalar(Math.exp(-dt * 9));
    this.kv.addScaledVector(this.kick, -dt * 190);
    this.kick.addScaledVector(this.kv, dt);
    let aper = port ? 0.3 : 0.42,
      hand = 0.5;
    // broadcast solution
    const fov = port ? 47 : clamp(34 - (asp - 1.6) * 5, 27, 36),
      hf = Math.tan((fov * Math.PI) / 360),
      far = port ? 7.4 : 6.2,
      room = port ? 0.5 : 0.8,
      cov = 1.88 * (far * hf * asp - room - this.padW),
      sw = sep > cov ? Math.acos(clamp(cov / sep, 0.25, 1)) * (this.fav === 1 ? -1 : 1) : 0;
    if (sep > 0.25) {
      const ax = Math.atan2(dx, dz);
      const c1 = ax + Math.PI / 2 + sw,
        c2 = ax - Math.PI / 2 - sw;
      const e1 = wrap(c1 - this.az),
        e2 = wrap(c2 - this.az);
      let e = Math.abs(e1) < Math.abs(e2) ? e1 : e2;
      if (this.snap) {
        this.az = wrap(this.az + e);
        this.azV = 0;
        e = 0;
      }
      const dead = port ? 0.14 : 0.22,
        m = Math.abs(e);
      const want = m > dead ? Math.sign(e) * (m - dead) * 2.6 : 0;
      this.azV = damp(this.azV, clamp(want, -1.7, 1.7), 3.4, dt);
      this.az = wrap(this.az + this.azV * dt);
    }
    const along = port || sw ? Math.abs(dx * Math.sin(this.az) + dz * Math.cos(this.az)) * 0.5 : 0,
      ws = Math.abs(dx * Math.cos(this.az) - dz * Math.sin(this.az));
    const needW = (ws * 0.5 + room + this.padW) / (hf * asp) + along,
      needH = (port ? 1.12 : 1.06) / hf;
    let d = Math.max(needW, needH, port ? 3.1 : 3.55);
    d = Math.min(d, far + along);
    d *= (1 - this.zoom * 0.16) * (1 - this.near);
    this.d = this.snap ? d : damp(this.d, d, 2.6, dt);
    const h = port ? 1.75 : 1.62;
    const T = this.T || (this.T = new V3()),
      L = this.L || (this.L = new V3());
    const ly = port ? 1.02 : 1.1;
    T.set(mx + Math.sin(this.az) * this.d, h, mz + Math.cos(this.az) * this.d);
    L.set(mx, ly, mz);
    if (!this.shot) {
      if (this.snap) {
        this.p.copy(T);
        this.l.copy(L);
        this.fov = fov;
        this.snap = false;
      } else {
        const k = 1 - Math.exp(-dt * 7),
          k2 = 1 - Math.exp(-dt * 8.5);
        this.p.lerp(T, k);
        this.l.lerp(L, k2);
        this.fov = damp(this.fov, fov, 6, dt);
      }
      this.focus.set(mx, 1.2, mz);
    } else {
      this.shotT += dt;
      const s = this.shot,
        o = s.f(this.shotT, this);
      const k = s.blend ? smooth(0, s.blend, this.shotT) : 1;
      if (k < 1) {
        this.p.lerpVectors(s.p0, o.p, k);
        this.l.lerpVectors(s.l0, o.l, k);
        this.fov = lerp(s.f0, o.fov, k);
      } else {
        this.p.copy(o.p);
        this.l.copy(o.l);
        this.fov = o.fov;
      }
      this.focus.copy(o.focus || o.l);
      if (o.aper !== undefined) aper = o.aper;
      if (o.hand !== undefined) hand = o.hand;
      if (this.shotT > s.dur) {
        this.shot = null;
        this.snap = true;
        this.cut();
      }
    }
    if (this.portrait) {
      const q = this.portrait;
      this.p.set(...q.p);
      this.l.set(...q.l);
      this.fov = q.fov;
      this.focus.set(...(q.f || q.l));
      aper = q.aper ?? 1;
      hand = 0;
      this.sh = 0;
    }
    const t = this.t,
      hs = this.reduce ? 0 : hand * 0.01,
      q = this.sh * this.sh;
    c.position.set(
      this.p.x + fbm1(t * 0.55, 1) * hs * 2 + this.kick.x * 0.1,
      this.p.y + fbm1(t * 0.6, 2) * hs * 1.6 + this.kick.y * 0.1,
      this.p.z + fbm1(t * 0.5, 3) * hs * 2 + this.kick.z * 0.1,
    );
    c.fov = this.fov;
    c.up.set(0, 1, 0);
    const lx = this.l.x + fbm1(t * 0.8, 4) * hs + fbm1(t * 21, 5) * q * 0.035,
      lyy = this.l.y + fbm1(t * 0.9, 6) * hs + fbm1(t * 23, 7) * q * 0.035;
    c.lookAt(lx, lyy, this.l.z + fbm1(t * 0.8, 8) * hs);
    if (q > 0.001) c.rotateZ(fbm1(t * 17, 9) * q * 0.012);
    c.near = 0.12;
    for (let i = 0; i < 2; i++) this.off[i] = this.cutOff ? this.offT[i] : damp(this.off[i], this.offT[i], 5, dt);
    this.cutOff = false;
    c.aspect = asp;
    if (Math.abs(this.off[0]) + Math.abs(this.off[1]) > 0.001) c.setViewOffset(asp, 1, this.off[0] * asp, this.off[1], asp, 1);
    else c.clearViewOffset();
    /* the offset sets the aspect from its own size */ c.updateProjectionMatrix();
    c.updateMatrixWorld();
    P.focus = this.focus.distanceTo(c.position);
    P.aper = aper;
    P.deep =
      this.shot || this.portrait
        ? 0.035
        : clamp((Math.abs(dx * Math.sin(this.az) + dz * Math.cos(this.az)) * 0.5 + 0.55) / P.focus, 0.1, 0.3);
    g.focus.set(this.focus.x, 0.95, this.focus.z);
    this.dirX = Math.sin(this.az);
    this.dirZ = Math.cos(this.az);
  }
}
export const orbit =
  (c, r, h, a0, sp, fov, ly = 0) =>
  t => {
    const a = a0 + sp * t;
    return { p: new V3(c[0] + Math.sin(a) * r, h, c[2] + Math.cos(a) * r), l: new V3(c[0], (c[1] || 0) + ly, c[2]), fov };
  };
