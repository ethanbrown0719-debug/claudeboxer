// Clothed people sharing the boxers' body: referee and corner men. Shirt and trousers are garment shells skinned with the body weights.
import { THREE, clamp, damp, noise1, Rng, unpack, getJSON } from './core.js';
import { SkinSet, skinMat } from './body.js';
import { BODY_V, BODY_DV } from './skin.js';
import { HEAD, LIGHT, FOG } from './glsl.js';
import { buildFace } from './face.js';
import { buildHair } from './hair.js';
import { Skeleton } from './rig.js';
import { Motion } from './anim.js';
const V3 = THREE.Vector3,
  V4 = THREE.Vector4,
  lin = h => {
    const c = new THREE.Color(h);
    return new V3(c.r, c.g, c.b);
  };
const CLOTH_F =
  HEAD +
  LIGHT +
  FOG +
  /*glsl*/ `
in vec2 vUv; in vec3 vP,vN,vT,vR,vRn,vOcc; out vec4 o; uniform vec3 cameraPosition; uniform vec3 uCol,uCol2; uniform vec4 uKind; uniform sampler2D tMicro,tPrint; // kind.x 0 shirt 1 trousers 2 latex 3 tee
float gPx=0.; float oct(float f){ return 1.-smoothstep(.16,.42,gPx*f); } float fbm3(vec3 p){ return vnoise(p)*.55+vnoise(p*2.1+3.)*.28+vnoise(p*4.3+7.)*.17; }
float fbmF(vec3 p,float s){ float a=.55*oct(s),b=.28*oct(s*2.1),c=.17*oct(s*4.3); return (vnoise(p)-.5)*a+(vnoise(p*2.1+3.)-.5)*b+(vnoise(p*4.3+7.)-.5)*c+.5; } // s: cycles per metre
float foreT(vec3 r){ vec3 a=vec3(.294,1.091,-.004),b=vec3(.376,.882,.063),p=vec3(abs(r.x),r.yz); return dot(p-a,b-a)/dot(b-a,b-a); }
float folds(vec3 r){ float h=0.; float ax=abs(r.x);
  if(uKind.x<.5||uKind.x>2.5){ float arm=smoothstep(.17,.23,ax); float t=foreT(r); // sleeves: rings bunching at the elbow, long soft folds down the back, gathers above the belt
    float n=fbmF(r*vec3(5.,7.,5.),6.); float ring=sin(t*30.+n*9.+r.z*22.)*exp(-t*t*2.2); h+=arm*(ring*.0032+(n-.5)*.012); vec2 cr=normalize(vec2(r.x,r.z*1.25)+1e-5); float bk=smoothstep(.02,-.05,r.z); float g=fbmF(vec3(cr*mix(6.,3.4,bk),r.y*2.6+2.).xzy,mix(40.,24.,bk)); h+=(1.-arm)*((g-.5)*mix(.018,.015,bk)*smoothstep(1.30,1.02,r.y)+(fbmF(r*vec3(7.,3.4,7.)+4.,7.)-.5)*.010); h+=(1.-arm)*.004*sin(r.y*42.+n*8.+r.x*26.)*smoothstep(1.22,1.34,r.y)*smoothstep(.06,.17,ax); }
  else { float kn=exp(-pow((r.y-.45)/.085,2.)),an=smoothstep(.22,.07,r.y); float n=fbmF(vec3(r.x*9.,r.y*4.,r.z*9.),9.); h+=(n-.5)*.014+kn*.0035*sin(r.y*88.+n*10.+r.x*20.)+an*.0055*sin(r.y*74.+n*7.+r.z*18.); h+=.004*exp(-pow((r.y-.86)/.05,2.))*sin(r.x*64.+n*6.+r.y*30.); float c=ax-.125; h+=.0030*exp(-c*c*9000.)*step(0.,r.z)*smoothstep(.12,.30,r.y); }
  return h; }
void main(){
  gPx=length(fwidth(vR)); float k=uKind.x; float t=foreT(vR); float ax=abs(vR.x); bool front=vR.z>-.005;
  if(k<.5){ if(vR.y<.985&&ax<.235)discard; if(ax>.235&&t>.955)discard; if(vR.y>1.452-.030*smoothstep(-.02,.08,vR.z))discard; }
  else if(k<1.5){ if(vR.y>1.003||vR.y<.036||ax>.27)discard; }
  else if(k>2.5){ if(vR.y<.90&&ax<.235)discard; if(ax>.18&&t>-.12)discard; if(vR.y>1.425-.028*smoothstep(-.02,.08,vR.z))discard; }
  else if(k>1.5&&k<2.5){ if(t<.90)discard; }
  vec3 Ng=normalize(vN),V=normalize(cameraPosition-vP); if(!gl_FrontFacing)Ng=-Ng; float dist=length(cameraPosition-vP);
  vec3 alb=uCol; float rough=.82,cloth=.35; vec3 f0=vec3(.035); float h=k>1.5&&k<2.5?.0014*fbm3(vR*70.)+.0010*sin(t*150.+fbm3(vR*40.)*9.)*smoothstep(1.35,1.02,t):folds(vR); float ed=0.;
  if(k<.5){ // placket, buttons, collar, pocket
    if(front){ float pl=smoothstep(.0165,.0150,ax); h+=pl*.0012; ed+=smoothstep(.0014,.0002,abs(ax-.0158))*.5; float by=fract((vR.y-1.02)/.088)-.5; float bd=length(vec2(vR.x,by*.088)); if(bd<.0052&&vR.y<1.38){ alb*=.72+.2*step(.0040,bd); h+=.0012*smoothstep(.0052,.003,bd); f0=vec3(.05); rough=.35; } vec2 pk=vec2(vR.x-.082,vR.y-1.245); vec2 pq=abs(pk)-vec2(.042,.048); float pd=max(pq.x,pq.y); ed+=smoothstep(.0016,.0002,abs(pd))*.45; h+=.0009*smoothstep(.0,-.002,pd); }
    float ln=1.412-.030*smoothstep(-.02,.08,vR.z); float cl=smoothstep(ln,ln+.004,vR.y)*step(ax,.14); h+=cl*.0035; ed+=cl*0.+smoothstep(.0045,.0,abs(vR.y-ln))*step(ax,.14)*.8; float cf=smoothstep(.80,.815,t)*step(.235,ax); h+=cf*.0012; ed+=smoothstep(.012,.0,abs(t-.807))*step(.235,ax)*.5; }
  else if(k<1.5){ rough=.88; cloth=.55; float bl=smoothstep(.964,.966,vR.y); if(bl>.5){ alb=vec3(.010); rough=.42; f0=vec3(.045); cloth=0.; h=.0010*smoothstep(.0025,.0,min(abs(vR.y-.968),abs(vR.y-1.0))); if(front&&ax<.021&&vR.y>.963){ vec2 q=vec2(ax/.021,abs(vR.y-.984)/.0175); float rim=step(.72,max(q.x,q.y)); if(max(q.x,q.y)<1.){ alb=mix(vec3(.02),vec3(.55,.53,.50),rim); f0=mix(vec3(.04),vec3(.62,.60,.56),rim); rough=.24; } } } ed+=smoothstep(.0022,.0,abs(abs(atan(vR.x,vR.z+.012))-1.5708)*.12)*.35*step(.80,vR.y); }
  else if(k<2.5){ rough=.40; f0=vec3(.045); cloth=0.; alb=uCol*(.92+.16*fbm3(vR*50.)); }
  else { vec2 q=vec2(vR.x/.26+.5,(vR.y-1.13)/.26); if(q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.){ vec2 u=front?q:vec2(1.-q.x,q.y); float m=texture(tPrint,vec2(u.x,u.y)).r; alb=mix(alb,uCol2,m*step(.0,1.)); } ed+=smoothstep(.0020,.0,abs(vR.y-1.408+.028*smoothstep(-.02,.08,vR.z)))*step(ax,.15)*.6; }
  // bump from the fold height
  vec3 dx=dFdx(vP),dy=dFdy(vP); float hx=dFdx(h),hy=dFdy(h); vec3 r1=cross(dy,Ng),r2=cross(Ng,dx); float det=dot(dx,r1); vec3 gr=sign(det)*(hx*r1+hy*r2); vec3 N=normalize(abs(det)*Ng-gr*uKind.y);
  vec2 wv=vUv*uKind.z; float mf=sat(1.4-dist*.35); if(mf>0.&&(k<1.5||k>2.5)){ vec2 w2=abs(fract(wv*vec2(1.,1.))-.5); alb*=1.-.10*mf*(w2.x+w2.y); }
  alb*=1.-ed*.5; float ao=vOcc.x*(1.-.35*ed); ao*=mix(.62,1.,smoothstep(-.010,.006,h)); if(k<.5||k>2.5)ao*=mix(.55,1.,smoothstep(.985,1.05,vR.y+step(.2,ax)))*mix(1.,.72,smoothstep(.10,.15,ax)*smoothstep(1.32,1.24,vR.y)*smoothstep(1.10,1.24,vR.y));
  Surf s; s.P=vP; s.N=N; s.Ng=Ng; s.V=V; s.alb=alb; s.f0=f0; s.rough=rough; s.ao=ao; s.cloth=cloth; o=vec4(haze(shadeStd(s),vP,cameraPosition),1.); }`;
const CLIP_DF = `precision highp float; in vec3 vR; out vec4 o; void main(){ o=vec4(1); }`;
void CLIP_DF;
const RIGID_V = `precision highp float; in vec3 position,normal; uniform mat4 viewMatrix,projectionMatrix; uniform vec4 uBone[96]; uniform int uBi; out vec3 vP,vN,vR; void main(){ vec4 h=vec4(position,1.); int b=uBi*4; vP=vec3(dot(uBone[b],h),dot(uBone[b+1],h),dot(uBone[b+2],h)); vN=normalize(vec3(dot(uBone[b].xyz,normal),dot(uBone[b+1].xyz,normal),dot(uBone[b+2].xyz,normal))); vR=position; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const RIGID_F =
  HEAD +
  LIGHT +
  FOG +
  `in vec3 vP,vN,vR; out vec4 o; uniform vec3 cameraPosition,uCol; void main(){ Surf s; s.P=vP; s.N=s.Ng=normalize(vN); s.V=normalize(cameraPosition-vP); s.alb=uCol; s.f0=vec3(.045); s.rough=.42; s.ao=.8; s.cloth=.2; o=vec4(haze(shadeStd(s),vP,cameraPosition),1.); }`;
function bowTie(z, y) {
  const P = [],
    N = [],
    I = [];
  const lobe = s => {
    const o = P.length / 3,
      nu = 10,
      nv = 12;
    for (let i = 0; i <= nu; i++) {
      const u = i / nu,
        w = 0.0045 + 0.0165 * Math.pow(u, 0.75) * (1 - 0.1 * smoothstep(0.85, 1, u)),
        d = 0.0055 + 0.006 * Math.sin(u * 2.6),
        x = s * (0.004 + u * 0.044);
      for (let j = 0; j <= nv; j++) {
        const a = (j / nv) * 6.2831853,
          c = Math.cos(a),
          q = Math.sin(a),
          e = p => Math.sign(p) * Math.pow(Math.abs(p), 0.6),
          k = u >= 1 ? 0.55 : 1;
        P.push(x, y + e(q) * w * k, z + 0.006 + e(c) * d * k * 0.5 - 0.01 * u * u + 0.0016 * Math.sin(q * 5) * (1 - u));
        N.push(s * 0.15, q * 0.8, c);
        if (i < nu && j < nv) {
          const b = o + i * (nv + 1) + j;
          s > 0
            ? I.push(b, b + nv + 1, b + 1, b + 1, b + nv + 1, b + nv + 2)
            : I.push(b, b + 1, b + nv + 1, b + 1, b + nv + 2, b + nv + 1);
        }
      }
    }
  };
  const smoothstep = (a, b, x) => {
    const t = clamp((x - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  lobe(1);
  lobe(-1);
  {
    const g = new THREE.BoxGeometry(0.012, 0.015, 0.011, 3, 3, 3),
      p = g.attributes.position,
      o = P.length / 3;
    for (let i = 0; i < p.count; i++) {
      const v = new V3().fromBufferAttribute(p, i),
        q = v
          .clone()
          .divide(new V3(0.006, 0.0075, 0.0055))
          .normalize();
      v.lerp(q.clone().multiply(new V3(0.0066, 0.0085, 0.006)), 0.55);
      P.push(v.x, v.y + y, v.z + z + 0.0085);
      N.push(q.x, q.y, q.z);
    }
    for (const i of g.index.array) I.push(o + i);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setIndex(I);
  return g;
}
function shoe(GA, i) {
  const g0 = GA.boot[i];
  if (g0.userData.shoe) return g0.userData.shoe;
  const g = new THREE.BufferGeometry(),
    p = g0.attributes.position,
    I = g0.index.array,
    o = [];
  for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]);
  for (let j = 0; j < I.length; j += 3)
    if (Math.max(p.getY(I[j]), p.getY(I[j + 1]), p.getY(I[j + 2])) < 0.118) o.push(I[j], I[j + 1], I[j + 2]);
  g.setIndex(o);
  g.userData.shared = 1;
  return (g0.userData.shoe = g);
}
let clothP = null;
const cloth = () => clothP || (clothP = getJSON('./assets/geo/cloth.json').then(unpack));
export class Person {
  static async create(gfx, As, look, opt = {}) {
    const A = As.body,
      sh = A.shape(look.id, look.bd),
      lod = opt.lod ?? Math.max(gfx.Q.lod, 1);
    const gh = A.geo('head', sh, opt.headLod ?? (gfx.Q.dof ? gfx.Q.lod : 1)),
      gb = A.geo('body', sh, 1, () => false),
      set = new SkinSet(gfx, A, gh, gb, look, Math.min(gfx.Q.tex, 1024));
    await set.compose();
    return new Person(gfx, As, look, sh, gh, set, await cloth(), lod, opt);
  }
  constructor(gfx, As, look, sh, gh, set, CL, lod, opt) {
    const A = As.body;
    this.g = gfx;
    this.A = A;
    this.look = look;
    this.set = set;
    this.skel = new Skeleton(sh.heads, look.k);
    this.k = look.k;
    this.grp = new THREE.Group();
    this.shg = new THREE.Group();
    const S = (this.shared = {
      uBone: { value: this.skel.uni },
      uPec: { value: this.skel.pec },
      uScale: { value: look.k },
      uMo: { value: Array.from({ length: 8 }, () => new V4()) },
      uBlink: { value: new V4(0.12, 0.12, 0, 0) },
      uCaps: { value: Array.from({ length: 36 }, () => new V4()) },
      uCapN: { value: 0 },
      uCapSelf: { value: 0 },
      uFlex: { value: 0 },
      uWet: { value: new V4(0.04, 0.2, 0, 0.1) },
      uSk: { value: new V4(1, 0.5, 0.8, 1) },
    });
    const add = (geo, mat, dm) => {
      const o = new THREE.Mesh(geo, mat);
      o.frustumCulled = false;
      this.grp.add(o);
      if (dm) {
        const d = new THREE.Mesh(geo, dm);
        d.frustumCulled = false;
        this.shg.add(d);
      }
      return o;
    };
    const mh = skinMat(gfx, A, set, 'head', S);
    add(gh, mh, gfx.depthMat(mh.uniforms, BODY_DV, { FACE: 1 }));
    this.face = buildFace(gfx, A, sh, S, look, gh);
    this.face.guard.visible = false;
    this.grp.add(this.face.grp);
    if (look.hair[0] > 0)
      this.grp.add(buildHair(gfx, A, sh, S, look, set, gfx.Q.dof ? gfx.Q.lod : 1, gfx.Q.lod ? 6 : gfx.Q.dof ? 12 : 9));
    const wear = (name, kind, col, col2, keep, bump = 1) => {
      const d = CL[name].data,
        v = CL.v.data,
        p = sh.p.slice();
      for (let i = 0; i < v.length; i++) {
        const o = v[i] * 3;
        p[o] += d[i * 3];
        p[o + 1] += d[i * 3 + 1];
        p[o + 2] += d[i * 3 + 2];
      }
      const s2 = { p, n: A.normals(p), cor: sh.cor, heads: sh.heads },
        u = {
          ...S,
          uCol: { value: lin(col) },
          uCol2: { value: lin(col2 || col) },
          uKind: { value: new V4(kind, bump, 900, 0) },
          tMicro: { value: A.tex.micro },
          tPrint: { value: opt.print || null },
        };
      for (const part of kind === 1 ? ['body', 'ext'] : ['body', 'head']) {
        const g = A.geo(part, s2, lod, keep);
        if (!g.index.count) continue;
        add(g, gfx.mat(BODY_V, CLOTH_F, u, { side: THREE.DoubleSide }), gfx.depthMat(u, BODY_DV, {}));
      }
    };
    if (look.tee)
      wear('shirt', 3, look.shirt, look.print || '#ffffff', (x, y) => y > 0.86 && y < 1.49 && !(Math.abs(x) > 0.32 && y < 1.02));
    else wear('shirt', 0, look.shirt, null, (x, y) => y > (Math.abs(x) > 0.235 ? 0.84 : 0.955) && y < 1.5);
    wear('trousers', 1, look.trousers, null, (x, y) => y < 1.03 && Math.abs(x) < 0.285);
    {
      const u = {
        ...S,
        uCol: { value: lin(look.hands || '#c9d3da') },
        uCol2: { value: new V3() },
        uKind: { value: new V4(2, 1, 1, 0) },
        tMicro: { value: A.tex.micro },
        tPrint: { value: null },
      };
      const sg = { ...sh, p: sh.p.map((q, i) => q + sh.n[i] * 0.0012) };
      add(
        A.geo('ext', sg, lod, (x, y) => y > 0.6),
        gfx.mat(BODY_V, CLOTH_F, u, { side: THREE.DoubleSide }),
        gfx.depthMat(u, BODY_DV, {}),
      );
      const gb2 = A.geo('body', sg, lod, (x, y) => Math.abs(x) > 0.34 && y < 0.95);
      if (gb2.index.count) add(gb2, gfx.mat(BODY_V, CLOTH_F, u, { side: THREE.DoubleSide }));
    }
    {
      const GA = As.gear,
        { GV, GF } = As.gearSh,
        wh = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
      wh.needsUpdate = true;
      for (let i = 0; i < 2; i++) {
        const b = i ? 19 : 11,
          u = {
            uBone: S.uBone,
            uBi: { value: [b, b + 1, b + 2] },
            tNorm: { value: GA.t.bn },
            tCol: { value: GA.t.bc },
            tMicro: { value: GA.t.le },
            uC0: { value: lin('#0b0b0c') },
            uC1: { value: lin('#0b0b0c') },
            uC2: { value: lin('#111113') },
            uP: { value: new V4(0.62, 0.035, 9, 0.3) },
            uDirt: { value: new V4(0.05, 0, 0, 0) },
            uSide: { value: i ? -1 : 1 },
            tLogo: { value: wh },
          };
        add(shoe(GA, i), gfx.mat(GV, GF, u, { defines: { BOOT: 1 } }), gfx.depthMat(u, GV, { BOOT: 1 }));
      }
    }
    if (look.bow) {
      let z = 0;
      const v = A.a.body_v.data;
      for (const pt of ['body', 'head'])
        for (const o of A.a[pt + '_v'].data)
          if (Math.abs(sh.p[o * 3]) < 0.015 && Math.abs(sh.p[o * 3 + 1] - 1.388) < 0.012) z = Math.max(z, sh.p[o * 3 + 2]);
      void v;
      add(
        bowTie(z + 0.012, 1.392),
        gfx.mat(
          RIGID_V,
          RIGID_F,
          { uBone: S.uBone, uBi: { value: 3 }, uCol: { value: lin(look.bow) } },
          { side: THREE.DoubleSide },
        ),
      );
    }
    this.mo = new Motion(this.skel, { seed: opt.seed || 9 });
    this.mo.bounce = 0.15;
    this.rng = new Rng((opt.seed || 9) * 31);
    gfx.scene.add(this.grp);
    gfx.shScene.add(this.shg);
    this.ex = {};
    this.exT = {};
    this.blinkT = 1;
    this.bk = 0;
    this.gz = [0, 0];
    this.lookAt = null;
    this.mats = [mh];
    this.capsules();
    this.vis = { value: 1 }; // see-through by sample coverage: even tone, no dot pattern, limbs never show through each other
    this.grp.traverse(o => {
      const m = o.material;
      if (!m || !m.fragmentShader || !/out vec4 o;/.test(m.fragmentShader)) return;
      m.uniforms.uVis = this.vis;
      m.uniforms.uMs = gfx.uni.uMs;
      m.alphaToCoverage = !m.transparent;
      m.fragmentShader =
        m.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, 'uniform float uVis,uMs; void body0(){ ') +
        `\nvoid main(){ body0(); if(uVis<.995) o.a*=${m.transparent ? 'uVis' : 'floor(uVis*uMs+.5)/uMs'}; }`;
    });
  }
  dispose() {
    this.g.scene.remove(this.grp);
    this.g.shScene.remove(this.shg);
    this.grp.traverse(o => {
      if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
      o.material?.dispose?.();
    });
    for (const t of [this.set.alb.head, this.set.alb.body, this.set.dyn.head, this.set.dyn.body, this.set.hair]) t.dispose();
  }
  get visible() {
    return this.grp.visible;
  }
  set visible(v) {
    this.grp.visible = this.shg.visible = v;
  }
  capsules() {
    return (this.caps = this.mo.capsules());
  }
  headPos() {
    return this.mo.head(this._h || (this._h = new Float32Array(3)));
  }
  sync(dt) {
    const m = this.mo,
      S = this.shared,
      t = m.t;
    this.blinkT -= dt;
    if (this.blinkT < 0) {
      this.blinkT = this.rng.range(1.5, 4.5);
      this.bk = 0.16;
    }
    this.bk = Math.max(0, this.bk - dt);
    const bl = this.bk > 0 ? Math.sin((1 - this.bk / 0.16) * Math.PI) : 0;
    const T = { browDown: 0.15, ...this.exT },
      names = Object.keys(this.A.exIndex);
    for (const n of names) this.ex[n] = damp(this.ex[n] || 0, T[n] || 0, 14, dt);
    const top = names.filter(n => this.ex[n] > 0.004).slice(0, 8),
      M = S.uMo.value;
    for (let i = 0; i < 8; i++) {
      const n = top[i];
      if (n) M[i].set(this.A.exIndex[n], this.ex[n], 0, 0);
      else M[i].set(0, 0, 0, 0);
    }
    this.face.jaw.value.x = this.ex.jaw || 0;
    S.uBlink.value.set(0.12 + bl * 0.88, 0.12 + bl * 0.88, 0, 0);
    let gx = 0,
      gy = 0;
    if (this.lookAt) {
      const h = this.headPos(),
        R = this.skel.Rw[5],
        g = this.lookAt,
        dx = g[0] - h[0],
        dy = g[1] - h[1],
        dz = g[2] - h[2],
        x = R[0] * dx + R[3] * dy + R[6] * dz,
        y = R[1] * dx + R[4] * dy + R[7] * dz,
        z = R[2] * dx + R[5] * dy + R[8] * dz;
      gx = clamp(Math.atan2(x, Math.max(z, 0.05)), -0.5, 0.5);
      gy = clamp(Math.atan2(y, Math.hypot(x, z)), -0.4, 0.3);
    }
    const sac = noise1(t * 2.3, 77) * 0.04;
    this.gz[0] = damp(this.gz[0], gx + sac, 20, dt);
    this.gz[1] = damp(this.gz[1], gy, 20, dt);
    this.face.eye.uGaze.value.set(this.gz[0], this.gz[1], this.gz[0], this.gz[1]);
    for (const x of this.mats) x.uniformsNeedUpdate = true;
  }
  setCaps(list) {
    const CP = this.shared.uCaps.value;
    let n = 0;
    for (const [c, w] of list) {
      if (n >= 18) break;
      CP[n * 2].set(c.a[0], c.a[1], c.a[2], c.r);
      CP[n * 2 + 1].set(c.b[0], c.b[1], c.b[2], w);
      n++;
    }
    this.shared.uCapN.value = n;
  }
}
