// Interface: broadcast HUD during the bout, and every menu around it.
import { THREE, clamp, damp } from './core.js';
import { ROSTER, byId } from './roster.js';
import { MAPS, keyName } from './input.js';

export const esc = s =>
  String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const $ = (s, r = document) => r.querySelector(s);
const rec = r => `${r[0]}-${r[1]}-${r[2]}, ${r[3]} KO`;
const mmss = s => {
  s = Math.max(0, Math.ceil(s - 1e-3));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const ht = c => {
  const i = Math.round(c / 2.54);
  return `${Math.floor(i / 12)} ft ${i % 12} in`;
};
const STY = { out: 'Out-boxer', box: 'Boxer-puncher', press: 'Pressure fighter', slug: 'Slugger', count: 'Counter-puncher' };
const STATS = [
  ['pow', 'Power'],
  ['spd', 'Speed'],
  ['chin', 'Chin'],
  ['sta', 'Stamina'],
  ['def', 'Defence'],
  ['foot', 'Footwork'],
  ['acc', 'Accuracy'],
];
export const LEVELS = ['Amateur', 'Contender', 'Champion', 'Legend'];
const NAMES = {
  jab: 'jab',
  cross: 'cross',
  lhook: 'lead hook',
  rhook: 'rear hook',
  lupper: 'lead uppercut',
  rupper: 'rear uppercut',
  over: 'overhand',
};
const many = (n, one, more = `${one}s`) => `${n} ${n === 1 ? one : more}`;
export const pic = f => f.pic || `./assets/ui/${f.id}.jpg`;

export class UI {
  constructor(app) {
    this.app = app;
    this.hud = $('#hud');
    this.layer = $('#layer');
    this.scrim = $('#scrim');
    this.side = [...document.querySelectorAll('.side')].map(s => ({
      el: s,
      h: $('h2', s),
      call: $('.call', s),
      v: [...s.querySelectorAll('.v')],
      lag: $('.lag', s),
      cap: $('.cap', s),
      c: {},
      lg: 1,
      callT: 0,
    }));
    this.ck = $('.ck');
    this.rd = $('.clock .rd');
    this.clock = $('.clock');
    this.cardEl = $('#card');
    this.countEl = $('#count');
    this.third = $('#third');
    this.rep = $('#rep');
    this.les = $('#lesson');
    this.cardT = 0;
    this.thirdT = 0;
    this.name = '';
    this._p = new THREE.Vector3();
    document.addEventListener('click', e => {
      const b = e.target.closest('[data-a]');
      if (b && !b.disabled) {
        app.act(b.dataset.a, b.dataset.v, b);
      }
    });
    this.layer.addEventListener('input', e => {
      if (e.target.dataset.s) app.setting(e.target.dataset.s, e.target);
    });
  }

  // ---- screens
  show(name, html, { scrim = '', hud = false, focus = true } = {}) {
    this.name = name;
    this.layer.innerHTML = html;
    this.scrim.hidden = !html || scrim === null;
    this.scrim.className = scrim || '';
    this.hud.hidden = !hud;
    const f = this.layer.querySelector('[data-f]') || this.layer.querySelector('button');
    if (f && focus && this.app.input.last !== 'touch') f.focus({ preventScroll: true });
  }
  clear() {
    this.show('', '', { hud: true, scrim: null });
  }

  home(car) {
    const f = this.app.face();
    const c = car
      ? car.champ
        ? `Champion, ${many(car.def, 'defence')}`
        : `Ranked ${car.rank}, ${car.rec[0]}-${car.rec[1]}-${car.rec[2]}`
      : 'Seven fights to the title';
    this.show(
      'home',
      `<div class="home"><div class="mast">Championship boxing</div><h1>Lineal</h1><nav aria-label="Main menu">
      <button type="button" data-a="setup" data-v="solo" data-f>Fight<small>Single bout</small></button>
      <button type="button" data-a="career">Career<small>${esc(c)}</small></button>
      <button type="button" data-a="train">Training camp<small>Learn the controls</small></button>
      <button type="button" data-a="setup" data-v="two">Two players<small>One keyboard or pads</small></button>
      <button type="button" data-a="setup" data-v="watch">Ringside<small>Watch a bout</small></button></nav>
      <div class="links"><button type="button" data-a="controls">Controls</button><button type="button" data-a="settings">Settings</button><button type="button" data-a="about">Credits</button></div></div>
      <aside class="profile"><span>${esc(f.nick)}</span><strong>${esc(f.name)}</strong>
      <div>${esc(f.from)}<b>${rec(f.rec)}</b></div></aside>`,
    );
  }

  setup(o) {
    // o: {mode, pick:[id,id], act, level, rounds, secs}
    const A = this.app.boxer(o.pick[0]),
      B = this.app.boxer(o.pick[1]);
    const who =
      o.mode === 'solo' ? ['You', 'Opponent'] : o.mode === 'two' ? ['Player 1', 'Player 2'] : ['Red corner', 'Blue corner'];
    const card = (f, i) =>
      `<button type="button" class="pick ${i ? 'b' : 'r'} ${o.act === i ? 'act' : ''}" data-a="side" data-v="${i}" aria-pressed="${o.act === i}"><span class="cn"></span><img src="${pic(f)}" alt=""><span class="ch">${who[i]}</span><span class="in"><span class="alias">${esc(f.nick)}</span><h3>${esc(f.name)}</h3><p>${rec(f.rec)}</p><span class="stance">${esc(STY[f.style])} &nbsp; / &nbsp; ${f.southpaw ? 'Southpaw' : 'Orthodox'}</span></span></button>`;
    const seg = (key, vals, cur, lab) =>
      `<div class="opt"><span id="l-${key}">${lab}</span><div class="seg" role="group" aria-labelledby="l-${key}">${vals.map(([v, t]) => `<button type="button" data-a="opt" data-v="${key}:${v}" aria-pressed="${v === cur}">${t}</button>`).join('')}</div></div>`;
    this.show(
      'setup',
      `<div class="scr"><div class="wrap su"><div class="head"><button type="button" class="back" data-a="home">Menu</button><h2>${o.mode === 'solo' ? 'Fight card' : o.mode === 'two' ? 'Two players' : 'Ringside'}</h2></div>
      ${card(A, 0)}<div class="mid"><div class="cmp">${STATS.map(([k, n]) => `<b>${A.stats[k]}</b><i style="--v:${bar(A.stats[k])}"></i><span>${n}</span><i class="b" style="--v:${bar(B.stats[k])}"></i><b>${B.stats[k]}</b>`).join('')}</div>
      ${
        o.mode === 'two'
          ? ''
          : seg(
              'level',
              LEVELS.map((n, i) => [i, n]),
              o.level,
              'Difficulty',
            )
      }${seg(
        'rounds',
        [
          [1, '1'],
          [3, '3'],
          [6, '6'],
          [10, '10'],
          [12, '12'],
        ],
        o.rounds,
        'Rounds',
      )}${seg(
        'secs',
        [
          [60, '1:00'],
          [90, '1:30'],
          [120, '2:00'],
          [180, '3:00'],
        ],
        o.secs,
        'Round length',
      )}</div>${card(B, 1)}
      <div class="thumbs" role="group" aria-label="Boxers">${this.app
        .list()
        .map(
          f =>
            `<button type="button" data-a="pick" data-v="${f.id}" class="${f.id === o.pick[0] ? 'r' : ''} ${f.id === o.pick[1] ? 'b' : ''}" aria-label="${esc(f.name)}"><img src="${pic(f)}" alt=""><span>${esc(f.look.short)}</span></button>`,
        )
        .join('')}</div>
      <div class="foot"><button type="button" class="btn alt" data-a="random">Random match</button><button type="button" class="btn go" data-a="fight" data-f>${o.mode === 'watch' ? 'Watch' : 'Fight'}</button></div></div></div>`,
      { scrim: 'full' },
    );
  }

  tape(A, B, o) {
    // tale of the tape, shown while both boxers load
    const R = [
      ['Record', rec(A.rec), rec(B.rec)],
      ['Age', A.age, B.age],
      ['Height', ht(A.ht), ht(B.ht)],
      ['Weight', `${Math.round(A.wt * 2.2046)} lb`, `${Math.round(B.wt * 2.2046)} lb`],
      ['Stance', A.southpaw ? 'Southpaw' : 'Orthodox', B.southpaw ? 'Southpaw' : 'Orthodox'],
      ['Style', STY[A.style], STY[B.style]],
    ];
    const card = (f, i) =>
      `<div class="pick ${i ? 'b' : ''}"><span class="cn"></span><img src="${pic(f)}" alt=""><div class="in"><h3>${esc(f.name)}</h3><p>${esc(f.nick)}</p><p>${esc(f.from)}</p></div></div>`;
    this.show(
      'tape',
      `<div class="tot">${card(A, 0)}<div class="mid"><h2>${esc(o.title || `${o.rounds} ${o.rounds === 1 ? 'round' : 'rounds'}`)}</h2><table>${R.map(r => `<tr><td>${r[1]}</td><td>${r[0]}</td><td>${r[2]}</td></tr>`).join('')}</table><div class="pr"><i id="tapebar"></i></div></div>${card(B, 1)}</div>`,
      { scrim: 'full', focus: false },
    );
  }
  tapeProgress(p) {
    const b = $('#tapebar');
    if (b) b.style.transform = `scaleX(${p})`;
  }

  wait(text) {
    this.show(
      'wait',
      `<div class="scr"><div class="wrap"><div class="head"><button type="button" class="back" data-a="home">Menu</button><h2>Career</h2></div><div class="prose"><p role="status">${esc(text)}</p></div></div></div>`,
      { scrim: 'full' },
    );
  }
  career(c, next) {
    if (!c) {
      this.show(
        'career',
        `<div class="scr"><div class="wrap"><div class="head"><button type="button" class="back" data-a="home">Menu</button><h2>Start a career</h2></div><div class="sb">
        <div class="prose"><p>There is one lineal champion: the man who beat the man. Start at the bottom of the rankings, win seven fights, and take it from Solomon Vance. Lose and you slip a place. Between fights you pick what to work on in camp, and it sticks.</p></div>
        <div class="thumbs cr" role="group" aria-label="Choose your boxer">${this.app
          .list()
          .filter(f => !f.champ)
          .map(
            f =>
              `<button type="button" data-a="carpick" data-v="${f.id}" class="${this.app.carPick === f.id ? 'r' : ''}" aria-label="${esc(f.name)}"><img src="${pic(f)}" alt=""><span>${esc(f.look.short)}</span></button>`,
          )
          .join(
            '',
          )}<button type="button" data-a="make" aria-label="Create your own boxer" style="display:grid;place-items:center;background:var(--ink);color:#141112;font-weight:700;font-size:20px;line-height:1.1;text-align:center;padding:6px">Create a boxer</button></div>
        ${(f => `<div class="car"><div class="pick"><span class="cn"></span><img src="${pic(f)}" alt=""><div class="in"><h3>${esc(f.name)}</h3><p>${STY[f.style]}, ${f.southpaw ? 'southpaw' : 'orthodox'}, ${esc(f.from)}</p></div></div><div class="tape" style="justify-content:flex-start"><p>${esc(f.bio)}</p><div class="cmp" style="grid-template-columns:92px minmax(0,1fr) 34px">${STATS.map(([k, n]) => `<span style="text-align:left">${n}</span><i class="b" style="--v:${bar(f.stats[k])}"></i><b>${f.stats[k]}</b>`).join('')}</div></div></div>`)(this.app.boxer(this.app.carPick))}</div>
        <div class="foot"><button type="button" class="btn go" data-a="carstart" data-f>Turn professional</button></div></div></div>`,
        { scrim: 'full' },
      );
      return;
    }
    const me = this.app.boxer('me'),
      L = this.app.ladder(),
      CM = this.app.camps();
    this.show(
      'career',
      `<div class="scr"><div class="wrap"><div class="head"><button type="button" class="back" data-a="home">Menu</button><h2>${c.champ ? 'Lineal champion' : `Ranked ${c.rank}`}</h2></div><div class="sb">
      <div class="car"><div class="pick"><span class="cn"></span><img src="${pic(me)}" alt=""><div class="in"><h3>${esc(me.name)}</h3><p>${many(c.rec[0], 'win')}, ${many(c.rec[1], 'loss', 'losses')}, ${many(c.rec[2], 'draw')}. ${c.rec[3]} by knockout.</p>${c.hist.length ? `<p>${esc(c.hist[c.hist.length - 1])}</p>` : ''}</div></div>
      <div class="tape" style="justify-content:flex-start;gap:14px"><ol class="lad">${L.map(r => `<li class="${r.me ? 'me' : r.next ? 'nx' : r.beaten ? 'bt2' : ''}"><b>${r.n === 0 ? 'C' : r.n}</b><img src="${pic(r.f)}" alt=""><span>${esc(r.f.name)}</span><small>${r.me ? 'You' : r.next ? 'Next' : r.beaten ? 'Beaten' : STY[r.f.style]}</small></li>`).join('')}</ol>
      <div class="opt"><span id="l-camp">Camp before the next fight</span><div class="camp" role="group" aria-labelledby="l-camp">${CM.map(m => `<button type="button" data-a="camp" data-v="${m.id}" aria-pressed="${c.camp === m.id}">${m.name}<small>${m.txt}</small></button>`).join('')}</div></div></div></div></div>
      <div class="foot"><button type="button" class="btn alt" data-a="retire">Retire</button><button type="button" class="btn go" data-a="carfight" data-f>${c.champ ? 'Defend the title' : next.champ ? 'Fight for the title' : `Fight ${esc(next.look.short)}`}</button></div></div></div>`,
      { scrim: 'full' },
    );
  }

  maker(m) {
    // create a boxer
    const T = this.app.makerOpts();
    const seg = (k, vals, lab) =>
      `<div class="opt"><span id="m-${k}">${lab}</span><div class="seg" role="group" aria-labelledby="m-${k}" style="flex-wrap:wrap">${vals.map((t, i) => `<button type="button" data-a="mk" data-v="${k}:${i}" aria-pressed="${m[k] === i}" style="flex:1 0 auto;padding:4px 12px">${t}</button>`).join('')}</div></div>`;
    const sw = (k, vals, lab) =>
      `<div class="opt"><span id="m-${k}">${lab}</span><div class="sw" role="group" aria-labelledby="m-${k}">${vals.map((c, i) => `<button type="button" data-a="mk" data-v="${k}:${i}" aria-pressed="${m[k] === i}" aria-label="${lab} ${i + 1}" style="--c:${c[0] === '#' ? c : c[1]}"></button>`).join('')}</div></div>`;
    this.show(
      'maker',
      `<div class="scr"><div class="wrap mk"><div class="head"><button type="button" class="back" data-a="career">Back</button><h2>Create a boxer</h2></div>
      <div class="sb"><div class="opt"><label for="mk-name">Name</label><input type="text" id="mk-name" maxlength="22" autocomplete="off" spellcheck="false" value="${esc(m.name)}" data-s="mkname"></div>
      ${sw('skin', T.skin, 'Skin')}${seg('face', T.face, 'Face')}${seg('hair', T.hair, 'Hair')}${seg('beard', T.beard, 'Beard')}${seg('build', T.build, 'Build')}${seg('stance', ['Orthodox', 'Southpaw'], 'Stance')}${seg('style', T.style, 'Style')}${sw('col', T.col, 'Trunks')}${sw('glove', T.glove, 'Gloves')}</div>
      <div class="foot"><button type="button" class="btn go" data-a="mkdone">Use this boxer</button></div></div></div>`,
      { focus: false },
    );
  }

  controls(from) {
    const K = c => `<kbd>${esc(keyName(c))}</kbd>`,
      M = MAPS.solo,
      R = [
        ['Move', [M.up, M.left, M.down, M.right]],
        ['Dart', null, 'Tap a direction twice'],
        ['Jab', [M.jab]],
        ['Cross', [M.cross]],
        ['Lead hook', [M.lhook]],
        ['Rear hook', [M.rhook]],
        ['Lead uppercut', [M.lupper]],
        ['Rear uppercut', [M.rupper]],
        ['Overhand', [M.over]],
        ['Punch to the body', [M.body], ' while punching'],
        ['Load up', null, 'Hold the punch key'],
        ['Guard', [M.guard]],
        ['Low guard', [M.guard, M.body]],
        ['Slip, duck, pull back', [M.sl, M.sd, M.sr, M.su]],
        ['Beat the count', null, 'Hammer any punch'],
        ['Pause', null, '<kbd>Esc</kbd>'],
      ];
    const row = (n, k, t = '') => `<div><span>${n}</span><span>${(k || []).map(K).join('')}${t}</span></div>`;
    const two = (m, t) =>
      `<div><h3>${t}</h3><div class="keys">${[
        ['Move', [m.up, m.left, m.down, m.right]],
        ['Jab, cross', [m.jab, m.cross]],
        ['Hooks', [m.lhook, m.rhook]],
        ['Uppercuts', [m.lupper, m.rupper]],
        ['Overhand', [m.over]],
        ['Body', [m.body]],
        ['Guard', [m.guard]],
        ['Slip and duck', [m.guard], ' and a direction'],
      ]
        .map(r => row(...r))
        .join('')}</div></div>`;
    const sec = (t, rows) => `<div><h3>${t}</h3><div class="keys">${rows}</div></div>`;
    const keys = sec('Keyboard', R.map(r => row(...r)).join(''));
    const touch = sec(
      'Touchscreen',
      [
        ['Move', 'Drag on the left side'],
        ['Dart', 'Tap twice, then drag'],
        ['Lead hand', 'Left column of buttons'],
        ['Rear hand', 'Right column of buttons'],
        ['Punch to the body', 'Swipe down on the button'],
        ['Load up', 'Hold the button'],
        ['Overhand', 'Swipe up on Cross'],
        ['Guard', 'Hold Guard'],
        ['Slip, duck, pull back', 'Hold Guard and drag'],
      ]
        .map(r => row(r[0], null, r[1]))
        .join(''),
    );
    const pad = sec(
      'Gamepad',
      [
        ['Move', 'Left stick'],
        ['Slip and duck', 'Right stick'],
        ['Jab, cross', 'X, Y'],
        ['Hooks', 'A, B'],
        ['Uppercuts', 'Shoulder buttons'],
        ['Overhand', 'Press the right stick'],
        ['Body', 'Left trigger'],
        ['Guard', 'Right trigger'],
      ]
        .map(r => row(r[0], null, r[1]))
        .join(''),
    );
    const d = this.app.input.last,
      order = d === 'touch' ? [touch, pad, keys] : d === 'pad' ? [pad, keys, touch] : [keys, touch, pad];
    this.show(
      'controls',
      `<div class="scr"><div class="wrap"><div class="head"><button type="button" class="back" data-a="${from === 'pause' ? 'pausemenu' : 'home'}" data-f>Back</button><h2>Controls</h2></div><div class="sb">${order.join('')}${two(MAPS.left, 'Two players, player 1')}${two(MAPS.right, 'Two players, player 2')}</div></div></div>`,
      { scrim: 'full', hud: false },
    );
  }

  settings(s, from, auto) {
    const seg = (key, vals, cur, lab) =>
      `<div class="opt"><span id="s-${key}">${lab}</span><div class="seg" role="group" aria-labelledby="s-${key}">${vals.map(([v, t]) => `<button type="button" data-a="set" data-v="${key}:${v}" aria-pressed="${String(v) === String(cur)}">${t}</button>`).join('')}</div></div>`;
    const rng = (k, n) =>
      `<label for="r-${k}"><span>${n}</span><input type="range" id="r-${k}" min="0" max="100" value="${Math.round(s[k] * 100)}" data-s="${k}" style="--p:${Math.round(s[k] * 100)}%"><output>${Math.round(s[k] * 100)}</output></label>`;
    this.show(
      'settings',
      `<div class="scr"><div class="wrap"><div class="head"><button type="button" class="back" data-a="${from === 'pause' ? 'pausemenu' : 'home'}" data-f>Back</button><h2>Settings</h2></div><div class="sb"><div class="set">
      ${seg(
        'q',
        [
          ['auto', `Auto${s.q === 'auto' && auto ? ` (${auto})` : ''}`],
          ['low', 'Low'],
          ['medium', 'Medium'],
          ['high', 'High'],
          ['ultra', 'Ultra'],
        ],
        s.q,
        'Graphics',
      )}
      <div>${rng('music', 'Music')}${rng('sfx', 'Effects')}${rng('voice', 'Voices')}</div>
      ${seg(
        'com',
        [
          ['1', 'On'],
          ['0', 'Off'],
        ],
        s.com === false ? '0' : '1',
        'Commentary',
      )}
      ${seg(
        'cam',
        [
          ['near', 'Close'],
          ['mid', 'Broadcast'],
          ['far', 'Wide'],
        ],
        s.cam,
        'Camera',
      )}${seg(
        'shake',
        [
          ['1', 'On'],
          ['0', 'Off'],
        ],
        s.shake ? '1' : '0',
        'Camera shake and slow motion',
      )}
      ${seg(
        'ts',
        [
          ['0.88', 'Small'],
          ['1', 'Medium'],
          ['1.16', 'Large'],
        ],
        s.ts,
        'Touch buttons',
      )}${seg(
        'swap',
        [
          ['0', 'Stick left'],
          ['1', 'Stick right'],
        ],
        s.swap ? '1' : '0',
        'Touch layout',
      )}
      ${from === 'pause' ? '' : '<div class="row"><button type="button" class="btn alt" data-a="wipe">Erase career and settings</button></div>'}</div></div></div></div>`,
      { scrim: 'full' },
    );
  }

  about() {
    this.show(
      'about',
      `<div class="scr"><div class="wrap"><div class="head"><button type="button" class="back" data-a="home" data-f>Back</button><h2>Credits</h2></div><div class="sb"><div class="prose">
      <p>Every boxer, sponsor and title in Lineal is invented. Any likeness to a real person is a coincidence.</p>
      <h3>Characters</h3><p>Body sculpt from the Human Base Meshes by Blender Studio (CC0). Face shapes and skin photographs from the MakeHuman community assets (CC0), reworked for this game.</p>
      <h3>Sound</h3><p>${esc(this.app.soundCredits())}</p>
      <h3>Software</h3><p>three.js (MIT) draws the scene. Typefaces are Anton and Barlow Condensed (SIL Open Font License).</p></div></div></div></div>`,
      { scrim: 'full' },
    );
  }

  pause(mode) {
    this.show(
      'pause',
      `<div class="panel mid" role="dialog" aria-label="Paused"><h2>${mode === 'train' ? 'Training camp' : 'Paused'}</h2><div class="col"><button type="button" class="btn go" data-a="resume" data-f>Resume</button>${mode === 'train' ? '<button type="button" class="btn alt" data-a="nextlesson">Skip this lesson</button>' : mode === 'career' ? '' : '<button type="button" class="btn alt" data-a="restart">Restart</button>'}<button type="button" class="btn alt" data-a="controls" data-v="pause">Controls</button><button type="button" class="btn alt" data-a="settings" data-v="pause">Settings</button><button type="button" class="btn alt" data-a="quit">${mode === 'career' ? 'Throw in the towel' : mode === 'train' ? 'Leave camp' : 'Leave the bout'}</button></div></div>`,
      { scrim: 'full', hud: true },
    );
  }

  ask(title, text, yes, act) {
    this.show(
      'ask',
      `<div class="panel mid" role="alertdialog" aria-label="${esc(title)}"><h2>${esc(title)}</h2><p>${esc(text)}</p><div class="col"><button type="button" class="btn go" data-a="${act}">${esc(yes)}</button><button type="button" class="btn alt" data-a="home" data-f>Cancel</button></div></div>`,
      { scrim: 'full' },
    );
  }

  corner(G) {
    // between rounds
    const adv = G.solo >= 0 ? advice(G, G.solo) : '';
    if (adv) this.app.audio.trainer(adv);
    const B = G.bout,
      [a, b] = G.f,
      A = a.rounds[a.rounds.length - 1] || a.newStats(),
      Z = b.rounds[b.rounds.length - 1] || b.newStats();
    const T = B.totals()[0];
    const S = G.specs;
    const r = (n, x, y, big = x, small = y) =>
      `<tr><td class="${big > small ? 'w' : ''}">${x}</td><td>${n}</td><td class="${small > big ? 'w' : ''}">${y}</td></tr>`;
    this.show(
      'corner',
      `<div class="panel" role="dialog" aria-label="Between rounds"><h2>After round ${B.round}</h2><table><tr><th>${esc(S[0].look.short)}</th><th></th><th>${esc(S[1].look.short)}</th></tr>${r('landed', `${A.landed} of ${A.thrown}`, `${Z.landed} of ${Z.thrown}`, A.landed, Z.landed)}${r('power punches', A.pL, Z.pL)}${r('to the body', A.bL, Z.bL)}${A.kd || Z.kd ? r('knockdowns', A.kd, Z.kd) : ''}${r('ringside card', T[0], T[1])}</table>${G.solo >= 0 ? `<p style="margin-top:12px">${esc(ADVICE[adv])}</p>` : ''}<div class="col"><button type="button" class="btn" data-a="skip" data-f>Next round</button></div></div>`,
      { scrim: 'low', hud: false },
    );
  }

  result(G, o) {
    const B = G.bout,
      R = B.result,
      [a, b] = G.f,
      S = G.specs,
      w = R.win >= 0 ? S[R.win] : null,
      tot = f => f.tot;
    const A = tot(a),
      Z = tot(b);
    const how =
      R.how === 'DEC'
        ? w
          ? R.kind[0].toUpperCase() + R.kind.slice(1)
          : 'The judges could not split them'
        : `${R.how === 'KO' ? 'Knockout' : 'Stoppage'}, round ${R.round}, ${mmss(R.time + 0.999)}`;
    const r = (n, x, y, big = x, small = y) =>
      `<tr><td class="${big > small ? 'w' : ''}">${x}</td><td>${n}</td><td class="${small > big ? 'w' : ''}">${y}</td></tr>`;
    const opt = h => (R.cards ? h.replace('<tr>', '<tr class="opt2">') : h); /* left out where the screen is short */
    this.show(
      'result',
      `<div class="panel" role="dialog" aria-label="Result"><h2>${w ? `${esc(w.look.short)} wins` : 'A draw'}</h2><p>${esc(how)}</p>${o.note ? `<p>${esc(o.note)}</p>` : ''}
      <table>${R.cards ? `<tr><th>${esc(S[0].look.short)}</th><th></th><th>${esc(S[1].look.short)}</th></tr>${R.cards.map((c, i) => r(`judge ${i + 1}`, c[0], c[1])).join('')}` : `<tr><th>${esc(S[0].look.short)}</th><th></th><th>${esc(S[1].look.short)}</th></tr>`}${r('landed', `${A.landed} of ${A.thrown}`, `${Z.landed} of ${Z.thrown}`, A.landed, Z.landed)}${opt(r('jabs', A.jL, Z.jL))}${r('power punches', A.pL, Z.pL)}${opt(r('to the body', A.bL, Z.bL))}${r('knockdowns', A.kd, Z.kd)}</table>
      <div class="col">${o.career ? '<button type="button" class="btn go" data-a="career" data-f>Continue</button>' : '<button type="button" class="btn go" data-a="restart" data-f>Rematch</button><button type="button" class="btn alt" data-a="resetup">New match</button>'}<button type="button" class="btn alt" data-a="quit">Menu</button></div></div>`,
      { scrim: 'low', hud: false },
    );
  }

  // ---- bout HUD
  begin(G, o) {
    this.o = o;
    this.clear();
    const S = G.specs;
    this.hud.classList.remove('rp', 'in');
    this.hud.classList.toggle('camp', o.mode === 'train');
    this.rep.hidden = true;
    this.thirdT = 0;
    this.cs = undefined;
    this.third.hidden = true;
    this.countEl.className = '';
    this.cardEl.className = '';
    this.les.hidden = true;
    this.side.forEach((s, i) => {
      s.h.innerHTML = `<span>${esc(S[i].look.short)}</span>`;
      s.lg = 1;
      s.c = {};
      s.kd = 0;
      s.call.className = 'call';
    });
    this.rd.textContent = o.mode === 'train' ? 'Camp' : `Round 1 of ${o.rounds}`;
    this.setT(this.ck, o.mode === 'train' ? '' : mmss(o.secs));
  }
  setT(el, t) {
    if (el._t !== t) {
      el._t = t;
      el.textContent = t;
    }
  }
  sx(el, v) {
    v = Math.round(v * 500) / 500;
    if (el._v !== v) {
      el._v = v;
      el.style.transform = `scaleX(${v})`;
    }
  }
  card(t, sub = '', time = 1.5) {
    this.cardEl.innerHTML = `${esc(t)}${sub ? `<small>${esc(sub)}</small>` : ''}`;
    this.cardEl.className = 'on';
    this.cardT = time;
  }
  banner(cls, title, sub = '', time = 2) {
    for (const s of this.side) {
      s.callT = 0;
      s.call.className = 'call';
    }
    const t = this.third;
    t.hidden = false;
    t.className = `${cls} hi`;
    t.style.animation = 'none';
    void t.offsetWidth;
    t.style.animation = '';
    t.innerHTML = `<h3>${esc(title)}</h3>${sub ? `<p>${esc(sub)}</p>` : ''}`;
    this.thirdT = time;
  }
  countSide(G) {
    // put the referee's count where nobody is standing
    const c = G.g.cam,
      P = [G.v[0], G.v[1], G.refV].map(v => {
        const h = v.headPos();
        return this._p.set(h[0], h[1], h[2]).project(c).toArray();
      });
    const room = [-0.72, 0, 0.72].map(x => Math.min(1.2, ...P.map(p => (p[2] > 1 || p[1] < -0.02 ? 9 : Math.abs(p[0] - x)))));
    const best = room.indexOf(Math.max(...room));
    if (this.cs === undefined || room[best] - room[this.cs] > 0.22) this.cs = best;
    return ['on l', 'on m', 'on'][this.cs];
  }
  call(i, t, time = 1) {
    const s = this.side[i];
    s.call.textContent = t;
    s.call.className = 'call on';
    s.callT = time;
  }

  event(n, e, G) {
    const camp = this.app.camp;
    if (camp) camp.event(n, e);
    if (n === 'hit' && !camp && this.thirdT <= 0) {
      const i = e.by.i,
        c = e.combo;
      if (e.zone === 'liver' || (e.where !== 'head' && e.rock)) this.call(i, 'Liver shot', 1.2);
      else if (e.counter && e.str > 0.5) this.call(i, `Counter ${NAMES[e.type]}`, 1.1);
      else if (c >= 3) this.call(i, `${c}-punch combination`, 1.1);
      else if (e.power > 0.5) this.call(i, `Loaded ${NAMES[e.type]}`, 1.1);
      if (e.rock) this.call(i, `${G.specs[e.on.i].look.short} is hurt`, 1.7);
    }
    if (n === 'knockdown') {
      const s = this.side[e.on.i];
      s.kd++;
      s.h.innerHTML = `<span>${esc(G.specs[e.on.i].look.short)}</span><em>${s.kd > 1 ? `Down ×${s.kd}` : 'Down'}</em>`;
      this.banner(
        e.on.i ? 'blue' : 'red',
        `${G.specs[e.on.i].look.short} is down`,
        `${NAMES[e.e.type][0].toUpperCase() + NAMES[e.e.type].slice(1)} from ${G.specs[e.by.i].look.short}`,
        1.9,
      );
      this.cs = undefined;
    }
    if (n === 'count') {
      const c = this.countEl,
        b = c.firstElementChild;
      b.textContent = e.n;
      b.className = '';
      void b.offsetWidth;
      b.className = 'tick';
      c.className = this.countSide(G);
    }
    if (n === 'rising') {
      $('.up', this.countEl).hidden = true;
    }
    if (n === 'resume' || n === 'boxon') this.countEl.className = '';
    if (n === 'phase') {
      const p = e.phase;
      if (p === 'count') {
        const hum = G.hum[G.bout.down.i],
          u = $('.up', this.countEl);
        u.hidden = !hum || G.bout.down.koed;
        $('span', u).textContent =
          this.app.input.last === 'touch' ? 'Tap punches fast to get up' : 'Hammer a punch key to get up';
        this.countEl.firstElementChild.textContent = '';
      }
      if (p === 'corner') {
        this.countEl.className = '';
        this.app.cornerOpen();
      }
      this.hud.classList.toggle('in', p === 'intro' || p === 'decision' || p === 'over');
      if (p === 'intro' || (p === 'ready' && !G.rep)) {
        this.rep.hidden = p !== 'intro';
        this.rep.firstElementChild.textContent = '';
      }
      if (p === 'decision')
        this.banner('', 'To the scorecards', `${G.bout.o.rounds} ${G.bout.o.rounds === 1 ? 'round' : 'rounds'} complete`, 3);
      if (p === 'over') this.countEl.className = '';
    }
  }
  round(n) {
    this.third.hidden = true;
    const o = this.o;
    if (this.name) this.clear();
    if (o.mode === 'train') return;
    this.setT(this.rd, `Round ${n} of ${o.rounds}`);
    this.side.forEach((s, i) => {
      void i;
      s.h.querySelector('em')?.remove();
    });
    this.card(n === o.rounds && n > 1 ? 'Final round' : `Round ${n}`, '', 1.35);
  }
  intro(i, G) {
    const S = G.specs[i],
      t = this.third;
    this.thirdT = 0;
    t.hidden = false;
    t.style.animation = 'none';
    void t.offsetWidth;
    t.style.animation = '';
    if (i < 2) {
      t.className = i ? 'blue' : 'red';
      t.innerHTML = `<h3>${esc(S.name)}</h3><p>${esc(S.nick)}, ${esc(S.from)}</p><p>${rec(S.rec)}. ${ht(S.ht)}, ${Math.round(S.wt * 2.2046)} lb</p>`;
    } else {
      t.className = '';
      t.innerHTML = `<h3>${esc(this.o.title || 'Tonight')}</h3><p>${this.o.rounds} ${this.o.rounds === 1 ? 'round' : 'rounds'} of ${mmss(this.o.secs)}</p>`;
    }
  }
  replay(on) {
    this.hud.classList.toggle('rp', on);
    this.rep.hidden = !on;
    this.rep.firstElementChild.textContent = 'Replay';
    if (on) this.third.hidden = true;
    if (!on) this.app.replayDone();
  }
  over(e, G) {
    if (e.how !== 'DEC' && e.win >= 0)
      this.banner(
        e.win ? 'blue' : 'red',
        `${G.specs[e.win].look.short} wins by ${e.how === 'KO' ? 'knockout' : 'stoppage'}`,
        `Round ${e.round}, ${mmss(e.time + 0.999)}`,
        6,
      );
    this.app.boutOver(e, G);
  }
  lesson(c, done = false) {
    const l = c.l,
      L = this.les,
      d = this.app.input.last === 'touch' ? 'touch' : this.app.input.last === 'pad' ? 'pad' : 'key';
    L.hidden = false;
    L.className = done ? 'done' : '';
    const t = esc(l.text[d]).replace(/\{(\w+)\}/g, (_, k) => `<kbd>${esc(keyName(MAPS.solo[k]))}</kbd>`);
    const n = l.need === Infinity ? '' : l.id === 'move' ? '' : `${Math.floor(c.n)} of ${l.need}`;
    const key = l.id + d + done;
    if (L._k !== key) {
      L._k = key;
      L.innerHTML = `<h3>${done ? 'Good work' : l.title}<span></span></h3><p>${t}</p><div class="will"><i></i></div>`;
    }
    $('h3 span', L).textContent = n;
    $('.will i', L).style.transform = `scaleX(${l.need === Infinity ? 0 : clamp(c.n / l.need)})`;
  }
  frame(dt, G) {
    if (this.cardT > 0) {
      this.cardT -= dt;
      if (this.cardT <= 0) this.cardEl.className = '';
    }
    if (this.thirdT > 0) {
      this.thirdT -= dt;
      if (this.thirdT <= 0) this.third.hidden = true;
    }
    const B = G.bout;
    if (!B || this.hud.hidden) return;
    for (let i = 0; i < 2; i++) {
      const f = G.f[i],
        s = this.side[i],
        h = clamp(f.head / 100);
      if (s.callT > 0) {
        s.callT -= dt;
        if (s.callT <= 0) s.call.className = 'call';
      }
      s.lg = h > s.lg ? h : damp(s.lg, h, 2.2, dt);
      this.sx(s.v[0], h);
      this.sx(s.lag, s.lg);
      this.sx(s.v[1], clamp(f.body / 100));
      this.sx(s.v[2], clamp(f.sta / 100));
      this.sx(s.cap, clamp(f.cap / 100));
      const hurt = f.rock > 0 || h < 0.16;
      if (s.hurt !== hurt) {
        s.hurt = hurt;
        s.el.classList.toggle('hurt', hurt);
      }
    }
    if (this.o.mode !== 'train') {
      this.setT(this.ck, mmss(B.clock));
      const late = B.phase === 'fight' && B.clock <= 10;
      if (this._late !== late) {
        this._late = late;
        this.clock.classList.toggle('late', late);
      }
    }
    if (B.phase === 'count' && G.hum[B.down.i]) this.sx(this._will || (this._will = $('.will i', this.countEl)), clamp(B.will));
    if (this.app.camp) this.app.camp.frame(dt);
  }
}
const bar = v => clamp((v - 50) / 50).toFixed(3);

const ADVICE = {
  cut: "Keep that glove up by the cut. Let me take care of the rest.",
  down: "You're back up. Breathe. Give me the jab and move.",
  had: "You put him down once. Don't rush it now. Set it up again.",
  blow: "Deep breath. Pick your spots. Get your legs back.",
  low: "He's going downstairs. Tuck your elbows in and answer him.",
  easy: "You're too easy to find. Slip, then come right back.",
  air: "You're reaching. Step in with that jab first.",
  dig: "Stay on the body. I want those hands coming down.",
  jab: "Where's my jab? Everything starts with that jab.",
  win: "Good round. Bring those hands home after you throw.",
  close: "This one's close. Get the last punch in there.",
};
function advice(G, i) {
  // one honest observation from the round just boxed: a key into ADVICE, and the trainer's recorded line
  const me = G.f[i],
    op = G.f[1 - i],
    m = me.rounds.at(-1),
    o = op.rounds.at(-1);
  if (!m || !o) return 'close';
  if (me.cuts.L > 0.4 || me.cuts.R > 0.4) return 'cut';
  if (m.kd < o.kd) return 'down';
  if (m.kd) return 'had';
  if (me.cap < 62) return 'blow';
  if (o.landed > m.landed * 1.35) return o.bL > o.hL ? 'low' : 'easy';
  if (m.thrown > 25 && m.landed / m.thrown < 0.22) return 'air';
  if (op.body < 55) return 'dig';
  if (m.jL < 3) return 'jab';
  return m.landed > o.landed ? 'win' : 'close';
}
export { mmss, rec, STATS, STY };
void ROSTER;
void byId;
