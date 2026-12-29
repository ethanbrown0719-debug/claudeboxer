// Render pose only. A rotation about the line between the shoulder and
// the scored glove centre preserves both limb lengths and the contact point.
import { smooth, clamp } from './core.js';
import { Skeleton, app, sub, add, nrm, len, dot, mad, cross, axisRot, mul, set } from './rig.js';
import { PUNCH } from './anim.js';

const vec = () => new Float32Array(3);

export class ArmView {
  constructor(source) {
    this.pose = new Skeleton(source.h0, source.k);
    this.angles = new Float32Array(2);
    this.axis = vec();
    this.radial = vec();
    this.pole = vec();
    this.side = vec();
    this.r = new Float32Array(9);
  }

  // Physical left/right, independent of stance. Capture these two angles
  // alongside the original bones so replays never depend on a live punch.
  sample(m, out = this.angles, offset = 0) {
    out[offset] = out[offset + 1] = 0;
    if (m.rag?.on || m.ragW > 0 || m.poseW >= 1) return out;
    for (let h = 0; h < 2; h++) {
      const H = m.hand[h], a = H.a;
      const hook = a === PUNCH.lhook || a === PUNCH.rhook;
      if (!hook && a !== PUNCH.lupper && a !== PUNCH.rupper) continue;
      const t = H.t / H.ts, drive = t / a.th;
      const weight = smooth(.18, .77, drive) * (1 - smooth(.065, a.tr * .89, t - a.th)) *
        H.w * (1 - m.poseW);
      if (!weight) continue;
      const i = m.m > 0 ? h : 1 - h, u = i ? 15 : 7;
      const { axis, radial, pole, side } = this;
      const S = m.S, shoulder = S.pw[u];
      sub(axis, m.glove(axis, h), shoulder);
      if (len(axis) < .055 * S.k) continue;
      nrm(axis);
      sub(radial, S.pw[u + 1], shoulder);
      mad(radial, radial, axis, -dot(radial, axis));
      if (len(radial) < .001) continue;
      nrm(radial);

      // Unwind the elbow away from the opponent. Roll a hook out to
      // the side late, keeping the elbow just below the knuckles.
      // On an uppercut, keep it low and nearer the ribs through the rise.
      const lift = smooth(.51, .97, drive);
      const c = Math.cos(m.root.yaw), s = Math.sin(m.root.yaw);
      const across = (i ? 1 : -1) * (c * axis[0] - s * axis[2]);
      const inside = hook ? smooth(.10, .64, across) : 0;
      // At clinch distance the rear shoulder can turn underneath the
      // target. Let the forearm cross instead of pointing back at the face.
      const folded = inside * (1 - smooth(.51, .82, s * axis[0] + c * axis[2]));
      const outward = (i ? -1 : 1) * (hook ? .68 + .32 * lift : .20 - .29 * lift);
      const down = hook ? .95 - .86 * lift + .15 * inside - .35 * folded + (H.body ? .32 : 0) : 1;
      const back = hook ? .80 - .31 * inside + .12 * folded : .57;
      set(pole, c * outward - s * back, -down, -s * outward - c * back);
      mad(pole, pole, axis, -dot(pole, axis));
      const influence = smooth(.08, .45, len(pole));
      nrm(pole);
      cross(side, radial, pole);
      const cos = dot(radial, pole);
      const angle = Math.atan2(dot(axis, side), cos);
      // Keep the correction continuous across a nearly reversed bend plane.
      out[offset + i] = clamp(angle, -2.20, 2.20) * weight * influence * smooth(-1, -.994, cos);
    }
    return out;
  }

  update(m, angles = this.sample(m)) {
    const S = m.S;
    if (!angles[0] && !angles[1]) return S;
    const { pose: view, axis, r, radial } = this;
    for (let b = 0; b < S.pw.length; b++) {
      view.Rw[b].set(S.Rw[b]);
      view.pw[b].set(S.pw[b]);
    }
    for (let i = 0; i < 2; i++) {
      if (!angles[i]) continue;
      const u = i ? 15 : 7, origin = S.pw[u];
      const hand = m.m > 0 ? i : 1 - i;
      sub(axis, m.glove(axis, hand), origin);
      if (len(axis) < .001) continue;
      axisRot(r, nrm(axis), angles[i]);
      for (let b = u; b <= u + 2; b++) {
        mul(view.Rw[b], r, S.Rw[b]);
        sub(radial, S.pw[b], origin);
        app(radial, r, radial);
        add(view.pw[b], origin, radial);
      }
      mul(view.Rw[22 + i], r, S.Rw[22 + i]);
    }
    view.pack();
    return view;
  }
}
