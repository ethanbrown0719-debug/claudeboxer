// LINEAL core: math helpers, deterministic RNG, asset unpacking
import * as THREE from '../vendor/three.module.min.js';
export { THREE };
export const PI = Math.PI,
  TAU = PI * 2,
  DEG = PI / 180;
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, x) => clamp((x - a) / (b - a));
export const smooth = (a, b, x) => {
  const t = invLerp(a, b, x);
  return t * t * (3 - 2 * t);
};
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const wrap = a => {
  a = (a + PI) % TAU;
  return a < 0 ? a + PI : a - PI;
};
export const mod = (a, n) => ((a % n) + n) % n;
export class Rng {
  constructor(seed = 1) {
    this.s = seed >>> 0 || 1;
  }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) {
    return a + (b - a) * this.next();
  }
  int(a, b) {
    return Math.floor(this.range(a, b + 1));
  }
  pick(a) {
    return a[Math.floor(this.next() * a.length) % a.length];
  }
  chance(p) {
    return this.next() < p;
  }
  gauss() {
    return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(TAU * this.next());
  }
}
// smooth 1D value noise (for idle motion, camera handheld, flicker)
const N1 = (() => {
  const r = new Rng(77),
    a = new Float32Array(1024);
  for (let i = 0; i < 1024; i++) a[i] = r.next() * 2 - 1;
  return a;
})();
export const noise1 = (x, o = 0) => {
  x += o * 37.17;
  const i = Math.floor(x),
    f = x - i,
    u = f * f * f * (f * (f * 6 - 15) + 10);
  return lerp(N1[i & 1023], N1[(i + 1) & 1023], u);
};
export const fbm1 = (x, o = 0) => noise1(x, o) * 0.6 + noise1(x * 2.13, o + 5) * 0.27 + noise1(x * 4.31, o + 9) * 0.13;
// critically damped / under-damped spring state
export class Spring {
  constructor(k = 120, z = 0.7, v = 0) {
    this.k = k;
    this.z = z;
    this.x = v;
    this.v = 0;
    this.t = v;
  }
  step(dt, t = this.t) {
    this.t = t;
    const w = Math.sqrt(this.k),
      n = Math.max(1, Math.ceil(dt * w * 1.2)),
      h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (this.k * (t - this.x) - 2 * this.z * w * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  kick(v) {
    this.v += v;
  }
  set(x) {
    this.x = this.t = x;
    this.v = 0;
  }
}
// --- packed geometry ---------------------------------------------------------
const TY = { u8: Uint8Array, i8: Int8Array, u16: Uint16Array, i16: Int16Array };
async function inflate(b64) {
  const s = atob(b64),
    b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer());
}
export async function unpack(json) {
  // -> {name: {data: TypedArray|Float32Array, n, c}}
  const out = {};
  await Promise.all(
    Object.entries(json.arrays).map(async ([k, a]) => {
      let raw = await inflate(a.d);
      const T = TY[a.t],
        n = a.n,
        c = a.c,
        m = n * c,
        w = T.BYTES_PER_ELEMENT;
      let v;
      if (w === 2) {
        v = new T(m);
        for (let i = 0; i < m; i++) v[i] = raw[i] | (raw[i + m] << 8);
      } else v = new T(raw.buffer, raw.byteOffset, m);
      if (a.dl)
        for (let j = 0; j < c; j++) {
          let p = 0;
          for (let i = 0, o = j * n; i < n; i++, o++) {
            p = p + v[o];
            v[o] = p;
            p = v[o];
          }
        }
      const F = a.s !== undefined,
        r = F ? new Float32Array(m) : new T(m);
      for (let j = 0; j < c; j++) {
        const s = F ? (a.s.length ? a.s[j] : a.s) : 1,
          o = F && a.o ? a.o[j] : 0;
        for (let i = 0; i < n; i++) r[i * c + j] = F ? v[j * n + i] * s + o : v[j * n + i];
      }
      out[k] = { data: r, n, c };
    }),
  );
  return out;
}
// --- files -------------------------------------------------------------------
const HELD = new Map();
export async function prefetch(files, on = () => {}) {
  // files: [[path, bytes]] -> on(loadedBytes, totalBytes)
  const total = files.reduce((s, f) => s + f[1], 0);
  let got = 0;
  const q = files.slice().sort((a, b) => b[1] - a[1]);
  const one = async ([path, size]) => {
    let seen = 0;
    const r = await fetch('./assets/' + path);
    if (!r.ok) throw new Error(`${path}: ${r.status}`);
    const type = r.headers.get('content-type') || '';
    if (!r.body || !r.body.getReader) {
      HELD.set('./assets/' + path, await r.blob());
      got += size;
      on(got, total);
      return;
    }
    const rd = r.body.getReader(),
      parts = [];
    for (;;) {
      const { done, value } = await rd.read();
      if (done) break;
      parts.push(value);
      const n = Math.min(value.length, size - seen);
      if (n > 0) {
        seen += n;
        got += n;
        on(got, total);
      }
    }
    got += size - seen;
    on(got, total);
    HELD.set('./assets/' + path, new Blob(parts, { type: type.split(';')[0] || (path.endsWith('.jpg') ? 'image/jpeg' : '') }));
  };
  const lane = async () => {
    while (q.length) {
      const f = q.shift();
      try {
        await one(f);
      } catch (e) {
        await new Promise(r => setTimeout(r, 600));
        await one(f);
      }
    }
  };
  await Promise.all(Array.from({ length: 6 }, lane));
}
export async function getJSON(url) {
  const b = HELD.get(url);
  if (b) {
    HELD.delete(url);
    return JSON.parse(await b.text());
  }
  return (await fetch(url)).json();
}
export async function getBuf(url) {
  const b = HELD.get(url);
  if (b) {
    HELD.delete(url);
    return b.arrayBuffer();
  }
  const r = await fetch(url);
  if (!r.ok) throw new Error(url);
  return r.arrayBuffer();
}
const imgURL = url => {
  const b = HELD.get(url);
  return b ? URL.createObjectURL(b) : url;
};
// --- textures ----------------------------------------------------------------
export function texLoad(url, o = {}) {
  return new Promise((ok, bad) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => {
      const t = new THREE.Texture(im);
      t.colorSpace = o.srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.minFilter = THREE.LinearMipmapLinearFilter;
      t.anisotropy = o.aniso || 4;
      t.flipY = o.flipY !== false;
      t.needsUpdate = true;
      ok(t);
      if (src !== url) {
        HELD.delete(url);
        URL.revokeObjectURL(src);
      }
    };
    const src = imgURL(url);
    im.onerror = () => bad(new Error('texture ' + url));
    im.src = src;
  });
}
export const canvas2d = (w, h) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};
export function canvasTex(c, o = {}) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = o.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = o.repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.anisotropy = o.aniso || 4;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
