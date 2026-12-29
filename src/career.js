// Career ladder, training camps and the boxer creator. Pure data, so it can be tested without a page.
import { ROSTER, byId } from './roster.js';
import { clamp } from './core.js';

const CONTENDERS = ['quaye', 'senda', 'horeniuk', 'marsh', 'adaru', 'dolan', 'arriaga']; // best first
const RUNG = [
  { lv: 3, r: 8 },
  { lv: 2, r: 6 },
  { lv: 2, r: 6 },
  { lv: 2, r: 4 },
  { lv: 1, r: 4 },
  { lv: 1, r: 3 },
  { lv: 1, r: 3 },
];
export const CAMPS = [
  { id: 'pow', name: 'Heavy bag', txt: 'Power +3', add: { pow: 3 } },
  { id: 'spd', name: 'Pad work', txt: 'Speed +2, accuracy +2', add: { spd: 2, acc: 2 } },
  { id: 'sta', name: 'Roadwork', txt: 'Stamina +3, footwork +1', add: { sta: 3, foot: 1 } },
  { id: 'def', name: 'Hard sparring', txt: 'Defence +2, chin +2', add: { def: 2, chin: 2 } },
];

export function newCareer(id, custom) {
  let c = CONTENDERS.filter(x => x !== id);
  if (custom) c = c.filter(x => x !== 'marsh');
  return {
    v: 1,
    me: id,
    order: ['vance', ...c, 'me'],
    rec: [0, 0, 0, 0],
    add: {},
    camp: 'pow',
    champ: false,
    def: 0,
    hist: [],
    beat: [],
  };
}
export const rankOf = c => c.order.indexOf('me');
export function boost(f, add) {
  const stats = { ...f.stats };
  for (const k in add) if (k in stats) stats[k] = clamp(stats[k] + add[k], 40, 99);
  return { ...f, stats };
}
export function nextFight(c) {
  // opponent id, difficulty, rounds and a line for the poster
  const i = rankOf(c),
    champ = i === 0,
    id = champ ? c.order[1] : c.order[i - 1],
    k = champ ? 0 : i - 1,
    R = RUNG[clamp(k, 0, RUNG.length - 1)];
  return {
    id,
    champ: k === 0,
    level: champ ? 3 : R.lv,
    rounds: R.r,
    secs: 90,
    title: champ
      ? 'Lineal title defence'
      : k === 0
        ? 'Lineal title fight'
        : k === 1
          ? 'Title eliminator'
          : `Ranked ${k}, ${R.r} rounds`,
  };
}
export function settle(c, res) {
  // res: 'win' | 'loss' | 'draw', ko: boolean, text for the record
  const i = rankOf(c),
    champ = i === 0,
    at = champ ? 1 : i - 1,
    op = c.order[at];
  if (res.how === 'win') {
    c.rec[0]++;
    if (res.ko) c.rec[3]++;
    if (!c.beat.includes(op)) c.beat.push(op);
  } else c.rec[res.how === 'loss' ? 1 : 2]++;
  let note = '';
  if (res.how === 'win') {
    if (champ) {
      c.def++;
      c.order.splice(1, 1);
      c.order.push(op);
      note = `Title kept. ${c.def} ${c.def === 1 ? 'defence' : 'defences'}.`;
    } else {
      c.order[i] = op;
      c.order[at] = 'me';
      if (at === 0) {
        c.champ = true;
        c.def = 0;
        note = 'You beat the man who beat the man. You are the lineal champion.';
      } else note = `Up to number ${at}.`;
    }
  } else if (res.how === 'loss') {
    if (champ) {
      c.order[0] = op;
      c.order[1] = 'me';
      c.champ = false;
      note = 'The title is gone. You are the number one contender.';
    } else if (i < c.order.length - 1) {
      const d = c.order[i + 1];
      c.order[i + 1] = 'me';
      c.order[i] = d;
      note = `Down to number ${i + 1}.`;
    } else note = 'Back to camp. The place is still yours to take.';
  } else note = 'A draw. Nothing changes hands.';
  const m = CAMPS.find(x => x.id === c.camp);
  if (m) for (const k in m.add) c.add[k] = Math.min(18, (c.add[k] || 0) + m.add[k]);
  c.hist.push(res.text);
  if (c.hist.length > 30) c.hist.shift();
  return note;
}

// ---- create a boxer
export const MAKE = {
  skin: ['#2b1a12', '#4a2c1c', '#7a4a2e', '#a8714a', '#c98f68', '#e3b796'],
  face: ['Lean', 'Square', 'Broad', 'Weathered', 'Sharp'],
  hair: ['Shaved', 'Fade', 'Crew cut', 'Curls', 'Cornrows'],
  beard: ['Clean', 'Stubble', 'Short beard', 'Full beard'],
  build: ['Rangy', 'Athletic', 'Heavy-set'],
  style: ['Boxer', 'Out-boxer', 'Pressure', 'Slugger', 'Counter'],
  col: [
    ['#7d0c10', '#0c0b0c', '#d8c48c'],
    ['#101216', '#c9a24a', '#e8e4da'],
    ['#123a7a', '#f1ede2', '#e8c33c'],
    ['#ece8dc', '#a3161c', '#101012'],
    ['#123c2a', '#ece8dd', '#c7a14a'],
    ['#4a1d63', '#d9d6ce', '#d9d6ce'],
    ['#d2581a', '#101012', '#f1ede2'],
    ['#0e0e10', '#cfcfd2', '#cfcfd2'],
  ],
  glove: [
    ['#8f0d10', '#0b0b0d', '#e8e4da'],
    ['#0e0e10', '#c9a24a', '#c9a24a'],
    ['#123a7a', '#e8c33c', '#f1ede2'],
    ['#dedbd2', '#a3161c', '#101012'],
    ['#b38a34', '#ece8dc', '#ece8dc'],
    ['#1b4a35', '#e8e4da', '#0e0e10'],
    ['#c4481a', '#101012', '#f1ede2'],
  ],
};
const SKIN = [
  {
    skin: ['young_african', 'middleage_african', 0.7],
    tone: [1.08, 1.2, 0.5, 0.7],
    eth: { african: 0.9 },
    hairC: [0.012, 0.01, 0.009],
  },
  {
    skin: ['young_african', 'middleage_african', 0.4],
    tone: [0.8, 1.08, 0.55, 0.75],
    eth: { african: 1 },
    hairC: [0.012, 0.01, 0.009],
  },
  {
    skin: ['young_african', 'young_caucasian', 0.32],
    tone: [0.92, 1.06, 0.6, 0.7],
    eth: { african: 0.6, caucasian: 0.3 },
    hairC: [0.013, 0.01, 0.009],
  },
  {
    skin: ['young_caucasian', 'young_african', 0.34],
    tone: [1.02, 1.1, 0.7, 0.7],
    eth: { caucasian: 0.55, african: 0.12, asian: 0.25 },
    hairC: [0.01, 0.008, 0.007],
  },
  {
    skin: ['young_asian', 'middleage_asian', 0.4],
    tone: [1.1, 0.95, 0.6, 0.7],
    eth: { asian: 0.75, caucasian: 0.25 },
    hairC: [0.01, 0.009, 0.009],
  },
  {
    skin: ['young_caucasian', 'middleage_caucasian', 0.4],
    tone: [1.14, 0.82, 0.75, 0.7],
    eth: { caucasian: 1 },
    hairC: [0.06, 0.038, 0.022],
  },
];
const FACE = [
  { oval: 0.45, gaunt: 0.35 },
  { square: 0.5, jawWide: 0.35 },
  { noseWide: 0.35, jawWide: 0.4, cheekbone: 0.2 },
  { old: 0.35, noseBroken: 0.7, brow: 0.3 },
  { cheekbone: 0.5, chinLong: 0.3, noseLong: 0.25 },
];
const HAIR = [
  { hair: [0, 0, 0, 0], hairS: [0, 0, 0, 0] },
  { hair: [0.006, 0.008, 0.034, 0.95], hairS: [0, 0.4, 0.2, 0] },
  { hair: [0.014, 0.012, 0.04, 1], hairS: [0, 0, 0.5, 0.3] },
  { hair: [0.017, 0.008, 0.034, 1], hairS: [0, 1, 0, 0] },
  { hair: [0.012, 0, 0, 1], hairS: [9, 0.5, 0, 0] },
];
const BEARD = [
  [0.0006, 0.1, 1, 0],
  [0.0018, 0.75, 1, 0],
  [0.005, 1, 1, 0],
  [0.0062, 1, 1, 0],
];
const BUILD = [
  { bd: { thin: 0.3, muscle: 0.1 }, k: 1.11, wt: 80, ht: 190 },
  { bd: { muscle: 0.35 }, k: 1.08, wt: 81, ht: 184 },
  { bd: { muscle: 0.35, bulk: 0.45 }, k: 1.05, wt: 84, ht: 179 },
];
const STYLE = [
  ['box', { pow: 74, spd: 76, chin: 74, sta: 76, def: 74, foot: 74, acc: 76, heart: 82 }],
  ['out', { pow: 68, spd: 80, chin: 72, sta: 80, def: 78, foot: 84, acc: 78, heart: 78 }],
  ['press', { pow: 78, spd: 70, chin: 82, sta: 84, def: 68, foot: 68, acc: 72, heart: 88 }],
  ['slug', { pow: 88, spd: 68, chin: 80, sta: 68, def: 64, foot: 66, acc: 72, heart: 84 }],
  ['count', { pow: 70, spd: 84, chin: 70, sta: 78, def: 84, foot: 78, acc: 82, heart: 76 }],
];
export const blank = () => ({
  name: 'Danny Rook',
  skin: 5,
  face: 1,
  hair: 2,
  beard: 1,
  build: 1,
  stance: 0,
  style: 0,
  col: 0,
  glove: 0,
});
export function build(m) {
  // maker choices -> a roster entry
  const S = SKIN[m.skin] || SKIN[0],
    B = BUILD[m.build] || BUILD[1],
    [style, stats] = STYLE[m.style] || STYLE[0],
    c = MAKE.col[m.col],
    g = MAKE.glove[m.glove],
    name = (m.name || 'Danny Rook').trim().slice(0, 22) || 'Danny Rook',
    short = name.split(/\s+/).pop().slice(0, 11),
    id = { ...S.eth, ...FACE[m.face] },
    dark = m.skin < 3;
  return {
    id: 'custom',
    name,
    nick: 'The New Man',
    from: 'Parts unknown',
    style,
    southpaw: !!m.stance,
    rec: [0, 0, 0, 0],
    age: 22,
    ht: B.ht,
    wt: B.wt,
    stats: { ...stats },
    bio: 'Your own boxer.',
    pic: m.pic,
    look: {
      skin: S.skin,
      tone: S.tone,
      ...HAIR[m.hair],
      hairC: S.hairC,
      beard: BEARD[m.beard],
      beardC: S.hairC.map(x => x * 1.1),
      brow: [1, 1, 0, 0],
      iris: dark ? [0.03, 0.013, 0.006] : [0.05, 0.06, 0.05],
      iris2: dark ? [0.055, 0.024, 0.01] : [0.11, 0.13, 0.1],
      id,
      bd: B.bd,
      k: B.k,
      short,
      kit: { brand: 'HALLOWAY', glove: g, boot: [c[2], c[0], c[1]], trunks: { c, text: c[2], leg: short.toUpperCase() } },
    },
  };
}
void ROSTER;
void byId;
