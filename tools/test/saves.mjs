// Saved progress between this browser and the player's account, against a stand-in store: node tools/test/saves.mjs
import { Cloud, choose } from '../../src/cloud.js';

let bad = 0;
const ok = (name, x) => {
  if (!x) bad++;
  console.log(x ? 'pass' : 'FAIL', name);
};
const wait = ms => new Promise(r => setTimeout(r, ms));
const car = (w, l = 0) => ({ order: ['vance', 'me'], rec: [w, l, 0, 0], camp: 'pow' });

// a store shared by several "devices", with the same shape as the hosted one
function store({ delay = 5, refuse = null, flaky = 0 } = {}) {
  const st = { doc: null, subs: [], sets: 0 };
  const snap = (d, meta = {}) => ({
    exists: !!d,
    data: () => d,
    metadata: { fromCache: false, hasPendingWrites: false, ...meta },
  });
  st.put = d => {
    st.doc = structuredClone(d);
    for (const f of st.subs) setTimeout(() => f(snap(st.doc)), delay);
  };
  const doc = {
    onSnapshot(next) {
      next(snap(null, { fromCache: true })); // an unconfirmed "nothing here" must never count as an answer
      setTimeout(() => {
        next(snap(st.doc));
        st.subs.push(next);
      }, delay);
    },
    async set(d) {
      await wait(delay);
      if (flaky-- > 0) throw { code: 'unavailable' };
      if (refuse) throw { code: refuse };
      st.sets++;
      st.put(d);
    },
  };
  st.use = async n =>
    n === 'db'
      ? {
          doc: p => {
            if (p.split('/').length % 2) throw new TypeError('odd path');
            return doc;
          },
        }
      : { id: async () => 'u1' };
  return st;
}
function device(st, save = {}) {
  const app = {
    mode: 'menu',
    save: { car: null, made: null, at: 0, syn: 0, ...save },
    keep() {},
    adopt(d) {
      Object.assign(app.save, d, { syn: 1 });
      app.adopted = true;
    },
    change(o) {
      Object.assign(app.save, o, { at: Date.now() });
      app.cloud.push();
    },
  };
  app.cloud = new Cloud(app);
  globalThis.window = st ? { claude: { use: st.use } } : {};
  app.cloud.open();
  return app;
}

ok('newer change wins once in step', choose({ car: car(2), at: 5, syn: 1 }, { car: car(1), at: 9 }) === 'theirs');
ok(
  'a longer career beats one just started elsewhere',
  choose({ car: car(0), at: 9, syn: 0 }, { car: car(5), at: 2 }) === 'theirs',
);
ok('an old local career reaches an empty account', choose({ car: car(3), at: 1, syn: 0 }, null) === 'ours');
ok('nothing anywhere', choose({ car: null, made: null, at: 0 }, null) === 'same');

let a = device(null);
await a.cloud.first;
a.change({ car: car(1) });
ok('no account: play on, nothing sent', a.cloud.state === 'off' && !a.cloud.live);

let st = store();
st.doc = { car: car(4, 1), made: null, at: 100 };
a = device(st);
ok('nothing is written before the account answers', (a.change({ car: car(0) }), st.sets === 0));
await a.cloud.first;
ok('a new browser picks up the career', a.save.car.rec[0] === 4 && st.sets === 0);

const b = device(st);
await b.cloud.first;
a.change({ car: car(5, 1) });
await wait(40);
ok('a win on one device reaches the other', b.save.car.rec[0] === 5 && st.doc.car.rec[0] === 5);
b.mode = 'career';
a.change({ car: car(6, 1) });
await wait(40);
ok('progress never changes in the middle of a fight', b.save.car.rec[0] === 5);
b.mode = 'menu';
b.cloud.settle();
ok('it arrives back at the menu', b.save.car.rec[0] === 6);
a.change({ car: null });
await wait(40);
ok('retiring reaches the account and the other device', st.doc.car === null && b.save.car === null);
const n = st.sets;
await wait(40);
ok('no echo writes', st.sets === n);

st = store({ refuse: 'invalid_argument' });
a = device(st);
await a.cloud.first;
a.change({ car: car(1) });
await wait(40);
ok('a view-only visitor keeps playing from the browser', a.save.car.rec[0] === 1 && a.cloud.state === 'closed');

st = store({ flaky: 1 });
a = device(st);
await a.cloud.first;
a.change({ car: car(2) });
await wait(3300);
ok('one failed save is tried again', st.doc?.car.rec[0] === 2);

st = store();
st.doc = { car: { junk: 1 }, made: null, at: 50 };
a = device(st);
await a.cloud.first;
ok('damaged data is ignored', a.save.car === null);

globalThis.window = { claude: { use: async () => null } };
a = device(null);
a.cloud = new Cloud(a);
globalThis.window = { claude: { use: async () => null } };
a.cloud.open();
await a.cloud.first;
ok('signed out: closes quietly', a.cloud.state === 'closed');

console.log(bad ? `${bad} failed` : 'all passed');
process.exit(bad ? 1 : 0);
