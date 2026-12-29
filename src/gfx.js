// Render pipeline: area-light rig, shadow maps, floor occlusion, HDR scene, depth of field, bloom, film grade
import { THREE, clamp, Rng, DEG, lerp } from './core.js';
import { HEAD } from './glsl.js';
import { FSQ_V, DEPTH_F } from './skin.js';
const V3 = THREE.Vector3,
  V4 = THREE.Vector4,
  V2 = THREE.Vector2;
export const QUALITY = {
  low: { scale: 0.62, cap: 1.5, msaa: 2, shA: 1024, shB: 512, dof: 0, bloom: 5, lod: 1, tex: 1024, crowd: 0.55, cloth: 0 },
  medium: { scale: 0.8, cap: 2, msaa: 4, shA: 1536, shB: 1024, dof: 0, bloom: 6, lod: 0, tex: 1024, crowd: 0.8, cloth: 1 },
  high: { scale: 1, cap: 1.5, msaa: 4, shA: 2048, shB: 1024, dof: 1, ao: 1, bloom: 6, lod: 0, tex: 2048, crowd: 1, cloth: 1 },
  ultra: { scale: 1, cap: 2, msaa: 4, shA: 3072, shB: 2048, dof: 1, ao: 1, bloom: 6, lod: 0, tex: 2048, crowd: 1, cloth: 1 },
};
export function pyramid(data, w, h, wrapX = false) {
  // gaussian mip chain -> half float DataTexture
  const levels = [];
  let a = data;
  const H = THREE.DataUtils.toHalfFloat;
  for (;;) {
    const hf = new Uint16Array(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      hf[i * 4] = H(Math.min(a[i * 3], 6e4));
      hf[i * 4 + 1] = H(Math.min(a[i * 3 + 1], 6e4));
      hf[i * 4 + 2] = H(Math.min(a[i * 3 + 2], 6e4));
      hf[i * 4 + 3] = 15360;
    }
    levels.push({ data: hf, width: w, height: h });
    if (w === 1 && h === 1) break;
    const K = [0.0625, 0.25, 0.375, 0.25, 0.0625],
      W = Math.max(1, w >> 1),
      T = Math.max(1, h >> 1),
      t = new Float32Array(W * h * 3),
      o = new Float32Array(W * T * 3);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < W; x++)
        for (let k = 0; k < 5; k++) {
          let sx = x * 2 + k - 2 + (k > 2 ? 0 : 0);
          sx = wrapX ? (sx + w) % w : clamp(sx, 0, w - 1);
          const s = (y * w + sx) * 3,
            d = (y * W + x) * 3;
          for (let c = 0; c < 3; c++) t[d + c] += a[s + c] * K[k];
        }
    for (let y = 0; y < T; y++)
      for (let k = 0; k < 5; k++) {
        const sy = clamp(y * 2 + k - 2, 0, h - 1);
        for (let x = 0; x < W; x++) {
          const s = (sy * W + x) * 3,
            d = (y * W + x) * 3;
          for (let c = 0; c < 3; c++) o[d + c] += t[s + c] * K[k];
        }
      }
    a = o;
    w = W;
    h = T;
  }
  const t = new THREE.DataTexture(levels[0].data, levels[0].width, levels[0].height, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mipmaps = levels;
  t.generateMipmaps = false;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.wrapS = wrapX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  t.needsUpdate = true;
  return t;
}
export const RIG = { y: 6.4, size: 12, fixtures: [] };
function rigTexture() {
  const N = 512,
    S = RIG.size,
    d = new Float32Array(N * N * 3),
    F = RIG.fixtures,
    px = N / S;
  const add = (x, z, r, L, col, w = 0, ang = 0) => F.push({ x, z, r, L, col, w, ang });
  const warm = [1, 0.955, 0.89],
    cool = [0.9, 0.96, 1.06];
  for (let s = 0; s < 4; s++) {
    const a = (s * Math.PI) / 2,
      c = Math.round(Math.cos(a)),
      n = Math.round(Math.sin(a));
    for (let i = 0; i < 8; i++) {
      const u = -3.5 + i;
      for (const [o, r, L] of [
        [4.0, 0.17, 125],
        [3.35, 0.13, 95],
      ]) {
        const x = u * c - o * n,
          z = u * n + o * c;
        add(x, z, r, L * (0.85 + (0.3 * ((i * 7 + s * 3) % 5)) / 5), (i + s) % 3 ? warm : cool);
      }
    }
  }
  for (const [x, z, a] of [
    [-1.55, 0, 0],
    [1.55, 0, 0],
    [0, -1.55, 1],
    [0, 1.55, 1],
  ])
    add(x, z, 0.34, 15, [1, 0.98, 0.95], 0.95, a); // soft panels round the scoreboard
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const X = (x + 0.5) / px - S / 2,
        Z = (y + 0.5) / px - S / 2,
        i = (y * N + x) * 3,
        m = Math.max(Math.abs(X), Math.abs(Z));
      const g = 0.1 * Math.exp(-(((m - 3.7) / 1.1) ** 2)) + 0.05;
      d[i] = g;
      d[i + 1] = g * 1.02;
      d[i + 2] = g * 1.1;
      if (m < 1.05) {
        d[i] += 0.1;
        d[i + 1] += 0.13;
        d[i + 2] += 0.2;
      }
    }
  for (const f of F) {
    const R = Math.max(f.r, f.w) + 0.25,
      x0 = Math.floor((f.x - R + S / 2) * px),
      x1 = Math.ceil((f.x + R + S / 2) * px),
      y0 = Math.floor((f.z - R + S / 2) * px),
      y1 = Math.ceil((f.z + R + S / 2) * px);
    for (let y = Math.max(0, y0); y < Math.min(N, y1); y++)
      for (let x = Math.max(0, x0); x < Math.min(N, x1); x++) {
        const dx = (x + 0.5) / px - S / 2 - f.x,
          dz = (y + 0.5) / px - S / 2 - f.z,
          i = (y * N + x) * 3;
        let k;
        if (f.w) {
          const u = f.ang ? dx : dz,
            v = f.ang ? dz : dx;
          k = clamp((f.w - Math.abs(u)) / 0.03 + 0.5) * clamp((f.r - Math.abs(v)) / 0.03 + 0.5);
        } else {
          const q = Math.hypot(dx, dz);
          k = clamp((f.r - q) / 0.02 + 0.5) + 0.06 * Math.exp(-q * 9);
        }
        for (let c = 0; c < 3; c++) d[i + c] += f.L * k * f.col[c];
      }
  }
  return pyramid(d, N, N);
}
function envTexture() {
  const W = 512,
    H = 256,
    d = new Float32Array(W * H * 3),
    r = new Rng(4);
  for (let y = 0; y < H; y++) {
    const el = 90 - ((y + 0.5) / H) * 180;
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 3;
      let R = 0.01,
        G = 0.012,
        B = 0.018;
      if (el < 32 && el > -12) {
        const k = Math.exp(-(((el - 6) / 13) ** 2));
        R += 0.05 * k;
        G += 0.046 * k;
        B += 0.058 * k;
      }
      if (el < -2) {
        const k = clamp((-el - 2) / 25);
        R += 0.035 * k;
        G += 0.033 * k;
        B += 0.034 * k;
      }
      d[i] = R;
      d[i + 1] = G;
      d[i + 2] = B;
    }
  }
  const blob = (az, el, sa, se, L, c) => {
    const X = (az / 360 + 0.5) * W,
      Y = ((90 - el) / 180) * H,
      sx = (sa / 360) * W,
      sy = (se / 180) * H;
    for (let y = Math.max(0, Math.floor(Y - sy * 3)); y <= Math.min(H - 1, Y + sy * 3); y++)
      for (let x = Math.floor(X - sx * 3); x <= X + sx * 3; x++) {
        const k = L * Math.exp(-(((x - X) / sx) ** 2 + ((y - Y) / sy) ** 2)),
          i = (y * W + (((x % W) + W) % W)) * 3;
        d[i] += k * c[0];
        d[i + 1] += k * c[1];
        d[i + 2] += k * c[2];
      }
  };
  for (let i = 0; i < 260; i++)
    blob(r.range(-180, 180), r.range(-4, 26), 0.5, 0.5, r.range(0.1, 0.9), r.chance(0.5) ? [1, 0.9, 0.75] : [0.7, 0.85, 1]);
  for (let a = -180; a < 180; a += 1.4) {
    blob(a, 13.5, 1.2, 0.7, 0.75, [0.42, 0.62, 1]);
    blob(a, 25, 1.2, 0.5, 0.35, [1, 0.82, 0.62]);
  }
  for (let i = 0; i < 16; i++) blob(-180 + i * 22.5 + 9, 37 + (i % 3) * 4, 1.6, 1.6, 26, [0.92, 0.97, 1.05]);
  return pyramid(d, W, H, true);
}
export class Gfx {
  constructor(canvas, q = 'high') {
    const r = (this.r = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    }));
    r.autoClear = false;
    r.info.autoReset = false;
    r.outputColorSpace = THREE.LinearSRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.debug.checkShaderErrors = true;
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = true;
    this.shScene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(30, 16 / 9, 0.08, 120);
    this.fsCam = new THREE.Camera();
    this.fsGeo = new THREE.BufferGeometry();
    this.fsGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.fsMesh = new THREE.Mesh(this.fsGeo);
    this.fsMesh.frustumCulled = false;
    this.fsScene = new THREE.Scene();
    this.fsScene.add(this.fsMesh);
    const dir = (az, el) =>
      new V3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), Math.cos(az * DEG) * Math.cos(el * DEG));
    const u = (this.uni = {
      uMs: { value: 4 },
      tRig: { value: rigTexture() },
      tEnv: { value: envTexture() },
      tFloorAO: { value: null },
      uRig: { value: new V4(RIG.y, 1 / RIG.size, 512 / RIG.size, 1) },
      tShA: { value: null },
      tShB: { value: null },
      uShA: { value: new THREE.Matrix4() },
      uShB: { value: new THREE.Matrix4() },
      uShP: { value: new V4(1 / 2048, 1 / 1024, 1, 0) },
      uKeyD: { value: dir(38, 47) },
      uKeyC: { value: new V3(8.2, 7.65, 6.85) },
      uFilD: { value: dir(-128, 56) },
      uFilC: { value: new V3(2.25, 2.4, 2.7) },
      uRimD: { value: dir(-62, 34) },
      uRimC: { value: new V3(2.9, 3.35, 4.2) },
      uAmbT: { value: new V3(1.18, 1.15, 1.13) },
      uAmbB: { value: new V3(0.1, 0.105, 0.13) },
      uCanvasC: { value: new V3(0.62, 0.66, 0.74) },
      uEnvG: { value: 1 },
      uFog: { value: new V4(0.0045, 0, 6, 0.16) },
      uFogC: { value: new V3(0.0065, 0.008, 0.0125) },
      uTime: { value: 0 },
    });
    this.dir = dir;
    this.focus = new V3(0, 1, 0);
    this.post = {
      focus: 4,
      aper: 1,
      deep: 0.03,
      dofMax: 11,
      ao: 0.8,
      expo: 1.34,
      bloom: 0.032,
      ca: 0,
      vig: 1,
      grain: 1,
      flash: 0,
      sat: 1.03,
      desat: 0,
      blur: 0,
      fade: 0,
      tint: new V3(1, 1, 1),
    };
    const F = `in vec2 vUv; out vec4 o; uniform sampler2D tA,tB,tC,tD; uniform vec4 uP,uQ,uS; uniform vec3 uT; uniform float uTime;\n`;
    const M = (f, un = {}) =>
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader: FSQ_V,
        fragmentShader: HEAD + F + f,
        uniforms: {
          tA: { value: null },
          tB: { value: null },
          tC: { value: null },
          tD: { value: null },
          uP: { value: new V4() },
          uQ: { value: new V4() },
          uS: { value: new V4() },
          uT: { value: new V3() },
          uTime: u.uTime,
          ...un,
        },
        depthTest: false,
        depthWrite: false,
      });
    this.M = {
      // canvas map: r occlusion, g/b soft shadow of the key and fill lights, a how close the shadow caster is (1 = touching)
      floor: M(
        `uniform vec4 uCaps[90]; uniform int uN; uniform vec3 uKeyD,uFilD;
float cap(vec3 p,vec3 a,vec3 b,float r){ vec3 ba=b-a,pa=p-a; float h=clamp(dot(pa,ba)/max(dot(ba,ba),1e-6),0.,1.); vec3 d=h*ba-pa; float l2=dot(d,d),l=sqrt(l2); float s=max(r/l,0.); return clamp(d.y/l*s*s*1.15,0.,1.); }
vec2 cone(vec3 p,vec3 L,vec3 a,vec3 b,float r,float th){ vec3 v=b-a,w=p-a; float C=max(dot(v,v),1e-6),B=dot(L,v),t=clamp((dot(v,w)-B*dot(L,w))/max(C-B*B,1e-5),0.,1.),s=max(0.,dot(a+v*t-p,L)); t=clamp(dot(p+L*s-a,v)/C,0.,1.); s=max(0.,dot(a+v*t-p,L)); float l=length(p+L*s-a-v*t),k=.010+s*th; return vec2(smoothstep(r+k,r-k,l)*min(1.,1.25*r/k),s); }
void main(){ vec3 p=vec3((vUv.x-.5)*7.6,0.,(vUv.y-.5)*7.6); float o1=1.,ka=1.,kb=1.,cw=0.,cs=1e-4; for(int i=0;i<45;i++){ if(i>=uN)break; vec4 A=uCaps[i*2],B=uCaps[i*2+1]; o1*=1.-cap(p,A.xyz,B.xyz,A.w)*B.w; vec2 a=cone(p,uKeyD,A.xyz,B.xyz,A.w,.085),f=cone(p,uFilD,A.xyz,B.xyz,A.w,.14); ka*=1.-a.x*B.w; kb*=1.-f.x*B.w; float w=max(a.x,f.x); cs+=w; cw+=a.x*smoothstep(.62,.16,a.y)+max(0.,f.x-a.x)*smoothstep(.62,.16,f.y); } o=vec4(o1,ka,kb,sat(cw/cs)*step(.01,cs)); }`,
        { uCaps: { value: Array.from({ length: 90 }, () => new V4()) }, uN: { value: 0 }, uKeyD: u.uKeyD, uFilD: u.uFilD },
      ),
      // screen-space occlusion from the depth buffer (half size), then a depth-aware blur
      ao: M(`float lin(float d){float z=d*2.-1.;return 2.*uP.x*uP.y/(uP.y+uP.x-z*(uP.y-uP.x));} vec3 vp(vec2 u){ float z=lin(textureLod(tB,u,0.).r); return vec3((u*2.-1.+uQ.zw)*uQ.xy*z,z); }
void main(){ vec2 px=uS.xy; vec3 p=vp(vUv); if(p.z>16.){ o=vec4(1.,p.z,0.,1.); return; } vec3 r=vp(vUv+vec2(px.x,0.)),l=vp(vUv-vec2(px.x,0.)),t=vp(vUv+vec2(0.,px.y)),b=vp(vUv-vec2(0.,px.y)); vec3 dx=abs(r.z-p.z)<abs(l.z-p.z)?r-p:p-l,dy=abs(t.z-p.z)<abs(b.z-p.z)?t-p:p-b; vec3 n=normalize(cross(dx,dy)); if(dot(n,p)>0.)n=-n;
 float R=uP.z,sr=min(R/(p.z*uQ.y*2.),.16),an=ign(gl_FragCoord.xy)*6.2831853,oc=0.; for(int i=0;i<12;i++){ float k=(float(i)+.6)/12.,a=an+float(i)*2.39996; vec3 q=vp(vUv+vec2(cos(a)*px.x/px.y,sin(a))*sr*k)-p; float d2=dot(q,q); oc+=max(0.,dot(q,n)/sqrt(d2+1e-6)-.10)*sat(1.-d2/(R*R)); } o=vec4(sat(1.-oc/12.*uP.w),p.z,0.,1.); }`),
      aoBlur: M(
        `void main(){ vec2 c=texture(tA,vUv).rg; float s=c.x*.2,w=.2; for(int i=1;i<4;i++){ float g=i==1?.18:i==2?.13:.08; for(int k=-1;k<2;k+=2){ vec2 q=texture(tA,vUv+uP.xy*float(i*k)).rg; float e=g*max(0.,1.-abs(q.y-c.y)*uP.z/max(c.y,.5)); s+=q.x*e; w+=e; } } o=vec4(s/w,c.y,0.,1.); }`,
      ),
      down0: M(
        `void main(){ vec2 d=uP.xy; vec3 s=vec3(0); float w=0.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec3 c=min(texture(tA,vUv+vec2(x,y)*d*1.0).rgb,vec3(90.)); if(!(dot(c,c)<1e8))c=vec3(0.); /* an invalid pixel must not spread */ float k=(x==0?2.:1.)*(y==0?2.:1.)/(1.+max(c.r,max(c.g,c.b))*.35); s+=c*k; w+=k; } o=vec4(s/w,1.); }`,
      ),
      down: M(
        `void main(){ vec2 d=uP.xy; vec3 s=texture(tA,vUv).rgb*.125; s+=(texture(tA,vUv+d*vec2(-2,0)).rgb+texture(tA,vUv+d*vec2(2,0)).rgb+texture(tA,vUv+d*vec2(0,2)).rgb+texture(tA,vUv+d*vec2(0,-2)).rgb)*.0625; s+=(texture(tA,vUv+d*vec2(-2,-2)).rgb+texture(tA,vUv+d*vec2(2,-2)).rgb+texture(tA,vUv+d*vec2(-2,2)).rgb+texture(tA,vUv+d*vec2(2,2)).rgb)*.03125; s+=(texture(tA,vUv+d*vec2(-1,-1)).rgb+texture(tA,vUv+d*vec2(1,-1)).rgb+texture(tA,vUv+d*vec2(-1,1)).rgb+texture(tA,vUv+d*vec2(1,1)).rgb)*.125; o=vec4(s,1.); }`,
      ),
      up: M(
        `void main(){ vec2 d=uP.xy; vec3 s=texture(tA,vUv).rgb*4.; s+=(texture(tA,vUv+d*vec2(-1,0)).rgb+texture(tA,vUv+d*vec2(1,0)).rgb+texture(tA,vUv+d*vec2(0,1)).rgb+texture(tA,vUv+d*vec2(0,-1)).rgb)*2.; s+=texture(tA,vUv+d*vec2(-1,-1)).rgb+texture(tA,vUv+d*vec2(1,-1)).rgb+texture(tA,vUv+d*vec2(-1,1)).rgb+texture(tA,vUv+d*vec2(1,1)).rgb; o=vec4(texture(tB,vUv).rgb+s/16.*uP.z,1.); }`,
      ),
      coc: M(
        `float lin(float d){float z=d*2.-1.;return 2.*uP.x*uP.y/(uP.y+uP.x-z*(uP.y-uP.x));} void main(){ vec2 t=uQ.xy; float c0=0.,cn=0.; vec3 s=vec3(0); float w=0.; for(int i=0;i<4;i++){ vec2 u=vUv+(vec2(i&1,i>>1)-.5)*t; float z=lin(texture(tB,u).r); float e=1.-uP.z/z; e=sign(e)*max(0.,abs(e)-uS.x); float c=clamp(e*uP.w,-uQ.z,uQ.w); vec3 k=min(texture(tA,u).rgb,vec3(60.)); if(!(dot(k,k)<1e8))k=vec3(0.); if(uS.y>0.){ float a0=mix(1.,texture(tC,u).r,uS.y); k*=vec3(pow(a0,.86),a0,a0); } float q=1./(1.+max(k.r,max(k.g,k.b))*.12); s+=k*q; w+=q; c0+=c*.25; cn=min(cn,c); } o=vec4(s/w,cn<-.6?cn:c0); }`,
      ),
      dof: M(
        `void main(){ vec4 c=texture(tA,vUv); vec2 px=uP.xy; float cs=abs(c.a); vec3 s=c.rgb; float tot=1.; float rad=.7; float rot=ign(gl_FragCoord.xy)*0.; for(float a=0.;rad<uP.z;a+=2.39996323){ vec2 u=vUv+vec2(cos(a),sin(a))*px*rad; vec4 q=texture(tA,u); float qs=abs(q.a); if(q.a>c.a) qs=clamp(qs,0.,cs*2.); float m=smoothstep(rad-.7,rad+.7,qs); s+=mix(s/tot,q.rgb,m); tot+=1.; rad+=uP.w/rad; } float al=smoothstep(.5,1.8,max(cs,0.)); vec4 n0=texture(tA,vUv); float nb=0.; for(int i=0;i<8;i++){float a=float(i)*.785398; nb=max(nb,-texture(tA,vUv+vec2(cos(a),sin(a))*px*uP.z*.55).a-uP.z*.35);} o=vec4(s/tot,max(al,sat(nb/3.))); }`,
      ),
      final: M(
        `uniform float uAo;
vec3 agxC(vec3 x){vec3 a=x*x,b=a*a;return 15.5*b*a-40.14*b*x+31.96*b-6.868*a*x+.4298*a+.1191*x-.00232;}
vec3 agx(vec3 v){ v=mat3(.842479062253094,.0423282422610123,.0423756549057051,.0784335999999992,.878468636469772,.0784336,.0792237451477643,.0791661274605434,.879142973793104)*v; v=clamp(log2(max(v,1e-7)),-12.47393,4.026069); v=(v+12.47393)/16.5; v=agxC(v);
 float l=dot(v,vec3(.2126,.7152,.0722)); v=pow(max(v*vec3(1.,.995,.985),0.),vec3(1.62)); l=dot(v,vec3(.2126,.7152,.0722)); v=l+(v-l)*uQ.w; return mat3(1.19687900512017,-.0528968517574562,-.0529716355144438,-.0980208811401368,1.15190312990417,-.0980434501171241,-.0990297440797205,-.0989611768448433,1.15107367264116)*v; }
void main(){ vec2 c=vUv-.5; float r2=dot(c,c); vec2 u=vUv; vec3 h; vec2 px=uS.xy; float ca=uP.w*r2; 
 if(uS.w>.001){ vec3 s=vec3(0); for(int i=0;i<9;i++){ float k=1.-uS.w*(float(i)+hash12(gl_FragCoord.xy))/9.; s+=texture(tA,.5+c*k).rgb; } h=s/9.; }
 else if(ca>.00002) h=vec3(texture(tA,u-c*ca).r,texture(tA,u).g,texture(tA,u+c*ca).b); else { h=texture(tA,u).rgb; }
if(!(dot(h,h)<1e12))h=vec3(0.);
#ifdef SHARP
 vec3 n4=(texture(tA,u+vec2(px.x,0)).rgb+texture(tA,u-vec2(px.x,0)).rgb+texture(tA,u+vec2(0,px.y)).rgb+texture(tA,u-vec2(0,px.y)).rgb)*.25; vec3 t0=h/(1.+h),t1=n4/(1.+n4); vec3 ts=clamp(t0+(t0-t1)*uS.z,0.,.985); if(uS.w<.001) h=ts/(1.-ts);
#endif
#ifdef AO
 { float a0=mix(1.,texture(tD,u).r,uAo); h*=vec3(pow(a0,.86),a0,a0); }
#endif
#ifdef DOF
 vec4 d=texture(tC,u); h=mix(h,d.rgb,d.a);
#endif
 vec3 b=texture(tB,u).rgb; h=h+b*uP.y; h*=uP.x; h*=mix(1.,smoothstep(.95,.18,r2*uQ.x*1.25),.85); h+=uP.z*vec3(1.,.97,.92);
 vec3 k=agx(h*uT); float g=(hash12(gl_FragCoord.xy+fract(uTime*7.13)*431.)+hash12(gl_FragCoord.xy*1.7+fract(uTime*3.7)*171.)-1.); float l=dot(k,vec3(.3,.6,.1)); k+=g*uQ.y*(.030*(1.-l)+.006); k=mix(k,vec3(l)*vec3(1.02,1.,.96),uQ.z); k*=1.-uT.x*0.; o=vec4(sat(k),1.); }`,
        { uAo: { value: 0.8 } },
      ),
    };
    this.setQuality(q);
  }
  setQuality(q) {
    this.qName = q;
    const Q = (this.Q = { ...QUALITY[q] });
    this.dyn = 1;
    this.uni.uMs.value = Math.max(Q.msaa, 1);
    const dt = (n, cmp) => {
      const t = new THREE.DepthTexture(n, n, THREE.UnsignedIntType);
      t.format = THREE.DepthFormat;
      if (cmp) {
        t.compareFunction = THREE.LessEqualCompare;
        t.minFilter = t.magFilter = THREE.LinearFilter;
      }
      return t;
    };
    for (const k of ['shA', 'shB', 'fao']) this[k]?.dispose();
    const sh = n =>
      new THREE.WebGLRenderTarget(n, n, {
        depthBuffer: true,
        depthTexture: dt(n, true),
        minFilter: THREE.NearestFilter,
        magFilter: THREE.NearestFilter,
        generateMipmaps: false,
        format: THREE.RedFormat,
        type: THREE.UnsignedByteType,
      });
    this.shA = sh(Q.shA);
    this.shB = sh(Q.shB);
    this.uni.tShA.value = this.shA.depthTexture;
    this.uni.tShB.value = this.shB.depthTexture;
    this.uni.uShP.value.set(1 / Q.shA, 1 / Q.shB, 1, 0);
    this.shCamA = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 30);
    this.shCamB = new THREE.OrthographicCamera(-2, 2, 2, -2, 0.1, 30);
    const fs = Q.cloth ? 384 : 256;
    this.fao = new THREE.WebGLRenderTarget(fs, fs, {
      type: THREE.UnsignedByteType,
      format: THREE.RGBAFormat,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.uni.tFloorAO.value = this.fao.texture;
    this.w = 0;
    const f = this.M.final;
    f.defines = { ...(Q.dof ? { DOF: 1 } : {}), ...(Q.ao ? { AO: 1 } : {}), SHARP: 1 };
    f.needsUpdate = true;
  }
  resize(w, h, dpr) {
    this.cssW = w;
    this.cssH = h;
    const Q = this.Q,
      k = Math.min(dpr, Q.cap);
    const cw = Math.max(2, Math.round(w * k)),
      ch = Math.max(2, Math.round(h * k));
    if (this.cw !== cw || this.ch !== ch) {
      this.r.setPixelRatio(1);
      this.r.setSize(cw, ch, false);
      this.cw = cw;
      this.ch = ch;
    }
    const s = Q.scale * this.dyn,
      W = Math.max(2, Math.round((cw * s) / 2) * 2),
      H = Math.max(2, Math.round((ch * s) / 2) * 2);
    if (W === this.w && H === this.h) return;
    this.w = W;
    this.h = H;
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
    for (const k of ['hdr', 'half', 'dofR']) this[k]?.dispose();
    (this.bl || []).forEach(t => t.dispose());
    (this.bu || []).forEach(t => t.dispose());
    const rt = (w, h, o = {}) =>
      new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
        type: THREE.HalfFloatType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        generateMipmaps: false,
        ...o,
      });
    const dT = new THREE.DepthTexture(W, H, THREE.UnsignedIntType);
    this.hdr = rt(W, H, { depthBuffer: true, samples: Q.msaa, depthTexture: Q.dof ? dT : null });
    this.bl = [];
    this.bu = [];
    let bw = W >> 1,
      bh = H >> 1;
    for (const k of ['ao0', 'ao1']) this[k]?.dispose();
    if (Q.dof) {
      this.half = rt(bw, bh);
      this.dofR = rt(bw, bh);
    }
    if (Q.ao) {
      const o = { minFilter: THREE.LinearFilter };
      this.ao0 = rt(bw, bh, o);
      this.ao1 = rt(bw, bh, o);
    }
    for (let i = 0; i < Q.bloom && bw > 3 && bh > 3; i++) {
      this.bl.push(rt(bw, bh));
      this.bu.push(rt(bw, bh));
      bw >>= 1;
      bh >>= 1;
    }
  }
  pass(mat, target, set) {
    if (set)
      for (const k in set) {
        const v = set[k],
          u = mat.uniforms[k];
        if (Array.isArray(v)) u.value.set(...v);
        else u.value = v;
      }
    this.fsMesh.material = mat;
    this.r.setRenderTarget(target);
    this.r.render(this.fsScene, this.fsCam);
  }
  shadowCam(cam, dir, res, mat, ext) {
    const f = this.focus;
    cam.left = cam.bottom = -ext;
    cam.right = cam.top = ext;
    cam.updateProjectionMatrix();
    const e = new V3().copy(f).addScaledVector(dir, 12);
    cam.position.copy(e);
    cam.up.set(0, 1, 0);
    cam.lookAt(f);
    cam.updateMatrixWorld(); // snap to texels
    const t = (ext * 2) / res,
      p = new V3().copy(f).applyMatrix4(cam.matrixWorldInverse),
      dx = Math.round(p.x / t) * t - p.x;
    void dx;
    mat
      .set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      .multiply(cam.projectionMatrix)
      .multiply(cam.matrixWorldInverse);
  }
  render(dt = 0) {
    const r = this.r,
      u = this.uni,
      Q = this.Q,
      M = this.M,
      P = this.post;
    r.info.reset();
    u.uTime.value += dt;
    this.pass(M.floor, this.fao);
    const ext = this.shExt || 1.75;
    this.shadowCam(this.shCamA, u.uKeyD.value, Q.shA, u.uShA.value, ext);
    this.shadowCam(this.shCamB, u.uFilD.value, Q.shB, u.uShB.value, ext);
    this.scene.updateMatrixWorld();
    this.shScene.updateMatrixWorld();
    for (const [t, c] of [
      [this.shA, this.shCamA],
      [this.shB, this.shCamB],
    ]) {
      r.setRenderTarget(t);
      r.clear(true, true, false);
      r.render(this.shScene, c);
    }
    r.setRenderTarget(this.hdr);
    r.setClearColor(0x020305, 1);
    r.clear(true, true, false);
    r.render(this.scene, this.cam);
    r.setClearColor(0, 1);
    let src = this.hdr.texture;
    if (Q.ao) {
      const E = this.cam.projectionMatrix.elements,
        ax = 1 / this.ao0.width,
        ay = 1 / this.ao0.height;
      this.pass(M.ao, this.ao0, {
        tB: this.hdr.depthTexture,
        uP: [this.cam.near, this.cam.far, 0.2, 2.6],
        uQ: [1 / E[0], 1 / E[5], E[8], E[9]],
        uS: [ax, ay, 0, 0],
      });
      this.pass(M.aoBlur, this.ao1, { tA: this.ao0.texture, uP: [ax, 0, 22, 0] });
      this.pass(M.aoBlur, this.ao0, { tA: this.ao1.texture, uP: [0, ay, 22, 0] });
    }
    if (Q.dof) {
      const k = this.h / 1080;
      this.pass(M.coc, this.half, {
        tA: src,
        tB: this.hdr.depthTexture,
        tC: Q.ao ? this.ao0.texture : null,
        uP: [this.cam.near, this.cam.far, P.focus, P.aper * 34 * k * Math.min(1.6, 30 / this.cam.fov)],
        uQ: [1 / this.w, 1 / this.h, P.dofMax * k * 1.2, P.dofMax * k],
        uS: [P.deep, Q.ao ? P.ao : 0, 0, 0],
      });
      this.pass(M.dof, this.dofR, { tA: this.half.texture, uP: [2 / this.w, 2 / this.h, P.dofMax * k, 0.8 * Math.max(0.6, k)] });
    }
    const n = this.bl.length;
    this.pass(M.down0, this.bl[0], { tA: src, uP: [1 / this.w, 1 / this.h, 0, 0] });
    for (let i = 1; i < n; i++)
      this.pass(M.down, this.bl[i], {
        tA: this.bl[i - 1].texture,
        uP: [1 / this.bl[i - 1].width, 1 / this.bl[i - 1].height, 0, 0],
      });
    let up = this.bl[n - 1].texture;
    for (let i = n - 2; i >= 0; i--) {
      this.pass(M.up, this.bu[i], {
        tA: up,
        tB: this.bl[i].texture,
        uP: [1 / this.bl[i + 1].width, 1 / this.bl[i + 1].height, 1.0, 0],
      });
      up = this.bu[i].texture;
    }
    this.pass(M.final, null, {
      tA: src,
      tB: up,
      tC: Q.dof ? this.dofR.texture : null,
      tD: Q.ao ? this.ao0.texture : null,
      uAo: P.ao,
      uP: [P.expo, (P.bloom / n) * 2.2, P.flash, P.ca],
      uQ: [P.vig, P.grain, P.desat, 1.18 * P.sat],
      uS: [1 / this.w, 1 / this.h, 0.22 + (1 - Q.scale * this.dyn) * 0.5, P.blur],
      uT: P.tint,
    });
  }
  depthMat(uniforms, vs, defines) {
    return new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: vs,
      fragmentShader: DEPTH_F,
      uniforms,
      defines: defines || {},
      side: THREE.DoubleSide,
      colorWrite: false,
    });
  }
  mat(vs, fs, uniforms = {}, o = {}) {
    return new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: vs,
      fragmentShader: fs,
      uniforms: { ...this.uni, ...uniforms },
      ...o,
    });
  }
}
