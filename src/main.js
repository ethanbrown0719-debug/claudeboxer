// Boot, screens, saved progress and the frame loop.
import { clamp, prefetch } from './core.js';
import { Gfx, QUALITY } from './gfx.js';
import { BodyAssets } from './body.js';
import * as GearShared from './gear.js';
import { Arena } from './arena.js';
import { Game } from './game.js';
import { ROSTER, byId } from './roster.js';
import { Input, Human, Touch, MAPS } from './input.js';
import { UI, mmss } from './ui.js';
import { Audio } from './audio.js';
import { Camp, Partner } from './train.js';
import * as Career from './career.js';
import { Cloud } from './cloud.js';
import { FILES } from './files.js';

const $ = id => document.getElementById(id),
  KEY = 'lineal.v1';
const coarse = matchMedia('(pointer: coarse)').matches,
  calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const DEF = {
  set: { q: 'auto', music: 0.55, sfx: 0.9, voice: 0.9, com: true, cam: 'mid', shake: !calm, ts: '1', swap: false },
  setup: { mode: 'solo', pick: ['marsh', 'dolan'], act: 0, level: 1, rounds: 3, secs: 90 },
  car: null,
  made: null,
  at: 0, // when the career or the custom boxer last changed
  syn: 0, // 1 once this browser has been in step with the player's account
};

class App {
  constructor() {
    this.save = this.read();
    this.kept = this.progress();
    this.cloud = new Cloud(this);
    this.input = new Input();
    this.ui = new UI(this);
    this.mode = 'menu';
    this.camp = null;
    this.carPick = 'marsh';
    this.touch = null;
    this.busy = false;
    this.pick = this.save.setup;
    this.input.onPause = () => this.act('pause');
    this.input.onAny = e => this.menuKey(e);
    this.input.onDevice = d => this.device(d);
    addEventListener(
      'pointerdown',
      e => {
        this.input.dev(e.pointerType === 'mouse' ? 'key' : 'touch');
        this.audio && this.audio.resume();
      },
      true,
    );
    addEventListener('resize', () => this.size());
    addEventListener('orientationchange', () => setTimeout(() => this.size(), 200));
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) {
        if (this.inBout() && !this.paused) this.act('pause');
        this.audio && this.audio.sleep();
      } else {
        this.last = performance.now();
        this.audio && this.audio.resume();
      }
    });
  }

  // ---- saved data
  read() {
    let s = {};
    try {
      s = JSON.parse(localStorage.getItem(KEY) || '{}') || {};
    } catch {
      /* private mode */
    }
    return { ...DEF, ...s, set: { ...DEF.set, ...(s.set || {}) }, setup: { ...DEF.setup, ...(s.setup || {}) } };
  }
  progress() {
    return JSON.stringify([this.save.car, this.save.made]);
  }
  keep() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.save));
    } catch {
      /* storage full or blocked */
    }
  }
  write() {
    const p = this.progress(),
      moved = p !== this.kept;
    if (moved) {
      this.kept = p;
      this.save.at = Date.now();
    }
    this.keep();
    if (moved) this.cloud.push();
  }
  adopt(d) {
    // the player's account holds newer progress than this browser
    const S = this.save;
    S.car = d.car;
    S.made = d.made;
    S.at = d.at;
    S.syn = 1;
    this.kept = this.progress();
    this.keep();
    if (this.G && !this.busy) this.dirty = true; // the boxer behind the menu may be a different one now
    if (this.ui.name === 'home') this.home();
    else if (this.ui.name === 'career') this.careerScreen();
  }

  // ---- boxers
  list() {
    return this.save.made ? [...ROSTER, Career_(this.save.made)] : ROSTER;
  }
  boxer(id) {
    if (id === 'me') {
      const c = this.save.car,
        f = this.boxer(c.me);
      return Career.boost({ ...f, rec: c.rec.slice() }, c.add);
    }
    return id === 'custom' && this.save.made ? Career_(this.save.made) : byId(id) || ROSTER[0];
  }
  ladder() {
    const c = this.save.car,
      i = Career.rankOf(c),
      nx = Career.nextFight(c).id;
    return c.order.map((id, n) => ({
      n,
      me: id === 'me',
      f: this.boxer(id),
      next: id === nx,
      beaten: n > i && c.beat.includes(id),
    }));
  }
  camps() {
    return Career.CAMPS;
  }
  makerOpts() {
    return Career.MAKE;
  }
  soundCredits() {
    return this.audio ? this.audio.credits : '';
  }

  // ---- boot
  autoQ() {
    const m = navigator.deviceMemory || 8,
      n = navigator.hardwareConcurrency || 8,
      small = Math.min(screen.width, screen.height) < 820;
    return coarse && small ? (m <= 3 || n <= 4 ? 'low' : 'medium') : m <= 4 || n <= 4 ? 'medium' : 'high';
  }
  get q() {
    return this.save.set.q === 'auto' ? this.auto : this.save.set.q;
  }
  async boot() {
    this.cloud.open();
    const bar = $('bootbar'),
      msg = $('bootmsg'),
      mb = n => (n / 1048576).toFixed(1);
    try {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe)
        throw Object.assign(new Error('webgl'), {
          user: 'This game needs WebGL 2, and this browser has it switched off or does not support it. Try a current version of Chrome, Edge, Firefox or Safari.',
        });
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      this.auto = this.autoQ();
      await prefetch(FILES, (a, t) => {
        bar.style.transform = `scaleX(${(a / t) * 0.8})`;
        msg.textContent = `Loading ${mb(a)} of ${mb(t)} MB`;
      });
      msg.textContent = 'Setting up the ring';
      const step = p => {
        bar.style.transform = `scaleX(${0.8 + p * 0.2})`;
        return new Promise(r => setTimeout(r, 0));
      };
      await Promise.all([
        document.fonts.load('400 40px Anton'),
        document.fonts.load('600 20px "Barlow Condensed"'),
        document.fonts.load('700 20px "Barlow Condensed"'),
      ]).catch(() => {});
      const g = (this.g = new Gfx($('c'), this.q));
      this.size();
      await step(0.1);
      this.As = { body: await BodyAssets.load() };
      await step(0.35);
      this.As.gear = await GearShared.GearAssets.load();
      this.As.gearSh = GearShared;
      await step(0.5);
      this.ar = await Arena.load(g);
      await step(0.75);
      this.audio = new Audio(this.save.set);
      this.G = new Game(g, this.As, this.ar, { audio: this.audio, ui: this.ui });
      this.apply();
      await this.G.showcase(this.face());
      await step(0.95);
      this.layout();
      this.G.frame(1 / 60);
      await step(1);
    } catch (e) {
      console.error(e);
      msg.textContent = e.user || 'The arena did not load. Check the connection and reload the page.';
      bar.parentNode.hidden = true;
      return;
    }
    $('bootmsg').hidden = true;
    bar.parentNode.hidden = true;
    const b = $('enter');
    b.hidden = false;
    b.focus({ preventScroll: true });
    this.last = performance.now();
    this.running = true;
    requestAnimationFrame(t => this.loop(t));
    let once = false;
    const go = () => {
      if (once) return;
      once = true;
      this.cloud.open();
      this.audio.start();
      $('boot').classList.add('off');
      setTimeout(() => $('boot').remove(), 700);
      this.home();
      this.restore();
    };
    b.addEventListener('click', go);
    this.enter = go;
  }
  restore() {
    // a republish reloads the page: go back to the same screen
    const h = window.claude?.hot;
    if (!h) return;
    const f = d => {
      const s = d && d.scr;
      if (s === 'setup') this.setup();
      else if (s === 'career') this.act('career');
    };
    try {
      h.snapshot?.(() => ({ scr: this.ui.name }));
      if (h.ready) h.ready(f);
      else f(h.data);
    } catch {
      /* not hosted */
    }
  }
  face() {
    const c = this.save.car;
    return c ? this.boxer('me') : this.boxer(this.save.setup.pick[0]);
  }

  // ---- frame loop
  loop(t) {
    requestAnimationFrame(q => this.loop(q));
    if (document.hidden || this.busy) {
      this.last = t;
      return;
    }
    let dt = (t - this.last) / 1000;
    if (this.paused && dt < 0.031) return;
    this.last = t;
    if (!(dt > 0)) return;
    const real = dt;
    if (dt > 0.1) dt = 0.1;
    this.pads();
    this.layout();
    try {
      this.G.frame(dt);
    } catch (e) {
      this.oops(e);
      return;
    }
    if (!this.paused) this.tune(real);
  }
  oops(e) {
    console.error(e);
    if (this.failed) return;
    this.failed = true;
    this.busy = true;
    const d = document.createElement('div');
    d.id = 'err';
    d.innerHTML = '<h2>The picture was lost</h2><p>Your career is saved. Reload the page to get back in the ring.</p>';
    document.body.append(d);
  }
  tune(dt) {
    // hold the frame rate by trading resolution first, then a quality step between bouts
    const T = this.tn || (this.tn = { a: 1 / 60, n: 0, good: 0, cap: 1, bad: 0 }),
      g = this.g;
    if (dt > 0.2) return;
    T.a += (dt - T.a) * 0.05;
    if (++T.n < 40) return;
    T.n = 0;
    const ms = T.a * 1000;
    if (ms > 19.2 && g.dyn > 0.56) {
      T.cap = Math.max(0.55, g.dyn - 0.02);
      g.dyn = Math.max(0.55, g.dyn - (ms > 26 ? 0.16 : 0.07));
      T.good = 0;
      this.size();
    } else if (ms > 24 && g.dyn <= 0.56) {
      if (++T.bad > 5) {
        T.bad = 0;
        this.step = 1;
      }
    } else if (ms < 17.4) {
      T.bad = 0;
      if (++T.good > 9 && g.dyn < 1) {
        T.good = 0;
        T.cap = Math.min(1, T.cap + 0.03);
        const n = Math.min(1, g.dyn + 0.05);
        if (n <= T.cap + 0.001) {
          g.dyn = n;
          this.size();
        }
      }
    }
    if (this.step && this.save.set.q === 'auto' && !this.inBout()) {
      this.step = 0;
      const L = ['low', 'medium', 'high'],
        i = L.indexOf(this.auto);
      if (i > 0) {
        this.auto = L[i - 1];
        this.requal();
      }
    }
  }
  size() {
    if (this.g) this.g.resize(Math.max(1, innerWidth), Math.max(1, innerHeight), devicePixelRatio || 1);
  }
  async requal() {
    const q = this.q;
    if (this.g.qName === q) return;
    this.g.setQuality(q);
    this.size();
    this.tn = null;
    if (!this.inBout()) await this.backdrop();
  }
  apply() {
    // push settings into the running systems
    const s = this.save.set,
      D = this.G.dir;
    D.reduce = !s.shake;
    D.near = s.cam === 'near' ? 0.12 : s.cam === 'far' ? -0.16 : 0;
    document.documentElement.style.setProperty('--ts', s.ts);
    $('touch').classList.toggle('swap', !!s.swap);
    this.audio.levels(s);
  }
  layout() {
    // keep the boxers clear of panels and thumbs
    const D = this.G.dir,
      W = innerWidth,
      H = innerHeight,
      port = W < H,
      n = this.ui.name;
    let x = 0,
      y = 0;
    D.padW = 0;
    if (n === 'home' || (n === 'maker' && !port)) {
      if (port) y = 0.17;
      else x = -clamp(300 / W, 0.12, 0.24);
    } else if (n === 'maker') y = 0.215;
    else if (n === 'corner' || n === 'result') {
      if (port) y = 0.2;
      else x = -clamp(230 / W, 0.08, 0.24);
    } else if (this.inBout() && this.touchOn) {
      if (port) y = 0.095;
      else {
        y = 0.015;
        D.padW = clamp((900 - W) / 900, 0, 0.35);
        const B = this.G.bout;
        if (B.phase === 'count' && this.G.hum[B.down.i]) {
          const d = B.down.root,
            s = B.stander.root,
            e = this.g.cam.matrixWorld.elements;
          x = (d.x - s.x) * e[0] + (d.z - s.z) * e[2] > 0 ? 0.11 : -0.05;
          D.padW += 0.12;
        }
      }
    }
    D.offT[0] = x;
    D.offT[1] = y;
    const t = (this.touchOn =
      this.inBout() &&
      !this.paused &&
      !n &&
      this.mode !== 'watch' &&
      this.mode !== 'two' &&
      (this.input.last === 'touch' || (coarse && this.input.last !== 'pad' && !this.usedKeys)));
    if (this.touch) {
      const B = this.G.bout,
        ph = B?.phase,
        on = t && (ph === 'fight' || ph === 'ready' || (ph === 'count' && !!this.G.hum[B.down.i])) && !this.G.rep;
      if (this.touch.root.hidden === on) this.touch.show(on);
    }
  }
  device(d) {
    if (d === 'key' && this.input.keys.size) this.usedKeys = true;
    if (d === 'touch') this.usedKeys = false;
    if (this.camp) this.ui.lesson(this.camp);
  }
  pads() {
    for (const e of this.input.menuPad()) {
      this.input.dev('pad');
      if (e === 'start') {
        this.act(this.paused ? 'resume' : 'pause');
        continue;
      }
      if (!this.ui.name) {
        if (e === 'ok' && this.canSkip()) this.act('skip');
        continue;
      }
      if (e === 'ok') document.activeElement?.click?.();
      else if (e === 'back') this.back();
      else this.focusMove(e);
    }
  }

  // ---- menus by keyboard
  menuKey(e) {
    if (!$('enter')?.hidden && $('boot') && !$('boot').classList.contains('off')) return false;
    const n = this.ui.name;
    if (!n) {
      if (this.canSkip() && (e.code === 'Space' || e.code === 'Enter')) {
        this.act('skip');
        return true;
      }
      return false;
    }
    if (e.target && e.target.tagName === 'INPUT' && e.code !== 'Escape') return false;
    if (e.code === 'Escape') {
      this.back();
      return true;
    }
    const d = {
      ArrowUp: 'up',
      ArrowDown: 'down',
      ArrowLeft: 'left',
      ArrowRight: 'right',
      KeyW: 'up',
      KeyS: 'down',
      KeyA: 'left',
      KeyD: 'right',
    }[e.code];
    if (d) {
      this.focusMove(d);
      return true;
    }
    return false;
  }
  focusMove(dir) {
    // spatial navigation between buttons
    const L = [...this.ui.layer.querySelectorAll('button:not(:disabled),input')],
      c = document.activeElement;
    if (!L.length) return;
    if (!L.includes(c)) {
      L[0].focus();
      return;
    }
    const a = c.getBoundingClientRect(),
      ax = a.left + a.width / 2,
      ay = a.top + a.height / 2;
    let best = null,
      bs = 1e9;
    for (const el of L) {
      if (el === c) continue;
      const b = el.getBoundingClientRect(),
        dx = b.left + b.width / 2 - ax,
        dy = b.top + b.height / 2 - ay,
        h = dir === 'left' || dir === 'right',
        m = h ? dx * (dir === 'right' ? 1 : -1) : dy * (dir === 'down' ? 1 : -1),
        s = Math.abs(h ? dy : dx);
      if (m < 6) continue;
      const q = m + s * 2.2;
      if (q < bs) {
        bs = q;
        best = el;
      }
    }
    if (best) {
      best.focus();
      best.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      this.audio.ui('move');
    }
  }
  back() {
    const n = this.ui.name;
    if (n === 'pause') this.act('resume');
    else if (n === 'settings' || n === 'controls') this.act(this.from === 'pause' ? 'pausemenu' : 'home');
    else if (n === 'maker') this.act('career');
    else if (n === 'corner') this.act('skip');
    else if (n && n !== 'home' && n !== 'tape' && n !== 'result') this.act('home');
  }

  // ---- actions from buttons
  act(a, v, el) {
    if (this.busy || !this.G) return;
    if (el) this.audio.ui('ok');
    const S = this.save,
      P = S.setup;
    switch (a) {
      case 'home':
        this.home();
        break;
      case 'setup':
        P.mode = v;
        P.act = v === 'solo' ? 1 : 0;
        this.setup();
        break;
      case 'resetup':
        this.end();
        this.setup();
        break;
      case 'side':
        P.act = +v;
        this.setup();
        break;
      case 'pick':
        P.pick[P.act] = v;
        if (P.pick[0] === P.pick[1]) P.pick[1 - P.act] = this.other(v);
        this.write();
        this.setup();
        break;
      case 'opt': {
        const [k, x] = v.split(':');
        P[k] = +x;
        this.write();
        this.setup();
        break;
      }
      case 'random': {
        const L = this.list(),
          r = () => L[Math.floor(Math.random() * L.length)].id;
        if (P.mode !== 'solo') P.pick[0] = r();
        do P.pick[1] = r();
        while (P.pick[1] === P.pick[0]);
        this.write();
        this.setup();
        break;
      }
      case 'fight':
        this.fight({
          mode: P.mode,
          a: this.boxer(P.pick[0]),
          b: this.boxer(P.pick[1]),
          level: P.level,
          rounds: P.rounds,
          secs: P.secs,
          human: P.mode === 'watch' ? [false, false] : [true, P.mode === 'two'],
        });
        break;
      case 'restart':
        if (this.o) this.fight({ ...this.o, quick: true });
        break;
      case 'train':
        this.train();
        break;
      case 'nextlesson':
        this.act('resume');
        this.camp && this.camp.go(this.camp.i + 1);
        break;
      case 'career':
        if (this.mode !== 'menu') this.end();
        this.careerScreen();
        break;
      case 'carpick':
        this.carPick = v;
        this.careerScreen();
        break;
      case 'make':
        this.maker();
        break;
      case 'mk': {
        const [k, x] = v.split(':');
        this.mk[k] = +x;
        this.ui.maker(this.mk);
        this.remake();
        break;
      }
      case 'mkdone':
        this.makeDone();
        break;
      case 'carstart':
        S.car = Career.newCareer(this.carPick, this.carPick === 'custom');
        this.write();
        this.careerScreen();
        this.backdrop();
        break;
      case 'camp':
        S.car.camp = v;
        this.write();
        this.careerScreen();
        break;
      case 'carfight': {
        const n = Career.nextFight(S.car);
        this.fight({
          mode: 'career',
          career: true,
          a: this.boxer('me'),
          b: this.boxer(n.id),
          level: n.level,
          rounds: n.rounds,
          secs: n.secs,
          title: n.title,
          human: [true, false],
        });
        break;
      }
      case 'retire':
        this.ui.ask('Retire?', 'This ends the career and clears its record.', 'Retire', 'retire2');
        break;
      case 'retire2':
        S.car = null;
        this.write();
        this.careerScreen();
        break;
      case 'controls':
        this.from = v;
        this.ui.controls(v);
        break;
      case 'settings':
        this.from = v;
        this.ui.settings(S.set, v, this.auto);
        break;
      case 'set': {
        const [k, x] = v.split(':');
        S.set[k] = k === 'shake' || k === 'swap' || k === 'com' ? x === '1' : x;
        this.write();
        this.apply();
        if (k === 'q') this.requal();
        this.ui.settings(S.set, this.from, this.auto);
        break;
      }
      case 'wipe':
        this.ui.ask(
          'Erase everything?',
          this.cloud.live
            ? 'This clears the career and your own boxer from your account, and all settings on this device.'
            : 'This clears the career, your own boxer and all settings on this device.',
          'Erase',
          'wipe2',
        );
        break;
      case 'wipe2':
        try {
          localStorage.removeItem(KEY);
        } catch {
          /* nothing saved */
        }
        this.save = this.read();
        this.pick = this.save.setup;
        this.write();
        this.apply();
        this.requal();
        this.home();
        break;
      case 'about':
        this.ui.about();
        break;
      case 'pause':
        if (this.inBout() && !this.paused && this.ui.name !== 'result' && this.G.bout.phase !== 'over') {
          this.paused = this.G.pause = true;
          this.ui.pause(this.mode);
          this.audio.duck(true);
        }
        break;
      case 'pausemenu':
        this.ui.pause(this.mode);
        break;
      case 'resume':
        if (this.paused) {
          this.paused = this.G.pause = false;
          this.input.keys.clear();
          this.ui.clear();
          if (this.G.bout.phase === 'corner') this.cornerOpen();
          if (this.camp) this.ui.lesson(this.camp);
          this.audio.duck(false);
          this.last = performance.now();
        }
        break;
      case 'skip':
        this.skip();
        break;
      case 'quit':
        if (this.mode === 'career' && this.G.bout && !this.G.bout.result) {
          this.careerResult({ how: 'loss', ko: false, text: `Retired against ${this.o.b.name}, round ${this.G.bout.round}` });
          this.end();
          this.careerScreen();
          break;
        }
        this.end();
        this.home();
        break;
    }
  }
  setting(k, el) {
    if (k === 'mkname') {
      this.mk.name = el.value;
      clearTimeout(this.mkT);
      this.mkT = setTimeout(() => this.remake(), 700);
      return;
    }
    const v = +el.value / 100;
    this.save.set[k] = v;
    el.style.setProperty('--p', `${el.value}%`);
    el.nextElementSibling.textContent = el.value;
    this.write();
    this.audio.levels(this.save.set);
  }
  other(id) {
    return ROSTER.find(r => r.id !== id && !r.champ).id;
  }

  // ---- screens
  home() {
    this.from = null;
    if (this.mode === 'menu') this.cloud.settle();
    this.ui.home(this.save.car && { ...this.save.car, rank: Career.rankOf(this.save.car) });
    this.audio.music('menu');
    if (this.mode !== 'menu') this.end();
    else if (this.dirty) this.backdrop();
  }
  setup() {
    this.ui.setup(this.save.setup);
    this.dirty = true;
  }
  careerScreen() {
    const c = this.save.car;
    if (!c && this.cloud.state === 'wait' && !this.waited) {
      // give the account up to eight seconds to answer before offering a new career
      this.ui.wait('Looking for your career');
      Promise.race([this.cloud.first, new Promise(r => setTimeout(r, 8000))]).then(() => {
        this.waited = true;
        if (this.ui.name === 'wait') this.careerScreen();
      });
      return;
    }
    if (!c) {
      this.ui.career(null);
      return;
    }
    this.ui.career({ ...c, rank: Career.rankOf(c) }, this.boxer(Career.nextFight(c).id));
  }
  async backdrop() {
    this.dirty = false;
    this.busy = true;
    try {
      await this.G.showcase(this.face());
    } finally {
      this.busy = false;
      this.last = performance.now();
    }
  }
  maker() {
    this.mk = { ...Career.blank(), ...(this.save.made || {}) };
    this.ui.maker(this.mk);
    this.remake();
  }
  async remake() {
    if (this.busy) {
      this.again = true;
      return;
    }
    this.busy = true;
    try {
      do {
        this.again = false;
        await this.G.showcase(Career.build(this.mk), undefined, true);
      } while (this.again);
    } finally {
      this.busy = false;
      this.last = performance.now();
      this.dirty = true;
    }
  }
  makeDone() {
    if (this.busy) return;
    this.mk.pic = this.portrait();
    this.save.made = { ...this.mk };
    this.carPick = 'custom';
    this.write();
    this.careerScreen();
  }
  portrait() {
    // photograph the boxer in the ring for the menus
    const G = this.G,
      g = this.g,
      D = G.dir,
      w = innerWidth,
      h = innerHeight;
    try {
      g.resize(560, 700, 1);
      const o = [...D.offT];
      D.offT[0] = D.offT[1] = 0;
      D.cutOff = true;
      const s = D.shot,
        v = G.sv,
        r = v.mo.root,
        h2 = v.headPos(),
        y = r.yaw + (G.sp.southpaw ? -0.26 : 0.26),
        k = v.k / 1.07;
      D.shot = null;
      v.blinkT = 9;
      v.bk = 0;
      D.portrait = {
        p: [r.x + Math.sin(y) * 2.75 * k, h2[1] + .035, r.z + Math.cos(y) * 2.75 * k],
        l: [r.x, h2[1] - .166 * k, r.z],
        f: [...h2],
        fov: 17.5,
        aper: .52,
      };
      for (let i = 0; i < 3; i++) {
        v.bk = 0;
        G.frame(1 / 60);
      }
      const u = $('c').toDataURL('image/jpeg', 0.82);
      D.portrait = null;
      D.shot = s;
      D.offT[0] = o[0];
      D.offT[1] = o[1];
      D.cutOff = true;
      return u;
    } catch {
      return '';
    } finally {
      g.resize(w, h, devicePixelRatio || 1);
    }
  }

  // ---- bouts
  inBout() {
    return this.mode !== 'menu';
  }
  canSkip() {
    const B = this.G.bout;
    return this.inBout() && !this.paused && B && (B.phase === 'intro' || !!this.G.rep || B.phase === 'corner');
  }
  skip() {
    const G = this.G,
      B = G.bout;
    if (!B) return;
    if (G.rep) {
      G.endReplay();
      return;
    }
    if (B.phase === 'intro' || B.phase === 'corner') B.skip = true;
    if (this.ui.name === 'corner') this.ui.clear();
  }
  async fight(o) {
    if (this.busy) return;
    this.o = o;
    this.busy = true;
    this.camp = null;
    this.paused = this.G.pause = false;
    this.save.setup.act ??= 0;
    this.audio.music(null);
    const same = o.quick && this.G.v;
    if (!same) this.ui.tape(o.a, o.b, o);
    else this.ui.clear();
    this.audio.arena(true);
    if (!same) this.audio.tape();
    const t0 = performance.now();
    await new Promise(r => setTimeout(r, 60));
    try {
      const G = this.G;
      this.mode = o.mode;
      await G.load([o.a, o.b], {
        human: o.human,
        level: o.level,
        rounds: o.rounds,
        secs: o.secs,
        seed: (Math.random() * 1e6) | 0,
        belt: this.belt(o),
        onStep: p => this.ui.tapeProgress(p),
      });
      this.ui.tapeProgress(1);
      const H = o.human.map((h, i) =>
        h ? new Human(this.input, o.mode === 'two' ? (i ? MAPS.right : MAPS.left) : MAPS.solo) : null,
      );
      G.dir.cutOff = true;
      G.hum = H;
      this.input.set(H);
      this.touch = H[0] && !H[1] ? new Touch($('touch'), H[0]) : null;
      if (!this.touch) $('touch').hidden = true;
      else this.touch.show(false);
      G.focusI = H[1] && !H[0] ? 1 : 0;
      this.size();
      if (!same) {
        G.dir.snap = true;
        const left = 2600 - (performance.now() - t0);
        if (left > 0) await new Promise(r => setTimeout(r, left));
      }
      this.ui.begin(G, o);
      this.input.enabled = true;
      if (same) G.bout.startRound();
      else G.bout.startIntro();
    } catch (e) {
      this.oops(e);
      return;
    } finally {
      if (!this.failed) this.busy = false;
      this.last = performance.now();
    }
  }
  belt(o) {
    // which corner holds the lineal title, or -1 when it is not on the line
    if (o.career) {
      const c = this.save.car;
      return c.champ ? 0 : Career.nextFight(c).champ ? 1 : -1;
    }
    return o.a.champ ? 0 : o.b.champ ? 1 : -1;
  }
  async train() {
    if (this.busy) return;
    this.busy = true;
    this.audio.music(null);
    const a = this.face(),
      b = this.boxer(a.id === 'dolan' ? 'marsh' : 'dolan'),
      o = (this.o = { mode: 'train', a, b, rounds: 1, secs: 3600, human: [true, false], title: 'Training camp' });
    this.ui.tape(a, b, o);
    await new Promise(r => setTimeout(r, 60));
    try {
      const G = this.G;
      let P;
      this.mode = 'train';
      await G.load([a, b], {
        human: [true, false],
        rounds: 1,
        secs: 36000,
        dmg: 0.25,
        brains: (A, Z) => [null, (P = new Partner(Z, A))],
        onStep: p => this.ui.tapeProgress(p),
      });
      const H = new Human(this.input, MAPS.solo);
      G.hum = [H, null];
      this.input.set([H]);
      this.touch = new Touch($('touch'), H);
      this.touch.show(false);
      this.size();
      this.ui.begin(G, o);
      this.input.enabled = true;
      this.audio.arena(true, true);
      G.bout.startRound();
      this.camp = new Camp(this.ui, () => this.audio.ui('good'));
      this.camp.start(G, P);
    } catch (e) {
      this.oops(e);
      return;
    } finally {
      if (!this.failed) this.busy = false;
      this.last = performance.now();
    }
  }
  cornerOpen() {
    if (this.mode === 'train') {
      this.skip();
      return;
    }
    const G = this.G;
    G.bout.o.restT = this.mode === 'watch' ? 9 : 25;
    this.ui.corner(G);
  }
  replayDone() {
    if (this.o && this.G.bout && this.G.bout.result) this.showResult(1400);
  }
  boutOver(e, G) {
    if (this.mode === 'career') {
      const w = e.win;
      const m = e.how === 'DEC' ? e.kind : `${e.how}, round ${e.round}`;
      this.note = this.careerResult({
        how: w === 0 ? 'win' : w === 1 ? 'loss' : 'draw',
        ko: e.how !== 'DEC',
        text: `${w === 0 ? 'Beat' : w === 1 ? 'Lost to' : 'Drew with'} ${this.o.b.name}, ${m}`,
      });
    } else this.note = '';
    if (!(G.replayAt > 0)) this.showResult(3200);
    this.audio.music(e.win === 0 || !this.o.human[0] || this.o.human[1] ? 'win' : 'lose', e.how === 'DEC' ? 2.6 : 3.2);
  }
  careerResult(r) {
    const n = Career.settle(this.save.car, r);
    this.write();
    return n;
  }
  showResult(ms) {
    clearTimeout(this.resT);
    const B = this.G.bout;
    this.resT = setTimeout(() => {
      if (this.G.bout === B && this.inBout() && this.ui.name !== 'result') {
        this.touch && this.touch.show(false);
        this.input.enabled = false;
        this.ui.result(this.G, { career: this.mode === 'career', note: this.note });
      }
    }, ms);
  }
  end() {
    clearTimeout(this.resT);
    this.mode = 'menu';
    this.cloud.settle();
    this.camp = null;
    this.paused = this.G.pause = false;
    this.input.enabled = false;
    this.input.set([]);
    this.G.hum = [null, null];
    if (this.touch) {
      this.touch.show(false);
      this.touch = null;
    }
    $('touch').hidden = true;
    this.audio.arena(false);
    this.audio.music('menu');
    this.backdrop();
  }
}
const Career_ = m => Career.build(m);
const app = new App();
window.lineal = app;
app.boot();
void QUALITY;
void mmss;
