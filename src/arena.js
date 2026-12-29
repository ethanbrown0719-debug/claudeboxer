// Ring, ringside and bowl. World: canvas top at y=0, ring square with ropes, crowd on all sides.
import { THREE, clamp, lerp, Rng, texLoad, canvas2d, canvasTex, smooth } from './core.js';
import { HEAD, LIGHT, FOG } from './glsl.js';
import { RIG } from './gfx.js';
import { FSQ_V } from './skin.js';
const V3 = THREE.Vector3,
  V4 = THREE.Vector4;
export const RING = { rope: 3.05, apron: 3.65, floor: -1.25, h: [0.44, 0.74, 1.04, 1.32], post: 3.33 };
const PV = `precision highp float; in vec3 position,normal; in vec2 uv; uniform mat4 viewMatrix,projectionMatrix; out vec3 vP,vN; out vec2 vUv; void main(){ vP=position; vN=normal; vUv=uv; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const CANVAS_F =
  HEAD +
  LIGHT +
  FOG +
  /*glsl*/ `in vec3 vP,vN; in vec2 vUv; out vec4 o; uniform vec3 cameraPosition; uniform sampler2D tCol,tNor,tWeave,tDecal;
void main(){ vec3 c=texture(tCol,vUv).rgb; vec3 n1=texture(tNor,vUv).xyz; float dist=length(cameraPosition-vP); vec3 w=texture(tWeave,vP.xz*14.).xyz; vec4 dc=texture(tDecal,vUv); float inr=smoothstep(3.72,3.55,max(abs(vP.x),abs(vP.z)));
  vec2 d=(n1.xy*2.-1.)*.9+(w.xy*2.-1.)*.30*sat(1.5-dist*.17); Surf s; s.P=vP; s.V=normalize(cameraPosition-vP); s.Ng=vec3(0,1,0); s.N=normalize(vec3(d.x,1.,-d.y)); vec4 fa=texture(tFloorAO,vP.xz/7.6+.5); float ao=fa.r; gSa=fa.g; gSb=fa.b; if(fa.a>.01){ gSa=mix(gSa,shKey(vP,s.Ng),fa.a); gSb=mix(gSb,shFil(vP,s.Ng),fa.a); }
  c*=.47; c*=mix(.93,1.04,w.z); float wet=sat(dc.g),bl=sat(dc.r); c*=1.-wet*.30; c=mix(c,vec3(.16,.006,.006)*(.6+.8*dc.b),bl*.93); s.alb=c; s.rough=mix(.80,.34,max(wet*.75,bl*dc.b)); s.f0=vec3(.035); s.ao=ao; s.cloth=.25; vec3 col=shadeStd(s)*mix(1.,ao,.42);
  o=vec4(haze(col,vP,cameraPosition),1.); }`;
// generic props: vertex colour + roughness, lit by the ring rig near the ring and by spill further out
const PROP_V = `precision highp float; in vec3 position,normal; in vec2 uv; in vec4 color; in vec4 aM; uniform mat4 viewMatrix,projectionMatrix; out vec3 vP,vN; out vec2 vUv; out vec4 vC,vM; void main(){ vP=position; vN=normal; vUv=uv; vC=color; vM=aM; gl_Position=projectionMatrix*viewMatrix*vec4(position,1.); }`;
const PROP_F =
  HEAD +
  LIGHT +
  FOG +
  /*glsl*/ `in vec3 vP,vN; in vec2 vUv; in vec4 vC,vM; out vec4 o; uniform vec3 cameraPosition; uniform sampler2D tSkirt,tPads,tMicro; uniform vec4 uCorner; uniform float uLamp,uMs; // aM: texture id, metal, emissive, corner id
void main(){ Surf s; s.P=vP; s.V=normalize(cameraPosition-vP); s.N=s.Ng=normalize(vN); vec3 c=vC.rgb; float a=1.; int id=int(vM.x+.5); if(id==1) c=texture(tSkirt,vUv).rgb; else if(id==2) c=texture(tPads,vUv).rgb;
  if(vM.w>.5){ int k=int(vM.w+.5)-1; a=uCorner[k]; if(a<.02)discard; a=floor(a*uMs+.5)/uMs; }
  if(id==2){ vec3 m=texture(tMicro,vP.xy*5.+vP.z*3.).rgb; vec3 T=abs(s.N.y)>.98?vec3(1,0,0):normalize(cross(s.N,vec3(0,1,0))); s.N=normalize(s.N+T*(m.x-.5)*.25+vec3(0,(m.y-.5)*.25,0)); }
  float top=id==2?smoothstep(.30,.95,normalize(vN).y):0.; c*=1.-.72*top;
  if(vM.z>0.){ o=vec4(haze(c*vM.z*uLamp,vP,cameraPosition),a); return; }
  s.rough=mix(vC.a,.85,top); s.alb=c*(1.-vM.y); s.f0=mix(vec3(.04),c,vM.y); s.ao=1.; s.cloth=0.; float r=max(abs(vP.x),abs(vP.z)); vec3 col;
  if(r<3.9&&vP.y>-1.3&&vP.y<3.){ col=shadeStd(s); if(vP.y<-.02){ float k=smoothstep(-1.25,.0,vP.y); col*=mix(.10,.50,k*k); } }
  else { float e=1./(1.+sq(max(r-4.,0.)/3.6)); vec3 L=normalize(vec3(-vP.x,3.5-vP.y,-vP.z)); vec3 E=vec3(1.7,1.62,1.5)*e*sat(dot(s.N,L)*.6+.4)+vec3(.05,.055,.075)*(1.+s.N.y*.5); if(vP.y>5.) E=vec3(.10,.11,.13)+vec3(.35,.34,.32)*sat(-s.N.y*.7+.3); col=s.alb/PI*E*1.6+envMap(reflect(-s.V,s.N),s.rough*s.rough)*s.f0*.8; }
  o=vec4(haze(col,vP,cameraPosition),a); }`;
const ROPE_V = `precision highp float; precision highp int; in vec3 position; in vec4 aI; uniform mat4 viewMatrix,projectionMatrix; uniform vec4 uRope[16]; uniform vec4 uSide; out vec3 vP,vN; out vec2 vU; flat out int vI; flat out float vA; // position: u, cos, sin ; aI: side, rope, y, radius
float prof(float u,float c){ float k=min(u/max(c,.02),(1.-u)/max(1.-c,.02)); return k-.55*pow(max(k-.80,0.),2.)/.2; }
void main(){ int s=int(aI.x+.5),r=int(aI.y+.5); vec4 q=uRope[s*4+r]; float u=position.x,L=${(RING.rope * 2 + 0.02).toFixed(3)}; vec3 out_=s==0?vec3(0,0,1):s==1?vec3(1,0,0):s==2?vec3(0,0,-1):vec3(-1,0,0),al=vec3(out_.z,0.,-out_.x); float e=.004; 
  float d=q.y*prof(u,q.x)+q.w*sin(u*3.14159),d2=q.y*prof(u+e,q.x)+q.w*sin((u+e)*3.14159); float sag=-.018*sin(u*3.14159)+q.z*prof(u,q.x); vec3 c=out_*(${RING.rope.toFixed(2)}+d)+al*(u-.5)*L+vec3(0,aI.z+sag,0); vec3 t=normalize(al*L*e+out_*(d2-d)); vec3 n1=vec3(0,1,0),n2=normalize(cross(t,n1)); vec3 n=n2*position.y+n1*position.z; vN=n; vP=c+n*aI.w; vU=vec2(u*L,atan(position.z,position.y)); vI=r; vA=uSide[s]; gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const ROPE_F =
  HEAD +
  LIGHT +
  FOG +
  /*glsl*/ `in vec3 vP,vN; in vec2 vU; flat in int vI; flat in float vA; out vec4 o; uniform vec3 cameraPosition; uniform float uMs; void main(){ if(vA<.02)discard; Surf s; s.P=vP; s.V=normalize(cameraPosition-vP); s.Ng=normalize(vN); float w=vU.x*16.+vU.y/6.28318; float f=fract(w); float sm=sat(1.6-length(cameraPosition-vP)*.16); s.N=normalize(s.Ng+vec3(.35)*(smoothstep(.0,.10,f)-smoothstep(.9,1.,f)-.5)*0.+cross(s.Ng,vec3(0,1,0))*0.); vec3 c=vI==3?vec3(.44,.022,.026):vI==1?vec3(.030,.075,.27):vec3(.62,.62,.60); c*=1.-.30*sm*smoothstep(.08,.0,min(f,1.-f)); c*=.92+.10*vnoise(vP*30.); s.alb=c; s.rough=.46; s.f0=vec3(.045); s.ao=1.; s.cloth=.2; vec3 col=shadeStd(s); o=vec4(haze(col,vP,cameraPosition),floor(vA*uMs+.5)/uMs); }`;
const CROWD_V = /*glsl*/ `precision highp float; in vec2 position; in vec4 aP; in vec4 aS; uniform mat4 viewMatrix,projectionMatrix; uniform vec3 cameraPosition; uniform float uTime; uniform vec4 uEx; out vec2 vT; out vec3 vP; out float vL,vR,vB; float h1(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);} // aP: xyz, yaw ; aS: char, seed, light, row ; uEx: excitement, stand, wave, camera flash
void main(){ float sd=aS.y,ex=uEx.x; float st=smoothstep(h1(sd*17.3)*.95,h1(sd*17.3)*.95+.08,uEx.y); float tick=floor(uTime*(.9+h1(sd*3.1)*1.1)+sd*9.),r=h1(sd*91.7+tick*1.37); float po=0.; if(st>.5) po=r<.42?2.:r<.80?1.:3.; else po=r<ex*.75?1.:(h1(sd*5.7)>.93?3.:0.);
  float f=6.2831853*(uTime*(1.7+h1(sd*7.7)*1.1)+sd); vec3 c=aP.xyz; c.y+=mix(-.42,0.,st)+st*abs(sin(f*.9))*.07*ex+sin(f*.23)*.006; float lean=sin(f*.17+sd*20.)*.02+st*sin(f*.5)*.035*ex; vec2 q=position; float hgt=q.y*1.70+.62; float x=(q.x)*1.169+lean*hgt; 
  vec3 to=vec3(cameraPosition.x-c.x,0.,cameraPosition.z-c.z); to=normalize(to); vec3 face=vec3(sin(aP.w),0.,cos(aP.w)); vB=smoothstep(.05,-.25,dot(face,to)); vec3 fw=normalize(mix(face,to,.75)); vec3 rt=vec3(fw.z,0.,-fw.x); float fl=h1(sd*51.3)>.5?1.:-1.; vec3 P=c+rt*x+vec3(0,hgt,0); vP=P; float cell=aS.x*4.+po; vec2 uv=vec2(q.x*fl+.5,q.y); uv=uv*vec2(.992,.995)+vec2(.004,.0025); vT=vec2((mod(cell,12.)+uv.x)/12.,1.-(floor(cell/12.)+1.-uv.y)/8.); vL=aS.z; vR=h1(sd*33.1); vec2 cc=cameraPosition.xz-c.xz; if(cameraPosition.y<2.8&&(dot(cc,cc)<6.8||(aS.w<-.5&&length(cameraPosition.xz)>4.&&dot(normalize(c.xz),normalize(cameraPosition.xz))>.72))) P=vec3(0.,-60.,0.); /* nobody stands between the lens and the ring */ gl_Position=projectionMatrix*viewMatrix*vec4(P,1.); }`;
const CROWD_F =
  HEAD +
  FOG +
  /*glsl*/ `in vec2 vT; in vec3 vP; in float vL,vR,vB; out vec4 o; uniform vec3 cameraPosition,uSpill,uWash; uniform sampler2D tCrowd,tCrowdA; uniform vec4 uEx; uniform float uTime; void main(){ float a=texture(tCrowdA,vT,-.5).r; float w=max(fwidth(a),.02); a=sat((a-.42)/w+.5); if(a<.05)discard; vec3 c=texture(tCrowd,vT).rgb; float l=dot(c,vec3(.3,.6,.1)); c=mix(vec3(l),c,.40+.40*vR)*(.50+.65*fract(vR*7.3)); c=mix(c,vec3(l*.05+.006)*vec3(.7,.85,1.2)+smoothstep(.62,.45,a)*0.,vB); vec3 E=uSpill*vL+uWash*(.35+.65*vnoise(vP*.16+uTime*.05))+vec3(.017,.021,.031); c*=E; o=vec4(haze(c,vP,cameraPosition),a); }`;
const GLOW_V = `precision highp float; in vec2 position; in vec4 aP; in vec4 aC; uniform mat4 viewMatrix,projectionMatrix; uniform float uTime; uniform vec4 uEx; out vec2 vQ; out vec4 vC; float h1(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);} void main(){ vec4 v=viewMatrix*vec4(aP.xyz,1.); float k=1.; if(aC.w>.5){ float t=uTime*7.+aP.w*50.; float on=step(1.-uEx.w*.02,h1(floor(t)+aP.w*311.)); k=on*(1.-fract(t)); } vQ=position*2.; vC=vec4(aC.rgb*k,1.); v.xy+=position*(aC.w>.5?.42:.085)*(k>0.?1.:0.); gl_Position=projectionMatrix*v; }`;
const GLOW_F = `precision highp float; in vec2 vQ; in vec4 vC; out vec4 o; void main(){ float r=length(vQ); float g=(exp(-r*r*16.)*.35*(1.-smoothstep(.75,1.,r))+1.6*exp(-r*r*140.)); o=vec4(vC.rgb*g,1.); }`;
const BEAM_V = `precision highp float; in vec2 position; in vec4 aA; in vec4 aB; in vec4 aC; uniform mat4 viewMatrix,projectionMatrix; uniform vec3 cameraPosition; uniform float uTime; uniform vec2 uBeam; out vec2 vQ; out vec4 vC; out vec3 vP; void main(){ vec3 a=aA.xyz,b=aB.xyz; if(aB.w>.5){ float t=uTime*.35+aA.w*6.28; b+=vec3(sin(t)*5.,0.,cos(t*1.3)*5.); } vec3 ax=normalize(b-a); vec3 p=a+(b-a)*(position.y+.0); vec3 sd=normalize(cross(ax,cameraPosition-p)); float w=mix(.12,aC.w,position.y); vP=p+sd*position.x*w; vQ=position; vC=vec4(aC.rgb*(aB.w>.5?uBeam.y:uBeam.x),1.-abs(dot(normalize(cameraPosition-p),ax))*.8); gl_Position=projectionMatrix*viewMatrix*vec4(vP,1.); }`;
const BEAM_F =
  HEAD +
  `in vec2 vQ; in vec4 vC; in vec3 vP; out vec4 o; uniform float uTime; void main(){ float x=abs(vQ.x)*2.; float g=exp(-x*x*4.5)*(1.-smoothstep(.8,1.,x)); float n=fbm(vP*vec3(.9,.5,.9)+vec3(uTime*.05,uTime*.02,0.)); float l=(1.-smoothstep(.35,1.,vQ.y))*smoothstep(0.,.03,vQ.y); o=vec4(vC.rgb*g*l*(.45+1.0*n)*vC.a,1.); }`;
const LED_F =
  HEAD +
  FOG +
  `in vec3 vP,vN; in vec2 vUv; out vec4 o; uniform vec3 cameraPosition; uniform sampler2D tLed; uniform float uTime; uniform vec4 uLed; void main(){ vec2 u=vUv; u.x=fract(u.x+uTime*uLed.y); vec3 c=texture(tLed,u).rgb; float d=length(cameraPosition-vP); vec2 px=fract(vUv*vec2(uLed.z,uLed.w)); float g=mix(1.,smoothstep(.5,.2,length(px-.5))*2.2,sat(1.2-d*.25)); c=pow(c,vec3(1.35))*uLed.x*g; o=vec4(haze(c+vec3(.004,.005,.007),vP,cameraPosition),1.); }`;
const DEC_V = `precision highp float; in vec2 position; in vec4 aD,aE; out vec2 vQ; out vec4 vE; void main(){ vQ=position*2.; vE=aE; vec2 p=vec2(aD.x,-aD.y)/3.65; float c=cos(aD.w),s=sin(aD.w); vec2 q=position*aD.z*2.; q=vec2(q.x*c-q.y*s,q.x*s+q.y*c); gl_Position=vec4(p+q/3.65,0.,1.); }`;
const DEC_F =
  HEAD +
  `in vec2 vQ; in vec4 vE; out vec4 o; void main(){ float a=atan(vQ.y,vQ.x),r=length(vQ); float n=vnoise(vec3(cos(a)*2.5,sin(a)*2.5,vE.w*77.)); float R=.42+.40*n*vE.z; float f=smoothstep(R,R-.12,r); vec2 g=vQ*3.2+vE.w*31.; vec2 i=floor(g); vec2 h=hash22(i+vE.w*9.); float sp=smoothstep(.20*h.x,.10*h.x,length(fract(g)-.25-h*.5))*step(.62,h.y)*step(r,.95); f=max(f,sp*vE.z); if(f<.01)discard; o=vec4(vE.x*f,vE.y*f,vE.x*f*(.4+.6*n),f); }`;
class Bld {
  // merged prop geometry
  constructor() {
    this.p = [];
    this.n = [];
    this.u = [];
    this.c = [];
    this.m = [];
    this.i = [];
  }
  add(P, N, U, I, c, rough, m) {
    const o = this.p.length / 3;
    for (let k = 0; k < P.length; k++) {
      this.p.push(P[k]);
      this.n.push(N[k]);
    }
    for (const x of U) this.u.push(x);
    const q = P.length / 3;
    for (let k = 0; k < q; k++) {
      this.c.push(c[0], c[1], c[2], rough);
      this.m.push(...m);
    }
    for (const x of I) this.i.push(x + o);
  }
  geo(g, mtx, c, rough, m = [0, 0, 0, 0]) {
    if (mtx) g.applyMatrix4(mtx);
    this.add(
      g.attributes.position.array,
      g.attributes.normal.array,
      g.attributes.uv.array,
      g.index ? g.index.array : [...Array(g.attributes.position.count).keys()],
      c,
      rough,
      m,
    );
    g.dispose();
  }
  box(x, y, z, w, h, d, c, rough, m, ry = 0) {
    this.geo(new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().makeRotationY(ry).setPosition(x, y, z), c, rough, m);
  }
  tube(a, b, r, c, rough, m, seg = 8) {
    const A = new V3(...a),
      D = new V3(...b).sub(A),
      L = D.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new V3(0, 1, 0), D.normalize());
    this.geo(
      new THREE.CylinderGeometry(r, r, L, seg, 1, false),
      new THREE.Matrix4().compose(A.addScaledVector(D, L / 2), q, new V3(1, 1, 1)),
      c,
      rough,
      m,
    );
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 4));
    g.setAttribute('aM', new THREE.Float32BufferAttribute(this.m, 4));
    g.setIndex(this.i);
    return g;
  }
}
function rbox(w, h, d, r, s = 4) {
  // rounded box (pads)
  const g = new THREE.BoxGeometry(w, h, d, s * 2, s * 3, s * 2),
    p = g.attributes.position,
    n = g.attributes.normal,
    v = new V3(),
    c = new V3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    c.set(clamp(v.x, -w / 2 + r, w / 2 - r), clamp(v.y, -h / 2 + r, h / 2 - r), clamp(v.z, -d / 2 + r, d / 2 - r));
    v.sub(c).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    c.addScaledVector(v, r);
    p.setXYZ(i, c.x, c.y, c.z);
  }
  return g;
}
const MIX = [
  0, 0, 2, 2, 2, 4, 4, 4, 9, 9, 9, 9, 15, 15, 15, 20, 20, 20, 20, 22, 22, 22, 12, 12, 19, 19, 16, 3, 3, 6, 1, 1, 11, 21, 13, 7,
  10, 8, 18, 5, 14,
]; // suits and shirts more common than bright tees
export class Arena {
  static async load(gfx, base = './assets/') {
    const T = (n, o) => texLoad(base + 'tex/' + n + '.jpg', o);
    const [cv, cn, sk, pd, wv, le, cr, ca] = await Promise.all([
      T('canvas', { srgb: true, aniso: 16 }),
      T('canvas_n', { aniso: 4 }),
      T('skirt', { srgb: true, aniso: 8, repeat: true }),
      T('pads', { srgb: true, aniso: 8 }),
      T('weave', { repeat: true, aniso: 8 }),
      T('leather', { repeat: true }),
      T('crowd', { srgb: true, aniso: 2 }),
      T('crowd_a', { aniso: 2 }),
    ]);
    return new Arena(gfx, { cv, cn, sk, pd, wv, le, cr, ca });
  }
  constructor(gfx, t) {
    this.g = gfx;
    const S = (this.grp = new THREE.Group());
    this.t = t;
    const Q = gfx.Q,
      add = (geo, mat, ro = 0) => {
        const m = new THREE.Mesh(geo, mat);
        m.frustumCulled = false;
        m.renderOrder = ro;
        geo.boundingSphere = new THREE.Sphere(new V3(), 60);
        S.add(m);
        return m;
      };
    const rng = new Rng(12);
    // canvas with persistent decal layer
    this.dec = new THREE.WebGLRenderTarget(1024, 1024, {
      type: THREE.UnsignedByteType,
      depthBuffer: false,
      generateMipmaps: true,
      minFilter: THREE.LinearMipmapLinearFilter,
      magFilter: THREE.LinearFilter,
    });
    this.decQ = [];
    {
      const g = (this.decG = new THREE.InstancedBufferGeometry());
      g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      this.dA = new THREE.InstancedBufferAttribute(new Float32Array(64 * 4), 4);
      this.dB = new THREE.InstancedBufferAttribute(new Float32Array(64 * 4), 4);
      g.setAttribute('aD', this.dA);
      g.setAttribute('aE', this.dB);
      g.boundingSphere = new THREE.Sphere(new V3(), 9);
      const m = new THREE.Mesh(
        g,
        new THREE.RawShaderMaterial({
          glslVersion: THREE.GLSL3,
          vertexShader: DEC_V,
          fragmentShader: DEC_F,
          depthTest: false,
          depthWrite: false,
          transparent: true,
          side: THREE.DoubleSide,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
          blendSrcAlpha: THREE.OneFactor,
          blendDstAlpha: THREE.OneFactor,
        }),
      );
      m.frustumCulled = false;
      this.decS = new THREE.Scene();
      this.decS.add(m);
    }
    this.clearDecals();
    const A = RING.apron,
      fl = new THREE.BufferGeometry();
    fl.setAttribute('position', new THREE.Float32BufferAttribute([-A, 0, -A, -A, 0, A, A, 0, A, A, 0, -A], 3));
    fl.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
    fl.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 1, 1], 2));
    fl.setIndex([0, 1, 2, 0, 2, 3]);
    add(
      fl,
      gfx.mat(PV, CANVAS_F, {
        tCol: { value: t.cv },
        tNor: { value: t.cn },
        tWeave: { value: t.wv },
        tDecal: { value: this.dec.texture },
      }),
    );
    // props
    const b = new Bld(),
      dk = [0.022, 0.023, 0.027],
      mt = [0.16, 0.165, 0.175],
      F = RING.floor,
      M4 = () => new THREE.Matrix4();
    for (let s = 0; s < 4; s++) {
      const g = new THREE.PlaneGeometry(A * 2, -F - 0.04, 1, 6);
      b.geo(
        g,
        M4()
          .makeRotationY((s * Math.PI) / 2)
          .multiply(M4().makeTranslation(0, F / 2 - 0.02, A - 0.015)),
        [1, 1, 1],
        0.8,
        [1, 0, 0, 0],
      );
      const e = new THREE.CylinderGeometry(0.028, 0.028, A * 2, 8, 1);
      b.geo(
        e,
        M4()
          .makeRotationY((s * Math.PI) / 2)
          .multiply(M4().makeTranslation(0, -0.028, A - 0.012))
          .multiply(M4().makeRotationZ(Math.PI / 2)),
        [0.3, 0.02, 0.025],
        0.6,
        [0, 0, 0, 0],
      );
    }
    [
      [-1, 1, 0],
      [1, -1, 1],
      [-1, -1, 2],
      [1, 1, 3],
    ].forEach(([sx, sz, k]) => {
      const P = RING.post,
        c = k + 1;
      b.tube([sx * P, F, sz * P], [sx * P, 1.5, sz * P], 0.055, [0.05, 0.052, 0.06], 0.35, [0, 0.6, 0, c], 14);
      b.geo(new THREE.SphereGeometry(0.062, 12, 8), M4().makeTranslation(sx * P, 1.5, sz * P), [0.05, 0.052, 0.06], 0.35, [
        0,
        0.6,
        0,
        c,
      ]);
      const g = rbox(0.3, 1.16, 0.15, 0.055),
        uv = g.attributes.uv,
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++)
        uv.setXY(i, (k + clamp(p.getX(i) / 0.3 + 0.5, 0.02, 0.98)) / 4, clamp(p.getY(i) / 1.16 + 0.5, 0.01, 0.99));
      const q = 3.115;
      b.geo(
        g,
        M4()
          .makeRotationY(Math.atan2(-sx, -sz))
          .setPosition(sx * q, 0.84, sz * q),
        [1, 1, 1],
        0.42,
        [2, 0, 0, c],
      );
      for (const y of RING.h) {
        b.tube([sx * P, y, sz * P], [sx * 3.13, y, sz * 3.13], 0.018, mt, 0.3, [0, 0.9, 0, c], 8);
      }
    });
    b.box(0, F - 0.05, 0, 70, 0.1, 70, [0.02, 0.021, 0.026], 0.55, [0, 0, 0, 0]); // floor
    for (const [sx, sz] of [
      [-1, 1],
      [1, -1],
    ])
      for (let i = 0; i < 4; i++)
        b.box(
          sx * (A + 0.2 + i * 0.24),
          F + (1.0 - i * 0.25) / 2,
          sz * (A - 0.55),
          0.26,
          1.0 - i * 0.25,
          0.8,
          [0.05, 0.052, 0.058],
          0.5,
          [0, 0.3, 0, 0],
        );
    for (let s = 0; s < 4; s++) {
      const R = M4().makeRotationY((s * Math.PI) / 2);
      for (const x of [-2.1, 0, 2.1]) {
        b.geo(
          new THREE.BoxGeometry(1.9, 0.74, 0.62),
          R.clone().multiply(M4().makeTranslation(x, F + 0.37, 5.0)),
          [0.03, 0.032, 0.042],
          0.9,
        );
        for (let k = 0; k < 2; k++) {
          const u = x - 0.5 + k + rng.range(-0.1, 0.1);
          b.geo(
            new THREE.BoxGeometry(0.34, 0.22, 0.02),
            R.clone()
              .multiply(M4().makeTranslation(u, F + 0.86, 4.92))
              .multiply(M4().makeRotationX(0.25)),
            [0.03, 0.032, 0.036],
            0.4,
          );
          b.geo(
            new THREE.PlaneGeometry(0.31, 0.19),
            R.clone()
              .multiply(M4().makeTranslation(u, F + 0.864, 4.932))
              .multiply(M4().makeRotationX(0.25)),
            [0.42, 0.62, 1],
            0.4,
            [0, 0, 0.9, 0],
          );
        }
      }
      b.geo(new THREE.BoxGeometry(13.2, 0.92, 0.1), R.clone().multiply(M4().makeTranslation(0, F + 0.46, 6.25)), dk, 0.6);
    }
    // bowl steps
    const rows = Math.round(lerp(14, 26, Q.crowd));
    ((this.rowY = i => F + (i < 4 ? 0.02 * i : 0.1 + (i - 3) * 0.37)), (this.rowD = i => 6.95 + i * 0.84));
    for (let i = 0; i < rows; i++)
      for (let s = 0; s < 4; s++) {
        const d = this.rowD(i),
          y = this.rowY(i);
        b.geo(
          new THREE.BoxGeometry(d * 2 + 1, 0.36, 0.84),
          M4()
            .makeRotationY((s * Math.PI) / 2)
            .multiply(M4().makeTranslation(0, y - 0.18, d + 0.1)),
          [0.016, 0.017, 0.022],
          0.8,
        );
      }
    {
      const y = RIG.y + 0.32,
        tc = [0.09, 0.092, 0.1];
      for (const o of [3.35, 4.0])
        for (let s = 0; s < 4; s++) {
          const c = Math.cos((s * Math.PI) / 2),
            n = Math.sin((s * Math.PI) / 2),
            P = (u, h, d) => [u * c - (o + d) * n, y + h, u * n + (o + d) * c];
          for (const [h, d] of [
            [0, -0.14],
            [0, 0.14],
            [0.28, -0.14],
            [0.28, 0.14],
          ])
            b.tube(P(-o - 0.14, h, d), P(o + 0.14, h, d), 0.022, tc, 0.4, [0, 0.7, 0, 0], 6);
          const N = 12;
          for (let i = 0; i < N; i++) {
            const u0 = -o + (i * 2 * o) / N,
              u1 = u0 + (2 * o) / N;
            b.tube(P(u0, i % 2 ? 0.28 : 0, -0.14), P(u1, i % 2 ? 0 : 0.28, -0.14), 0.011, tc, 0.4, [0, 0.7, 0, 0], 5);
            b.tube(P(u0, i % 2 ? 0.28 : 0, 0.14), P(u1, i % 2 ? 0 : 0.28, 0.14), 0.011, tc, 0.4, [0, 0.7, 0, 0], 5);
          }
        }
      for (const f of RIG.fixtures) {
        if (f.w) {
          const w = f.ang ? f.w * 2 : f.r * 2,
            d = f.ang ? f.r * 2 : f.w * 2;
          b.box(f.x, RIG.y + 0.06, f.z, w + 0.08, 0.1, d + 0.08, [0.03, 0.03, 0.034], 0.5, [0, 0, 0, 0]);
          b.geo(
            new THREE.PlaneGeometry(w, d),
            M4()
              .makeRotationX(Math.PI / 2)
              .setPosition(f.x, RIG.y + 0.005, f.z),
            f.col,
            0.5,
            [0, 0, 7, 0],
          );
        } else {
          b.geo(
            new THREE.CylinderGeometry(f.r * 0.72, f.r * 1.05, 0.3, 14, 1, true),
            M4().makeTranslation(f.x, RIG.y + 0.15, f.z),
            [0.03, 0.03, 0.034],
            0.4,
            [0, 0.4, 0, 0],
          );
          b.geo(
            new THREE.CircleGeometry(f.r, 14),
            M4()
              .makeRotationX(Math.PI / 2)
              .setPosition(f.x, RIG.y + 0.004, f.z),
            f.col,
            0.5,
            [0, 0, f.L * 0.3, 0],
          );
        }
      }
    }
    b.box(0, 9.0, 0, 3.5, 2.3, 3.5, [0.018, 0.018, 0.022], 0.5, [0, 0, 0, 0]);
    this.prop = add(
      b.build(),
      gfx.mat(
        PROP_V,
        PROP_F,
        {
          tSkirt: { value: t.sk },
          tPads: { value: t.pd },
          tMicro: { value: t.le },
          uCorner: { value: new V4(1, 1, 1, 1) },
          uLamp: { value: 1 },
        },
        { side: THREE.DoubleSide, alphaToCoverage: true },
      ),
    );
    // ropes
    {
      const N = 48,
        K = 8,
        p = [],
        ix = [];
      for (let i = 0; i <= N; i++)
        for (let k = 0; k <= K; k++) {
          const a = (k / K) * 6.2831853;
          p.push(i / N, Math.cos(a), Math.sin(a));
        }
      for (let i = 0; i < N; i++)
        for (let k = 0; k < K; k++) {
          const a = i * (K + 1) + k;
          ix.push(a, a + 1, a + K + 1, a + 1, a + K + 2, a + K + 1);
        }
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
      g.setIndex(ix);
      const I = [];
      for (let s = 0; s < 4; s++) for (let r = 0; r < 4; r++) I.push(s, r, RING.h[r], 0.0185);
      g.setAttribute('aI', new THREE.InstancedBufferAttribute(new Float32Array(I), 4));
      this.rope = Array.from({ length: 16 }, () => ({ u: 0.5, d: 0, v: 0, t: 0, y: 0, w: 0, wv: 0 }));
      this.ru = {
        uRope: { value: Array.from({ length: 16 }, () => new V4(0.5, 0, 0, 0)) },
        uSide: { value: new V4(1, 1, 1, 1) },
      };
      add(g, gfx.mat(ROPE_V, ROPE_F, this.ru, { side: THREE.DoubleSide, alphaToCoverage: true }));
    }
    // crowd
    {
      const P = [],
        C = [];
      const put = (x, y, z, yaw, row) => {
        const d = Math.max(Math.abs(x), Math.abs(z));
        P.push(x, y, z, yaw);
        C.push(rng.pick(MIX), rng.next() * 97, 1 / (1 + ((d - 5.0) / 3.4) ** 2), row);
      };
      for (let i = 0; i < rows; i++)
        for (let s = 0; s < 4; s++) {
          const d = this.rowD(i),
            a = (s * Math.PI) / 2,
            sp = lerp(0.8, 0.6, Q.crowd),
            n = Math.floor((d * 2 + 0.4) / sp);
          for (let k = 0; k < n; k++) {
            if (rng.chance(0.045)) continue;
            const u = (k - (n - 1) / 2) * sp + rng.range(-0.07, 0.07);
            if (Math.abs(Math.abs(u) - d * 0.36) < 0.38 && i > 1) continue;
            const v = d + rng.range(-0.08, 0.08);
            put(u * Math.cos(a) + v * Math.sin(a), this.rowY(i), -u * Math.sin(a) + v * Math.cos(a), a + Math.PI, i);
          }
        }
      for (let s = 0; s < 4; s++)
        for (let k = 0; k < 7; k++) {
          const a = (s * Math.PI) / 2,
            u = (k - 3) * 0.98 + rng.range(-0.1, 0.1),
            v = 5.55;
          put(u * Math.cos(a) + v * Math.sin(a), F, -u * Math.sin(a) + v * Math.cos(a), a + Math.PI, -1);
        }
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 1], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(P), 4));
      g.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(C), 4));
      this.nCrowd = P.length / 4;
      this.ex = { value: new V4(0.1, 0, 0, 0.3) };
      add(
        g,
        (this.crowdM = gfx.mat(
          CROWD_V,
          CROWD_F,
          {
            tCrowd: { value: t.cr },
            tCrowdA: { value: t.ca },
            uEx: this.ex,
            uSpill: { value: new V3(1.02, 0.95, 0.85) },
            uWash: { value: new V3(0.04, 0.06, 0.115) },
          },
          { side: THREE.DoubleSide, alphaToCoverage: true },
        )),
      );
      // camera flashes, phone screens
      const gp = [],
        gc = [];
      for (let i = 0; i < 150; i++) {
        const k = rng.int(0, this.nCrowd - 1) * 4,
          y = P[k + 1] + rng.range(1.0, 1.55);
        gp.push(P[k] * 0.985, y, P[k + 2] * 0.985, rng.next());
        if (i < 80) gc.push(26, 28, 32, 1);
        else {
          const q = rng.range(0.25, 0.9);
          gc.push(q * 0.8, q * 0.95, q * 1.2, 0);
        }
      }
      const q = new THREE.InstancedBufferGeometry();
      q.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0.5, -0.5, 0.5, 0.5, -0.5, 0.5], 2));
      q.setIndex([0, 1, 2, 0, 2, 3]);
      q.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(gp), 4));
      q.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(gc), 4));
      add(
        q,
        gfx.mat(GLOW_V, GLOW_F, { uEx: this.ex }, { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
        5,
      );
    }
    // LED ribbons + centre screens
    {
      const c = canvas2d(4096, 128),
        x = c.getContext('2d');
      this.ledC = c;
      this.ledT = canvasTex(c, { srgb: true });
      this.ledT.wrapS = THREE.RepeatWrapping;
      this.led(['LINEAL', 'HALLOWAY', 'NORTHGATE', 'IRONJAW']);
      void x;
      const g = [],
        mk = (w, h, y, z, ry, u) => {
          const q = new THREE.PlaneGeometry(w, h);
          const uv = q.attributes.uv;
          for (let i = 0; i < 4; i++) uv.setX(i, uv.getX(i) * u);
          q.applyMatrix4(
            M4()
              .makeRotationY(ry)
              .multiply(M4().makeTranslation(0, y, z)),
          );
          g.push(q);
        };
      for (let s = 0; s < 4; s++) {
        mk(13.2, 0.62, F + 0.56, 6.19, (s * Math.PI) / 2 + Math.PI * 0, 1);
        const d = this.rowD(rows - 1) + 0.8;
        mk(d * 2, 1.0, this.rowY(rows - 1) + 2.4, d, (s * Math.PI) / 2, 2);
      }
      const merge = a => {
        const p = [],
          n = [],
          u = [],
          ix = [];
        for (const q of a) {
          const o = p.length / 3;
          p.push(...q.attributes.position.array);
          n.push(...q.attributes.normal.array);
          u.push(...q.attributes.uv.array);
          ix.push(...[...q.index.array].map(v => v + o));
        }
        const r = new THREE.BufferGeometry();
        r.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
        r.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3));
        r.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2));
        r.setIndex(ix);
        return r;
      };
      for (const q of g) {
        const u = q.attributes.uv;
        for (let i = 0; i < 4; i++) u.setX(i, -u.getX(i));
      }
      this.ledM = gfx.mat(
        PV,
        LED_F,
        { tLed: { value: this.ledT }, uLed: { value: new V4(0.85, 0.006, 720, 34) } },
        { side: THREE.DoubleSide },
      );
      add(merge(g), this.ledM);
      this.jumC = canvas2d(1024, 640);
      this.jumT = canvasTex(this.jumC, { srgb: true });
      const j = [];
      for (let s = 0; s < 4; s++) {
        const q = new THREE.PlaneGeometry(3.4, 2.12);
        q.applyMatrix4(
          M4()
            .makeRotationY((s * Math.PI) / 2)
            .multiply(M4().makeTranslation(0, 9.0, 1.77)),
        );
        j.push(q);
      }
      add(merge(j), gfx.mat(PV, LED_F, { tLed: { value: this.jumT }, uLed: { value: new V4(1.8, 0, 320, 200) } }));
      this.jumbo({});
    }
    // light shafts
    {
      const a = [],
        bb = [],
        c = [];
      for (let i = 0; i < 12; i++) {
        const s = i % 4,
          u = -2.4 + ((i / 4) | 0) * 2.4,
          k = Math.round(Math.cos((s * Math.PI) / 2)),
          n = Math.round(Math.sin((s * Math.PI) / 2)),
          x = u * k - 3.7 * n,
          z = u * n + 3.7 * k;
        a.push(x, RIG.y, z, i / 12);
        bb.push(x * 0.45, -0.2, z * 0.45, 0);
        c.push(0.75, 0.8, 0.92, 2.1);
      }
      for (let i = 0; i < 12; i++) {
        const s = i % 4,
          u = -4 + ((i / 4) | 0) * 4,
          k = Math.round(Math.cos((s * Math.PI) / 2)),
          n = Math.round(Math.sin((s * Math.PI) / 2)),
          x = u * k - 4.6 * n,
          z = u * n + 4.6 * k;
        a.push(x, RIG.y + 0.6, z, i / 12);
        bb.push(x * 3.2, -1, z * 3.2, 1);
        c.push(...(i % 3 ? [0.25, 0.45, 1.2] : [1.0, 0.42, 0.26]), 1.5);
      }
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0.5, 0, 0.5, 1, -0.5, 1], 2));
      g.setIndex([0, 1, 2, 0, 2, 3]);
      for (const [k, v] of [
        ['aA', a],
        ['aB', bb],
        ['aC', c],
      ])
        g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), 4));
      this.beam = { value: new THREE.Vector2(0.03, 0.035) };
      add(
        g,
        gfx.mat(
          BEAM_V,
          BEAM_F,
          { uBeam: this.beam },
          { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide },
        ),
        4,
      );
    }
    this.excite = 0.12;
    this.stand = 0;
    this.exT = 0.12;
    this.stT = 0;
    gfx.scene.add(S);
  }
  led(words, bg = '#070b14', cols = ['#f2efe6', '#e2342f', '#8fb7ff', '#f0c45a']) {
    const x = this.ledC.getContext('2d');
    x.fillStyle = bg;
    x.fillRect(0, 0, 4096, 128);
    x.textBaseline = 'middle';
    x.textAlign = 'center';
    const n = 8;
    for (let i = 0; i < n; i++) {
      const w = words[i % words.length];
      x.fillStyle = cols[i % cols.length];
      x.font = '400 92px Anton, Impact, sans-serif';
      const W = 4096 / n;
      let s = 92;
      while (x.measureText(w).width > W * 0.86 && s > 20) {
        s -= 4;
        x.font = `400 ${s}px Anton, Impact, sans-serif`;
      }
      x.fillText(w, W * (i + 0.5), 70);
      x.fillStyle = 'rgba(255,255,255,.25)';
      x.fillRect(W * i - 2, 34, 4, 60);
    }
    this.ledT.needsUpdate = true;
  }
  jumbo({ a = 'RED', b = 'BLUE', r = '', t = '', big = 'LINEAL', sub = 'WORLD CHAMPIONSHIP BOXING' }) {
    const x = this.jumC.getContext('2d'),
      W = 1024,
      H = 640;
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a1222');
    g.addColorStop(1, '#04060c');
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    const T = (s, px, y, c, xx = W / 2, mw = 900) => {
      let q = px;
      do {
        x.font = `400 ${q}px Anton, Impact, sans-serif`;
        q -= 4;
      } while (x.measureText(s).width > mw && q > 12);
      x.fillStyle = c;
      x.fillText(s, xx, y);
    };
    if (t) {
      x.fillStyle = '#8e1519';
      x.fillRect(0, 430, W / 2, 210);
      x.fillStyle = '#173a86';
      x.fillRect(W / 2, 430, W / 2, 210);
      T(r, 76, 96, '#f0c45a');
      T(t, 230, 270, '#f6f4ee');
      T(a, 110, 540, '#fff', W / 4, 460);
      T(b, 110, 540, '#fff', W * 0.75, 460);
    } else {
      T(big, 300, 280, '#f6f4ee');
      T(sub, 64, 500, '#f0c45a');
    }
    this.jumT.needsUpdate = true;
  }
  splat(x, z, r, blood, wet, spray = 1) {
    this.decQ.push([x, z, r, Math.random() * 6.28, blood, wet, spray, Math.random()]);
  }
  clearDecals() {
    const r = this.g.r;
    r.setRenderTarget(this.dec);
    r.setClearColor(0, 0);
    r.clear(true, false, false);
    r.setRenderTarget(null);
    this.decQ.length = 0;
  }
  flushDecals() {
    if (!this.decQ.length) return;
    const q = this.decQ.splice(0, 64);
    q.forEach((d, i) => {
      this.dA.setXYZW(i, d[0], d[1], d[2], d[3]);
      this.dB.setXYZW(i, d[4], d[5], d[6], d[7]);
    });
    this.dA.needsUpdate = this.dB.needsUpdate = true;
    this.decG.instanceCount = q.length;
    const r = this.g.r;
    r.setRenderTarget(this.dec);
    r.render(this.decS, this.g.fsCam);
    r.setRenderTarget(null);
  }
  // side 0:+z 1:+x 2:-z 3:-x ; x along the side in metres, depth outward, y contact height
  push(side, u, depth, y, vel = 0) {
    for (let r = 0; r < 4; r++) {
      const R = this.rope[side * 4 + r],
        w = Math.exp(-(((RING.h[r] - y) / 0.42) ** 2));
      if (depth * w > R.t) {
        R.t = depth * w;
        R.u = u;
      }
      R.wv += vel * w * 0.4;
    }
  }
  update(dt, cam, focus) {
    for (let i = 0; i < 16; i++) {
      const R = this.rope[i];
      R.v += ((R.t - R.d) * 420 - R.v * (R.t > 0.01 ? 30 : 9)) * dt;
      R.d = clamp(R.d + R.v * dt, -0.12, 0.62);
      R.wv += (-R.w * 900 - R.wv * 6) * dt;
      R.w = clamp(R.w + R.wv * dt, -0.05, 0.05);
      R.t *= Math.exp(-dt * 26);
      if (R.t < 0.002) R.t = 0;
      this.ru.uRope.value[i].set(R.u, R.d, -Math.abs(R.d) * 0.1, R.w);
    }
    const ex = this.ex.value;
    this.excite += (this.exT - this.excite) * (1 - Math.exp(-dt * (this.exT > this.excite ? 5 : 0.7)));
    this.stand += (this.stT - this.stand) * (1 - Math.exp(-dt * (this.stT > this.stand ? 4 : 0.6)));
    ex.x = this.excite;
    ex.y = this.stand;
    if (cam) {
      const c = cam.position,
        S = this.ru.uSide.value,
        K = this.prop.material.uniforms.uCorner.value,
        f = focus;
      const near = (ox, oz) => c.x * ox + c.z * oz;
      [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ].forEach(([ox, oz], i) => {
        const d = near(ox, oz),
          t = d > RING.rope - 0.25 ? 0.0 : 1;
        const a = S.getComponent(i);
        S.setComponent(i, a + (t - a) * Math.min(1, dt * 8 + (this.cut ? 1 : 0)));
      });
      [
        [-1, 1],
        [1, -1],
        [-1, -1],
        [1, 1],
      ].forEach(([sx, sz], i) => {
        const p = 3.15,
          dx = f.x - c.x,
          dz = f.z - c.z,
          L = Math.hypot(dx, dz) || 1,
          tx = sx * p - c.x,
          tz = sz * p - c.z,
          al = (tx * dx + tz * dz) / L,
          la = Math.abs(tx * dz - tz * dx) / L;
        const t = al > -0.5 && al < L - 0.3 && la < al * 0.55 + 0.5 ? 0 : 1;
        const a = K.getComponent(i);
        K.setComponent(i, a + (t - a) * Math.min(1, dt * 8 + (this.cut ? 1 : 0)));
      });
      this.cut = false;
    }
    this.flushDecals();
  }
}
