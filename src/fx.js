// Sweat, blood and spit: ballistic droplets drawn as stretched, lit streaks; landing ones stain the canvas.
import { THREE, Rng } from './core.js';
import { HEAD, LIGHT, FOG } from './glsl.js';
const N = 640;
const VS = `precision highp float; in vec2 position; in vec4 aP,aV; uniform mat4 viewMatrix,projectionMatrix; uniform vec3 cameraPosition; uniform float uPx; out vec2 q; out vec3 vP; out vec2 vK; void main(){ vec3 p=aP.xyz; float s=aP.w; if(s<=0.){ gl_Position=vec4(2.,2.,2.,1.); return; } vec3 V=normalize(cameraPosition-p); float k=aV.w; float sp=length(aV.xyz); vec3 d=sp>.01?aV.xyz/sp:vec3(0,1,0); vec3 sd=normalize(cross(d,V)); vec3 up=k>1.5?normalize(cross(V,sd)):d; float dist=length(cameraPosition-p); float mn=dist*uPx*.75; float w=max(s,mn); float al=min(1.,s/mn); float L=k>1.5?w:w+min(sp*.0085,.055); p+=sd*position.x*w+up*position.y*L; q=position; vP=p; vK=vec2(k,al*al); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
const FS =
  HEAD +
  LIGHT +
  FOG +
  `in vec2 q; in vec3 vP; in vec2 vK; out vec4 o; uniform vec3 cameraPosition; void main(){ float r=dot(q,q); if(r>1.)discard; vec3 V=normalize(cameraPosition-vP); if(vK.x>1.5){ float a=pow(1.-r,2.)*.045*vK.y; vec3 E=(uKeyC*.35+uFilC*.2+uRimC*.35)/PI*.35; o=vec4(E*a,a*.35); return; } float z=sqrt(1.-r); vec3 N=normalize(vec3(q.x,q.y,z)); vec3 S=normalize(cross(vec3(0,1,0),V)),U=cross(V,S); vec3 n=S*N.x+U*N.y+V*N.z; float f=.03+.97*pow(1.-max(dot(n,V),0.),5.); vec3 sp=rigRad(vP,reflect(-V,n),.05)*(f+.05); vec3 E=(uKeyC*(.35+.65*max(dot(n,uKeyD),0.))+uFilC*.4+uRimC*.5)/PI; float bl=vK.x; vec3 c=mix(E*vec3(.16,.17,.18),E*vec3(.22,.010,.008),bl); float a=mix(.42,.92,bl)*smoothstep(1.,.55,r)*vK.y; o=vec4((c*mix(.6,1.,bl)+sp*1.1)*a,a); }`;
export class Fx {
  constructor(gfx, arena) {
    this.g = gfx;
    this.ar = arena;
    this.p = new Float32Array(N * 4);
    this.v = new Float32Array(N * 4);
    this.life = new Float32Array(N);
    this.i = 0;
    this.rng = new Rng(44);
    this.n = 0;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.aP = new THREE.InstancedBufferAttribute(this.p, 4);
    this.aV = new THREE.InstancedBufferAttribute(this.v, 4);
    this.aP.setUsage(THREE.DynamicDrawUsage);
    this.aV.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aP', this.aP);
    g.setAttribute('aV', this.aV);
    g.instanceCount = N;
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 60);
    this.u = { uPx: { value: 0.001 } };
    const m = gfx.mat(VS, FS, this.u, { transparent: true, depthWrite: false, side: THREE.DoubleSide });
    m.blending = THREE.CustomBlending;
    m.blendSrc = THREE.OneFactor;
    m.blendDst = THREE.OneMinusSrcAlphaFactor;
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 5;
    gfx.scene.add(this.mesh);
  }
  add(x, y, z, vx, vy, vz, s, k, life = 2.5) {
    const i = (this.i = (this.i + 1) % N),
      o = i * 4;
    this.p[o] = x;
    this.p[o + 1] = y;
    this.p[o + 2] = z;
    this.p[o + 3] = s;
    this.v[o] = vx;
    this.v[o + 1] = vy;
    this.v[o + 2] = vz;
    this.v[o + 3] = k;
    this.life[i] = life;
  }
  // spray off a head: p contact, d travel direction of the glove
  hit(p, d, str, wet, blood) {
    const r = this.rng,
      n = Math.round(clampN(10 + str * 52 * wet, 0, 90));
    for (let i = 0; i < n; i++) {
      const sp = r.range(0.5, 1) ** 2 * (2.0 + 3.4 * str),
        a = r.gauss() * 0.52,
        b = r.gauss() * 0.45 + 0.22,
        vx = d[0] + a * d[2] + r.gauss() * 0.22,
        vz = d[2] - a * d[0] + r.gauss() * 0.22,
        l = Math.hypot(vx, d[1] + b, vz) || 1;
      this.add(
        p[0] + r.gauss() * 0.035,
        p[1] + 0.02 + r.gauss() * 0.045,
        p[2] + r.gauss() * 0.035,
        (vx / l) * sp,
        ((d[1] * 0.6 + b) / l) * sp + 0.5,
        (vz / l) * sp,
        r.range(0.0011, 0.0034) * (1 + 0.3 * str),
        0,
      );
    }
    if (str > 0.7)
      for (let i = 0; i < 5; i++)
        this.add(
          p[0],
          p[1] + 0.02,
          p[2],
          d[0] * r.range(0.4, 1.4) + r.gauss() * 0.3,
          r.range(0.1, 0.6),
          d[2] * r.range(0.4, 1.4) + r.gauss() * 0.3,
          r.range(0.05, 0.1) * str,
          2,
          0.22,
        );
    if (blood > 0) {
      const m = Math.round(blood * (8 + str * 26));
      for (let i = 0; i < m; i++) {
        const sp = r.range(0.4, 1) * (1.6 + 2.6 * str);
        this.add(
          p[0] + r.gauss() * 0.025,
          p[1] + r.gauss() * 0.03,
          p[2] + r.gauss() * 0.025,
          d[0] * sp + r.gauss() * 0.7,
          r.range(0.2, 1.7),
          d[2] * sp + r.gauss() * 0.7,
          r.range(0.0014, 0.0042),
          1,
        );
      }
    }
  }
  drip(p, k) {
    const r = this.rng;
    this.add(
      p[0] + r.gauss() * 0.01,
      p[1],
      p[2] + r.gauss() * 0.01,
      r.gauss() * 0.1,
      0,
      r.gauss() * 0.1,
      r.range(0.0018, 0.0032),
      k,
    );
  }
  step(dt) {
    const p = this.p,
      v = this.v,
      L = this.life;
    let n = 0;
    for (let i = 0; i < N; i++) {
      const o = i * 4;
      if (p[o + 3] <= 0) continue;
      L[i] -= dt;
      const k = v[o + 3];
      if (L[i] <= 0) {
        p[o + 3] = 0;
        continue;
      }
      n++;
      if (k > 1.5) {
        const d = Math.exp(-dt * 6);
        v[o] *= d;
        v[o + 1] *= d;
        v[o + 2] *= d;
        p[o + 3] += dt * 0.35;
      } else {
        const s = Math.hypot(v[o], v[o + 1], v[o + 2]),
          d = 1 / (1 + dt * (0.35 + s * 0.1));
        v[o] *= d;
        v[o + 1] = v[o + 1] * d - 9.81 * dt;
        v[o + 2] *= d;
      }
      p[o] += v[o] * dt;
      p[o + 1] += v[o + 1] * dt;
      p[o + 2] += v[o + 2] * dt;
      if (p[o + 1] < 0.004 && k < 1.5) {
        if (Math.abs(p[o]) < 3.6 && Math.abs(p[o + 2]) < 3.6) {
          if (k > 0.5) this.ar && this.ar.splat(p[o], p[o + 2], p[o + 3] * this.rng.range(4.5, 9), 0.85, 0.3, 1);
          else if (this.rng.chance(0.3)) this.ar && this.ar.splat(p[o], p[o + 2], p[o + 3] * this.rng.range(5, 9), 0, 0.55, 1);
        }
        p[o + 3] = 0;
      }
    }
    this.n = n;
    this.mesh.visible = n > 0;
    if (n || this.was) {
      this.aP.needsUpdate = this.aV.needsUpdate = true;
    }
    this.was = n > 0;
    const c = this.g.cam;
    this.u.uPx.value = (2 * Math.tan((c.fov * Math.PI) / 360)) / Math.max(200, this.g.h || 700);
  }
  clear() {
    this.p.fill(0);
    this.aP.needsUpdate = true;
  }
}
const clampN = (x, a, b) => Math.max(a, Math.min(b, x));
