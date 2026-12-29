// Sound. Recorded gloves, crowds and a real bell are layered live, so no two punches sound the same;
// the crowd, the commentary, the corner and the referee all follow what happens in the ring.
import { clamp, lerp, smooth, Rng, getBuf } from './core.js';
import { SFX, CROWD, LOOPS, RING, TALK } from './sounds.js';

const DIR = './assets/snd/';
const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
const CROWDS = {
  crowd_ooh_s: ['ooh1', 'ooh2', 'ooh3'],
  crowd_ooh: ['ooh4', 'ooh5', 'ooh6'],
  crowd_rise: ['rise'],
  crowd_cheer: ['cheer1', 'cheer2', 'cheer3'],
  crowd_roar: ['roar1', 'roar2'],
  applause: ['clap'],
};
const EFFECTS = { rope: ['ro1', 'ro2', 'ro3'], clapper: ['clap'], air_horn: ['horn'] };

// An offline context sets its own sample rate, which keeps memory down, and it works before the first tap.
async function decode(file, rate) {
  const raw = await getBuf(`${DIR}${file}.mp3`);
  try {
    return await new OAC(1, 1, rate).decodeAudioData(raw.slice(0));
  } catch {
    return new OAC(1, 1, 44100).decodeAudioData(raw);
  }
}
// Each sprite opens with a click at 0.1 s. Decoders that keep the encoder's padding push it later: measure by how much.
function drift(b) {
  const d = b.getChannelData(0),
    n = Math.floor(0.19 * b.sampleRate);
  let at = 0,
    top = 0;
  for (let i = 0; i < n; i++) {
    const v = Math.abs(d[i]);
    if (v > top) {
      top = v;
      at = i;
    }
  }
  return top > 0.1 ? at / b.sampleRate - 0.1 : 0;
}

export class Audio {
  constructor(set) {
    this.set = { ...set };
    this.B = {};
    this.off = {};
    this.raw = {};
    this.ctx = null;
    this.rng = new Rng((Date.now() & 0xffff) + 1);
    this.live = 0;
    this.v = {};
    this.ring = [];
    this.booth = new Booth(this);
    this.inArena = false;
    this.paused = false;
    this.song = null;
    this.want = null;
    this.reset();
    this.credits =
      'Punches, crowds, the bell and the ropes are cut from public domain (CC0) recordings on Freesound. The score is original, played with the FluidR3 GM instruments. The announcer, referee, trainer and commentators are synthetic voices created with OpenAI Sound and mixed with FFmpeg.';
    this.loading = this.load();
  }

  reset() {
    this.fall = null;
    this.coolT = 0;
    this.shoutT = 9;
    this.heartT = 0;
    this.shutT = 0;
    this.feet = [
      [1, 1],
      [1, 1],
    ];
    this.mf = 0;
    this.crowdHush = 0;
    this.lv = 0;
    this.talkEnd = 0;
    this.thrown = [0, 0];
  }

  async load() {
    const get = async (k, rate, click) => {
      try {
        this.B[k] = await decode(k, rate);
        if (click) this.off[k] = drift(this.B[k]);
        if (k === 'bed' || k === 'roar') this.loops();
      } catch (e) {
        console.warn('sound', k, e);
      }
    };
    await Promise.all([get('sfx', 44100, true), get('bed', 32000), get('crowd', 32000, true)]);
    await Promise.all([get('roar', 32000), get('ring', 24000, true)]);
    await get('talk', 24000, true);
  }

  // ---- mixer
  start() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    let c;
    try {
      c = this.ctx = new AC({ latencyHint: 'interactive' });
    } catch {
      return;
    }
    const G = (v, to) => {
      const g = c.createGain();
      g.gain.value = v;
      if (to) g.connect(to);
      return g;
    };
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -9;
    lim.knee.value = 7;
    lim.ratio.value = 9;
    lim.attack.value = 0.002;
    lim.release.value = 0.18;
    lim.connect(c.destination);
    const out = (this.out = G(0.59, lim)); // the limiter adds 4.6 dB of its own make-up gain, so this lands the mix near -16 LUFS
    // everything inside the arena passes one filter, which closes when your boxer is badly hurt
    const hall = (this.hall = c.createBiquadFilter());
    hall.type = 'lowpass';
    hall.frequency.value = 20000;
    hall.Q.value = 0.5;
    const worldG = (this.worldG = G(1, out));
    hall.connect(worldG);
    const conv = c.createConvolver();
    conv.normalize = false;
    conv.buffer = this.room(c);
    conv.connect(hall);
    this.duckG = [G(1, hall), G(1, conv)]; // the crowd is ridden down under a voice, like a broadcast desk does it
    this.bus = { fx: G(1, hall), crowd: G(1, this.duckG[0]), ring: G(1, hall), talk: G(1, out), music: G(1, out), ui: G(1, out) };
    this.send = {
      fx: G(1, conv),
      crowd: G(1, this.duckG[1]),
      ring: G(1, conv),
      talk: G(0, null),
      music: G(0, null),
      ui: G(0, null),
    };
    this.gBed = G(0, this.bus.crowd);
    this.gRoar = G(0, this.bus.crowd);
    // the arena's own loudspeakers, for music between rounds
    const hp = c.createBiquadFilter(),
      lp = c.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 210;
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    hp.connect(lp);
    this.pa = G(0, hp);
    this.paOut = G(0.5, hall);
    lp.connect(this.paOut);
    const pw = G(0.35, conv);
    lp.connect(pw);
    this.paWet = pw;
    this.levels(this.set);
    this.loops();
    c.resume?.();
    if (this.want) {
      const w = this.want;
      this.want = null;
      this.music(...w);
    }
  }

  room(c) {
    // an arena's impulse response: a few hard reflections, then a long dark tail
    const sr = c.sampleRate,
      n = Math.floor(sr * 2.3),
      b = c.createBuffer(2, n, sr),
      r = new Rng(4);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      let lp = 0,
        hp = 0,
        e = 0;
      for (let i = 0; i < n; i++) {
        const t = i / sr,
          k = lerp(0.55, 0.1, clamp(t / 1.1));
        lp += ((r.next() * 2 - 1) * Math.exp(-t * 3.1) * clamp((t - 0.014) / 0.03) - lp) * k;
        hp += (lp - hp) * 0.02;
        d[i] = lp - hp;
        e += d[i] * d[i];
      }
      const s = 1 / Math.sqrt(e);
      for (let i = 0; i < n; i++) d[i] *= s;
      for (const [t, g] of [
        [0.019, 0.3],
        [0.031, 0.24],
        [0.047, 0.2],
        [0.066, 0.15],
        [0.092, 0.11],
      ]) {
        const i = Math.floor((t + ch * 0.0031 + r.next() * 0.002) * sr);
        d[i] += g * (r.next() < 0.5 ? -1 : 1) * 0.55;
      }
    }
    return b;
  }

  loops() {
    // the two crowd beds run all the time and are faded in when a bout starts
    const c = this.ctx;
    if (!c) return;
    for (const [k, g] of [
      ['bed', this.gBed],
      ['roar', this.gRoar],
    ]) {
      if (!this.B[k] || (this.lp || (this.lp = {}))[k]) continue;
      const s = c.createBufferSource(),
        [a, l] = LOOPS[k];
      s.buffer = this.B[k];
      s.loop = true;
      s.loopStart = a;
      s.loopEnd = a + l;
      s.connect(g);
      s.start(0, a + this.rng.range(0, l * 0.8));
      this.lp[k] = s;
    }
  }

  resume() {
    const c = this.ctx;
    if (c && c.state !== 'running' && c.state !== 'closed' && !document.hidden) c.resume().catch(() => {});
  }
  sleep() {
    if (this.ctx && this.ctx.state === 'running') this.ctx.suspend().catch(() => {});
  }
  get now() {
    return this.ctx ? this.ctx.currentTime : 0;
  }
  get ok() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  to(name, p, v, tau = 0.08) {
    const o = this.v[name];
    if (o !== undefined && Math.abs(o - v) < 0.003 + Math.abs(v) * 0.004) return;
    this.v[name] = v;
    p.setTargetAtTime(v, this.now, tau);
  }

  levels(s) {
    this.set = { ...s };
    if (!this.ctx) return;
    const q = v => v * v * 1.25,
      m = q(s.music),
      f = q(s.sfx),
      v = q(s.voice);
    this.to('music', this.bus.music.gain, m * 1.1);
    this.to('fx', this.bus.fx.gain, f * 0.85);
    this.to('crowd', this.bus.crowd.gain, f * 0.4);
    this.to('ring', this.bus.ring.gain, v * 0.92);
    this.to('talk', this.bus.talk.gain, v * 1.22);
    this.to('ui', this.bus.ui.gain, f * 0.9);
    this.to('sfx', this.send.fx.gain, f * 0.85);
    this.to('scr', this.send.crowd.gain, f * 0.4);
    this.to('sri', this.send.ring.gain, v * 0.92);
    this.to('paO', this.paOut.gain, m * 0.85);
    this.to('paW', this.paWet.gain, m * 0.65);
    if (!this.talkOn) this.booth.stop();
  }
  get talkOn() {
    return this.set.voice > 0.01 && this.set.com !== false && this.inArena === 1;
  }

  // ---- one sound
  shot(file, seg, { g = 1, rate = 1, pan = 0, bus = 'fx', wet = 0, when = 0, lp = 0, len = 0 } = {}) {
    const c = this.ctx,
      b = this.B[file];
    if (!b || !seg || !this.ok || g < 0.004 || (this.live > 46 && g < 0.35)) return null;
    const t = c.currentTime + Math.max(0, when),
      s = c.createBufferSource(),
      v = c.createGain();
    s.buffer = b;
    s.playbackRate.value = rate;
    v.gain.value = g;
    let n = s;
    if (lp) {
      const f = c.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = lp;
      s.connect(f);
      n = f;
    }
    n.connect(v);
    let o = v;
    if (pan && c.createStereoPanner) {
      o = c.createStereoPanner();
      o.pan.value = clamp(pan, -1, 1);
      v.connect(o);
    }
    o.connect(this.bus[bus]);
    if (wet) {
      const w = c.createGain();
      w.gain.value = wet;
      o.connect(w);
      w.connect(this.send[bus]);
    }
    s.start(t, Math.max(0, seg[0] + (this.off[file] || 0)), len || seg[1]);
    this.live++;
    s.onended = () => {
      this.live--;
    };
    return { s, v, end: t + (len || seg[1]) / rate };
  }
  drop(h, d = 0.08) {
    if (!h || !this.ctx) return;
    const t = this.now;
    try {
      h.v.gain.cancelScheduledValues(t);
      h.v.gain.setValueAtTime(h.v.gain.value, t);
      h.v.gain.linearRampToValueAtTime(0, t + d);
      h.s.stop(t + d + 0.02);
    } catch {
      /* already over */
    }
  }
  fx(names, o = {}) {
    const k = Array.isArray(names) ? this.vary(names) : names;
    return this.shot('sfx', SFX[k], o);
  }
  vary(L) {
    if (L.length < 2) return L[0];
    const m = this.lastV || (this.lastV = {});
    let k;
    do k = this.rng.pick(L);
    while (k === m[L[0]]);
    m[L[0]] = k;
    return k;
  }
  set_(p, n) {
    return this.pool?.[p] || ((this.pool ||= {})[p] = Array.from({ length: n }, (_, i) => p + (i + 1)));
  }
  place(G, x, y, z) {
    // stereo position and distance as the camera hears it
    const c = G.g.cam,
      e = c.matrixWorld.elements,
      dx = x - e[12],
      dy = y - e[13],
      dz = z - e[14],
      d = Math.hypot(dx, dy, dz) || 1;
    return {
      pan: clamp(((dx * e[0] + dy * e[1] + dz * e[2]) / d) * 1.25, -0.75, 0.75),
      k: clamp(1.18 - (d - 3) * 0.07, 0.5, 1.2),
    };
  }
  play(name, vol = 1, when = 0) {
    if (CROWDS[name])
      return this.shot('crowd', CROWD[this.vary(CROWDS[name])], { g: vol, bus: 'crowd', when, rate: this.rng.range(0.97, 1.03) });
    return this.fx(EFFECTS[name] || name, {
      g: vol,
      when,
      wet: name === 'clapper' ? 0.5 : name === 'air_horn' ? 0.7 : 0.15,
      rate: name === 'rope' ? this.rng.range(0.85, 1.1) : 1,
    });
  }
  ui(k) {
    this.fx(k === 'move' ? 'ui1' : k === 'good' ? 'ui3' : 'ui2', { g: k === 'move' ? 0.5 : 0.8, bus: 'ui' });
  }

  // ---- punches
  whoosh(e, G) {
    const r = this.rng,
      p = this.place(G, e.by.root.x, 1.4, e.by.root.z),
      power = e.type !== 'jab',
      soft = e.show ? 0.45 : 1;
    this.fx(power ? this.set_('wb', 4) : this.set_('wh', 6), {
      g: (power ? 0.42 : 0.3) * p.k * soft,
      rate: r.range(0.92, 1.14) * (e.type === 'over' ? 0.86 : 1),
      pan: p.pan,
      when: 0.03,
      wet: 0.04,
    });
    if (r.chance(power ? 0.85 : 0.5))
      this.fx(this.set_('br', 6), {
        g: (power ? 0.3 : 0.17) * p.k * (e.show ? 0.7 : 1),
        rate: (e.by.i ? 0.92 : 1.04) * r.range(0.95, 1.07),
        pan: p.pan,
        when: 0.02,
        wet: 0.06,
      });
  }
  impact(kind, e, G) {
    const r = this.rng,
      p = this.place(G, ...(e.p || e.cp)),
      s = clamp(e.str, 0.15, 1.8),
      t = smooth(0.4, 1.05, s),
      pan = p.pan,
      jit = r.range(0.95, 1.06);
    if (kind === 'block') {
      this.fx(this.set_('bk', 8), {
        g: lerp(0.42, 0.95, clamp(s)) * p.k,
        rate: jit * lerp(1.12, 0.86, clamp(s)),
        pan,
        wet: 0.08,
      });
      if (s > 0.7) this.fx(this.set_('bo', 8), { g: 0.3 * s, rate: 1.2, pan, lp: 900 });
      return;
    }
    if (kind === 'body') {
      this.fx(this.set_('bo', 8), {
        g: lerp(0.55, 1.25, clamp(s)) * p.k,
        rate: jit * lerp(1.12, 0.88, clamp(s)),
        pan,
        wet: 0.13,
      });
      if (s > 0.75 && r.chance(0.8))
        this.fx(this.set_('gr', 3), {
          g: lerp(0.18, 0.42, clamp(s - 0.5)),
          rate: (e.on.i ? 0.9 : 1.02) * r.range(0.94, 1.06),
          pan,
          when: 0.05,
          wet: 0.08,
        });
    } else {
      this.fx(this.set_('hl', 8), { g: lerp(0.62, 0.5, t) * p.k, rate: jit * 1.02, pan, wet: 0.08 });
      if (t > 0.02)
        this.fx(this.set_('hh', 8), {
          g: lerp(0.25, 1.35, t) * p.k,
          rate: jit * lerp(1.08, 0.9, clamp(s - 0.4)),
          pan,
          wet: lerp(0.08, 0.26, t),
        });
      if (s > 1) {
        this.fx(this.set_('st', 3), { g: 0.7 * clamp(s - 0.7), rate: 0.8, pan });
        if (r.chance(0.5)) this.fx(this.set_('gr', 3), { g: 0.22, rate: r.range(1, 1.12), pan, when: 0.06 });
      }
    }
    if (!e.combo && kind !== 'block') return; // replays only want the punch
    const now = this.now,
      wow = s + (e.counter ? 0.25 : 0) + (e.combo > 2 ? 0.15 : 0) + (e.power > 0.5 ? 0.15 : 0);
    if (e.rock) {
      this.play('crowd_ooh', 1.0, 0.1);
      this.coolT = now + 2.4;
    } else if (wow > 1.15 && now > this.coolT - 0.8) {
      this.play('crowd_ooh', clamp(wow * 0.62, 0.4, 0.95), 0.12);
      this.coolT = now + 2.0;
    } else if (wow > 0.72 && now > this.coolT) {
      this.play('crowd_ooh_s', clamp(wow * 0.48, 0.25, 0.6), 0.12);
      this.coolT = now + 1.7;
    }
  }

  // ---- the bell, the count and the officials
  bell(n) {
    for (let i = 0; i < n; i++) this.fx('bell', { g: 0.85, when: i * (n > 3 ? 0.24 : 0.4), wet: 0.5, rate: 1 });
  }
  line(k, o = {}) {
    const seg = RING[k];
    if (!seg) return 0;
    const h = this.shot('ring', seg, { bus: 'ring', ...o });
    if (!h) return 0;
    this.ring = this.ring.filter(q => q.end > this.now);
    this.ring.push(h);
    this.talkEnd = Math.max(this.talkEnd, h.end);
    return h.end - this.now;
  }
  hush(d = 0.1) {
    for (const h of this.ring) this.drop(h, d);
    this.ring.length = 0;
    this.talkEnd = 0;
  }
  says(keys, at = 0, gap = 0.16) {
    let t = at;
    for (const k of keys) {
      if (typeof k === 'number') {
        t += k;
        continue;
      }
      const s = RING[k];
      if (!s) continue;
      this.line(k, { g: 1.0, wet: 0.42, when: t });
      t += s[1] + gap;
    }
    return t;
  } // the ring announcer
  len(keys, gap = 0.16) {
    return keys.reduce((s, k) => s + (typeof k === 'number' ? k : RING[k] ? RING[k][1] + gap : 0), 0);
  }
  count(n) {
    this.line(`f.${n}`, { g: 1.05, wet: 0.22 });
  }
  shoutRef(k, when = 0, g = 0.95) {
    return this.line(k, { g, wet: 0.2, when });
  }

  introKeys(i, G) {
    const S = G.specs,
      b = G.belt ?? -1;
    if (i < 0) return b >= 0 ? ['r.open', 0.1, 'r.title'] : ['r.open'];
    if (i > 1) return ['f.touch'];
    const id = S[i].id,
      from = id === 'vance' && b !== i ? 'r.vance2' : `r.${id}`;
    return [i ? 'r.blue' : 'r.red', ...(b >= 0 && b !== i ? ['r.new_man'] : []), from, 0.12, `r.${id}.name`];
  }
  introPlan(G) {
    // when each part of the introductions starts, timed to the announcer
    if (!this.B.ring || !this.ok || this.set.voice < 0.01) return null;
    const a = 0.5 + this.len(this.introKeys(-1, G)) + 0.35,
      b = a + 0.25 + this.len(this.introKeys(0, G)) + 1.0,
      c = b + 0.25 + this.len(this.introKeys(1, G)) + 1.0;
    return [a, b, c, c + 0.3 + this.len(['f.touch']) + 0.3];
  }
  introVoice(i, G) {
    if (i < 0) {
      this.says(this.introKeys(-1, G), 0.5);
      this.arenaMusic(true);
      return;
    }
    if (i === 2) {
      this.arenaMusic(false);
      this.shoutRef('f.touch', 0.3, 1);
      return;
    }
    const K = this.introKeys(i, G),
      t = this.says(K, 0.25);
    this.play(i ? 'crowd_cheer' : 'crowd_cheer', 0.55, Math.max(0.4, t - 1.5));
    G.ar.exT = 0.7;
  }
  cards(R, G) {
    // the scorecards; returns when the winner's name is due
    if (!this.B.ring || !this.ok || this.set.voice < 0.01) return 0;
    const K = ['r.cards', 0.7];
    if (R.win < 0) {
      /* straight to the result */
    } else {
      K.push(R.kind.startsWith('split') ? 'r.sd' : R.kind.startsWith('maj') ? 'r.md' : 'r.ud', 0.25, 'r.winner');
      const b = G.belt ?? -1;
      if (b >= 0) K.push(0.1, b === R.win ? 'r.still' : 'r.new');
    }
    return this.says(K, 0.4) + 0.15;
  }
  official(R, G) {
    // the announcer once the result stands
    if (R.how === 'DEC') {
      if (R.win < 0) this.says(['r.draw']);
      else this.says([`r.${G.specs[R.win].id}.name`]);
      return;
    }
    const b = G.belt ?? -1;
    this.says(
      [
        R.how === 'KO' ? 'r.ko' : 'r.tko',
        0.15,
        'r.winner',
        ...(b >= 0 ? [b === R.win ? 'r.still' : 'r.new'] : []),
        0.1,
        `r.${G.specs[R.win].id}.name`,
      ],
      0.5,
    );
  }
  voice(k, G) {
    if (k === 'ref_box') this.shoutRef(this.rng.chance(0.5) ? 'f.box.1' : 'f.box.2');
    else if (k === 'round') {
      this.hush(0.15);
      this.arenaMusic(false);
      const n = G.bout.round,
        last = n === G.bout.o.rounds && n > 1;
      if (!this.camp) this.says([last ? 'r.final' : `r.round${n}`], 0.05);
    }
  }
  trainer(k) {
    this.line(`t.${k}`, { g: 1, wet: 0.05, when: 2.1 });
  }

  knockdown(e, G) {
    this.crowdHush = 1;
    this.play('crowd_roar', 0.95, 0.22);
    this.fall = { i: e.on.i, n: 0, t: 0, y: 9 };
    this.booth.stop(0.05);
    if (!this.camp) this.shoutRef('f.corner', 0.75, 0.8);
    void G;
  }

  // ---- music
  async music(name, wait = 0) {
    if (!this.ctx) {
      this.want = name ? [name, wait] : null;
      return;
    }
    if (name === this.songName && this.song) return;
    const id = (this.songId = (this.songId || 0) + 1);
    this.songName = name;
    if (this.song) {
      const o = this.song,
        t = this.now;
      o.v.gain.cancelScheduledValues(t);
      o.v.gain.setValueAtTime(o.v.gain.value, t);
      o.v.gain.linearRampToValueAtTime(0, t + 1.1);
      o.s.stop(t + 1.2);
      this.song = null;
    }
    if (!name) return;
    const t0 = this.now,
      file = name === 'menu' ? 'theme' : name,
      b = await this.tune(file);
    if (id !== this.songId || !b) return;
    const c = this.ctx,
      s = c.createBufferSource(),
      v = c.createGain(),
      t = Math.max(c.currentTime + 0.05, t0 + wait);
    s.buffer = b;
    s.connect(v);
    v.connect(this.bus.music);
    v.gain.setValueAtTime(0, t);
    v.gain.linearRampToValueAtTime(1, t + (name === 'menu' ? 0.8 : 0.05));
    if (name === 'menu') {
      const [a, l] = LOOPS.theme;
      s.loop = true;
      s.loopStart = a;
      s.loopEnd = a + l;
      s.start(t, a);
    } else {
      s.start(t);
      s.onended = () => {
        if (this.song && this.song.s === s) {
          this.song = null;
          this.songName = null;
        }
      };
    }
    this.song = { s, v };
  }
  async tune(file) {
    // keep the file, decode it when it is needed
    if (this.cur?.file === file) return this.cur.b;
    try {
      if (!this.raw[file]) this.raw[file] = await getBuf(`${DIR}${file}.mp3`);
      const b = await this.ctx.decodeAudioData(this.raw[file].slice(0));
      if (file !== 'theme' || !this.cur || !this.song) this.cur = { file, b };
      return b;
    } catch (e) {
      console.warn('music', e);
      return null;
    }
  }
  async arenaMusic(on) {
    // the theme on the house loudspeakers
    const c = this.ctx;
    if (!c) return;
    if (!on) {
      if (this.house) {
        const h = this.house;
        this.house = null;
        this.v.pa = 0;
        this.pa.gain.setTargetAtTime(0, c.currentTime, 0.35);
        h.stop(c.currentTime + 2);
      }
      this.houseId = 0;
      return;
    }
    if (this.house) return;
    const id = (this.houseId = Math.random()),
      b = await this.tune('theme');
    if (!b || this.houseId !== id || this.house) return;
    const s = c.createBufferSource(),
      [a, l] = LOOPS.theme;
    s.buffer = b;
    s.loop = true;
    s.loopStart = a;
    s.loopEnd = a + l;
    s.connect(this.pa);
    s.start(0, a + l / 3);
    this.house = s;
    this.v.pa = 1;
    this.pa.gain.setTargetAtTime(0.8, c.currentTime, 0.5);
  }

  // ---- arena
  arena(on, camp = false) {
    this.reset();
    this.booth.reset();
    this.inArena = on ? (camp ? 2 : 1) : false;
    this.camp = camp;
    this.hush(0.2);
    this.arenaMusic(false);
    this.paused = false;
    if (this.ctx) {
      this.to('world', this.worldG.gain, 1, 0.1);
      if (!on) {
        this.to('bed', this.gBed.gain, 0, 0.5);
        this.to('roar', this.gRoar.gain, 0, 0.4);
        this.to('hall', this.hall.frequency, 20000, 0.1);
      }
    }
  }
  tape() {
    if (this.talkOn) this.booth.say('c.intro', 1, 0.5, ['a.intro', 1]);
  }
  duck(on) {
    this.paused = on;
    if (!this.ctx) return;
    this.to('world', this.worldG.gain, on ? 0.22 : 1, 0.08);
    this.to('hall', this.hall.frequency, on ? 520 : 20000, 0.06);
    if (on) {
      this.booth.stop(0.1);
    }
  }
  event(n, e, G) {
    if (this.ok && this.inArena === 1) this.booth.event(n, e, G);
    if (n === 'throw') this.thrown[e.by.i]++;
  }

  frame(dt, G) {
    if (!this.ok || !this.inArena || this.paused || !(dt > 0) || !G.bout) return;
    const B = G.bout,
      now = this.now,
      ar = G.ar,
      r = this.rng;
    // crowd level follows the arena's excitement: quick to jump up, slow to settle
    const ex = clamp(ar.exT),
      up = ex > this.lv;
    this.lv += (ex - this.lv) * (1 - Math.exp(-dt * (up ? 4.5 : 0.55)));
    this.crowdHush = Math.max(0, this.crowdHush - dt * 2.6);
    const talk = this.talkEnd > now || this.booth.end > now + 0.1 ? 0.48 : 1,
      h = (1 - this.crowdHush * 0.8) * (this.camp ? 0.4 : 1),
      q = this.lv;
    this.to('dk', this.duckG[0].gain, talk, talk < 1 ? 0.1 : 0.45);
    this.to('dkw', this.duckG[1].gain, talk, talk < 1 ? 0.1 : 0.45);
    this.to('bed', this.gBed.gain, (0.5 + q * 0.34) * h, 0.1);
    this.to('roar', this.gRoar.gain, Math.pow(smooth(0.28, 1, q), 1.2) * 0.95 * h, 0.1);
    // hurt: the room goes under water and the heart comes up
    const me = G.solo >= 0 ? G.f[G.solo] : null,
      bad = me && !G.rep ? (me.state === 'down' ? 1 : me.rock > 0 ? 0.8 : me.head < 14 && B.phase === 'fight' ? 0.28 : 0) : 0;
    this.mf += (bad - this.mf) * (1 - Math.exp(-dt * (bad > this.mf ? 7 : 1.6)));
    this.to('hall', this.hall.frequency, 20000 * Math.pow(0.034, clamp(this.mf)), 0.05);
    if (this.mf > 0.15) {
      this.heartT -= dt;
      if (this.heartT <= 0) {
        this.heartT = lerp(0.86, 0.52, this.mf);
        this.shot('sfx', SFX.heart, { g: 0.85 * this.mf, bus: 'ui' });
      }
    }
    // a body landing: chest first, then whatever follows
    const F = this.fall;
    if (F && !G.rep) {
      F.t += dt;
      const p = G.v[F.i].skel.pw,
        y = Math.min(p[2][1], p[3][1]),
        hy = p[5][1];
      if (F.n === 0 && (y < 0.36 || (y < 0.5 && y > F.y - 0.0005))) {
        F.n = 1;
        const s = this.place(G, p[2][0], 0, p[2][2]);
        this.fx(this.set_('fa', 5), { g: 1.15 * s.k, pan: s.pan, wet: 0.24, rate: r.range(0.92, 1.02) });
        G.dir.shake(0.32);
      } else if (F.n === 1 && hy < 0.24) {
        F.n = 2;
        this.fx(this.set_('st', 3), { g: 0.7, rate: 0.9, wet: 0.12 });
      }
      F.y = y;
      if (F.t > 4) this.fall = null;
    }
    // feet: soft steps, now and then a squeak
    if (!G.rep)
      for (let i = 0; i < 2; i++) {
        const m = G.f[i].mo;
        if (m.rag.on) continue;
        for (let k = 0; k < 2; k++) {
          const f = m.feet[k],
            was = this.feet[i][k];
          this.feet[i][k] = f.t;
          if (was < 1 && f.t >= 1) {
            const sp = Math.hypot(m.vx, m.vz),
              s = this.place(G, f.x, 0, f.z);
            this.fx(this.set_('st', 3), {
              g: clamp(0.05 + sp * 0.06, 0.04, 0.17) * s.k,
              rate: r.range(1.25, 1.6),
              pan: s.pan,
              lp: 1500,
            });
            if (sp > 0.9 && r.chance(0.1))
              this.fx(this.set_('sq', 6), { g: r.range(0.05, 0.13), rate: r.range(0.92, 1.1), pan: s.pan, wet: 0.08 });
          }
        }
      }
    if (G.flashT > 0.1) {
      this.shutT -= dt;
      if (this.shutT <= 0) {
        this.shutT = r.range(0.05, 0.22);
        this.fx(this.set_('sh', 4), { g: r.range(0.05, 0.18), pan: r.range(-0.9, 0.9), rate: r.range(0.9, 1.15) });
      }
    }
    if (B.phase === 'fight') this.corner(dt, G);
    if (this.inArena === 1) this.booth.step(dt, G);
  }
  corner(dt, G) {
    // short, specific shouts from your own corner
    if (G.solo < 0) return;
    this.shoutT -= dt;
    if (this.shoutT > 0 || this.talkEnd > this.now || this.booth.end > this.now || this.booth.next) return;
    const me = G.f[G.solo],
      op = G.f[1 - G.solo],
      d = me.rd;
    let k = 0;
    if (op.rock > 0) k = 8;
    else if (me.rock > 0 || (me.rope > 0.4 && me.unanswered > 2)) k = 7;
    else if (me.unanswered > 3) k = 1;
    else if (me.unanswered > 2) k = 3;
    else if (me.comboN > 2 && me.unanswered === 0) k = 4;
    else if (op.body < 58) k = 5;
    else if (me.lastThrow > 5) k = 6;
    else if (d.thrown > 14 && d.jT < d.thrown * 0.3) k = 2;
    if (!k) {
      this.shoutT = 1.2;
      return;
    }
    this.shoutT = this.rng.range(10, 18);
    this.line(`t.shout.${k}`, { g: 0.62, wet: 0.2, pan: G.solo ? 0.5 : -0.5 });
  }
}

// ---- the commentary booth: one play-by-play voice, one analyst, never two at once
class Booth {
  constructor(au) {
    this.au = au;
    this.K = {};
    this.seen = new Map();
    this.n = 0;
    this.reset();
  }
  reset() {
    this.stop(0.1);
    this.end = 0;
    this.pri = 0;
    this.next = null;
    this.quiet = 0;
    this.blk = 0;
    this.wh = 0;
    this.lastScorer = -1;
    this.lastScoreAt = -Infinity;
    this.insights = new Set();
    this.said = {};
    this.hold = 0;
  }
  stop(d = 0.08) {
    if (this.cur) {
      this.au.drop(this.cur, d);
      this.cur = null;
    }
    this.end = 0;
    this.next = null;
  }
  keys(k) {
    return (
      this.K[k] ||
      (this.K[k] = Object.keys(TALK).filter(q => q === k || (q.startsWith(`${k}.`) && /^\d+$/.test(q.slice(k.length + 1)))))
    );
  }
  pick(k) {
    const L = this.keys(k)
      .slice()
      .sort((a, b) => (this.seen.get(a) || 0) - (this.seen.get(b) || 0));
    if (!L.length) return null;
    return L[Math.floor(this.au.rng.next() * Math.ceil(L.length / 2))];
  }
  say(k, pri, delay = 0.12, then = null) {
    const au = this.au;
    if (!au.talkOn || !au.ok || !au.B.talk) return false;
    const now = au.now;
    // Keep routine observations clear of the referee and corner. Only
    // major changes in the bout warrant cutting the other speaker off.
    if (pri < 4 && (this.end > now || au.talkEnd > now + delay)) return false;
    const id = this.pick(k);
    if (!id) return false;
    if (this.end > now && pri <= this.pri) return false;
    if (this.cur && this.end > now) au.drop(this.cur, 0.06);
    const expert = k[0] === 'a';
    this.cur = au.shot('talk', TALK[id], { bus: 'talk', g: expert ? .98 : 1, pan: expert ? .055 : -.055, when: delay });
    this.end = now + delay + TALK[id][1];
    this.pri = pri;
    this.quiet = 0;
    this.seen.set(id, ++this.n);
    this.next = then ? { k: then[0], pri: then[1], at: this.end + au.rng.range(0.2, 0.6) } : null;
    return true;
  }
  name(G, i, k) {
    const id = `n.${G.specs[i].id}.${k}`;
    return this.keys(id).length ? id : null;
  }
  either(a, b, p = 0.5) {
    return a && this.au.rng.chance(p) ? a : b;
  }
  event(n, e, G) {
    const r = this.au.rng;
    switch (n) {
      case 'hit': {
        const by = e.by.i,
          on = e.on.i,
          sp = e.by.mo.m < 0,
          idle = this.quiet;
        const answer = this.lastScorer === on && this.au.now - this.lastScoreAt < 1.5;
        this.lastScorer = by;
        this.lastScoreAt = this.au.now;
        if (e.kd) return;
        if (e.rock) {
          this.say(this.either(this.name(G, on, 'hurt'), 'c.hurt', 0.45), 5, 0.22, r.chance(0.6) ? ['a.hurt', 4] : null);
          return;
        }
        if (e.fp && e.fp.cut && !this.said.cut) {
          this.said.cut = 1;
          this.say('c.cut', 3, 0.35, ['a.cut', 2]);
          return;
        }
        const want =
            e.str +
            (e.counter ? 0.3 : 0) +
            (e.combo > 2 ? 0.22 : 0) +
            (e.power > 0.5 ? 0.2 : 0) +
            (e.where !== 'head' ? 0.08 : 0),
          need = lerp(1.55, 0.5, clamp((idle - 1.2) / 4.5));
        if (want < need) return;
        const side = left => (left !== sp ? 'left' : 'right');
        let k,
          then = null;
        if (e.combo >= 3) {
          k = 'c.combo';
          then = 'a.combo';
        } else if (e.counter && e.str > 0.5) {
          k = 'c.counter';
          then = 'a.counter';
        } else if (e.where !== 'head') {
          k = this.either(this.name(G, by, 'body'), 'c.body', 0.35);
          then = 'a.body';
        } else if (e.type === 'jab') {
          k = this.either(this.name(G, by, 'jab'), 'c.jab', 0.25);
          then = 'a.jab';
        } else if (e.type === 'over') k = 'c.over';
        else if (e.type.includes('upper')) k = 'c.upper';
        else if (e.type.includes('hook')) k = side(e.type === 'lhook') === 'left' ? 'c.lhook' : 'c.rhook';
        else k = `c.${side(false)}`;
        if (e.str > 0.85) k = this.either(this.name(G, by, 'land'), k, 0.3);
        // Read only completed scoring events. Reserve each observation
        // once per round and never queue it behind an unrelated call.
        const rd = e.by.rd;
        let note;
        if (e.by.roundDowns && e.str > .88) note = 'a.rally';
        else if (e.where !== 'head' && rd.bL >= 6) note = 'a.downstairs';
        else if (e.type === 'jab' && rd.jL >= 5 && rd.jL * 2 >= rd.landed) note = 'a.repeat';
        else if (answer && e.str > .64) note = 'a.answer';
        if (note && this.insights.has(note)) note = null;
        const reply = note || (then && r.chance(.34) ? then : null);
        if (this.say(k, e.str > .9 ? 2 : 1, .16, reply ? [reply, 1] : null) && note)
          this.insights.add(note);
        break;
      }
      case 'block':
        if (++this.blk > 5 && this.quiet > 4) {
          this.blk = 0;
          this.say(r.chance(0.5) ? 'c.block' : 'a.block', 1);
        }
        break;
      case 'miss':
        if (e.dodged && this.quiet > 2.6) this.say(r.chance(0.6) ? 'c.slip' : 'a.slip', 1);
        else if (e.type !== 'jab' && ++this.wh > 4 && this.quiet > 4) {
          this.wh = 0;
          this.say(r.chance(0.5) ? 'c.miss' : 'a.miss', 1);
        }
        break;
      case 'knockdown':
        this.say(this.either(this.name(G, e.on.i, 'kd'), 'c.kd', 0.45), 7, 0.3, ['a.kd', 3]);
        break;
      case 'count':
        if (e.n === 4 && !e.up) this.say(r.chance(0.5) ? 'c.count' : 'a.count', 4, 0.45);
        break;
      case 'risen':
        this.say('c.up', 5, 0.15, r.chance(0.6) ? ['a.up', 3] : null);
        break;
      case 'ten':
        this.say('c.ten', 2, 0.75);
        break;
      case 'bell':
        if (e.end) {
          this.said.end = 1;
          this.say('c.end', 3, 1.1);
        }
        break;
      case 'phase':
        this.phase(e.phase, G);
        break;
      case 'over':
        if (e.how === 'DEC') {
          const b = G.belt ?? -1;
          if (e.win >= 0)
            this.say(
              b >= 0 ? (b === e.win ? 'c.still' : 'c.new') : this.name(G, e.win, 'win') || 'c.win',
              5,
              2.3,
              b >= 0 && b !== e.win ? ['a.new', 2] : null,
            );
        } else {
          this.au.hush(0.05);
          if (e.how === 'TKO' || e.wave) this.au.shoutRef('f.stop', 0.05);
          else this.au.shoutRef('f.out', 0.7);
          this.say(e.how === 'TKO' ? 'c.tko' : 'c.ko', 8, 0.75, ['a.ko', 3]);
        }
        break;
    }
  }
  phase(p, G) {
    if (p === 'intro') this.stop(0.2);
    if (p === 'fight') {
      if (this.round !== G.bout.round) {
        this.insights.clear();
        this.round = G.bout.round;
      }
      this.lastScorer = -1;
      this.said.t = 0;
      this.quiet = 2;
      if (G.bout.round === 1) this.hold = 1.6;
    }
    if (p === 'corner') {
      const [a, b] = G.f,
        x = a.rounds.at(-1),
        y = b.rounds.at(-1);
      if (x && y) {
        const d = Math.abs(x.dmg - y.dmg);
        this.next = {
          k: x.kd !== y.kd || d > 24 ? 'a.big' : d < 9 ? 'a.close' : 'a.lull',
          pri: 1,
          at: this.au.now + (G.solo >= 0 ? 7.2 : 2.6),
        };
        if (this.next.k === 'a.lull') this.next = null;
      }
    }
    if (p === 'decision') this.stop(0.2);
  }
  replay() {
    this.say('a.replay', 4, 0.5);
  }
  step(dt, G) {
    const au = this.au,
      now = au.now,
      B = G.bout;
    if (this.end > now) return;
    if (this.end) {
      this.end = 0;
      this.cur = null;
    }
    const N = this.next;
    if (N) {
      if (now > N.at + 2.5) this.next = null;
      else if (now >= N.at) {
        this.next = null;
        this.say(N.k, N.pri, 0);
        return;
      } else return;
    }
    this.quiet += dt;
    if (B.phase !== 'fight') return;
    if (this.hold > 0) {
      this.hold -= dt;
      if (this.hold <= 0) this.say(au.rng.chance(0.6) ? 'c.open' : 'a.open', 1, 0);
      return;
    }
    if (this.quiet < 5.5 || B.clock < 4) return;
    const s = this.said,
      r = au.rng;
    for (let i = 0; i < 2; i++) {
      const f = G.f[i];
      if (f.cap < 60 && !s[`t${i}`]) {
        s[`t${i}`] = 1;
        this.say(r.chance(0.6) ? 'a.tired' : 'c.tired', 1, 0);
        return;
      }
      if (Math.max(f.sw.L, f.sw.R) > 0.62 && !s[`s${i}`]) {
        s[`s${i}`] = 1;
        this.say('a.swell', 1, 0);
        return;
      }
    }
    if (B.clock < 30 && B.clock > 12 && !this.insights.has('a.tight')) {
      const [a,b] = G.f.map(f => f.rd);
      if (a.kd === b.kd && a.landed + b.landed >= 14 && Math.abs(a.landed-b.landed) <= 2 &&
          Math.abs(a.dmg-b.dmg) < 7 && this.say('a.tight', 1, 0)) {
        this.insights.add('a.tight');
        return;
      }
    }
    if (this.quiet < 7.5) return;
    const T = au.thrown,
      i = T[0] > T[1] + 3 ? 0 : T[1] > T[0] + 3 ? 1 : -1;
    T[0] = T[1] = 0;
    if (i >= 0 && this.name(G, i, 'att') && r.chance(0.6)) this.say(this.name(G, i, 'att'), 1, 0);
    else this.say(r.chance(0.55) ? 'c.lull' : 'a.lull', 1, 0);
  }
}
