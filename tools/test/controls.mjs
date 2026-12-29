// Presses every control in the real page and checks what the boxer does: node tools/test/controls.mjs [keys|touch]
import { open, report } from './page.mjs';

const only = process.argv[2],
  R = report(),
  errors = [];

// the opponent stands still and every punch the player throws is written down
const listen = () => {
  const G = lineal.G;
  G.bout.brains[1] = { step() {} };
  window.thrown = [];
  const event = G.event.bind(G);
  G.event = (name, e) => {
    if (name === 'throw' && e.by.i === 0) thrown.push(e.type + (e.body ? ' body' : ''));
    event(name, e);
  };
  // a swipe changes a punch that has already begun, so the punch itself is kept as well
  const start = G.a.start.bind(G.a);
  G.a.start = (punch, ...rest) => {
    start(punch, ...rest);
    window.punch = punch;
  };
};
const last = () => thrown.splice(0).join(',');
const player = () => {
  const A = lineal.G.a,
    D = lineal.G.dir;
  return {
    x: A.root.x,
    z: A.root.z,
    right: [D.dirZ, -D.dirX],
    lean: [...A.mo.lean],
    guard: A.cmd.block,
    paused: !!lineal.paused,
    screen: lineal.ui.name,
  };
};
const along = (a, b) => (b.x - a.x) * a.right[0] + (b.z - a.z) * a.right[1];

if (only !== 'touch') {
  const P = await open(),
    k = P.page.keyboard;
  await P.fight();
  await P.get(listen);
  for (const [key, want] of [
    ['KeyJ', 'jab'],
    ['KeyK', 'cross'],
    ['KeyU', 'lhook'],
    ['KeyI', 'rhook'],
    ['KeyN', 'lupper'],
    ['KeyM', 'rupper'],
    ['KeyO', 'over'],
  ]) {
    await k.down(key);
    await P.run(1 / 60);
    await k.up(key);
    await P.run(0.7);
    const got = await P.get(last);
    R.ok(`${key.slice(3)} throws ${want}`, got === want, got);
  }
  await k.down('ShiftLeft');
  await k.down('KeyJ');
  await P.run(1 / 60);
  await k.up('KeyJ');
  await P.run(0.1);
  await k.up('ShiftLeft');
  await P.run(0.7);
  let got = await P.get(last);
  R.ok('Shift and J jabs to the body', got === 'jab body', got);
  for (const [key, side] of [
    ['KeyA', -1],
    ['KeyD', 1],
  ]) {
    const a = await P.get(player);
    await k.down(key);
    await P.run(0.5);
    await k.up(key);
    const m = along(a, await P.get(player));
    R.ok(`${key.slice(3)} moves ${side < 0 ? 'left' : 'right'}`, m * side > 0.2, m);
    await P.run(0.4);
  }
  await k.down('Space');
  await P.run(0.3);
  R.ok('Space raises the guard', (await P.get(player)).guard > 0);
  await k.up('Space');
  await k.down('ArrowLeft');
  await P.run(0.3);
  const s = await P.get(player);
  R.ok('Left arrow slips', Math.abs(s.lean[0]) > 0.3, s.lean);
  await k.up('ArrowLeft');
  await P.run(0.5);
  await k.down('ArrowDown');
  await P.run(0.3);
  const d = await P.get(player);
  R.ok('Down arrow ducks', Math.abs(d.lean[1]) > 0.3, d.lean);
  await k.up('ArrowDown');
  await k.press('Escape');
  await P.run(0.1);
  R.ok('Esc pauses', (await P.get(player)).screen === 'pause');
  await k.press('Escape');
  await P.run(0.1);
  R.ok('Esc resumes', !(await P.get(player)).paused);
  errors.push(...P.errors);
  await P.close();
}

if (only !== 'keys') {
  const P = await open({ width: 844, height: 390, touch: true });
  await P.fight();
  await P.get(listen);
  const point = async (sel, dx = 0, dy = 0, id = 1) => {
    const [x, y] = await P.page.evaluate(q => {
      const b = document.querySelector(q).getBoundingClientRect();
      return [b.left + b.width / 2, b.top + b.height / 2];
    }, sel);
    return { x: x + dx, y: y + dy, id };
  };
  const send = (type, ...touchPoints) => P.cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  for (const want of ['jab', 'cross', 'lhook', 'rhook', 'lupper', 'rupper']) {
    await send('touchStart', await point(`[data-p=${want}]`));
    await P.run(1 / 60);
    await send('touchEnd');
    await P.run(0.7);
    const got = await P.get(last);
    R.ok(`tap throws ${want}`, got === want, got);
  }
  const swipe = async (name, dy) => {
    await send('touchStart', await point(`[data-p=${name}]`));
    await P.run(1 / 60);
    await send('touchMove', await point(`[data-p=${name}]`, 0, dy / 2));
    await send('touchMove', await point(`[data-p=${name}]`, 0, dy));
    await P.run(2 / 60);
    await send('touchEnd');
    await P.run(0.7);
    return P.get(() => ({ type: punch.type, body: !!punch.body }));
  };
  const low = await swipe('jab', 40);
  R.ok('swipe down on Jab goes to the body', low.type === 'jab' && low.body, low);
  const over = await swipe('cross', -40);
  R.ok('swipe up on Cross throws the overhand', over.type === 'over', over);
  const a = await P.get(player);
  await send('touchStart', await point('.t-zone', -20, 30));
  await send('touchMove', await point('.t-zone', 40, 30));
  await P.run(0.5);
  await send('touchEnd');
  const m = along(a, await P.get(player));
  R.ok('stick to the right moves right', m > 0.2, m);
  await P.run(0.4);
  await send('touchStart', await point('.t-guard'));
  await P.run(0.3);
  R.ok('Guard button blocks', (await P.get(player)).guard > 0);
  await send('touchMove', await point('.t-guard', -46, 0));
  await P.run(0.3);
  const g = await P.get(player);
  R.ok('dragging Guard slips', Math.abs(g.lean[0]) > 0.3, g.lean);
  await send('touchEnd');
  await P.run(0.3);
  R.ok('letting go drops the guard', !((await P.get(player)).guard > 0));
  errors.push(...P.errors);
  await P.close();
}
R.end(errors);
