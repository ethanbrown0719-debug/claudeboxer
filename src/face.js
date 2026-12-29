// Eyes, lashes, mouthguard and teeth. Everything rides on the head bone; lids and expressions stay in sync with the skin.
import { THREE, Rng, clamp, lerp } from './core.js';
import { HEAD, LIGHT, FOG } from './glsl.js';
const V3 = THREE.Vector3,
  V4 = THREE.Vector4;
const HB = /*glsl*/ `uniform vec4 uBone[96]; uniform mat4 viewMatrix,projectionMatrix; vec3 hb(vec3 p){vec4 h=vec4(p,1.);return vec3(dot(uBone[20],h),dot(uBone[21],h),dot(uBone[22],h));} vec3 hq(vec3 v){vec4 q=uBone[23];return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);} vec3 hqi(vec3 v){vec4 q=vec4(-uBone[23].xyz,uBone[23].w);return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}`;
const EYE_V = `precision highp float; in vec3 position; in float side; uniform vec3 cameraPosition; uniform vec3 uEyeC; uniform vec4 uGaze; ${HB} out vec3 vL,vP,vV,vH; out float vS;
mat3 gz(float y,float p){float a=cos(y),b=sin(y),c=cos(p),d=sin(p);return mat3(a,0.,-b,b*d,c,a*d,b*c,-d,a*c);}
void main(){ vec2 g=side>0.?uGaze.xy:uGaze.zw; mat3 G=gz(g.x,g.y); vec3 l=G*position,c=vec3(uEyeC.x*side,uEyeC.yz); vL=position; vH=l; vS=side; vP=hb(c+l); vV=transpose(G)*hqi(normalize(cameraPosition-vP)); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const EYE_F =
  HEAD +
  LIGHT +
  FOG +
  /*glsl*/ `
in vec3 vL,vP,vV,vH; in float vS; out vec4 o; uniform vec3 cameraPosition,uIris,uIris2; uniform vec4 uGaze,uBlink,uEyeP; uniform vec4 uBone[96]; // eyeP: pupil, redness, swell, wet
vec3 hq(vec3 v){vec4 q=uBone[23];return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec3 hqi(vec3 v){vec4 q=vec4(-uBone[23].xyz,uBone[23].w);return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
mat3 gz(float y,float p){float a=cos(y),b=sin(y),c=cos(p),d=sin(p);return mat3(a,0.,-b,b*d,c,a*d,b*c,-d,a*c);}
void main(){ const float R=.01172,ri=.0059; vec3 d=normalize(vL),V=normalize(vV); vec2 g=vS>0.?uGaze.xy:uGaze.zw; mat3 G=gz(g.x,g.y); float r=length(d.xy)*R/ri; if(d.z<0.)r=3.;
  // corneal dome: normal steepens toward the limbus
  vec3 nC=normalize(vec3(d.xy*1.55,d.z)); vec3 n=mix(nC,d,smoothstep(.92,1.10,r)); vec3 rf=refract(-V,nC,1./1.336); float zi=.00990; vec3 p0=d*(R+.0005*sat(1.-r*r)); float t=(zi-p0.z)/min(rf.z,-.15); vec2 q=(p0+rf*t).xy/ri; float qr=length(q),a=atan(q.y,q.x);
  vec3 Lk=hqi(uKeyD)*G,Lf=hqi(uFilD)*G; float seed=vS*3.1;
  // iris: radial fibres, collarette, dark limbal ring
  float f1=vnoise2(vec2(a*14.+seed,qr*3.)),f2=vnoise2(vec2(a*38.+seed,qr*5.+7.)),f3=vnoise2(vec2(a*6.,qr*9.)); float fib=.55+.75*(f1*.55+f2*.45); float col=smoothstep(.62,.40,qr+f1*.10); vec3 ir=mix(uIris,uIris2,col)*fib; ir*=mix(1.,.55,smoothstep(.62,1.,qr)); ir*=1.-.35*f3*smoothstep(.4,.8,qr); float pr=uEyeP.x*(1.+.03*f1); float pup=smoothstep(pr,pr+.05,qr); ir*=pup*.96+.04;
  vec3 iN=normalize(vec3(-q*.45,1.)); float ik=sat(dot(iN,Lk))+.9*sat(dot(q,-Lk.xy))*sat(Lk.z+.4); vec3 sN=hq(G*d); float sa=shKey(vP,sN),sb=shFil(vP,sN);
  vec3 headUp=vec3(0,1,0); vec3 E0=uKeyC*sa*ik+uFilC*sb*sat(dot(iN,Lf))+uAmbT*.55+uAmbB+uCanvasC*.12; vec3 iris=ir/PI*E0*.91;
  iris*=mix(.54,1.,smoothstep(-.40,.65,-q.y));
  iris*=1.-.52*smoothstep(.77,.98,qr);
  // sclera with thin veins toward the canthi
  vec3 w=vec3(.53,.49,.46); float hx=abs(vH.x)/R; float vn=1.-abs(vnoise2(vec2(atan(d.x,d.z)*9.+vnoise(vL*900.)*1.6,d.y*46.+seed))*2.-1.); vn=pow(vn,14.)*smoothstep(.45,.95,hx); w=mix(w,vec3(.62,.10,.07),vn*(.34+uEyeP.y)); w=mix(w,vec3(.72,.40,.34),smoothstep(.62,1.,hx)*(.45+uEyeP.y)); w=mix(w,w*vec3(.92,.45,.40),uEyeP.y*.6);
  vec3 dk=sat((vec3(dot(d,Lk))+vec3(.35,.22,.18))/1.3); vec3 df=sat((vec3(dot(d,Lf))+.25)/1.25); vec3 scl=w/PI*(uKeyC*sa*dk+uFilC*sb*df+uAmbT*(.35+.35*sN.y)+uAmbB+uCanvasC*(.22-.18*sN.y))*.80;
  float lim=smoothstep(.96,1.10,r); vec3 c=mix(iris,scl,lim); c*=mix(.62,1.,smoothstep(0.,.10,abs(r-.985))*.8+.2);
  // occlusion under the lids
  float x=vH.x*vS/R,ph=atan(vH.y,vH.z); float up=.30-.26*x*x-(vS>0.?uBlink.x:uBlink.y)*.72,lo=-.545+.16*x*x; float ao=smoothstep(-.02,.40,up-ph)*mix(.55,1.,smoothstep(-.03,.16,ph-lo))*smoothstep(1.02,.70,abs(x)); c*=mix(vec3(.25,.16,.15),vec3(1),ao);
  // wet specular
  vec3 Nw=hq(G*n),Vw=normalize(cameraPosition-vP); float nv=max(dot(Nw,Vw),.05); vec3 Rr=reflect(-Vw,Nw); float F=F_s1(.028,nv); float so=smoothstep(.0,.30,up-ph+.05)*mix(.3,1.,ao); // Reflected strip of ringside lights, softened to the pixel footprint.
  vec3 lamp = normalize(uKeyD + Vw);
  float footprint = min(.20, length(fwidth(Nw)) * .42);
  float radius = .097 + footprint;
  float catchLight = exp(-sq(length(Nw-lamp)/radius)) * sq(.084/radius);
  c += uKeyC * catchLight * (.58+.13*uEyeP.w) * (.25+.75*so) * (.46+.54*sa);
  float lowerRim=exp(-sq((ph-lo-.08)/.044))*smoothstep(.95,.51,abs(x));
  c+=uFilC*lowerRim*(.025+.021*uEyeP.w)*sb;
  vec3 strip=normalize(Vw+uFilD);
  c+=uFilC*exp(-sq(length(Nw-strip)/(.11+footprint)))*so*.09;
  c+=rigRad(vP,Rr,.007)*F*so*.62; for(int i=0;i<2;i++){ vec3 L=i==0?uKeyD:uFilD; vec3 H=normalize(L+Vw); float nl=sat(dot(Nw,L)); c+=(i==0?uKeyC*sa:uFilC*sb)*nl*F*min(D_ggx(sat(dot(Nw,H)),.035)*V_sm(nl,nv,.035),32.)*mix(.4,1.,ao); }
  o=vec4(haze(c,vP,cameraPosition),1.); }`;
const LASH_V = `precision highp float; precision highp int; precision highp sampler2D; in vec3 position,aRoot; in vec4 aL; in float aId; uniform sampler2D tMorph; uniform vec4 uMo[8]; uniform vec4 uBlink; uniform vec3 uEyeC,cameraPosition; ${HB} out float vK; out vec3 vP;
void main(){ vec3 p=position; for(int i=0;i<8;i++){ float w=uMo[i].y; if(w!=0.){ int id=int(aId+.5),k=int(uMo[i].x)*34; p+=texelFetch(tMorph,ivec2(id%1024,k+(id/1024)*2),0).xyz*w; } } float s=p.x>0.?1.:-1.,w=s>0.?uBlink.x:uBlink.y; vec3 c=vec3(uEyeC.x*s,uEyeC.yz),v=p-c; float a=aL.x*w,co=cos(a),si=sin(a); v=vec3(v.x,v.y*co+v.z*si,v.z*co-v.y*si); v*=1.+aL.y*w/max(length(v),1e-4); vP=hb(c+v); vK=aL.z; float d=length(cameraPosition-vP); if(d>5.) vP=hb(c); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const LASH_F = HEAD + `in float vK; in vec3 vP; out vec4 o; uniform vec3 uHairC2; void main(){ o=vec4(uHairC2*(.35+.5*vK),1.); }`;
const GUARD_V = `precision highp float; in vec3 position,normal; in vec2 uv; uniform vec4 uJawT; ${HB} out vec3 vP,vN,vR; out vec2 vUv; void main(){ vec3 p=position,n=normal; if(uJawT.w>.5){ float a=uJawT.x*.30,c=cos(a),s=sin(a); vec3 h=vec3(0.,1.548,.022),v=p-h; p=h+vec3(v.x,v.y*c-v.z*s,v.z*c+v.y*s); n=vec3(n.x,n.y*c-n.z*s,n.z*c+n.y*s);} vUv=uv; vR=position; vP=hb(p); vN=hq(n); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const GUARD_F =
  HEAD +
  LIGHT +
  `in vec3 vP,vN,vR; in vec2 vUv; out vec4 o; uniform vec3 cameraPosition,uGc; uniform vec4 uJawT; void main(){ Surf s; s.P=vP; s.Ng=normalize(vN); s.V=normalize(cameraPosition-vP); vec3 c=uGc; float occ=smoothstep(-.03,.020,vR.z-.108)*.85+.15; if(uJawT.w>.5){ float u=vUv.x*13.; float g=abs(fract(u)-.5); c=mix(vec3(.62,.55,.44),vec3(.30,.05,.04),smoothstep(.72,.85,1.-vUv.y)); c*=mix(.30,1.,smoothstep(.49,.40,g)); s.Ng=normalize(s.Ng+vec3((fract(u)-.5)*.6,0,0)); } else { float u=vUv.x*13.; float b=.5+.5*cos((fract(u)-.5)*6.283); s.Ng=normalize(s.Ng+vec3(sin((fract(u)-.5)*6.283)*-.22,0,0)); c*=.85+.15*b; } s.N=s.Ng; s.alb=c; s.f0=vec3(.045); s.rough=.22; s.ao=occ*.55; s.cloth=0.; vec3 k=shadeStd(s)*mix(.25,1.,occ); o=vec4(k,1.); }`;
export function buildFace(gfx, A, sh, shared, look, geoH) {
  const M = A.meta,
    grp = new THREE.Group(),
    C = M.eye.L,
    R = M.eye.r;
  const E = {
    ...shared,
    uEyeC: { value: new V3(...C) },
    uGaze: { value: new V4(0, 0, 0, 0) },
    uEyeP: { value: new V4(0.36, 0.05, 0, 0) },
    uIris: { value: new V3(...(look.iris || [0.085, 0.038, 0.016])) },
    uIris2: { value: new V3(...(look.iris2 || [0.17, 0.075, 0.025])) },
    tMorph: { value: A.morphTex },
    uHairC2: { value: new V3(0.01, 0.008, 0.007) },
  };
  {
    const P = [],
      S = [],
      I = [];
    const nu = 40,
      nv = 28;
    for (const s of [1, -1]) {
      const b = P.length / 3;
      for (let j = 0; j <= nv; j++) {
        const th = Math.pow(j / nv, 1.25) * 1.95;
        for (let i = 0; i <= nu; i++) {
          const a = (i / nu) * 6.2831853,
            q = clamp(th / 0.53),
            r = R + 0.00072 * Math.pow(Math.max(0, 1 - q * q), 1.2);
          P.push(Math.sin(th) * Math.cos(a) * r, Math.sin(th) * Math.sin(a) * r, Math.cos(th) * r);
          S.push(s);
          if (i < nu && j < nv) {
            const k = b + j * (nu + 1) + i;
            I.push(k, k + nu + 1, k + 1, k + 1, k + nu + 1, k + nu + 2);
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('side', new THREE.Float32BufferAttribute(S, 1));
    g.setIndex(I);
    const m = new THREE.Mesh(g, gfx.mat(EYE_V, EYE_F, E));
    m.frustumCulled = false;
    grp.add(m);
  }
  {
    // lashes
    const v2h = new Map();
    A.a.head_v.data.forEach((v, i) => {
      if (!v2h.has(v)) v2h.set(v, i);
    });
    const lp = geoH.attributes.aLid,
      P = [],
      L = [],
      Id = [],
      I = [];
    const r = new Rng(9);
    for (const s of 'LR') {
      const g = s === 'L' ? 1 : -1;
      for (const [k, n, len, lift] of [
        ['u', 62, 0.0085, 1],
        ['l', 34, 0.0045, -1],
      ]) {
        const ids = M.lids[s][k];
        for (let i = 0; i < n; i++) {
          const u = ((i + r.next() * 0.8) / n) * (ids.length - 1),
            a = Math.floor(u),
            f = u - a,
            v0 = ids[a],
            v1 = ids[Math.min(a + 1, ids.length - 1)],
            h = v2h.get(f < 0.5 ? v0 : v1),
            h0 = v2h.get(v0),
            h1 = v2h.get(v1);
          if (h === undefined) continue;
          const p = [0, 1, 2].map(c => lerp(sh.p[v0 * 3 + c], sh.p[v1 * 3 + c], f));
          const t = u / (ids.length - 1),
            side = (t - 0.42) * 1.5,
            l = len * (0.55 + 0.6 * Math.sin(Math.min(1, t * 1.15 + 0.12) * 2.6)) * r.range(0.75, 1.1);
          const la = lerp(lp.getX(h0), lp.getX(h1), f),
            lb = lerp(lp.getY(h0), lp.getY(h1), f);
          const b = P.length / 3,
            w = k === 'u' ? 0.00016 : 0.00011;
          for (let q = 0; q <= 4; q++) {
            const e = q / 4,
              up = lift > 0 ? -0.12 * e + 0.62 * e * e : -0.35 * e,
              x = p[0] + g * side * l * e * 0.75,
              y = p[1] + up * l,
              z = p[2] - 0.0004 + (e - 0.18 * e * e) * l;
            const ww = w * (1 - e * 0.85);
            P.push(x - ww, y, z, x + ww, y, z);
            L.push(la, lb, e, 0, la, lb, e, 0);
            Id.push(h, h);
            if (q < 4) {
              const o = b + q * 2;
              I.push(o, o + 1, o + 2, o + 1, o + 3, o + 2);
            }
          }
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('aL', new THREE.Float32BufferAttribute(L, 4));
    g.setAttribute('aId', new THREE.Float32BufferAttribute(Id, 1));
    g.setIndex(I);
    const m = new THREE.Mesh(g, gfx.mat(LASH_V, LASH_F, E, { side: THREE.DoubleSide }));
    m.frustumCulled = false;
    grp.add(m);
  }
  const arch = (w, d, y0, y1, zc, th, n, seg = 10) => {
    const P = [],
      N = [],
      U = [],
      I = [];
    for (let i = 0; i <= n; i++) {
      const t = ((i / n) * 2 - 1) * 1.5,
        cx = Math.sin(t),
        cz = Math.cos(t),
        nx = cx / w,
        nz = cz / d,
        l = Math.hypot(nx, nz);
      const X = cx * w,
        Z = zc + cz * d,
        ox = nx / l,
        oz = nz / l;
      for (let j = 0; j <= seg; j++) {
        const a = (j / seg) * 6.2831853,
          ca = Math.cos(a),
          sa = Math.sin(a),
          sq = (v, p) => Math.sign(v) * Math.pow(Math.abs(v), p);
        const ro = (sq(ca, 0.55) * th) / 2,
          h = (sq(sa, 0.55) * (y1 - y0)) / 2;
        P.push(X + ox * ro, (y0 + y1) / 2 + h, Z + oz * ro);
        N.push(ox * ca, sa * 0.6, oz * ca);
        U.push(i / n, h / (y1 - y0) + 0.5);
        if (i < n && j < seg) {
          const k = i * (seg + 1) + j;
          I.push(k, k + seg + 1, k + 1, k + 1, k + seg + 1, k + seg + 2);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
    g.setIndex(I);
    return g;
  };
  const jawT = { value: new V4(0, 0, 0, 1) };
  const up = new THREE.Mesh(
    arch(0.0265, 0.0375, 1.497, 1.514, 0.103, 0.0052, 44),
    gfx.mat(
      GUARD_V,
      GUARD_F,
      { ...shared, uGc: { value: new V3(...(look.guard || [0.75, 0.75, 0.78])) }, uJawT: { value: new V4(0, 0, 0, 0) } },
      { side: THREE.DoubleSide },
    ),
  );
  up.frustumCulled = false;
  grp.add(up);
  const lo = new THREE.Mesh(
    arch(0.024, 0.035, 1.4865, 1.496, 0.102, 0.004, 44),
    gfx.mat(GUARD_V, GUARD_F, { ...shared, uGc: { value: new V3(1, 1, 1) }, uJawT: jawT }, { side: THREE.DoubleSide }),
  );
  lo.frustumCulled = false;
  grp.add(lo);
  return { grp, eye: E, jaw: jawT, guard: up };
}
