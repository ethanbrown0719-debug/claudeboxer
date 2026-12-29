// Player input. Keyboard, touch and gamepads all feed one controller object per human boxer.
import { clamp } from './core.js';
export const MAPS = {
  solo: {
    up: 'KeyW',
    down: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    jab: 'KeyJ',
    cross: 'KeyK',
    lhook: 'KeyU',
    rhook: 'KeyI',
    lupper: 'KeyN',
    rupper: 'KeyM',
    over: 'KeyO',
    body: 'ShiftLeft',
    body2: 'ShiftRight',
    guard: 'Space',
    su: 'ArrowUp',
    sd: 'ArrowDown',
    sl: 'ArrowLeft',
    sr: 'ArrowRight',
  },
  left: {
    up: 'KeyW',
    down: 'KeyS',
    left: 'KeyA',
    right: 'KeyD',
    jab: 'KeyF',
    cross: 'KeyG',
    lhook: 'KeyR',
    rhook: 'KeyT',
    lupper: 'KeyV',
    rupper: 'KeyB',
    over: 'KeyY',
    body: 'ShiftLeft',
    guard: 'Space',
  },
  right: {
    up: 'ArrowUp',
    down: 'ArrowDown',
    left: 'ArrowLeft',
    right: 'ArrowRight',
    jab: 'KeyK',
    cross: 'KeyL',
    lhook: 'KeyI',
    rhook: 'KeyO',
    lupper: 'Comma',
    rupper: 'Period',
    over: 'KeyP',
    body: 'Slash',
    guard: 'ShiftRight',
  },
};
export const PUNCHES = ['jab', 'cross', 'lhook', 'rhook', 'lupper', 'rupper', 'over'];
const NAMES = {
  Space: 'Space',
  ShiftLeft: 'Left Shift',
  ShiftRight: 'Right Shift',
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Comma: ',',
  Period: '.',
  Slash: '/',
};
export const keyName = c => NAMES[c] || c.replace('Key', '').replace('Digit', '');
export class Human {
  constructor(input, map) {
    this.in = input;
    this.map = map;
    this.touch = null;
    this.pad = -1;
    this.tap = {};
    this.q = [];
    this.pb = [];
    this.lx = 0;
    this.ly = 0;
  }
  key(k) {
    const c = this.map[k];
    return !!c && this.in.keys.has(c);
  }
  press(type, held, body) {
    const p = { type, held, body, t: performance.now(), sent: null };
    this.q.push(p);
    if (this.q.length > 3) this.q.shift();
    return p;
  }
  onKey(code) {
    for (const t of PUNCHES)
      if (this.map[t] === code) {
        this.press(t, () => this.in.keys.has(code), this.key('body') || this.key('body2') ? 1 : 0);
        return true;
      }
    for (const d of ['up', 'down', 'left', 'right'])
      if (this.map[d] === code) {
        const n = performance.now();
        if (n - (this.tap[d] || 0) < 260) {
          this.step = d;
          this.tap[d] = 0;
        } else this.tap[d] = n;
        return true;
      }
    return Object.values(this.map).includes(code);
  }
  readPad() {
    if (this.pad < 0 || !navigator.getGamepads) return null;
    const g = navigator.getGamepads()[this.pad];
    if (!g || !g.connected) return null;
    const dz = v => (Math.abs(v) < 0.18 ? 0 : (v - Math.sign(v) * 0.18) / 0.82),
      b = i => !!g.buttons[i] && (g.buttons[i].pressed || g.buttons[i].value > 0.35);
    const M = [
      [2, 'jab'],
      [3, 'cross'],
      [0, 'lhook'],
      [1, 'rhook'],
      [4, 'lupper'],
      [5, 'rupper'],
      [11, 'over'],
    ];
    const low = b(6);
    for (const [i, t] of M) {
      if (b(i) && !this.pb[i])
        this.press(
          t,
          () => {
            const q = navigator.getGamepads()[this.pad];
            return !!(q && q.buttons[i] && q.buttons[i].pressed);
          },
          low ? 1 : 0,
        );
      this.pb[i] = b(i);
    }
    return { mx: dz(g.axes[0] || 0), my: -dz(g.axes[1] || 0), lx: -dz(g.axes[2] || 0), ly: dz(g.axes[3] || 0), guard: b(7), low };
  }
  clear() {
    this.q.length = 0;
    this.step = null;
  }
  apply(f, D, bout) {
    const c = f.cmd,
      T = this.touch,
      P = this.readPad();
    let mx = (this.key('right') ? 1 : 0) - (this.key('left') ? 1 : 0),
      my = (this.key('up') ? 1 : 0) - (this.key('down') ? 1 : 0),
      lx = (this.key('sl') ? 1 : 0) - (this.key('sr') ? 1 : 0),
      ly = (this.key('sd') ? 1 : 0) - (this.key('su') ? 1 : 0),
      guard = this.key('guard'),
      low = this.key('body') || this.key('body2');
    if (!this.map.su && guard && (mx || my)) {
      lx = -mx;
      ly = -my;
      mx = my = 0;
    } // shared keyboard: guard + direction slips
    if (T) {
      mx += T.mx;
      my += T.my;
      lx += T.lx;
      ly += T.ly;
      guard = guard || T.guard;
    }
    if (P) {
      mx += P.mx;
      my += P.my;
      lx += P.lx;
      ly += P.ly;
      guard = guard || P.guard;
      low = low || P.low;
    }
    const l = Math.hypot(mx, my);
    if (l > 1) {
      mx /= l;
      my /= l;
    }
    const ax = D.dirX,
      az = D.dirZ,
      rx = az,
      rz = -ax,
      fx = -ax,
      fz = -az;
    c.mx = rx * mx + fx * my;
    c.mz = rz * mx + fz * my;
    c.lean[0] = clamp(lx, -1, 1);
    c.lean[1] = clamp(ly, -1, 1);
    c.block = guard ? 1 : 0;
    c.low = low ? 1 : 0;
    if (this.step) {
      const s = this.step;
      this.step = null;
      if (f.state === 'fight' && f.sta > 8) {
        const a = s === 'right' ? [rx, rz] : s === 'left' ? [-rx, -rz] : s === 'up' ? [fx, fz] : [-fx, -fz],
          v = 2.5;
        f.dash = { x: a[0] * v, z: a[1] * v, t: 0.17 };
        f.sta -= 1.6;
      }
    }
    const now = performance.now();
    while (this.q.length) {
      const p = this.q.shift();
      if (now - p.t > 400) continue;
      if (bout.phase === 'count') {
        bout.push(f.i);
        continue;
      }
      p.sent = f.throwP ? f.throwP(p.type, p.body, p.held) : f.throw(p.type, p.body, p.held);
    }
  }
}
export class Input {
  constructor() {
    this.keys = new Set();
    this.humans = [];
    this.onAny = null;
    this.onPause = null;
    this.enabled = false;
    this.last = 'key';
    this.onDevice = null;
    addEventListener('keydown', e => {
      if (e.repeat) {
        if (this.enabled && this.used(e.code)) e.preventDefault();
        return;
      }
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      this.keys.add(e.code);
      this.dev('key');
      if (this.onAny && this.onAny(e)) {
        e.preventDefault();
        return;
      }
      if (!this.enabled) return;
      if (e.code === 'Escape' || (e.code === 'KeyP' && !this.used('KeyP'))) {
        this.onPause && this.onPause();
        e.preventDefault();
        return;
      }
      let u = false;
      for (const h of this.humans) u = h.onKey(e.code) || u;
      if (u) e.preventDefault();
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    addEventListener('gamepadconnected', e => {
      this.pads = this.pads || [];
      if (!this.pads.includes(e.gamepad.index)) this.pads.push(e.gamepad.index);
      this.assign();
    });
    addEventListener('gamepaddisconnected', e => {
      this.pads = (this.pads || []).filter(i => i !== e.gamepad.index);
      this.assign();
    });
    this.pads = [];
    this.menuB = [];
  }
  dev(d) {
    if (d !== this.last) {
      this.last = d;
      this.onDevice && this.onDevice(d);
    }
  }
  used(code) {
    return this.humans.some(h => Object.values(h.map).includes(code));
  }
  set(humans) {
    this.humans = humans.filter(Boolean);
    this.assign();
    this.keys.clear();
  }
  assign() {
    const H = this.humans;
    H.forEach(h => {
      h.pad = -1;
    });
    if (H.length === 1) H[0].pad = this.pads[0] ?? -1;
    else if (H.length === 2) {
      if (this.pads.length >= 2) {
        H[0].pad = this.pads[0];
        H[1].pad = this.pads[1];
      } else if (this.pads.length === 1) H[1].pad = this.pads[0];
    }
  }
  menuPad() {
    // edge-triggered menu events from the first gamepad
    const out = [];
    if (!navigator.getGamepads) return out;
    const g = navigator.getGamepads()[this.pads[0] ?? 0];
    if (!g) return out;
    const now = {
      up: g.buttons[12]?.pressed || g.axes[1] < -0.6,
      down: g.buttons[13]?.pressed || g.axes[1] > 0.6,
      left: g.buttons[14]?.pressed || g.axes[0] < -0.6,
      right: g.buttons[15]?.pressed || g.axes[0] > 0.6,
      ok: g.buttons[0]?.pressed,
      back: g.buttons[1]?.pressed,
      start: g.buttons[9]?.pressed,
    };
    for (const k in now) {
      if (now[k] && !this.menuB[k]) out.push(k);
      this.menuB[k] = now[k];
    }
    return out;
  }
}
// ---- touch controls: floating stick, punch buttons in two columns (lead / rear), and a guard that is also the slip stick
const BTN = [
  ['lhook', 'Hook'],
  ['rhook', 'Hook'],
  ['jab', 'Jab'],
  ['cross', 'Cross'],
  ['lupper', 'Upper'],
  ['rupper', 'Upper'],
];
export class Touch {
  constructor(root, human) {
    this.h = human;
    this.root = root;
    this.mx = this.my = this.lx = this.ly = 0;
    this.guard = false;
    human.touch = this;
    root.innerHTML = `<div class="t-zone" aria-hidden="true"><div class="t-stick"><i></i></div></div><div class="t-pad"><div class="t-guard" role="button" aria-label="Guard. Drag to slip or duck"><i></i><b>Guard</b></div><div class="t-grid">${BTN.map(([k, n], i) => `<div class="t-b ${i % 2 ? 'r' : 'l'}" data-p="${k}" role="button" aria-label="${(i % 2 ? 'Rear ' : 'Lead ') + n}"><b>${n}</b></div>`).join('')}</div></div>`;
    const Z = root.querySelector('.t-zone'),
      S = root.querySelector('.t-stick'),
      K = S.firstElementChild,
      G = root.querySelector('.t-guard'),
      GK = G.firstElementChild;
    const R = 52;
    let sid = null,
      ox = 0,
      oy = 0,
      last = 0;
    const cap = (el, e) => {
      try {
        el.setPointerCapture(e.pointerId);
      } catch {}
    };
    Z.addEventListener('pointerdown', e => {
      if (sid !== null) return;
      e.preventDefault();
      sid = e.pointerId;
      cap(Z, e);
      const r = Z.getBoundingClientRect();
      ox = clamp(e.clientX - r.left, R + 6, r.width - R - 6);
      oy = clamp(e.clientY - r.top, R + 6, r.height - R - 6);
      S.style.transform = `translate(${ox}px,${oy}px)`;
      S.classList.add('on');
      this.sr = r;
      mv(e);
      const n = performance.now();
      if (n - last < 280) this.dbl = true;
      last = n;
    });
    const mv = e => {
      const r = this.sr;
      let x = e.clientX - r.left - ox,
        y = e.clientY - r.top - oy;
      const l = Math.hypot(x, y),
        m = Math.min(1, l / R);
      if (l > R) {
        x *= R / l;
        y *= R / l;
      }
      K.style.transform = `translate(${x}px,${y}px)`;
      const d = m < 0.16 ? 0 : (m - 0.16) / 0.84;
      this.mx = l ? (x / Math.max(1, Math.hypot(x, y))) * d : 0;
      this.my = l ? (-y / Math.max(1, Math.hypot(x, y))) * d : 0;
      if (this.dbl && m > 0.55) {
        this.dbl = false;
        const a = Math.abs(this.mx) > Math.abs(this.my) ? (this.mx > 0 ? 'right' : 'left') : this.my > 0 ? 'up' : 'down';
        this.h.step = a;
      }
    };
    Z.addEventListener('pointermove', e => {
      if (e.pointerId === sid) mv(e);
    });
    const end = e => {
      if (e.pointerId !== sid) return;
      sid = null;
      this.dbl = false;
      this.mx = this.my = 0;
      K.style.transform = '';
      S.classList.remove('on');
      S.style.transform = '';
    };
    Z.addEventListener('pointerup', end);
    Z.addEventListener('pointercancel', end);
    let gid = null,
      gx = 0,
      gy = 0;
    G.addEventListener('pointerdown', e => {
      if (gid !== null) return;
      e.preventDefault();
      gid = e.pointerId;
      cap(G, e);
      gx = e.clientX;
      gy = e.clientY;
      this.guard = true;
      G.classList.add('on');
    });
    G.addEventListener('pointermove', e => {
      if (e.pointerId !== gid) return;
      let x = e.clientX - gx,
        y = e.clientY - gy;
      const l = Math.hypot(x, y),
        m = Math.min(1, l / 44);
      if (l > 44) {
        x *= 44 / l;
        y *= 44 / l;
      }
      GK.style.transform = `translate(${x * 0.6}px,${y * 0.6}px)`;
      const d = m < 0.28 ? 0 : 1;
      this.lx = d ? (-x / 44) * 1.15 : 0;
      this.ly = d ? (y / 44) * 1.15 : 0;
    });
    const ge = e => {
      if (e.pointerId !== gid) return;
      gid = null;
      this.guard = false;
      this.lx = this.ly = 0;
      GK.style.transform = '';
      G.classList.remove('on');
    };
    G.addEventListener('pointerup', ge);
    G.addEventListener('pointercancel', ge);
    root.querySelectorAll('.t-b').forEach(b => {
      let id = null,
        y0 = 0,
        p = null;
      b.addEventListener('pointerdown', e => {
        if (id !== null) return;
        e.preventDefault();
        id = e.pointerId;
        cap(b, e);
        y0 = e.clientY;
        b.classList.add('on');
        p = this.h.press(b.dataset.p, () => id !== null, 0);
      });
      b.addEventListener('pointermove', e => {
        if (e.pointerId !== id || !p || p.low) return;
        if (y0 - e.clientY > 18 && p.type === 'cross') {
          p.low = 1;
          p.type = 'over';
          if (p.sent && p.sent.toOver) p.sent.toOver();
        } else if (e.clientY - y0 > 16) {
          p.low = 1;
          p.body = 1;
          b.classList.add('low');
          if (p.sent && p.sent.toBody) p.sent.toBody();
        }
      });
      const up = e => {
        if (e.pointerId !== id) return;
        id = null;
        p = null;
        b.classList.remove('on', 'low');
      };
      b.addEventListener('pointerup', up);
      b.addEventListener('pointercancel', up);
    });
    root.addEventListener('contextmenu', e => e.preventDefault());
  }
  show(v) {
    this.root.hidden = !v;
    if (!v) {
      this.mx = this.my = this.lx = this.ly = 0;
      this.guard = false;
    }
  }
}
