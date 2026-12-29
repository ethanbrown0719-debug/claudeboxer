// Gloves, boots and trunks. Trunks are simulated cloth (XPBD) driven by a skinned guide shape.
import { THREE, unpack, texLoad, getJSON, clamp, lerp, smooth, canvas2d, canvasTex, Rng, TAU } from './core.js';
import { HEAD, LIGHT, FOG } from './glsl.js';
import { B } from './rig.js';
import { DEPTH_F } from './skin.js';
const V3 = THREE.Vector3,
  V4 = THREE.Vector4;
export const GV = /*glsl*/ `precision highp float; precision highp int; in vec3 position,normal,tangent; in vec2 uv; uniform mat4 viewMatrix,projectionMatrix; out vec2 vUv; out vec3 vP,vN,vT,vL;
#ifdef BOOT
in vec3 aW; uniform vec4 uBone[96]; uniform ivec3 uBi; vec3 qrot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);} 
void main(){ vec4 h=vec4(position,1.); vec3 p=vec3(0),n=vec3(0),t=vec3(0); for(int i=0;i<3;i++){ float w=aW[i]; int b=uBi[i]*4; p+=w*vec3(dot(uBone[b],h),dot(uBone[b+1],h),dot(uBone[b+2],h)); n+=w*qrot(uBone[b+3],normal); t+=w*qrot(uBone[b+3],tangent); } vP=p; vN=n; vT=t; vL=position*1000.; vUv=uv; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }
#else
uniform mat4 uM; uniform vec4 uSq; void main(){ vec3 p=position; float f=smoothstep(.03,.17,p.y),s=uSq.x*f; p.y-=s*.034*smoothstep(.02,.18,p.y); p.xz*=1.+s*.16*smoothstep(.05,.12,p.y)*(1.-smoothstep(.15,.19,p.y)*.6); vec4 w=uM*vec4(p,1.); vP=w.xyz; mat3 m=mat3(uM); vN=m*normal; vT=m*tangent; vL=position*1000.; vUv=uv; gl_Position=projectionMatrix*viewMatrix*w; }
#endif`;
export const GF =
  HEAD +
  LIGHT +
  FOG +
  /*glsl*/ `
in vec2 vUv; in vec3 vP,vN,vT,vL; out vec4 o; uniform vec3 cameraPosition,uC0,uC1,uC2; uniform sampler2D tNorm,tCol,tMicro,tLogo; uniform vec4 uP,uDirt; uniform float uSide; // P: rough, spec, micro scale, micro gain
void main(){ vec4 nm=texture(tNorm,vUv); vec3 k=texture(tCol,vUv).rgb; k/=max(k.r+k.g+k.b,.001); vec3 Ng=normalize(vN),T=normalize(vT-Ng*dot(Ng,vT)),B=cross(Ng,T)*uSide; vec3 mi=texture(tMicro,vUv*uP.z).rgb; vec2 d=(nm.xy*2.-1.)+(mi.xy*2.-1.)*uP.w*sat(1.5-length(cameraPosition-vP)*.3); Surf s; s.P=vP; s.V=normalize(cameraPosition-vP); s.Ng=Ng; s.N=normalize(T*d.x+B*d.y+Ng*sqrt(max(1.-dot(d,d),.08)));
  float pr=0.; 
#ifndef BOOT
  { vec2 q=vec2((vL.x+46.)/90.,(vL.y-62.)/22.5); if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.&&vL.z>10.) pr=texture(tLogo,q).r; }
#endif
  vec3 c=uC0*k.r+uC1*k.g+uC2*k.b; c=mix(c,uC2,pr); float lum=dot(c,vec3(.33)); float n1=vnoise(vL*.045),n2=vnoise(vL*.22); c*=.90+.18*n1; float wear=smoothstep(.55,.85,n2*.6+(1.-mi.z)*.5)*uDirt.x; c=mix(c,c*.55+vec3(.02),wear*.5); c=mix(c,vec3(.17,.008,.007)*(.6+.6*n2),uDirt.y*smoothstep(.62-uDirt.y*.35,.80,n1*.65+n2*.45)); c*=mix(.45,1.,nm.b);
  // Fine leather grain and polish broken by wrinkles at the seams.
  float grain=mi.z-.5, ridge=1.-nm.b;
  c*=1.+grain*.16-ridge*.13;
  s.alb=c; s.rough=clamp(uP.x+ridge*.10-grain*.18+k.b*.16-uDirt.z*.14-pr*.05,.12,.95); s.f0=vec3(uP.y); s.ao=nm.b; s.cloth=k.b*.4; vec3 col=shadeStd(s);
  { float r2=.24,nv=max(dot(s.N,s.V),.03); vec2 b=envBRDF(nv,r2); vec3 R=reflect(-s.V,normalize(mix(Ng,s.N,.55))); col+=rigRad(vP,R,r2*r2)*(.035*b.x+b.y)*(.22+uDirt.z*.5)*(1.-k.b)*specAO(nv,nm.b,.03); }  // clear finish on leather
  o=vec4(haze(col,vP,cameraPosition),1.); }`;
const CLOTH_V = `precision highp float; in vec3 position,normal; in vec4 aC; in vec2 aR; uniform mat4 viewMatrix,projectionMatrix; out vec3 vP,vN; out vec4 vC; out vec2 vA; void main(){ vP=position; vN=normal; vC=aC; vA=aR; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const CLOTH_F =
  HEAD +
  LIGHT +
  FOG +
  /*glsl*/ `
in vec3 vP,vN; in vec4 vC; in vec2 vA; out vec4 o; uniform vec3 cameraPosition,uC0,uC1,uC2; uniform sampler2D tBand,tWeave;
vec4 band(float u,float v){ float u2=fract(u+.5)-.5; vec2 dx=vec2(dFdx(u),dFdx(v)),dy=vec2(dFdy(u),dFdy(v)),ex=vec2(dFdx(u2),0.),ey=vec2(dFdy(u2),0.); if(abs(ex.x)<abs(dx.x))dx.x=ex.x; if(abs(ey.x)<abs(dy.x))dy.x=ey.x; return textureGrad(tBand,vec2(u,v),dx,dy); } uniform vec4 uSt,uDirt; // vC: u around (0..1), v height (m from hem / band 0..1), side distance, part (0 skirt,1 band)
void main(){ vec4 vC=vC; vC.x=fract(atan(vA.x,vA.y)/6.2831853); Surf s; s.P=vP; s.V=normalize(cameraPosition-vP); vec3 N=normalize(vN); if(dot(N,s.V)<0.)N=-N; s.Ng=N; vec3 dx=dFdx(vP),dy=dFdy(vP); vec2 ux=vec2(dFdx(vA.x)*vA.y-dFdx(vA.y)*vA.x,dFdx(vC.y)),uy=vec2(dFdy(vA.x)*vA.y-dFdy(vA.y)*vA.x,dFdy(vC.y)); vec3 T=normalize(dx*uy.y-dy*ux.y+1e-6),Bt=cross(N,T); vec3 c; float rough=.46,sat_=0.; vec2 nn=vec2(0);
  float inner=gl_FrontFacing?1.:.42;
  if(vC.w>.5){ // elastic waistband, gathered into vertical ribs, embroidered name
    vec4 b=band(vC.x,.5+vC.y*.5); float rib=sin(vC.x*6.2831853*150.)*sat(1.6-length(cameraPosition-vP)*.35); nn.x=rib*.16*(1.-b.a*.75); nn.y=(smoothstep(.0,.05,vC.y)-smoothstep(1.,.95,vC.y)-0.)*0.; c=mix(uC1*(.86+.14*rib*(1.-b.a)),b.rgb,b.a); float e=min(vC.y,1.-vC.y); c=mix(uC2,c,smoothstep(.045,.065,e)); c*=mix(.55,1.,smoothstep(0.,.05,e)); rough=.62; }
  else { float hem=vC.y,sd=abs(vC.z); float st=smoothstep(uSt.x+.0015,uSt.x,sd); float edge=smoothstep(uSt.y+.0012,uSt.y,hem); float pipe=max(smoothstep(.0055,.0035,abs(sd-uSt.x-.006)),smoothstep(.0050,.0030,abs(hem-uSt.y-.007))*step(uSt.x,sd)); c=mix(uC0,uC1,max(st,edge)); c=mix(c,uC2,pipe*uSt.z); vec4 b=band(vC.x,clamp((hem-.03)/.40,0.,1.)*.5); if(hem<.43)c=mix(c,b.rgb,b.a);
    vec2 cd=normalize(vA),ct=vec2(cd.y,-cd.x); float hv=hem*3.4; float f=vnoise(vec3(cd*7.3,hv)),f2=vnoise(vec3(cd*17.5,hem*7.)); float g=vnoise(vec3((cd+ct*.027)*7.3,hv))-f; nn.x-=g*2.1+(f2-.5)*.22; nn.y+=(vnoise(vec3(cd*3.2,hem*22.))-.5)*.26; c*=.90+.16*f; float sm=smoothstep(.0016,.0006,abs(hem-.012))*(step(.5,fract(vC.x*330.))); c*=1.-.35*sm; }
  // Follow the cloth coordinates through the seam. The warp runs
  // vertically down the trunks and bunches up on the elastic band.
  vec2 weaveUV = vec2(vC.x*11., vC.y*(vC.w>.5 ? .9 : 10.));
  vec3 thread = textureGrad(tWeave,weaveUV,ux*vec2(1.75,vC.w>.5?.9:10.),uy*vec2(1.75,vC.w>.5?.9:10.)).rgb;
  nn += (thread.xy*2.-1.)*.36;
  rough += (.79-thread.b)*.19;
  c *= .84+.20*thread.b;
  s.N=normalize(N+T*nn.x+Bt*nn.y); c=mix(c,c*.52,uDirt.z*.55); float n=vnoise(vec3(normalize(vA)*6.,vC.y*24.)); c=mix(c,vec3(.20,.010,.008),uDirt.y*smoothstep(.60,.78,n)); s.alb=c*inner; s.rough=rough-uDirt.z*.08; s.f0=mix(vec3(.045),min(c*.8+.03,vec3(.36)),uSt.w*.42); s.ao=mix(.62,1.,smoothstep(-.2,.5,dot(N,vec3(0,0,1))*0.+.5))*inner; s.cloth=.9; vec3 col=shadeStd(s);
  // satin: second lobe stretched across the warp
  { float nv=max(dot(s.N,s.V),.04); vec3 h=normalize(uKeyD+s.V); float th=dot(T,h),bh=dot(Bt,h),nh=sat(dot(s.N,h)); float ax=.42,ay=.17; float d=th*th/(ax*ax)+bh*bh/(ay*ay)+nh*nh; float D=1./(PI*ax*ay*d*d); col+=uKeyC*shKey(vP,N)*sat(dot(s.N,uKeyD))*D*.20*(s.f0*.9+c*.12)*uSt.w*inner/(nv+.35); vec3 R=reflect(-s.V,s.N); col+=rigRad(vP,R,.13)*(c*.55+.010)*.30*uSt.w*inner; }
  o=vec4(haze(col,vP,cameraPosition),1.); }`;
export class GearAssets {
  static async load(base = './assets/') {
    const G = new GearAssets();
    const J = async n => unpack(await getJSON(base + `geo/${n}.json`));
    const T = (n, o) => texLoad(base + 'tex/' + n + '.jpg', o);
    const [g, b, gn, gc, bn, bc, le, we] = await Promise.all([
      J('glove'),
      J('boot'),
      T('glove_n', { aniso: 8 }),
      T('glove_c'),
      T('boot_n', { aniso: 8 }),
      T('boot_c'),
      T('leather', { repeat: true }),
      T('weave', { repeat: true, aniso: 8 }),
    ]);
    G.t = { gn, gc, bn, bc, le, we };
    G.glove = [mkGeo(g, 1), mkGeo(g, -1)];
    G.boot = [mkGeo(b, 1), mkGeo(b, -1)];
    return G;
  }
}
function mkGeo(a, side) {
  const n = a.pos.n,
    P = a.pos.data.slice(),
    N = new Float32Array(n * 3),
    U = a.uv.data,
    I = a.idx.data.slice(),
    T = new Float32Array(n * 3);
  for (let i = 0; i < n * 3; i++) N[i] = a.nrm.data[i] / 127;
  if (side < 0) {
    for (let i = 0; i < n; i++) {
      P[i * 3] *= -1;
      N[i * 3] *= -1;
    }
    for (let i = 0; i < I.length; i += 3) {
      const t = I[i + 1];
      I[i + 1] = I[i + 2];
      I[i + 2] = t;
    }
  }
  for (let i = 0; i < I.length; i += 3) {
    const [x, y, z] = [I[i], I[i + 1], I[i + 2]],
      u1 = U[y * 2] - U[x * 2],
      v1 = U[y * 2 + 1] - U[x * 2 + 1],
      u2 = U[z * 2] - U[x * 2],
      v2 = U[z * 2 + 1] - U[x * 2 + 1],
      s = Math.sign(u1 * v2 - u2 * v1);
    for (let k = 0; k < 3; k++) {
      const t = ((P[y * 3 + k] - P[x * 3 + k]) * v2 - (P[z * 3 + k] - P[x * 3 + k]) * v1) * s;
      T[x * 3 + k] += t;
      T[y * 3 + k] += t;
      T[z * 3 + k] += t;
    }
  }
  for (let i = 0; i < n; i++) {
    const o = i * 3,
      d = T[o] * N[o] + T[o + 1] * N[o + 1] + T[o + 2] * N[o + 2];
    for (let c = 0; c < 3; c++) T[o + c] -= N[o + c] * d;
    const l = 1 / (Math.hypot(T[o], T[o + 1], T[o + 2]) || 1);
    for (let c = 0; c < 3; c++) T[o + c] *= l;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setAttribute('tangent', new THREE.BufferAttribute(T, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(U, 2));
  if (a.ww) g.setAttribute('aW', new THREE.BufferAttribute(a.ww.data, 3, true));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  return g;
}
// widen the shaft of a boot to this boxer's calf, so that no skin shows through the leather
function fitBoot(g0, A, P, sd) {
  const H0 = 0.13,
    DH = 0.01,
    NH = 20,
    NA = 28,
    bp = g0.attributes.position.array,
    n = bp.length / 3,
    D = new Float32Array(NH * NA),
    cx = [],
    cz = [],
    bin = (x, z) => ((Math.round((Math.atan2(x, z) / 6.2831853) * NA) % NA) + NA) % NA;
  const leg = [...new Set(A.a.body_v.data)].filter(
    o => sd * P[o * 3] > 0 && P[o * 3 + 1] > H0 - 0.02 && P[o * 3 + 1] < H0 + NH * DH + 0.02,
  );
  for (let j = 0; j < NH; j++) {
    const h = H0 + j * DH,
      L = leg.filter(o => Math.abs(P[o * 3 + 1] - h) < 0.012),
      R = new Float32Array(NA),
      Q = new Float32Array(NA);
    let x0 = 0,
      z0 = 0;
    for (const o of L) {
      x0 += P[o * 3] / L.length;
      z0 += P[o * 3 + 2] / L.length;
    }
    cx.push(x0);
    cz.push(z0);
    for (const o of L) {
      const x = P[o * 3] - x0,
        z = P[o * 3 + 2] - z0,
        a = bin(x, z),
        r = Math.hypot(x, z);
      for (let d = -1; d <= 1; d++) {
        const i = (a + d + NA) % NA;
        R[i] = Math.max(R[i], d ? r * 0.985 : r);
      }
    }
    for (let i = 0; i < n; i++)
      if (Math.abs(bp[i * 3 + 1] - h) < 0.011) {
        const x = bp[i * 3] - x0,
          z = bp[i * 3 + 2] - z0,
          a = bin(x, z);
        Q[a] = Math.max(Q[a], Math.hypot(x, z));
      }
    for (let a = 0; a < NA; a++) if (R[a] && Q[a]) D[j * NA + a] = Math.max(0, R[a] + 0.005 - Q[a]);
  }
  const B = new Float32Array(NH * NA),
    at = (F, j, a) => F[clamp(j, 0, NH - 1) * NA + ((a + NA) % NA)];
  for (let j = 0; j < NH; j++)
    for (let a = 0; a < NA; a++) {
      let m = 0;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) m = Math.max(m, at(D, j + q, a + p));
      B[j * NA + a] = m;
    }
  for (let j = 0; j < NH; j++)
    for (let a = 0; a < NA; a++) {
      let m = 0;
      for (let q = -1; q <= 1; q++) for (let p = -1; p <= 1; p++) m += at(B, j + q, a + p);
      D[j * NA + a] = m / 9;
    }
  const out = bp.slice();
  for (let i = 0; i < n; i++) {
    const y = bp[i * 3 + 1];
    if (y < H0) continue;
    const f = Math.min((y - H0) / DH, NH - 1.001),
      j = Math.floor(f),
      t = f - j,
      x = bp[i * 3] - lerp(cx[j], cx[j + 1], t),
      z = bp[i * 3 + 2] - lerp(cz[j], cz[j + 1], t),
      r = Math.hypot(x, z) || 1,
      g = ((Math.atan2(x, z) / 6.2831853) * NA + NA) % NA,
      a = Math.floor(g),
      u = g - a;
    const d =
      lerp(lerp(at(D, j, a), at(D, j, a + 1), u), lerp(at(D, j + 1, a), at(D, j + 1, a + 1), u), t) * smooth(H0, H0 + 0.03, y);
    out[i * 3] += (x / r) * d;
    out[i * 3 + 2] += (z / r) * d;
  }
  const g = new THREE.BufferGeometry();
  for (const k in g0.attributes) g.setAttribute(k, k === 'position' ? new THREE.BufferAttribute(out, 3) : g0.attributes[k]);
  g.setIndex(g0.index);
  return g;
}
const logoCache = {};
export function logoTex(txt, font = 'Anton', skew = -0.22) {
  const k = txt + font;
  if (logoCache[k]) return logoCache[k];
  const c = canvas2d(512, 128),
    x = c.getContext('2d');
  x.fillStyle = '#000';
  x.fillRect(0, 0, 512, 128);
  x.fillStyle = '#fff';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  let s = 104;
  do {
    x.font = `400 ${s}px ${font}, Impact, sans-serif`;
    s -= 4;
  } while (x.measureText(txt).width > 450);
  x.setTransform(1, 0, skew, 1, -skew * 64, 0);
  x.fillText(txt, 256, 70);
  const t = canvasTex(c, { srgb: false });
  return (logoCache[k] = t);
}
const lin = h => {
  const c = new THREE.Color(h);
  return new V3(c.r, c.g, c.b);
};
export class Gear {
  constructor(gfx, GA, A, sh, look, shared, skel, opt = {}) {
    this.grp = new THREE.Group();
    this.shg = new THREE.Group();
    this.skel = skel;
    this.g = gfx;
    const K = look.kit;
    const add = (geo, mat, dm) => {
      const m = new THREE.Mesh(geo, mat);
      m.frustumCulled = false;
      this.grp.add(m);
      if (dm) {
        const d = new THREE.Mesh(geo, dm);
        d.frustumCulled = false;
        this.shg.add(d);
      }
      return m;
    };
    this.dirt = { value: new V4(0.35, 0, 0.1, 0) };
    this.gl = [];
    const lt = logoTex(K.brand || 'HALLOWAY');
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1,
        u = {
          uM: { value: new THREE.Matrix4() },
          uSq: { value: new V4() },
          tNorm: { value: GA.t.gn },
          tCol: { value: GA.t.gc },
          tMicro: { value: GA.t.le },
          tLogo: { value: lt },
          uC0: { value: lin(K.glove[0]) },
          uC1: { value: lin(K.glove[1]) },
          uC2: { value: lin(K.glove[2]) },
          uP: { value: new V4(0.4, 0.045, 5.5, 0.35) },
          uDirt: this.dirt,
          uSide: { value: s },
        };
      const m = add(GA.glove[i], gfx.mat(GV, GF, u), gfx.depthMat(u, GV));
      this.gl.push({ m, u, sq: 0, sv: 0 });
    }
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1,
        b = i ? 19 : 11,
        u = {
          uBone: shared.uBone,
          uBi: { value: [b, b + 1, b + 2] },
          tNorm: { value: GA.t.bn },
          tCol: { value: GA.t.bc },
          tMicro: { value: GA.t.le },
          uC0: { value: lin(K.boot[0]) },
          uC1: { value: lin(K.boot[1]) },
          uC2: { value: lin(K.boot[2]) },
          uP: { value: new V4(0.55, 0.04, 9, 0.3) },
          uDirt: { value: new V4(0.3, 0, 0.05, 0) },
          uSide: { value: s },
          tLogo: { value: lt },
        };
      add(fitBoot(GA.boot[i], A, sh.p, s), gfx.mat(GV, GF, u, { defines: { BOOT: 1 } }), gfx.depthMat(u, GV, { BOOT: 1 }));
    }
    // rest frames of the hands : x thumb, y knuckles, z back of the hand
    this.hf = ['L', 'R'].map((s, i) => {
      const g = i ? -1 : 1,
        h = A.meta.heads[B['hand' + s]],
        t = A.meta.tails[B['hand' + s]];
      const y = new V3(t[0] - h[0], t[1] - h[1], t[2] - h[2]).normalize(),
        z = new V3(g, 0, 0);
      z.addScaledVector(y, -z.dot(y)).normalize();
      const x = new V3().crossVectors(y, z).multiplyScalar(1);
      if (g < 0) x.multiplyScalar(1);
      /* mirrored geometry: +x already points away from the thumb */ return new THREE.Matrix4().makeBasis(x, y, z);
    });
    this.trunks = new Trunks(gfx, GA, A, sh, look, skel, opt);
    add(this.trunks.geo, this.trunks.mat, this.trunks.dmat);
    this.trunks.mat.uniforms.uDirt = this.trunks.dirt;
    this._m = new THREE.Matrix4();
  }
  update(dt) {
    const S = this.skel,
      k = S.k;
    for (let i = 0; i < 2; i++) {
      const b = i ? 17 : 9,
        R = S.Rw[b],
        p = S.pw[b],
        e = this._m.elements;
      e[0] = R[0] * k;
      e[1] = R[3] * k;
      e[2] = R[6] * k;
      e[3] = 0;
      e[4] = R[1] * k;
      e[5] = R[4] * k;
      e[6] = R[7] * k;
      e[7] = 0;
      e[8] = R[2] * k;
      e[9] = R[5] * k;
      e[10] = R[8] * k;
      e[11] = 0;
      e[12] = p[0];
      e[13] = p[1];
      e[14] = p[2];
      e[15] = 1;
      const g = this.gl[i];
      g.u.uM.value.multiplyMatrices(this._m, this.hf[i]);
      g.sv += (-g.sq * 900 - g.sv * 34) * dt;
      g.sq = clamp(g.sq + g.sv * dt, -0.4, 1.2);
      g.u.uSq.value.x = g.sq;
    }
    this.trunks.step(dt);
  }
  punch(i, a) {
    this.gl[i].sq = Math.max(this.gl[i].sq, a);
    this.gl[i].sv = 0;
  }
}
// ---------------------------------------------------------------- cloth
export class Trunks {
  constructor(gfx, GA, A, sh, look, skel, opt) {
    const K = look.kit,
      T = K.trunks,
      N = (this.N = opt.low ? 40 : 60),
      Ru = opt.low ? 5 : 7,
      Rl = opt.low ? 6 : 9,
      M = 4,
      H2 = N / 2;
    this.S = skel;
    const k = skel.k;
    const yTop = 1.056,
      yB = 0.984,
      yC = 0.775,
      yH = T.len || 0.565;
    // body profile (max radius per angle) from the shaped mesh
    const prof = (y, h = 0.016) => {
      const r = new Float32Array(N),
        P = sh.p;
      for (const part of ['body']) {
        const v = A.a[part + '_v'].data;
        for (let i = 0; i < v.length; i++) {
          const o = v[i] * 3;
          if (Math.abs(P[o + 1] - y) > h || Math.abs(P[o]) > 0.24) continue;
          const z = P[o + 2] + 0.012,
            a = (Math.atan2(P[o], z) / 6.2831853) * N,
            q = Math.hypot(P[o], z);
          for (let d = -1; d <= 1; d++) {
            const j = (((Math.round(a) + d) % N) + N) % N;
            r[j] = Math.max(r[j], q);
          }
        }
      }
      for (let s = 0; s < 4; s++) for (let i = 0; i < N; i++) if (!r[i]) r[i] = Math.max(r[(i + 1) % N], r[(i + N - 1) % N]);
      const o = new Float32Array(N);
      for (let i = 0; i < N; i++) o[i] = (r[(i + N - 1) % N] + r[i] * 2 + r[(i + 1) % N]) / 4;
      return o;
    };
    {
      const P = sh.p,
        v = A.a.body_v.data,
        h = sh.heads[10],
        c = sh.heads[11],
        TA = 20,
        TY = 7;
      const T = (this.tt = { TA, TY, y0: 0.8, dy: 0.055, cx: [], cz: [], r: new Float32Array(TA * TY) });
      for (let j = 0; j < TY; j++) {
        const y = T.y0 - j * T.dy,
          t = clamp((h[1] - y) / (h[1] - c[1])),
          cx = lerp(h[0], c[0], t),
          cz = lerp(h[2], c[2], t);
        T.cx.push(cx);
        T.cz.push(cz);
        for (const o of v) {
          if (P[o * 3] < 0.012 || P[o * 3] > 0.27 || Math.abs(P[o * 3 + 1] - y) > 0.032) continue;
          const x = P[o * 3] - cx,
            z = P[o * 3 + 2] - cz,
            a = Math.round((Math.atan2(x, z) / 6.2831853) * TA),
            q = Math.hypot(x, z);
          for (let d = -1; d <= 1; d++) {
            const i = (((a + d) % TA) + TA) % TA;
            T.r[j * TA + i] = Math.max(T.r[j * TA + i], d ? q * 0.96 : q);
          }
        }
        for (let i = 0; i < TA; i++) if (!T.r[j * TA + i]) T.r[j * TA + i] = 0.075;
      }
    }
    const hull = r => {
      const o = r.slice(),
        st = 6.2831853 / N;
      for (let i = 0; i < N; i++)
        for (let a = 1; a < N / 3; a++)
          for (const [p, q] of [
            [a, 1],
            [a, Math.max(1, a >> 1)],
            [a, a],
            [1, a],
            [Math.max(1, a >> 1), a],
          ]) {
            if (p + q >= N / 2) continue;
            const r1 = r[(i + N - p) % N],
              r2 = r[(i + q) % N],
              x = (r1 * r2 * Math.sin((p + q) * st)) / (r1 * Math.sin(p * st) + r2 * Math.sin(q * st));
            if (x > o[i]) o[i] = x;
          }
      return o;
    };
    const pt = hull(prof(yTop)),
      pb = hull(prof(yB)),
      pc = prof(0.9, 0.03),
      pos = [],
      C = [],
      F = [],
      wt = [],
      pin = [],
      rk = [];
    const ang = i => (i / N) * 6.2831853;
    const add = (x, y, z, c, w, p, r) => {
      pos.push(x, y, z);
      C.push(...c);
      wt.push(w);
      pin.push(p);
      rk.push(r);
      return pos.length / 3 - 1;
    };
    // band : 3 rows pinned to the skin
    const bandRows = 3,
      U = [0];
    {
      const q = i => {
        const j = i % N,
          R = (pt[j] + pb[j]) / 2 + 0.01,
          a = ang(i);
        return [Math.sin(a) * R, Math.cos(a) * R];
      };
      for (let i = 1; i <= N; i++) {
        const a = q(i - 1),
          b = q(i);
        U.push(U[i - 1] + Math.hypot(a[0] - b[0], a[1] - b[1]));
      }
      const h = U[H2],
        T = U[N];
      for (let i = 0; i <= N; i++) U[i] = i <= H2 ? (0.5 * U[i]) / h : 0.5 + (0.5 * (U[i] - h)) / (T - h);
      this.U = U;
    }
    /* texture runs by length round the waist, so letters keep their width */ for (let r = 0; r < bandRows; r++)
      for (let i = 0; i <= N; i++) {
        const t = r / (bandRows - 1),
          y = lerp(yTop, yB, t),
          R = lerp(pt[i % N], pb[i % N], t) + 0.0075 + 0.0025 * Math.sin(t * Math.PI),
          a = ang(i);
        add(Math.sin(a) * R, y, Math.cos(a) * R - 0.012, [U[i], 1 - t, 0, 1], 0, 1, 0);
      }
    for (let r = 0; r < bandRows - 1; r++)
      for (let i = 0; i < N; i++) {
        const a = r * (N + 1) + i;
        F.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2);
      }
    const sideD = a => {
      const w = Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2)),
        v = Math.atan2(Math.sin(a + Math.PI / 2), Math.cos(a + Math.PI / 2));
      return Math.min(Math.abs(w), Math.abs(v)) * 0.2;
    };
    // upper skirt rows
    const base = pos.length / 3,
      up = [];
    for (let r = 0; r <= Ru; r++) {
      up.push([]);
      const t = r / Ru,
        y = lerp(yB + 0.004, yC, t);
      for (let i = 0; i < N; i++) {
        const a = ang(i),
          R0 = lerp(pb[i], pc[i], clamp(t * 1.6)),
          fl = 0.003 + 0.027 * Math.pow(t, 1.1) + 0.008 * Math.sin(((i * 6.2831853) / N) * 9) * t,
          R = R0 + fl;
        let x = Math.sin(a) * R,
          z = Math.cos(a) * R - 0.012;
        up[r].push(
          add(
            x,
            y,
            z,
            [i / N, y - yH, sideD(a), 0],
            smooth(0.15, 1, t) * 0.86 * Math.min(1, Math.abs(Math.sin(a)) * 2.6) * (Math.sin(a) > 0 ? 1 : -1),
            r === 0 ? 1 : 0,
            t * 0.055,
          ),
        );
      }
    }
    for (let r = 0; r < Ru; r++)
      for (let i = 0; i < N; i++) {
        const a = up[r][i],
          b = up[r][(i + 1) % N],
          c = up[r + 1][i],
          d = up[r + 1][(i + 1) % N];
        F.push(a, c, b, b, c, d);
      }
    // crotch bridge, back to front
    const zb = pos[up[Ru][H2] * 3 + 2],
      zf = pos[up[Ru][0] * 3 + 2],
      br = [];
    for (let m = 0; m < M; m++) {
      const t = (m + 1) / (M + 1);
      br.push(add(0, yC - 0.012 * Math.sin(t * Math.PI), lerp(zb, zf, t), [0.5, yC - yH, 0.2, 0], 0, 0, 0.05));
    }
    const legs = [[], []],
      lg = {};
    for (let L = 0; L < 2; L++) {
      const g = L ? -1 : 1;
      let prev = [];
      for (let c = 0; c <= H2; c++) prev.push(up[Ru][L ? (H2 + c) % N : c]);
      for (let m = 0; m < M; m++) prev.push(br[L ? M - 1 - m : m]);
      const Kc = prev.length,
        ring = prev;
      const cx = g * 0.105,
        cz = -0.012;
      for (let r = 1; r <= Rl; r++) {
        const t = r / Rl,
          y = lerp(yC, yH, t),
          row = [];
        for (let c = 0; c < Kc; c++) {
          let x = pos[prev[c] * 3],
            z = pos[prev[c] * 3 + 2];
          if (r === 1) {
            x = pos[prev[c] * 3];
            z = pos[prev[c] * 3 + 2];
          }
          const px = pos[(r === 1 ? prev[c] : prev[c]) * 3];
          void px;
          const inner = c > H2;
          const ax = x - cx,
            az = z - cz;
          const tgt = 0.128 + 0.014 * t,
            l = Math.hypot(ax, az);
          let q = lerp(l, tgt, inner ? 0.16 : 0.1);
          const X = cx + (ax / l) * q + g * (inner ? 0.003 : 0.003),
            Z = cz + (az / l) * q;
          const cc = C.slice(prev[c] * 4, prev[c] * 4 + 4);
          const w0 = Math.abs(wt[r === 1 ? prev[c] : ring[c]]);
          row.push(
            add(
              X,
              y,
              Z,
              [inner ? (L ? 0.75 : 0.25) + 0.25 + (c - H2) * 0.002 : cc[0], y - yH, inner ? 0.2 : cc[2], 0],
              g * lerp(w0, 1, t),
              0,
              0.06 + t * 0.11,
            ),
          );
          lg[pos.length / 3 - 1] = g;
        }
        for (let c = 0; c < Kc; c++) {
          const d = (c + 1) % Kc;
          F.push(prev[c], row[c], prev[d], prev[d], row[c], row[d]);
        }
        legs[L].push(row);
        prev = row;
      }
    }
    this.ups = up;
    this.tubes = legs;
    const n = (this.n = pos.length / 3);
    this.rest = new Float32Array(pos);
    this.wt = new Float32Array(wt);
    this.pin = new Uint8Array(pin);
    this.leg = new Int8Array(n);
    this.ls = new Float32Array(n);
    for (const i in lg) {
      this.leg[i] = lg[i];
      this.ls[i] = (sh.heads[10][1] - pos[i * 3 + 1]) / (sh.heads[10][1] - sh.heads[11][1]);
    }
    this.lm = new Float32Array(32);
    this.bend = [1, 1]; // cosine of each hip's bend
    this.rad = new Float32Array(rk.map(r => r * k));
    this.x = new Float32Array(n * 3);
    this.px = new Float32Array(n * 3);
    this.v = new Float32Array(n * 3);
    this.gd = new Float32Array(n * 3);
    this.gn = new Float32Array(n * 3);
    this.nrm = new Float32Array(n * 3);
    this.F = new Uint16Array(F);
    this.nb = bandRows * (N + 1);
    {
      const P = sh.p,
        v = A.a.body_v.data,
        wi = A.a.wi.data,
        ww = A.a.ww.data;
      this.bi = new Uint8Array(this.nb * 4);
      this.bw = new Float32Array(this.nb * 4);
      const cand = [...new Set(v)].filter(o => Math.abs(P[o * 3 + 1] - 1.02) < 0.09 && Math.abs(P[o * 3]) < 0.24);
      for (let i = 0; i < this.nb; i++) {
        const acc = new Float32Array(24);
        let tw = 0;
        for (const o of cand) {
          const d = Math.hypot(P[o * 3] - pos[i * 3], P[o * 3 + 1] - pos[i * 3 + 1], P[o * 3 + 2] - pos[i * 3 + 2]);
          if (d > 0.05) continue;
          const w = Math.pow(1 - d / 0.05, 2);
          tw += w;
          for (let c = 0; c < 4; c++) acc[wi[o * 4 + c]] += (ww[o * 4 + c] / 255) * w;
        }
        if (!tw) {
          acc[0] = 1;
          tw = 1;
        }
        const ord = [...acc.keys()].sort((a, b) => acc[b] - acc[a]).slice(0, 4);
        let z = 0;
        for (const b of ord) z += acc[b];
        ord.forEach((b, c) => {
          this.bi[i * 4 + c] = b;
          this.bw[i * 4 + c] = acc[b] / z;
        });
      }
    }
    {
      // skin points under the elastic, used to keep the band snug in every pose
      const P = sh.p,
        wi = A.a.wi.data,
        ww = A.a.ww.data,
        K4 = 4;
      this.sk = new Float32Array(N * bandRows * K4 * 3);
      this.sb = new Uint8Array(N * bandRows * K4 * 4);
      this.sw = new Float32Array(N * bandRows * K4 * 4);
      const cand = [...new Set(A.a.body_v.data)]
        .filter(o => Math.abs(P[o * 3 + 1] - 1.02) < 0.07 && Math.abs(P[o * 3]) < 0.24)
        .map(o => [o, Math.atan2(P[o * 3], P[o * 3 + 2] + 0.012), P[o * 3 + 1]]);
      for (let r = 0; r < bandRows; r++)
        for (let i = 0; i < N; i++) {
          const a0 = ang(i),
            y = lerp(yTop, yB, r / (bandRows - 1)),
            L = cand
              .map(([o, a, h]) => {
                const d = Math.atan2(Math.sin(a - a0), Math.cos(a - a0)) * 0.15;
                return [d * d + (h - y) * (h - y), o];
              })
              .sort((p, q) => p[0] - q[0])
              .slice(0, K4);
          let tw = 0;
          const w = L.map(l => {
            const v = 1 / (Math.sqrt(l[0]) + 0.003);
            tw += v;
            return v;
          });
          L.forEach(([, o], c) => {
            const q = (r * N + i) * K4 + c;
            for (let e = 0; e < 3; e++) this.sk[q * 3 + e] = P[o * 3 + e];
            for (let e = 0; e < 4; e++) {
              this.sb[q * 4 + e] = wi[o * 4 + e];
              this.sw[q * 4 + e] = ((ww[o * 4 + e] / 255) * w[c]) / tw;
            }
          });
        }
      this.pr = new Float32Array(N);
      this.pq = new Float32Array(N);
    }
    // constraints from edges, shear and bend pairs
    const cons = [],
      seen = new Set(),
      con = (a, b, s) => {
        if (a === b) return;
        const q = a < b ? a * 65536 + b : b * 65536 + a;
        if (seen.has(q)) return;
        seen.add(q);
        if (this.pin[a] && this.pin[b]) return;
        cons.push([
          a,
          b,
          Math.hypot(pos[a * 3] - pos[b * 3], pos[a * 3 + 1] - pos[b * 3 + 1], pos[a * 3 + 2] - pos[b * 3 + 2]) * k,
          s,
        ]);
      };
    for (let r = 0; r <= Ru; r++)
      for (let i = 0; i < N; i++) {
        const j = (i + 1) % N;
        con(up[r][i], up[r][j], 1);
        con(up[r][i], up[r][(i + 2) % N], 0.1);
        if (r < Ru) {
          con(up[r][i], up[r + 1][i], 1);
          con(up[r][i], up[r + 1][j], 0.35);
          con(up[r][j], up[r + 1][i], 0.35);
        }
        if (r < Ru - 1) con(up[r][i], up[r + 2][i], 0.15);
      }
    {
      let p = up[Ru][H2];
      for (const m of br) {
        con(p, m, 1);
        p = m;
      }
      con(p, up[Ru][0], 1);
    }
    for (let L = 0; L < 2; L++) {
      let prev = [];
      for (let c = 0; c <= H2; c++) prev.push(up[Ru][L ? (H2 + c) % N : c]);
      for (let m = 0; m < M; m++) prev.push(br[L ? M - 1 - m : m]);
      const Kc = prev.length;
      for (const row of legs[L]) {
        const hem = row === legs[L][legs[L].length - 1];
        for (let c = 0; c < Kc; c++) {
          const d = (c + 1) % Kc;
          con(row[c], row[d], 1);
          con(row[c], row[(c + 2) % Kc], hem ? 0.55 : 0.18);
          if (hem) con(row[c], row[(c + 4) % Kc], 0.22);
          con(prev[c], row[c], 1);
          con(prev[c], row[d], 0.35);
          con(prev[d], row[c], 0.35);
        }
        prev = row;
      }
      for (let r = 0; r + 2 < legs[L].length; r++) for (let c = 0; c < Kc; c++) con(legs[L][r][c], legs[L][r + 2][c], 0.22);
    }
    this.ca = new Uint16Array(cons.length);
    this.cb = new Uint16Array(cons.length);
    this.cl = new Float32Array(cons.length);
    this.cs = new Float32Array(cons.length);
    cons.forEach((c, i) => {
      this.ca[i] = c[0];
      this.cb[i] = c[1];
      this.cl[i] = c[2];
      this.cs[i] = c[3];
    });
    const g = (this.geo = new THREE.BufferGeometry());
    this.ap = new THREE.BufferAttribute(this.x, 3);
    this.an = new THREE.BufferAttribute(this.nrm, 3);
    this.ap.setUsage(THREE.DynamicDrawUsage);
    this.an.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.ap);
    g.setAttribute('normal', this.an);
    g.setAttribute('aC', new THREE.Float32BufferAttribute(C, 4));
    {
      const R = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) {
        R[i * 2] = pos[i * 3];
        R[i * 2 + 1] = pos[i * 3 + 2] + 0.012;
      }
      g.setAttribute('aR', new THREE.BufferAttribute(R, 2));
    }
    g.setIndex(new THREE.BufferAttribute(this.F, 1));
    this.dirt = { value: new V4(0, 0, 0, 0) };
    this.mat = gfx.mat(
      CLOTH_V,
      CLOTH_F,
      {
        uC0: { value: lin(T.c[0]) },
        uC1: { value: lin(T.c[1]) },
        uC2: { value: lin(T.c[2]) },
        tBand: { value: this.band(look) },
        tWeave: { value: GA.t.we },
        uSt: { value: new V4(T.stripe ?? 0.035, T.hem ?? 0.028, 1, T.satin ?? 1) },
        uDirt: this.dirt,
      },
      { side: THREE.DoubleSide },
    );
    this.dmat = gfx.depthMat({}, CLOTH_V.replace('out vec3 vP,vN; out vec4 vC; out vec2 vA;', 'vec3 vP,vN; vec4 vC; vec2 vA;'));
    this.first = true;
    this.wind = [0, 0, 0];
    this.restN();
  }
  restN() {
    const s = this.x;
    this.x = this.rest;
    this.normals((this.gn0 = new Float32Array(this.n * 3)));
    this.x = s;
  }
  band(look) {
    // waistband lettering (top half) and leg art (bottom half)
    const c = canvas2d(2048, 512),
      x = c.getContext('2d'),
      K = look.kit.trunks;
    x.clearRect(0, 0, 2048, 512);
    const name = (look.short || 'LINEAL').toUpperCase();
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    const col = K.text || K.c[2];
    const put = (u, y, s, t, sx = 1) => {
      x.save();
      x.translate(u * 2048, y);
      x.scale(sx, 1);
      x.fillStyle = col;
      x.strokeStyle = 'rgba(0,0,0,.35)';
      x.lineWidth = 5;
      x.font = `400 ${s}px Anton, Impact, sans-serif`;
      x.strokeText(t, 0, 4);
      x.fillText(t, 0, 4);
      x.restore();
    };
    // canvas x runs with u; mesh u increases toward the fighter's left, so text reads correctly from outside
    let s = 168;
    x.font = `400 ${s}px Anton`;
    const w = x.measureText(name).width;
    const sx = Math.min(0.82, 520 / w);
    put(0.0, 128, s, name, sx);
    put(1.0, 128, s, name, sx);
    put(0.5, 128, s, name, sx);
    const leg = (u, y, sz, t, f = 'Anton') => {
      x.save();
      x.translate(u * 2048, y);
      x.fillStyle = K.legc || col;
      x.font = `400 ${sz}px ${f}, Impact, sans-serif`;
      x.fillText(t, 0, 0);
      x.restore();
    };
    if (K.leg) {
      leg(0.115, 400, 64, K.leg);
      leg(0.885, 400, 64, K.leg2 || K.leg);
    }
    if (K.back) leg(0.4, 400, 56, K.back);
    const t = canvasTex(c, { aniso: 8 });
    t.premultiplyAlpha = false;
    t.wrapS = THREE.RepeatWrapping;
    return t;
  }
  legFrames() {
    // loose cloth swings with the thigh but does not twist with it: hips turned by the smallest rotation that points along the thigh
    const S = this.S,
      m = this.lm,
      A = S.Rw[0],
      k = S.k;
    for (let s = 0; s < 2; s++) {
      const b = s ? 18 : 10,
        h = S.h0[b],
        c = S.h0[b + 1],
        q = S.pw[b],
        e = S.pw[b + 1];
      let ax = c[0] - h[0],
        ay = c[1] - h[1],
        az = c[2] - h[2],
        l = 1 / Math.hypot(ax, ay, az);
      ax *= l;
      ay *= l;
      az *= l;
      const wx = e[0] - q[0],
        wy = e[1] - q[1],
        wz = e[2] - q[2];
      let dx = A[0] * wx + A[3] * wy + A[6] * wz,
        dy = A[1] * wx + A[4] * wy + A[7] * wz,
        dz = A[2] * wx + A[5] * wy + A[8] * wz;
      l = 1 / Math.hypot(dx, dy, dz);
      dx *= l;
      dy *= l;
      dz *= l;
      const vx = ay * dz - az * dy,
        vy = az * dx - ax * dz,
        vz = ax * dy - ay * dx,
        co = ax * dx + ay * dy + az * dz,
        f = 1 / Math.max(1 + co, 0.08);
      this.bend[s] = co;
      const r = [
          co + vx * vx * f,
          vx * vy * f - vz,
          vx * vz * f + vy,
          vx * vy * f + vz,
          co + vy * vy * f,
          vy * vz * f - vx,
          vx * vz * f - vy,
          vy * vz * f + vx,
          co + vz * vz * f,
        ],
        o = s * 16;
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 3; j++) m[o + i * 4 + j] = k * (A[i * 3] * r[j] + A[i * 3 + 1] * r[3 + j] + A[i * 3 + 2] * r[6 + j]);
        m[o + i * 4 + 3] = q[i] - (m[o + i * 4] * h[0] + m[o + i * 4 + 1] * h[1] + m[o + i * 4 + 2] * h[2]);
      }
    }
  }
  split(x, i) {
    // the two trouser legs stay on their own side of the plane between the thighs
    const g = this.leg[i];
    if (!g) return;
    const S = this.S,
      s = this.ls[i],
      a = S.pw[10],
      b = S.pw[11],
      c = S.pw[18],
      d = S.pw[19],
      o = i * 3;
    const lx = a[0] + (b[0] - a[0]) * s,
      ly = a[1] + (b[1] - a[1]) * s,
      lz = a[2] + (b[2] - a[2]) * s,
      rx = c[0] + (d[0] - c[0]) * s,
      ry = c[1] + (d[1] - c[1]) * s,
      rz = c[2] + (d[2] - c[2]) * s;
    let nx = lx - rx,
      ny = ly - ry,
      nz = lz - rz;
    const l = Math.hypot(nx, ny, nz);
    if (l < 0.02) return;
    nx *= g / l;
    ny *= g / l;
    nz *= g / l;
    const e = 0.003 - ((x[o] - (lx + rx) / 2) * nx + (x[o + 1] - (ly + ry) / 2) * ny + (x[o + 2] - (lz + rz) / 2) * nz);
    if (e > 0) {
      x[o] += nx * e;
      x[o + 1] += ny * e;
      x[o + 2] += nz * e;
    }
  }
  guide() {
    // skinned guide shape: hips <-> thighs
    this.legFrames();
    const lm = this.lm;
    const S = this.S,
      u = S.uni,
      r = this.rest,
      g = this.gd,
      q = this.gn,
      n0 = this.gn0;
    const bone = (o, b, x, y, z, w, z0) => {
      const i = b * 16;
      g[o] += w * (u[i] * x + u[i + 1] * y + u[i + 2] * z + (z0 ? u[i + 3] : 0));
      g[o + 1] += w * (u[i + 4] * x + u[i + 5] * y + u[i + 6] * z + u[i + 7]);
      g[o + 2] += w * (u[i + 8] * x + u[i + 9] * y + u[i + 10] * z + u[i + 11]);
    };
    for (let i = 0; i < this.n; i++) {
      const o = i * 3,
        w = this.wt[i],
        a = Math.abs(w),
        x = r[o],
        y = r[o + 1],
        z = r[o + 2];
      g[o] = g[o + 1] = g[o + 2] = 0;
      if (i < this.nb) {
        for (let c = 0; c < 4; c++) {
          const w = this.bw[i * 4 + c];
          if (w > 0.002) bone(o, this.bi[i * 4 + c], x, y, z, w, 1);
        }
      } else if (i < this.nb + this.N) {
        const j = this.nb - this.N - 1 + (i - this.nb);
        for (let c = 0; c < 4; c++) {
          const w = this.bw[j * 4 + c];
          if (w > 0.002) bone(o, this.bi[j * 4 + c], x, y, z, w, 1);
        }
      } else bone(o, 0, x, y, z, 1 - a, 1);
      const L = w > 0 ? 0 : 16,
        nx = n0[o],
        ny = n0[o + 1],
        nz = n0[o + 2];
      if (a && i >= this.nb + this.N)
        for (let c = 0; c < 3; c++)
          g[o + c] += a * (lm[L + c * 4] * x + lm[L + c * 4 + 1] * y + lm[L + c * 4 + 2] * z + lm[L + c * 4 + 3]);
      let ql = 0;
      for (let c = 0; c < 3; c++) {
        const v =
          (1 - a) * (u[c * 4] * nx + u[c * 4 + 1] * ny + u[c * 4 + 2] * nz) +
          a * (lm[L + c * 4] * nx + lm[L + c * 4 + 1] * ny + lm[L + c * 4 + 2] * nz);
        q[o + c] = v;
        ql += v * v;
      }
      ql = 1 / (Math.sqrt(ql) || 1);
      q[o] *= ql;
      q[o + 1] *= ql;
      q[o + 2] *= ql;
      if (this.leg[i]) this.split(g, i);
    }
  }
  snug() {
    // stretch the band over the posed waist: follows the skin outward, bridges hollows such as the spine
    const N = this.N,
      g = this.gd,
      u = this.S.uni,
      k = this.S.k,
      R = this.pr,
      Q = this.pq,
      sk = this.sk,
      sb = this.sb,
      sw = this.sw;
    for (let r = 0; r < 3; r++) {
      const b0 = r * (N + 1);
      let cx = 0,
        cy = 0,
        cz = 0;
      for (let i = 0; i < N; i++) {
        const o = (b0 + i) * 3;
        cx += g[o];
        cy += g[o + 1];
        cz += g[o + 2];
      }
      cx /= N;
      cy /= N;
      cz /= N;
      for (let i = 0; i < N; i++) {
        const o = (b0 + i) * 3;
        let X = 0,
          Y = 0,
          Z = 0;
        for (let c = 0; c < 4; c++) {
          const q = (r * N + i) * 4 + c,
            px = sk[q * 3],
            py = sk[q * 3 + 1],
            pz = sk[q * 3 + 2];
          for (let e = 0; e < 4; e++) {
            const w = sw[q * 4 + e];
            if (w < 1e-4) continue;
            const m = sb[q * 4 + e] * 16;
            X += w * (u[m] * px + u[m + 1] * py + u[m + 2] * pz + u[m + 3]);
            Y += w * (u[m + 4] * px + u[m + 5] * py + u[m + 6] * pz + u[m + 7]);
            Z += w * (u[m + 8] * px + u[m + 9] * py + u[m + 10] * pz + u[m + 11]);
          }
        }
        const dx = g[o] - cx,
          dy = g[o + 1] - cy,
          dz = g[o + 2] - cz,
          l = Math.hypot(dx, dy, dz) || 1;
        R[i] = ((X - cx) * dx + (Y - cy) * dy + (Z - cz) * dz) / l;
      }
      for (const m of [2, 5, 9]) {
        const c = Math.cos((m / N) * TAU);
        for (let i = 0; i < N; i++) {
          const a = R[(i + N - m) % N],
            d = R[(i + m) % N];
          Q[i] = Math.max(R[i], (2 * a * d * c) / Math.max(a + d, 1e-6));
        }
        R.set(Q);
      }
      const off = (r === 1 ? 0.0066 : 0.0052) * k;
      for (let i = 0; i <= N; i++) {
        const o = (b0 + i) * 3,
          dx = g[o] - cx,
          dy = g[o + 1] - cy,
          dz = g[o + 2] - cz,
          f = (R[i % N] + off) / (Math.hypot(dx, dy, dz) || 1);
        g[o] = cx + dx * f;
        g[o + 1] = cy + dy * f;
        g[o + 2] = cz + dz * f;
      }
      /* even out the spacing along the ring: a twisting waist must not bunch the elastic or its lettering */ const W =
          (this.rw ||= new Float32Array((N + 1) * 3)),
        A = (this.rl ||= new Float32Array(N + 1)),
        U = this.U;
      A[0] = 0;
      for (let i = 0; i < (N + 1) * 3; i++) W[i] = g[b0 * 3 + i];
      for (let i = 1; i <= N; i++)
        A[i] = A[i - 1] + Math.hypot(W[i * 3] - W[i * 3 - 3], W[i * 3 + 1] - W[i * 3 - 2], W[i * 3 + 2] - W[i * 3 - 1]);
      const L = A[N];
      let sh = 0;
      for (let i = 0; i < N; i++) sh += A[i] - U[i] * L;
      sh /= N;
      if (L > 0.1)
        for (let i = 0; i <= N; i++) {
          let q = (((U[i % N] * L + sh) % L) + L) % L,
            j = Math.min(N - 1, Math.floor((q / L) * N));
          while (j > 0 && A[j] > q) j--;
          while (j < N - 1 && A[j + 1] < q) j++;
          const t = (q - A[j]) / (A[j + 1] - A[j] || 1);
          for (let c = 0; c < 3; c++) g[(b0 + i) * 3 + c] = W[j * 3 + c] + (W[j * 3 + 3 + c] - W[j * 3 + c]) * t;
        }
    }
    const a = 2 * (N + 1) * 3,
      b = this.nb * 3;
    for (let i = 0; i < N * 3; i++) g[b + i] = g[a + i];
  }
  lap() {
    // Sitting or kneeling leaves far more cloth than room between waistband and thigh: lay it in one soft roll over the bent hip
    const g = this.gd,
      q = this.gn,
      N = this.N,
      H2 = N / 2,
      up = this.ups,
      R = up.length,
      k = this.S.k;
    for (let L = 0; L < 2; L++) {
      const W0 = smooth(0.62, 0.2, this.bend[L]);
      if (W0 <= 0) continue;
      for (let c = 0; c <= H2; c++) {
        const i = L ? (H2 + c) % N : c,
          a = (i / N) * TAU,
          W = W0 * smooth(-0.05, 0.5, Math.cos(a)) * (i ? 1 : 0.5);
        if (W <= 0) continue;
        const o0 = up[0][i] * 3,
          o1 = this.tubes[L][1][c] * 3;
        let nx = q[o0] + q[o1],
          ny = q[o0 + 1] + q[o1 + 1],
          nz = q[o0 + 2] + q[o1 + 2];
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l;
        ny /= l;
        nz /= l;
        const gap = Math.hypot(g[o1] - g[o0], g[o1 + 1] - g[o0 + 1], g[o1 + 2] - g[o0 + 2]) / k,
          loft =
            k * (0.008 + 0.16 * clamp(0.2 - gap, 0, 0.16)) * (1 + 0.4 * Math.sin(a * 7 + L * 2) + 0.25 * Math.sin(a * 13 + 1));
        for (let r = 1; r < R + 1; r++) {
          const o = (r < R ? up[r][i] : this.tubes[L][0][c]) * 3,
            t = r / (R + 1),
            b = loft * Math.pow(Math.sin(Math.PI * t), 0.8);
          for (let e = 0; e < 3; e++) {
            const v = e ? (e > 1 ? nz : ny) : nx;
            g[o + e] += (g[o0 + e] + (g[o1 + e] - g[o0 + e]) * t + v * b - g[o + e]) * W;
            q[o + e] += (v + (q[o0 + e] * (1 - t) + q[o1 + e] * t) * 0.5 - q[o + e]) * W;
          }
          const m = 1 / (Math.hypot(q[o], q[o + 1], q[o + 2]) || 1);
          q[o] *= m;
          q[o + 1] *= m;
          q[o + 2] *= m;
        }
      }
    }
  }
  ease() {
    // iron out the steep valley between two bent thighs
    const W = smooth(0.62, 0.2, Math.min(this.bend[0], this.bend[1])) * 0.7;
    if (W <= 0) return;
    const g = this.gd,
      A = this.ca,
      B = this.cb,
      n = this.n;
    if (!this.soft) {
      this.soft = new Uint8Array(n);
      this.links = [];
      for (let r = 1; r < this.ups.length; r++) for (const i of this.ups[r]) this.soft[i] = 1;
      for (const L of this.tubes) for (let r = 0; r < 5; r++) for (const i of L[r]) this.soft[i] = 1;
      for (let i = 0; i < A.length; i++)
        if (this.cs[i] > 0.9 && (this.soft[A[i]] || this.soft[B[i]])) this.links.push(A[i], B[i]);
      this.sum = new Float32Array(n * 4);
    }
    const S = this.sum,
      K = this.links;
    for (let it = 0; it < 4; it++) {
      S.fill(0);
      for (let i = 0; i < K.length; i += 2) {
        const a = K[i],
          b = K[i + 1];
        for (let e = 0; e < 3; e++) {
          S[a * 4 + e] += g[b * 3 + e];
          S[b * 4 + e] += g[a * 3 + e];
        }
        S[a * 4 + 3]++;
        S[b * 4 + 3]++;
      }
      for (let i = 0; i < n; i++)
        if (this.soft[i] && S[i * 4 + 3])
          for (let e = 0; e < 3; e++) g[i * 3 + e] += (S[i * 4 + e] / S[i * 4 + 3] - g[i * 3 + e]) * W;
    }
  }
  slack() {
    // where the guide shape bunches or pulls the cloth hard, take its spacing as the rest length, so the solver does not crumple it
    const g = this.gd,
      A = this.ca,
      B = this.cb,
      l0 = this.cl,
      T = (this.ct ||= new Float32Array(l0.length));
    for (let i = 0; i < T.length; i++) {
      const a = A[i] * 3,
        b = B[i] * 3,
        d = Math.hypot(g[a] - g[b], g[a + 1] - g[b + 1], g[a + 2] - g[b + 2]),
        r = d / l0[i];
      T[i] = r < 0.9 ? d + (l0[i] - d) * smooth(0.55, 0.9, r) : r > 1.2 ? d / 1.2 : l0[i];
    }
  }
  step(dt) {
    this.guide();
    this.snug();
    this.lap();
    this.ease();
    this.slack();
    const x = this.x,
      p = this.px,
      v = this.v,
      g = this.gd,
      q = this.gn,
      n = this.n,
      S = this.S;
    if (this.first) {
      x.set(g);
      p.set(g);
      v.fill(0);
      this.first = false;
    }
    const sub = 2,
      h = Math.min(dt, 1 / 30) / sub;
    if (h > 0) {
      for (let s = 0; s < sub; s++) {
        const damp = Math.exp(-2.6 * h);
        for (let i = 0; i < n; i++) {
          const o = i * 3;
          if (this.pin[i]) {
            const t = (s + 1) / sub;
            for (let c = 0; c < 3; c++) {
              p[o + c] = x[o + c];
              x[o + c] += (g[o + c] - x[o + c]) * t;
            }
            continue;
          }
          for (let c = 0; c < 3; c++) {
            v[o + c] = v[o + c] * damp;
            p[o + c] = x[o + c];
          }
          v[o + 1] -= 9.8 * h;
          x[o] += v[o] * h;
          x[o + 1] += v[o + 1] * h;
          x[o + 2] += v[o + 2] * h;
        }
        const ca = this.ca,
          cb = this.cb,
          cl = this.ct,
          cs = this.cs,
          pin = this.pin;
        for (let it = 0; it < 3; it++)
          for (let i = 0; i < ca.length; i++) {
            const a = ca[i] * 3,
              b = cb[i] * 3,
              dx = x[b] - x[a],
              dy = x[b + 1] - x[a + 1],
              dz = x[b + 2] - x[a + 2],
              l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6,
              wa = pin[ca[i]] ? 0 : 1,
              wb = pin[cb[i]] ? 0 : 1;
            if (wa + wb === 0) continue;
            const f = (((l - cl[i]) / l) * cs[i]) / (wa + wb);
            x[a] += dx * f * wa;
            x[a + 1] += dy * f * wa;
            x[a + 2] += dz * f * wa;
            x[b] -= dx * f * wb;
            x[b + 1] -= dy * f * wb;
            x[b + 2] -= dz * f * wb;
          }
        {
          // even out each point's offset from the guide shape: broad folds and sway stay, crumples go
          const D = (this.of ||= new Float32Array(n * 3)),
            E = (this.oe ||= new Float32Array(n * 3));
          if (!this.on) {
            this.on = new Float32Array(n);
            for (let i = 0; i < ca.length; i++)
              if (cs[i] > 0.9) {
                this.on[ca[i]]++;
                this.on[cb[i]]++;
              }
          }
          const K = this.on;
          for (let i = 0; i < n * 3; i++) {
            D[i] = x[i] - g[i];
            E[i] = 0;
          }
          for (let i = 0; i < ca.length; i++) {
            if (cs[i] < 0.9) continue;
            const a = ca[i] * 3,
              b = cb[i] * 3;
            for (let c = 0; c < 3; c++) {
              E[a + c] += D[b + c];
              E[b + c] += D[a + c];
            }
          }
          for (let i = this.nb; i < n; i++)
            if (!pin[i]) {
              const o = i * 3,
                w = 1 / K[i];
              for (let c = 0; c < 3; c++) x[o + c] += (E[o + c] * w - D[o + c]) * 0.5;
            }
        }
        for (let i = this.nb; i < n; i++) {
          if (this.pin[i]) continue;
          const o = i * 3;
          // stay near the guide shape, never far behind it
          let dx = x[o] - g[o],
            dy = x[o + 1] - g[o + 1],
            dz = x[o + 2] - g[o + 2];
          const dn = dx * q[o] + dy * q[o + 1] + dz * q[o + 2],
            back = -this.rad[i] * 0.45;
          if (dn < back) {
            const f = back - dn;
            x[o] += q[o] * f;
            x[o + 1] += q[o + 1] * f;
            x[o + 2] += q[o + 2] * f;
            dx += q[o] * f;
            dy += q[o + 1] * f;
            dz += q[o + 2] * f;
          }
          {
            const m = dx * q[o] + dy * q[o + 1] + dz * q[o + 2],
              R = this.rad[i],
              tx = dx - q[o] * m,
              ty = dy - q[o + 1] * m,
              tz = dz - q[o + 2] * m,
              tl = Math.sqrt(tx * tx + ty * ty + tz * tz),
              a = tl > R * 0.52 ? (R * 0.52) / tl : 1,
              c = m > R ? R : m;
            if (a < 1 || c !== m) {
              x[o] = g[o] + tx * a + q[o] * c;
              x[o + 1] = g[o + 1] + ty * a + q[o + 1] * c;
              x[o + 2] = g[o + 2] + tz * a + q[o + 2] * c;
            }
          }
          const lg = this.leg[i];
          if (lg >= 0) this.thigh(o, 10, 1);
          if (lg <= 0) this.thigh(o, 18, -1);
          if (lg) this.split(x, i);
        }
        const ih = 1 / h;
        for (let i = 0; i < n * 3; i++) v[i] = (x[i] - p[i]) * ih;
      }
    }
    this.normals(this.nrm);
    {
      // soften the shading across the coarse cloth mesh
      const N = this.nrm,
        T = (this.nt ||= new Float32Array(n * 3)),
        A = this.ca,
        B_ = this.cb,
        S_ = this.cs,
        m = A.length,
        a0 = this.nb;
      for (let r = 0; r < 2; r++) {
        for (let i = 0; i < n * 3; i++) T[i] = N[i] * 2.2;
        for (let i = 0; i < m; i++) {
          if (S_[i] < 0.5) continue;
          const a = A[i] * 3,
            b = B_[i] * 3;
          for (let c = 0; c < 3; c++) {
            T[a + c] += N[b + c];
            T[b + c] += N[a + c];
          }
        }
        for (let i = a0; i < n; i++) {
          const o = i * 3,
            l = Math.hypot(T[o], T[o + 1], T[o + 2]) || 1;
          N[o] = T[o] / l;
          N[o + 1] = T[o + 1] / l;
          N[o + 2] = T[o + 2] / l;
        }
      }
    }
    this.ap.needsUpdate = this.an.needsUpdate = true;
  }
  thigh(o, b, g) {
    // push a vertex out of the posed thigh using its rest-space cross sections
    const x = this.x,
      p = this.px,
      S = this.S,
      R = S.Rw[b],
      q = S.pw[b],
      h = S.h0[b],
      T = this.tt,
      k = S.k,
      dx = (x[o] - q[0]) / k,
      dy = (x[o + 1] - q[1]) / k,
      dz = (x[o + 2] - q[2]) / k,
      ry = R[1] * dx + R[4] * dy + R[7] * dz + h[1],
      f = (T.y0 - ry) / T.dy,
      up = (-f * T.dy) / 0.125;
    if (up > 0.995 || f > T.TY - 0.4) return;
    const cap = up > 0 ? Math.sqrt(1 - up * up) : 1;
    const rx = (R[0] * dx + R[3] * dy + R[6] * dz + h[0]) * g,
      rz = R[2] * dx + R[5] * dy + R[8] * dz + h[2];
    const j = clamp(Math.floor(f), 0, T.TY - 2),
      t = clamp(f - j),
      cx = lerp(T.cx[j], T.cx[j + 1], t),
      cz = lerp(T.cz[j], T.cz[j + 1], t),
      ax = rx - cx,
      az = rz - cz,
      l = Math.hypot(ax, az) || 1e-6;
    if (l > 0.16) return;
    let a = (Math.atan2(ax, az) / 6.2831853) * T.TA;
    if (a < 0) a += T.TA;
    const i = Math.floor(a) % T.TA,
      i2 = (i + 1) % T.TA,
      u = a - Math.floor(a),
      r =
        (lerp(lerp(T.r[j * T.TA + i], T.r[j * T.TA + i2], u), lerp(T.r[(j + 1) * T.TA + i], T.r[(j + 1) * T.TA + i2], u), t) +
          0.0075) *
        cap;
    if (l >= r) return;
    const m = (r / l - 1) * k,
      ex = ax * m * g,
      ez = az * m;
    const X = R[0] * ex + R[2] * ez,
      Y = R[3] * ex + R[5] * ez,
      Z = R[6] * ex + R[8] * ez;
    x[o] += X;
    x[o + 1] += Y;
    x[o + 2] += Z;
    p[o] += X * 0.75;
    p[o + 1] += Y * 0.75;
    p[o + 2] += Z * 0.75;
  }
  normals(N) {
    const F = this.F,
      x = this.x;
    N.fill(0);
    for (let i = 0; i < F.length; i += 3) {
      const a = F[i] * 3,
        b = F[i + 1] * 3,
        c = F[i + 2] * 3,
        ux = x[b] - x[a],
        uy = x[b + 1] - x[a + 1],
        uz = x[b + 2] - x[a + 2],
        vx = x[c] - x[a],
        vy = x[c + 1] - x[a + 1],
        vz = x[c + 2] - x[a + 2],
        X = uy * vz - uz * vy,
        Y = uz * vx - ux * vz,
        Z = ux * vy - uy * vx;
      N[a] += X;
      N[a + 1] += Y;
      N[a + 2] += Z;
      N[b] += X;
      N[b + 1] += Y;
      N[b + 2] += Z;
      N[c] += X;
      N[c + 1] += Y;
      N[c + 2] += Z;
    }
    const W = this.N + 1;
    for (let r = 0; r < 3; r++) {
      const a = r * W * 3,
        b = a + this.N * 3;
      for (let c = 0; c < 3; c++) {
        const s = N[a + c] + N[b + c];
        N[a + c] = N[b + c] = s;
      }
    }
    for (let i = 0; i < N.length; i += 3) {
      const l = 1 / (Math.hypot(N[i], N[i + 1], N[i + 2]) || 1);
      N[i] *= l;
      N[i + 1] *= l;
      N[i + 2] *= l;
    }
  }
}
