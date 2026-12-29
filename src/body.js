// Builds a fighter's skinned body from the shared base mesh + identity shapes, and composes skin textures on the GPU
import { THREE, clamp, unpack, texLoad, getJSON, lerp } from './core.js';
import { COMPOSE_V, COMPOSE_F, FILL_F, FSQ_V, BODY_V, BODY_DV, SKIN_F } from './skin.js';
import { HEAD } from './glsl.js';
const V3 = THREE.Vector3,
  V4 = THREE.Vector4;
// head/body colour ratio where the two photographed skins meet at the neck: [front, back]
const SEAM = {
  middleage_african: [
    [0.754, 0.796, 0.766],
    [0.81, 0.8, 0.806],
  ],
  middleage_asian: [
    [0.92, 0.813, 0.751],
    [0.979, 0.912, 0.893],
  ],
  middleage_caucasian: [
    [0.91, 0.799, 0.741],
    [0.989, 0.911, 0.907],
  ],
  young_african: [
    [0.723, 0.807, 0.91],
    [0.785, 0.807, 0.872],
  ],
  young_asian: [
    [0.898, 0.8, 0.762],
    [1.0, 0.96, 0.967],
  ],
  young_caucasian: [
    [0.951, 0.889, 0.878],
    [0.961, 0.901, 0.909],
  ],
};
export class BodyAssets {
  static async load(base = './assets/', onp = () => {}) {
    const A = new BodyAssets();
    const j = await getJSON(base + 'geo/fighter.json');
    A.meta = j.meta;
    for (const m of [A.meta.heads, A.meta.tails, ...Object.values(A.meta.joints)]) if (m.length === 22) m.push(m[7], m[15]);
    A.a = await unpack(j);
    onp(0.4);
    const T = (n, o) => texLoad(base + n, o);
    const [hn, hm, bn, bm, mi, be, tt] = await Promise.all([
      T('tex/head_n.jpg', { aniso: 8 }),
      T('tex/head_m.jpg'),
      T('tex/body_n.jpg', { aniso: 8 }),
      T('tex/body_m.jpg'),
      T('tex/micro.jpg', { repeat: true }),
      T('tex/bead.jpg', { repeat: true }),
      T('tex/tattoo.jpg'),
    ]);
    A.tex = { head: { n: hn, m: hm }, body: { n: bn, m: bm }, micro: mi, bead: be, tattoo: tt };
    A.skins = {};
    A.base = base;
    onp(1);
    A.prep();
    return A;
  }
  async skin(name) {
    return (
      this.skins[name] ||
      (this.skins[name] = (async () => ({
        head: await texLoad(this.base + `skin/${name}_h.jpg`),
        body: await texLoad(this.base + `skin/${name}_b.jpg`),
      }))())
    );
  }
  prep() {
    // expression morph texture (position + normal deltas), shared by every fighter
    const a = this.a,
      n = a.pos.n,
      base = a.pos.data;
    const quads = [];
    for (const p of ['head', 'body', 'ext']) {
      const v = a[p + '_v'].data,
        q = a[p + '_q'].data;
      for (let i = 0; i < q.length; i++) quads.push(v[q[i]]);
    }
    this.allQ = new Uint16Array(quads);
    const n0 = this.normals(base),
      hv = a.head_v.data,
      H = 34,
      names = this.meta.exm,
      W = 1024,
      tex = new Float32Array(W * H * names.length * 4),
      mv = a.mv.data,
      idx = new Int32Array(n).fill(-1);
    for (let i = 0; i < mv.length; i++) idx[mv[i]] = i;
    this.exIndex = {};
    names.forEach((nm, k) => {
      this.exIndex[nm] = k;
      const d = a['ex_' + nm].data,
        p = base.slice();
      for (let i = 0; i < mv.length; i++) for (let c = 0; c < 3; c++) p[mv[i] * 3 + c] += d[i * 3 + c];
      const n1 = this.normals(p);
      for (let i = 0; i < hv.length; i++) {
        const v = hv[i],
          j = idx[v],
          o = (k * H + (i >> 10) * 2) * W * 4 + (i & 1023) * 4;
        if (j < 0) continue;
        for (let c = 0; c < 3; c++) {
          tex[o + c] = d[j * 3 + c];
          tex[o + W * 4 + c] = n1[v * 3 + c] - n0[v * 3 + c];
        }
      }
    });
    const hf = new Uint16Array(tex.length);
    for (let i = 0; i < tex.length; i++) hf[i] = THREE.DataUtils.toHalfFloat(tex[i]);
    const t = (this.morphTex = new THREE.DataTexture(hf, W, H * names.length, THREE.RGBAFormat, THREE.HalfFloatType));
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
  }
  normals(p) {
    const q = this.allQ,
      n = new Float32Array(p.length);
    for (let i = 0; i < q.length; i += 4) {
      const a = q[i] * 3,
        b = q[i + 1] * 3,
        c = q[i + 2] * 3,
        d = q[i + 3] * 3,
        ux = p[c] - p[a],
        uy = p[c + 1] - p[a + 1],
        uz = p[c + 2] - p[a + 2],
        vx = p[d] - p[b],
        vy = p[d + 1] - p[b + 1],
        vz = p[d + 2] - p[b + 2],
        x = uy * vz - uz * vy,
        y = uz * vx - ux * vz,
        z = ux * vy - uy * vx;
      for (const k of [a, b, c, d]) {
        n[k] += x;
        n[k + 1] += y;
        n[k + 2] += z;
      }
    }
    for (let i = 0; i < n.length; i += 3) {
      const l = 1 / (Math.hypot(n[i], n[i + 1], n[i + 2]) || 1);
      n[i] *= l;
      n[i + 1] *= l;
      n[i + 2] *= l;
    }
    return n;
  }
  // identity : {african:.8,...}, body : {muscle:.3,...}
  shape(id = {}, bd = {}) {
    const a = this.a,
      p = a.pos.data.slice(),
      cor = a.cor.data.slice(),
      heads = this.meta.heads.map(h => h.slice());
    const mv = a.mv.data,
      bv = a.bv.data;
    for (const k in id) {
      const d = a['id_' + k]?.data,
        w = id[k];
      if (!d || !w) continue;
      for (let i = 0; i < mv.length; i++) {
        const o = mv[i] * 3,
          s = i * 3;
        p[o] += d[s] * w;
        p[o + 1] += d[s + 1] * w;
        p[o + 2] += d[s + 2] * w;
      }
    }
    for (const k in bd) {
      const d = a['bd_' + k]?.data,
        w = bd[k];
      if (!d || !w) continue;
      for (let i = 0; i < bv.length; i++) {
        const o = bv[i] * 3,
          s = i * 3;
        p[o] += d[s] * w;
        p[o + 1] += d[s + 1] * w;
        p[o + 2] += d[s + 2] * w;
      }
      this.meta.joints[k].forEach((j, i) => {
        for (let c = 0; c < 3; c++) heads[i][c] += j[c] * w;
      });
    }
    const wi = a.wi.data,
      ww = a.ww.data;
    if (Object.keys(bd).length)
      for (let i = 0; i < a.cor.n; i++)
        for (let c = 0; c < 3; c++) {
          let s = 0;
          for (let k = 0; k < 4; k++) s += (ww[i * 4 + k] / 255) * (heads[wi[i * 4 + k]][c] - this.meta.heads[wi[i * 4 + k]][c]);
          cor[i * 3 + c] += s;
        }
    return { p, n: this.normals(p), cor, heads };
  }
  geo(part, sh, lod = 0, keep = null) {
    // keep(v rest position) -> bool, removes geometry hidden under gear
    const a = this.a,
      v = a[part + '_v'].data,
      uv = a[part + '_uv'].data,
      n = v.length,
      P = new Float32Array(n * 3),
      N = new Float32Array(n * 3),
      T = new Float32Array(n * 3),
      S = new Uint8Array(n * 4),
      W = new Uint8Array(n * 4),
      R = new Float32Array(n * 4),
      mk = a.mk.data;
    for (let i = 0; i < n; i++) {
      const o = v[i];
      for (let c = 0; c < 3; c++) {
        P[i * 3 + c] = sh.p[o * 3 + c];
        N[i * 3 + c] = sh.n[o * 3 + c];
        R[i * 4 + c] = sh.cor[o * 3 + c];
      }
      R[i * 4 + 3] = mk[o] / 255;
      for (let c = 0; c < 4; c++) {
        S[i * 4 + c] = a.wi.data[o * 4 + c];
        W[i * 4 + c] = a.ww.data[o * 4 + c];
      }
    }
    let q = a[part + (lod ? '_l' : '_q')].data;
    if (keep) {
      const k = new Uint8Array(n);
      for (let i = 0; i < n; i++)
        k[i] = keep(a.pos.data[v[i] * 3], a.pos.data[v[i] * 3 + 1], a.pos.data[v[i] * 3 + 2], uv[i * 2], uv[i * 2 + 1]) ? 1 : 0;
      const r = [];
      for (let i = 0; i < q.length; i += 4)
        if (k[q[i]] || k[q[i + 1]] || k[q[i + 2]] || k[q[i + 3]]) r.push(q[i], q[i + 1], q[i + 2], q[i + 3]);
      q = r;
    }
    const I = new Uint16Array((q.length / 4) * 6);
    let area = 0,
      auv = 0;
    for (let i = 0, j = 0; i < q.length; i += 4, j += 6) {
      const A = q[i],
        b = q[i + 1],
        c = q[i + 2],
        d = q[i + 3];
      I[j] = A;
      I[j + 1] = b;
      I[j + 2] = c;
      I[j + 3] = A;
      I[j + 4] = c;
      I[j + 5] = d;
      for (const [x, y, z] of [
        [A, b, c],
        [A, c, d],
      ]) {
        const e1 = [0, 0, 0],
          e2 = [0, 0, 0];
        for (let k = 0; k < 3; k++) {
          e1[k] = P[y * 3 + k] - P[x * 3 + k];
          e2[k] = P[z * 3 + k] - P[x * 3 + k];
        }
        const u1 = uv[y * 2] - uv[x * 2],
          v1 = uv[y * 2 + 1] - uv[x * 2 + 1],
          u2 = uv[z * 2] - uv[x * 2],
          v2 = uv[z * 2 + 1] - uv[x * 2 + 1],
          r = u1 * v2 - u2 * v1;
        auv += Math.abs(r);
        area += Math.hypot(e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]);
        if (Math.abs(r) < 1e-12) continue;
        const s = Math.sign(r);
        for (let k = 0; k < 3; k++) {
          const t = (e1[k] * v2 - e2[k] * v1) * s;
          T[x * 3 + k] += t;
          T[y * 3 + k] += t;
          T[z * 3 + k] += t;
        }
      }
    }
    for (let i = 0; i < n; i++) {
      const o = i * 3,
        d = T[o] * N[o] + T[o + 1] * N[o + 1] + T[o + 2] * N[o + 2];
      for (let c = 0; c < 3; c++) T[o + c] -= N[o + c] * d;
      const l = 1 / (Math.hypot(T[o], T[o + 1], T[o + 2]) || 1);
      for (let c = 0; c < 3; c++) T[o + c] *= l;
    }
    const g = new THREE.BufferGeometry(),
      B = (n, d, c, z) => g.setAttribute(n, new THREE.BufferAttribute(d, c, z));
    B('position', P, 3);
    B('normal', N, 3);
    B('tangent', T, 3);
    B('uv', uv, 2);
    B('aSki', S, 4);
    B('aSkw', W, 4, true);
    B('aCor', R, 4);
    g.setIndex(new THREE.BufferAttribute(I, 1));
    g.userData.mPerUv = Math.sqrt(area / Math.max(auv, 1e-9));
    g.boundingSphere = new THREE.Sphere(new V3(0, 1, 0), 3);
    if (part === 'head') {
      const L = new Float32Array(n * 2),
        m = new Map();
      a.lv.data.forEach((o, i) => m.set(o, i));
      for (let i = 0; i < n; i++) {
        const k = m.get(v[i]);
        if (k !== undefined) {
          L[i * 2] = a.lang.data[k];
          L[i * 2 + 1] = a.lpush.data[k];
        }
      }
      B('aLid', L, 2);
    }
    return g;
  }
}
// Paints knocks, cuts and blood into a texture that follows the skin: redness, bruising, blood, wet.
// uX.x picks the brush: 0 a knock (uX.yz drag direction), 1 a cut (angle, half length), 2 blood running down (length, seed, side)
const DYN_F =
  HEAD +
  /* glsl */ `
in vec2 vUv; in vec3 vR,vRn; out vec4 o;
uniform sampler2D tOld; uniform vec4 uC[8],uK[8],uX[8]; uniform vec3 uD[8]; uniform int uN; uniform vec4 uKeep;
float wob(float x,float s){ return vnoise(vec3(x,s*3.7,s*1.7+3.1))-.5; }
void main(){
  vec4 s=texelFetch(tOld,ivec2(gl_FragCoord.xy),0)*uKeep; vec3 n=normalize(vRn);
  for(int i=0;i<8;i++){
    if(i>=uN)break;
    vec3 d=vR-uC[i].xyz; float r=uC[i].w; vec4 k=uK[i],x=uX[i];
    if(x.x<1.5?length(d)>(x.x<.5?r*2.:.03):(d.y>.004||d.y<-x.y-.004||abs(d.x)>.03))continue; // nothing of this mark reaches here
    float face=smoothstep(-.2,.3,dot(n,uD[i]))*step(abs(d.z),.09);
    if(x.x<.5){
      float nn=vnoise(vR*260.+uD[i]*7.)*.6+vnoise(vR*620.)*.4,w=length(d)+(nn-.5)*r*.55,f=smoothstep(r,r*.15,w)*face;
      s.r+=k.r*f*max(0.,1.-s.r/.92); s.g+=k.g*f*max(0.,1.-s.g/.9); s.a+=k.a*f;
      if(k.b>0.){ // a glove drags the blood into thin streaks
        vec2 t=normalize(x.yz+vec2(1e-4,0.)); float al=dot(d.xy,t),ac=dot(d.xy,vec2(-t.y,t.x));
        float st=smoothstep(.40,.78,vnoise(vec3(al*70.,ac*330.,uC[i].y*50.))*.65+vnoise(vec3(al*190.,ac*780.,uC[i].x*90.))*.35),g=smoothstep(r*1.25,r*.2,length(vec2(al*.75,ac*1.25))+(nn-.5)*r*.5)*face;
        s.b+=k.b*st*g*max(0.,1.-s.b/.36); }
    } else if(x.x<1.5){
      float c=cos(x.y),e=sin(x.y),a=(d.x*c+d.y*e)/x.z,b=(d.y*c-d.x*e+wob(a*3.,x.y)*.0011)/.00125,l=length(d*vec3(.8,1.3,1.));
      s.b=max(s.b,smoothstep(0.,.5,(1.-a*a)*(.8+.4*vnoise(vR*800.))-abs(b))*face*k.b);
      s.b=max(s.b,.30*smoothstep(.0085,.002,l+(vnoise(vR*430.)-.5)*.006)*face*k.b);
      s.r=max(s.r,.6*smoothstep(.017,.003,l)*face); s.a=max(s.a,.5*smoothstep(.012,.003,l)*face*k.b);
    } else {
      float t=-d.y,L=x.y,v=x.z,px=x.w*(.0065*smoothstep(0.,.020,t)-.012*smoothstep(.045,.115,t))+wob(t*52.,v)*.0075*smoothstep(0.,.012,t)+wob(t*170.,v+4.)*.0018;
      float w=r*mix(.5,1.,sat(n.z*1.35))*(.72+.7*(wob(t*120.,v+9.)+.5)*.8+.55*smoothstep(.0055,.0005,L-t)),f=smoothstep(w,w*.45,abs(d.x-px))*smoothstep(-.0015,.0008,t)*smoothstep(L+.0012,L-.0006,t)*face;
      s.b=max(s.b,f*k.b); s.a=max(s.a,f);
    }
  }
  o=clamp(s,0.,1.); }`;
const COPY_F = `precision highp float; in vec2 vUv; uniform sampler2D tIn; out vec4 o; void main(){ o=texture(tIn,vUv); }`;
export class SkinSet {
  // GPU-composed albedo + dynamic damage layers for one fighter
  constructor(gfx, A, geoH, geoB, look, size) {
    this.g = gfx;
    this.A = A;
    this.size = size;
    this.look = look;
    this.geo = { head: geoH, body: geoB };
    const rt = (n, srgb, mip = true) => {
      const t = new THREE.WebGLRenderTarget(n, n, {
        type: THREE.UnsignedByteType,
        format: THREE.RGBAFormat,
        depthBuffer: false,
        generateMipmaps: mip,
        minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });
      t.texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.texture.anisotropy = 4;
      return t;
    };
    this.alb = { head: rt(size, true), body: rt(size, true) };
    const dn = size > 1024 ? 1024 : 512;
    this.dyn = { head: rt(dn, false), body: rt(512, false) };
    this.tmp = rt(size, true);
    this.hair = rt(size >> 1, false);
    const V = () => new V4();
    this.cm = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: 'precision highp float;' + COMPOSE_V,
      fragmentShader: COMPOSE_F,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        tA: { value: null },
        tB: { value: null },
        tMask: { value: null },
        tNorm: { value: null },
        tTat: { value: null },
        uMix: { value: 0 },
        uIsHead: { value: 1 },
        uTone: { value: V() },
        uTint: { value: new V3(1, 1, 1) },
        uSeamF: { value: new V3(1, 1, 1) },
        uSeamB: { value: new V3(1, 1, 1) },
        uHairC: { value: new V3(0.02, 0.015, 0.012) },
        uLipC: { value: new V3(1, 1, 1) },
        uAge: { value: V() },
        uHair: { value: V() },
        uBeard: { value: V() },
        uBrow: { value: V() },
        uHairS: { value: V() },
        uOut: { value: 0 },
        uTatC: { value: Array.from({ length: 6 }, V) },
        uTatX: { value: Array.from({ length: 6 }, V) },
        uTatY: { value: Array.from({ length: 6 }, V) },
        uTatR: { value: Array.from({ length: 6 }, V) },
        uTatN: { value: 0 },
        uTatInk: { value: 0.85 },
        uTatPx: { value: 1000 },
      },
    });
    this.fm = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: 'precision highp float;' + FSQ_V,
      fragmentShader: FILL_F,
      depthTest: false,
      depthWrite: false,
      uniforms: { tIn: { value: null } },
    });
    this.dm = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: 'precision highp float;' + COMPOSE_V,
      fragmentShader: DYN_F,
      depthTest: false,
      depthWrite: false,
      side: THREE.DoubleSide,
      uniforms: {
        tOld: { value: null },
        uC: { value: Array.from({ length: 8 }, V) },
        uK: { value: Array.from({ length: 8 }, V) },
        uX: { value: Array.from({ length: 8 }, V) },
        uD: { value: Array.from({ length: 8 }, () => new V3()) },
        uN: { value: 0 },
        uKeep: { value: new V4(1, 1, 1, 1) },
      },
    });
    this.pm = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: 'precision highp float;' + FSQ_V,
      fragmentShader: COPY_F,
      depthTest: false,
      depthWrite: false,
      uniforms: { tIn: { value: null } },
    });
    this.scn = new THREE.Scene();
    this.mesh = new THREE.Mesh(geoH, this.cm);
    this.mesh.frustumCulled = false;
    this.scn.add(this.mesh);
    this.q = [];
    this.clear();
  }
  async compose() {
    const L = this.look,
      A = this.A,
      [s1, s2, m] = L.skin,
      a = await A.skin(s1),
      b = await A.skin(s2 || s1),
      r = this.g.r,
      u = this.cm.uniforms;
    u.uMix.value = m || 0;
    u.uTone.value.set(...(L.tone || [1, 1, 1, 0.6]));
    u.uTint.value.set(...(L.tint || [1, 1, 1]));
    for (const [n, i] of [
      ['uSeamF', 0],
      ['uSeamB', 1],
    ]) {
      const p = SEAM[s1][i],
        q = SEAM[s2 || s1][i];
      u[n].value.set(...p.map((v, c) => lerp(v, q[c], m || 0)));
    }
    u.uHairC.value.set(...(L.hairC || [0.018, 0.013, 0.011]));
    u.uLipC.value.set(...(L.lipC || [1, 1, 1]));
    u.uAge.value.set(...(L.age || [1, 0, 0, 0]));
    u.uHair.value.set(...(L.hair || [0.002, 0, 0, 1]));
    u.uBeard.value.set(...(L.beard || [0, 0, 1, 0]));
    u.uBrow.value.set(...(L.brow || [1, 1, 0, 0]));
    u.uHairS.value.set(...(L.hairS || [0, 0, 0, 0]));
    const tt = L.tattoos || [];
    u.uTatN.value = Math.min(6, tt.length);
    u.tTat.value = A.tex.tattoo || null;
    tt.slice(0, 6).forEach((t, i) => {
      u.uTatC.value[i].set(...t.c, t.d || 0.12);
      u.uTatX.value[i].set(...t.x, t.w);
      u.uTatY.value[i].set(...t.y, t.h);
      u.uTatR.value[i].set(...t.r);
    });
    u.uTatInk.value = L.ink ?? 0.85;
    u.uTatPx.value = this.size / 1.606;
    for (const p of ['head', 'body']) {
      u.tA.value = a[p];
      u.tB.value = b[p];
      u.tMask.value = A.tex[p].m;
      u.tNorm.value = A.tex[p].n;
      u.uIsHead.value = p === 'head' ? 1 : 0;
      this.mesh.geometry = this.full?.[p] || this.geo[p];
      this.mesh.material = this.cm;
      r.setRenderTarget(this.tmp);
      r.setClearColor(0, 0);
      r.clear(true, false, false);
      r.render(this.scn, this.g.fsCam);
      this.g.pass(this.fm, this.alb[p], { tIn: this.tmp.texture });
    }
    {
      u.uOut.value = 1;
      u.uIsHead.value = 1;
      u.tMask.value = A.tex.head.m;
      u.tNorm.value = A.tex.head.n;
      this.mesh.geometry = this.full?.head || this.geo.head;
      this.mesh.material = this.cm;
      const t = this.hair.clone();
      r.setRenderTarget(t);
      r.setClearColor(0, 0);
      r.clear(true, false, false);
      r.render(this.scn, this.g.fsCam);
      this.g.pass(this.fm, this.hair, { tIn: t.texture });
      t.dispose();
      u.uOut.value = 0;
    }
    r.setRenderTarget(null);
    this.tmp.dispose();
  }
  clear() {
    const r = this.g.r;
    for (const p of ['head', 'body']) {
      r.setRenderTarget(this.dyn[p]);
      r.setClearColor(0, 0);
      r.clear(true, false, false);
    }
    r.setRenderTarget(null);
    this.q = [];
    this.cuts = [];
    this.keep = null;
  }
  // k: [redness, bruise, blood, wet]; pos + normal in rest space; x picks the brush, see DYN_F
  mark(part, pos, nrm, radius, k, x = [0, 0, 0, 0]) {
    const m = { part, pos, nrm, radius, k, x };
    this.q.push(m);
    if (x[0] === 1) this.cuts.push(m);
  }
  // fade what is on the skin: share of redness, bruise, blood and wet that stays. Cuts stay visible, only cleaner.
  wipe(r, b, blood, wet) {
    const o = this.keep || [1, 1, 1, 1];
    this.keep = [o[0] * r, o[1] * b, o[2] * blood, o[3] * wet];
    for (const c of this.cuts) if (!this.q.includes(c)) this.q.push(c);
  }
  flush() {
    if (!this.q.length && !this.keep) return;
    const g = this.g,
      r = g.r,
      u = this.dm.uniforms;
    for (const p of ['head', 'body']) {
      const q = this.q.filter(m => m.part === p),
        T = this.dyn[p];
      for (let s = 0; s < q.length || (s === 0 && this.keep); s += 8) {
        const b = q.slice(s, s + 8);
        b.forEach((m, i) => {
          u.uC.value[i].set(...m.pos, m.radius);
          u.uK.value[i].set(...m.k);
          u.uX.value[i].set(...m.x);
          u.uD.value[i].set(...m.nrm).normalize();
        });
        u.uN.value = b.length;
        u.uKeep.value.set(...((s === 0 && this.keep) || [1, 1, 1, 1]));
        // read the old state from a copy, write the new one in place
        const key = 'dyn' + T.width;
        g.spare ||= {};
        const old = (g.spare[key] ||= new THREE.WebGLRenderTarget(T.width, T.width, {
          depthBuffer: false,
          minFilter: THREE.NearestFilter,
          magFilter: THREE.NearestFilter,
        }));
        g.pass(this.pm, old, { tIn: T.texture });
        u.tOld.value = old.texture;
        this.mesh.geometry = this.geo[p];
        this.mesh.material = this.dm;
        r.setRenderTarget(T);
        r.render(this.scn, g.fsCam);
      }
    }
    this.q.length = 0;
    this.keep = null;
    r.setRenderTarget(null);
  }
}
export function skinMat(gfx, A, set, part, shared) {
  const u = {
    ...shared,
    tNorm: { value: A.tex[part].n },
    tMask: { value: A.tex[part].m },
    tAlb: { value: set.alb[part].texture },
    tDyn: { value: set.dyn[part].texture },
    tMicro: { value: A.tex.micro },
    tBead: { value: A.tex.bead },
    tHair: { value: set.hair.texture },
    uTile: { value: new V4(set.geo[part].userData.mPerUv / 0.05, set.geo[part].userData.mPerUv / 0.042, 0, 0) },
    uIsHead: { value: part === 'head' ? 1 : 0 },
    uEyeC: { value: new V3(A.meta.eye.L[0], A.meta.eye.L[1], A.meta.eye.L[2]) },
    tMorph: { value: A.morphTex },
  };
  return gfx.mat(BODY_V, SKIN_F, u, { defines: part === 'head' ? { FACE: 1 } : {}, side: THREE.DoubleSide });
}
