// Training camp: a sparring partner that does what the lesson needs, and the list of lessons.
import { clamp, Rng } from './core.js';
export class Partner {
  // same interface as an opponent brain
  constructor(me, opp) {
    this.me = me;
    this.op = opp;
    this.mode = 'stand';
    this.t = 0;
    this.next = 1.4;
    this.r = new Rng(21);
    this.circ = 1;
    this.ct = 2;
  }
  step(dt) {
    const me = this.me,
      op = this.op,
      c = me.cmd;
    this.t += dt;
    if (me.state !== 'fight') {
      c.mx = c.mz = c.block = 0;
      return;
    }
    const dx = op.root.x - me.root.x,
      dz = op.root.z - me.root.z,
      d = Math.hypot(dx, dz) || 1,
      fx = dx / d,
      fz = dz / d;
    this.ct -= dt;
    if (this.ct < 0) {
      this.ct = this.r.range(1.6, 3.4);
      this.circ *= -1;
    }
    const want = this.mode === 'throw' ? 1.08 : this.mode === 'inside' ? 0.9 : 1.14;
    let f = clamp((d - want) * 2.2, -0.3, 1);
    if (Math.abs(d - want) < 0.12) f = 0;
    /* he gives ground slowly, so stepping in always works */ const lat =
      this.circ * (this.mode === 'throw' ? 0.12 : this.mode === 'inside' ? 0.1 : 0.22);
    c.mx = fx * f + fz * lat - me.root.x * 0.12;
    c.mz = fz * f - fx * lat - me.root.z * 0.12;
    c.block = 0;
    c.low = 0;
    c.lean[0] = Math.sin(this.t * 1.9) * 0.12;
    c.lean[1] = 0;
    me.mo.setBase(this.mode === 'throw' ? 'guard' : this.low ? 'openLow' : 'open', 0.4);
    if (this.mode === 'throw') {
      this.next -= dt;
      if (this.next <= 0 && d < 1.45) {
        this.next = this.r.range(1.5, 2.3);
        me.throw(this.r.pick(['jab', 'jab', 'cross', 'lhook']), 0, null);
      }
    }
    // nobody gets hurt in camp
    for (const b of [me, op]) {
      b.head = Math.max(b.head, 70);
      b.body = Math.max(b.body, 70);
      b.stun = Math.min(b.stun, 10);
      b.cap = 100;
      b.cuts.L = b.cuts.R = 0;
      b.sw.L = Math.min(b.sw.L, 0.15);
      b.sw.R = Math.min(b.sw.R, 0.15);
      b.sw.M = 0;
      b.nose = 0;
    }
    if (op.sta < 45) op.sta = 45;
  }
}
// need: how many, mode: what the partner does, on(event name, event, lesson state) -> progress to add
export const LESSONS = [
  {
    id: 'move',
    title: 'Footwork',
    need: 3,
    mode: 'stand',
    text: {
      key: 'Move with {up} {left} {down} {right}. Tap a direction twice to dart that way.',
      touch: 'Drag the left side of the screen to move. Tap twice and drag to dart.',
      pad: 'Move with the left stick.',
    },
    tick: (g, dt) => (Math.hypot(...g.f[0].vel) > 0.35 ? dt : 0),
  },
  {
    id: 'jab',
    title: 'The jab',
    need: 4,
    mode: 'stand',
    text: {
      key: 'Land four jabs with {jab}. Step in behind it.',
      touch: 'Land four jabs. Step in behind them.',
      pad: 'Land four jabs with X.',
    },
    on: (n, e) => (n === 'hit' && e.by.i === 0 && e.type === 'jab' ? 1 : 0),
  },
  {
    id: 'one-two',
    title: 'The one-two',
    need: 3,
    mode: 'stand',
    text: {
      key: 'Jab then cross: {jab} then {cross}. Three clean ones.',
      touch: 'Jab, then cross, without a pause. Three clean ones.',
      pad: 'X then Y, without a pause. Three clean ones.',
    },
    on: (n, e, s) => {
      if (n === 'throw' && e.by.i === 0) {
        s.p = s.t - s.at < 1.1 ? s.l : '';
        s.l = e.type;
        s.at = s.t;
      }
      return n === 'hit' && e.by.i === 0 && e.type === 'cross' && s.p === 'jab' ? 1 : 0;
    },
  },
  {
    id: 'short',
    title: 'Hooks and uppercuts',
    need: 4,
    mode: 'inside',
    text: {
      key: 'Get close. Hooks are {lhook} and {rhook}, uppercuts {lupper} and {rupper}. Land four.',
      touch: 'Get close and land four hooks or uppercuts.',
      pad: 'Get close. Hooks are A and B, uppercuts the shoulder buttons. Land four.',
    },
    on: (n, e) => (n === 'hit' && e.by.i === 0 && /hook|upper/.test(e.type) ? 1 : 0),
  },
  {
    id: 'body',
    title: 'To the body',
    need: 3,
    mode: 'inside',
    text: {
      key: 'Hold {body} while you punch to go downstairs. Land three.',
      touch: 'Swipe down on a punch button to go to the body. Land three.',
      pad: 'Hold the left trigger while you punch. Land three.',
    },
    on: (n, e) => (n === 'hit' && e.by.i === 0 && e.where !== 'head' ? 1 : 0),
  },
  {
    id: 'load',
    title: 'Sit down on it',
    need: 2,
    mode: 'stand',
    text: {
      key: 'Hold a punch key for half a second to load it up. Land two.',
      touch: 'Hold a punch button for half a second to load it up. Land two.',
      pad: 'Hold a punch button to load it up. Land two.',
    },
    on: (n, e) => (n === 'hit' && e.by.i === 0 && e.power > 0.45 ? 1 : 0),
  },
  {
    id: 'guard',
    title: 'Guard',
    need: 4,
    mode: 'throw',
    text: {
      key: 'Hold {guard} to keep your hands up. Block four punches.',
      touch: 'Hold Guard to keep your hands up. Block four punches.',
      pad: 'Hold the right trigger. Block four punches.',
    },
    on: (n, e) => (n === 'block' && e.on.i === 0 ? 1 : 0),
  },
  {
    id: 'slip',
    title: 'Make him miss',
    need: 3,
    mode: 'throw',
    text: {
      key: 'Slip and duck with {su} {sl} {sd} {sr} as the punch comes. Three misses.',
      touch: 'Hold Guard and drag to slip, duck or pull back as the punch comes. Three misses.',
      pad: 'Slip and duck with the right stick. Three misses.',
    },
    on: (n, e) => (n === 'miss' && e.on.i === 0 && e.dodged ? 1 : 0),
  },
  {
    id: 'counter',
    title: 'Make him pay',
    need: 2,
    mode: 'throw',
    text: {
      key: 'Slip, then punch straight back while he is open. Land two counters.',
      touch: 'Slip, then punch straight back while he is open. Land two counters.',
      pad: 'Slip, then punch straight back. Land two counters.',
    },
    on: (n, e) => (n === 'hit' && e.by.i === 0 && e.counter ? 1 : 0),
  },
  {
    id: 'free',
    title: 'Open sparring',
    need: Infinity,
    mode: 'mix',
    text: {
      key: 'That is everything. Keep working, or leave camp from the pause menu.',
      touch: 'That is everything. Keep working, or leave camp from the pause menu.',
      pad: 'That is everything. Keep working, or press Start to leave camp.',
    },
  },
];
export class Camp {
  constructor(ui, onStep) {
    this.ui = ui;
    this.i = 0;
    this.n = 0;
    this.s = { t: 0, at: -9 };
    this.wait = 0;
    this.onStep = onStep;
  }
  get l() {
    return LESSONS[this.i];
  }
  start(G, partner) {
    this.G = G;
    this.p = partner;
    this.go(0);
  }
  go(i) {
    this.i = clamp(i, 0, LESSONS.length - 1);
    this.n = 0;
    this.s = { t: 0, at: -9 };
    this.wait = 0;
    this.p.mode = this.l.mode === 'mix' ? 'throw' : this.l.mode;
    this.p.low = this.l.id === 'body';
    this.ui.lesson(this);
  }
  add(k) {
    if (!k || this.wait > 0 || this.l.need === Infinity) return;
    this.n = Math.min(this.l.need, this.n + k);
    this.ui.lesson(this);
    if (this.n >= this.l.need) {
      this.wait = 1.5;
      this.onStep && this.onStep(this.l);
      this.ui.lesson(this, true);
    }
  }
  event(n, e) {
    if (this.G && this.l.on) this.add(this.l.on(n, e, this.s));
  }
  frame(dt) {
    if (!this.G) return;
    this.s.t += dt;
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait <= 0) this.go(this.i + 1);
      return;
    }
    if (this.l.tick) this.add(this.l.tick(this.G, dt));
  }
}
