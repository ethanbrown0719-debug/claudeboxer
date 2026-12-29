// Volumetric hair: shells grown out of the skinned head mesh. Scalp, beard and brows share one density map composed in UV space.
import { THREE, clamp, Rng } from './core.js';
import { HEAD, LIGHT, FOG } from './glsl.js';
import { BODY_V } from './skin.js';
const V4 = THREE.Vector4,
  V3 = THREE.Vector3;
let strandTex = null;
function strands() {
  // R: straight strand cones, G: coils, B: random tint
  if (strandTex) return strandTex;
  const N = 512,
    d = new Uint8Array(N * N * 4),
    r = new Rng(77),
    f = new Float32Array(N * N),
    t = new Float32Array(N * N),
    g = new Float32Array(N * N);
  const cone = (F, x, y, R, h, id) => {
    for (let j = -Math.ceil(R); j <= R; j++)
      for (let i = -Math.ceil(R); i <= R; i++) {
        const q = Math.hypot(i, j) / R;
        if (q >= 1) continue;
        const o = (((y + j) | 0) & 511) * N + (((x + i) | 0) & 511),
          v = h * (1 - q * q * 0.85);
        if (v > F[o]) {
          F[o] = v;
          if (id !== undefined) t[o] = id;
        }
      }
  };
  for (let i = 0; i < 5200; i++)
    cone(f, r.next() * N, r.next() * N, 2.6 + r.next() * 2.2, 0.45 + 0.55 * Math.pow(r.next(), 0.6), r.next());
  for (let i = 0; i < 620; i++) {
    const cx = r.next() * N,
      cy = r.next() * N,
      R = 7 + r.next() * 9,
      h = 0.55 + 0.45 * r.next(),
      ph = r.next() * 6.28,
      dir = r.next() < 0.5 ? 1 : -1;
    for (let k = 0; k < 46; k++) {
      const a = ph + dir * k * 0.24,
        q = R * (1 - k / 60);
      cone(g, cx + Math.cos(a) * q, cy + Math.sin(a) * q, 2.4, h * (0.62 + (0.38 * k) / 46));
    }
  }
  const lk = new Float32Array(N * N);
  for (let i = 0; i < 900; i++) {
    let x = r.next() * N,
      y = r.next() * N,
      a = 1.25 + (r.next() - 0.5) * 0.9,
      h = 0.35 + 0.65 * r.next();
    const R = 3.2 + r.next() * 3.4,
      L = 16 + r.next() * 26,
      cv = (r.next() - 0.5) * 0.03;
    for (let k = 0; k < L; k++) {
      cone(lk, x, y, R * (1 - (0.55 * k) / L), h * (0.7 + (0.3 * k) / L));
      x += Math.cos(a) * 1.6;
      y += Math.sin(a) * 1.6;
      a += cv;
    }
  }
  for (let i = 0; i < N * N; i++) {
    d[i * 4] = f[i] * 255;
    d[i * 4 + 1] = g[i] * 255;
    d[i * 4 + 2] = t[i] * 255;
    d[i * 4 + 3] = lk[i] * 255;
  }
  const x = (strandTex = new THREE.DataTexture(d, N, N));
  x.wrapS = x.wrapT = THREE.RepeatWrapping;
  x.generateMipmaps = true;
  x.minFilter = THREE.LinearMipmapLinearFilter;
  x.magFilter = THREE.LinearFilter;
  x.anisotropy = 4;
  x.needsUpdate = true;
  return x;
}
const HV = BODY_V.replace(
  'out vec2 vUv;',
  'uniform sampler2D tHair; uniform vec4 uShell,uHair,uBeard,uHairS; out float vH; out vec3 vTg; out vec2 vUv;',
).replace(
  '  skinCor(p,n,t,vP,vN,vT);',
  `  { vec4 hm=textureLod(tHair,uv,1.); float h=(float(gl_InstanceID)+1.)/uShell.x; vH=h; float s=p.x>0.?1.:-1.; float ls=hm.r*uHair.x*(.80+.20*sin(p.x*170.+p.z*90.)),lb=hm.g*hm.g*uBeard.x,lw=hm.b*.0021; vec3 cd=vec3(sin(uHairS.w),-.10,cos(uHairS.w)); cd-=n*dot(cd,n); vec3 bd=vec3(s*.95,.42-abs(p.x)*9.,.0); bd-=n*dot(bd,n); vec3 dd=vec3(0.,-1.,.12); dd-=n*dot(dd,n);
    float hh=h*h; vec3 off=n*(ls*h+lb*h*.55+lw*h*.6)+cd*ls*uHairS.z*hh+dd*lb*1.05*hh+bd*lw*1.9*hh; p+=off; vec3 tg=n*.35+off/max(length(off),1e-5)*.65+cd*uHairS.z*h; t=normalize(tg); }
  skinCor(p,n,t,vP,vN,vT); vTg=vT;`,
);
const HF =
  HEAD +
  LIGHT +
  FOG +
  /*glsl*/ `
in vec2 vUv; in vec3 vOcc,vP,vN,vT,vR,vRn,vTg; in float vH; out vec4 o; uniform vec3 cameraPosition,uHairC,uBeardC; uniform sampler2D tHair,tStrand; uniform vec4 uShell,uHair,uBeard,uHairS,uWet; uniform float uFade;
void main(){ vec4 hm=texture(tHair,vUv); hm.r*=step(.0006,uHair.x*uHair.w); float F=max(hm.r,max(hm.g,hm.b)); if(F<.03)discard; float isB=step(hm.r,max(hm.g,hm.b)),isW=step(max(hm.r,hm.g),hm.b); vec2 su=vUv*uShell.y,sv=vUv*uShell.z+vec2(.31,.17); vec4 tx=texture(tStrand,su,-1.1),ty=texture(tStrand,sv,-1.1); vec2 fw=fwidth(su)*512.; float fz=sat((log2(max(max(fw.x,fw.y),1.))-.8)*.5),fz2=sat((log2(max(max(fw.x,fw.y)*uShell.z/uShell.y,1.))-1.)*.5);
  float curl=isB>.5?(uBeard.x>.006?.5:0.):uHairS.y; float s=mix(tx.r,max(tx.g,tx.r*.35),curl),cl=mix(mix(ty.a,ty.g*1.15,curl),.52,fz2),h=vH; float len=isB>.5?(isW>.5?.003:uBeard.x):uHair.x; float lf=vnoise(vR*210.)*.6+vnoise(vR*78.+4.)*.4; float dn=isB>.5?(isW>.5?.80:sat(uBeard.y)):mix(.16,1.,smoothstep(.10,.62,hm.r));
  float top=F*mix(1.,.40+1.05*cl,sat(len*110.))*mix(1.,.80+.40*lf,(1.-isB)*sat(len*90.)); cl*=mix(1.,.62+.76*lf,1.-isB); float cov=dn*(isB>.5&&isW<.5?mix(.42,.985,sat(len*150.)):isW>.5?.74:mix(.72,.995,sat(len*160.)))*smoothstep(.03,isB>.5?.22:.50,F)*(.72+.5*cl);
  float near=smoothstep(h*.94-.08,h*.94+.12,s*1.18*top)*step(1.-dn*1.05,tx.b)*smoothstep(.03,.14,F),far=smoothstep(h-.10,h+.12,top)*(1.-pow(1.-min(cov,.995),2.4/uShell.x)); float al=mix(near,far,fz);
  // Taper the silhouette and let patches of short facial hair show skin.
  al*=mix(1.,mix(.57,.93,cl),isB*(1.-isW)*smoothstep(.0015,.005,len));
  al*=1.-.30*smoothstep(.72,1.,h);
  if(al<.012)discard;
  vec3 V=normalize(cameraPosition-vP),N=normalize(vN),T=normalize(vTg); { vec3 px=dFdx(vP),py=dFdy(vP),r1=cross(py,N),r2=cross(N,px); float dt=dot(px,r1),H=hm.r*uHair.x*(uHairS.x>.5?1.5:.8)*(1.-isB); vec3 g=sign(dt)*(clamp(dFdx(H),-.004,.004)*r1+clamp(dFdy(H),-.004,.004)*r2); vec3 q=abs(dt)*N-g; if(dot(q,q)>1e-20) N=normalize(mix(N,normalize(q),.85)); } vec3 c=mix(uHairC,uBeardC,step(max(hm.r,hm.b),hm.g))*mix(.40+.8*tx.b,.18+1.05*cl,fz)*(1.-uWet.x*.35)*mix(.55,1.,smoothstep(.05,.8,F))*mix(1.,.68,isW); float ao=mix(.22,1.,pow(h,.8))*vOcc.x*(.55+.8*cl); float sa=shKey(vP,N),sb=shFil(vP,N);
  vec3 col=c/PI*(uKeyC*sa*sat((dot(N,uKeyD)+.35)/1.35)+uFilC*sb*sat((dot(N,uFilD)+.35)/1.35)+uRimC*ao*sat((dot(N,uRimD)+.45)/1.45))*mix(.22,.80,h*h)*(.35+.85*cl); float up=.5+.5*N.y; col*=mix(1.,.62,isB*(1.-isW)); col+=c*(mix(uAmbB,uAmbT,up)+floorBounce(vP,N,1.))/PI*ao;
  for(int i=0;i<3;i++){ vec3 L=i==0?uKeyD:i==1?uFilD:uRimD,lc=i==0?uKeyC*sa:i==1?uFilC*sb:uRimC*ao; vec3 H=normalize(L+V); float th=dot(normalize(T+N*.12),H),t2=dot(normalize(T-N*.10),H); float sp=pow(max(1.-th*th,0.),mix(38.,90.,uWet.x))*.016*(.3+1.4*cl),s2=pow(max(1.-t2*t2,0.),14.)*.55; col+=lc*sat(dot(N,L)*.8+.2)*(sp*(1.+uWet.x*2.)*mix(1.,.38,isB*(1.-isW))+c*s2)*mix(.35,1.,h); }
  col+=rigRad(vP,reflect(-V,N),.42)*(.0035+.014*uWet.x*mix(1.,.3,isB)+c*.08)*ao*cl; o=vec4(haze(col,vP,cameraPosition),al*uFade); }`;
const HD = `precision highp float; precision highp sampler2D; in vec2 vUv; uniform sampler2D tHair; out vec4 o; void main(){ if(texture(tHair,vUv).r<.30)discard; o=vec4(0.); }`;
const hA = [0, 18, 34, 45, 52, 57, 61, 65, 69.5, 75, 89, 97, 113, 180],
  hY = [1.633, 1.6345, 1.635, 1.628, 1.613, 1.595, 1.57, 1.551, 1.5475, 1.58, 1.581, 1.553, 1.522, 1.506];
const lut = (x, X, Y) => {
  for (let i = 0; i < 13; i++) if (x < X[i + 1]) return Y[i] + (Y[i + 1] - Y[i]) * clamp((x - X[i]) / (X[i + 1] - X[i]));
  return Y[13];
};
export function buildHair(gfx, A, sh, shared, look, set, lod = 0, layers = 14) {
  const H = look.hair || [0, 0, 0, 0],
    Bd = look.beard || [0, 0, 0, 0],
    sc = H[0] * H[3] > 0.0006,
    be = Bd[1] > 0.15 && Bd[0] > 0.0028;
  const keep = (x, y, z, u, v) => {
    if (v < 0.1665 && u < 0.2735) return false;
    const a = Math.atan2(Math.abs(x), z - 0.028) * 57.3;
    if (sc && y > lut(a, hA, hY) - 0.008) return true;
    if (be && z > 0.0 && y > 1.422 && y < 1.57 && !(Math.hypot(x * 0.7, y - 1.503) < 0.01)) return true;
    return z > 0.08 && Math.abs(x) < 0.062 && Math.abs(y - 1.591) < 0.014;
  };
  const g0 = A.geo('head', sh, lod, keep),
    g = new THREE.InstancedBufferGeometry();
  for (const k in g0.attributes) g.setAttribute(k, g0.attributes[k]);
  g.setIndex(g0.index);
  const L = Math.max(sc ? H[0] : 0, be ? Bd[0] : 0, 0.002),
    n = Math.round(clamp(L / 0.00055, 5, layers));
  g.instanceCount = n;
  g.boundingSphere = g0.boundingSphere;
  const S = look.hairS || [0, 0, 0, 0],
    hc = look.hairC || [0.018, 0.013, 0.011],
    u = {
      uFade: { value: 1 },
      ...shared,
      tHair: { value: set.hair.texture },
      tStrand: { value: strands() },
      uShell: { value: new V4(n, g0.userData.mPerUv / 0.021, g0.userData.mPerUv / (0.085 + 0.04 * (look.hairS?.[1] || 0)), 0) },
      uHair: { value: new V4(...H) },
      uBeard: { value: new V4(...Bd) },
      uHairS: { value: new V4(...S) },
      uHairC: { value: new V3(...hc) },
      uBeardC: { value: new V3(...(look.beardC || hc)) },
      uEyeC: { value: new V3(A.meta.eye.L[0], A.meta.eye.L[1], A.meta.eye.L[2]) },
      tMorph: { value: A.morphTex },
    };
  const m = new THREE.Mesh(g, gfx.mat(HV, HF, u, { defines: { FACE: 1 }, transparent: true, depthWrite: false }));
  m.frustumCulled = false;
  m.renderOrder = 2;
  if (gfx.Q.dof && sc) {
    const dg = new THREE.InstancedBufferGeometry();
    for (const k in g.attributes) dg.setAttribute(k, g.attributes[k]);
    dg.setIndex(g.index);
    dg.instanceCount = 1;
    dg.boundingSphere = g.boundingSphere;
    const d = new THREE.Mesh(
      dg,
      gfx.mat(
        HV,
        HD,
        { ...u, uShell: { value: new V4(1.7, 0, 0, 0) } },
        { defines: { FACE: 1 }, transparent: true, colorWrite: false, depthWrite: true },
      ),
    );
    d.frustumCulled = false;
    d.renderOrder = 3;
    m.add(d);
  }
  return m;
}
