// Opens the real page in Chromium with a clock the test controls, so a slow machine gives the same result as a fast one.
import { createRequire } from 'node:module';
import { serve } from '../serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');

export async function open({ width = 1280, height = 720, touch = false, quality = 'low' } = {}) {
  const site = await serve(),
    browser = await chromium.launch({
      args: [
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
        '--autoplay-policy=no-user-gesture-required',
      ],
    }),
    context = await browser.newContext({ viewport: { width, height }, hasTouch: touch, isMobile: touch }),
    page = await context.newPage(),
    errors = [];
  page.on('pageerror', e => errors.push(e.stack));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  page.on('response', r => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));
  await page.addInitScript(q => {
    localStorage.setItem('lineal.v1', JSON.stringify({ set: { q } }));
    const next = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = f => next(t => (window.__held ? (window.__frame = f) : f(t)));
  }, quality);
  await page.goto(`${site.base}/index.html`);
  await page.waitForFunction(() => !document.getElementById('enter')?.hidden, null, { timeout: 120000 });
  await page.evaluate(() => {
    window.__held = true;
    const L = window.lineal;
    // run(seconds): step the game without drawing; stops early when `until` says so
    window.run = (sec, until) => {
      const g = L.g,
        render = g.render;
      g.render = () => {};
      try {
        for (let t = 0; t < sec; t += 1 / 60) {
          if (!L.busy) {
            L.pads();
            L.layout();
            L.G.frame(L.paused ? 0 : 1 / 60);
          }
          if (until && until(L)) return true;
        }
      } finally {
        g.render = render;
      }
      return false;
    };
    L.enter();
  });
  const idle = () => page.waitForFunction(() => !window.lineal.busy, null, { timeout: 120000, polling: 100 });
  await idle();
  return {
    page,
    errors,
    idle,
    cdp: touch ? await context.newCDPSession(page) : null,
    run: sec => page.evaluate(s => window.run(s), sec),
    get: f => page.evaluate(f),
    async fight(opts = {}) {
      await page.evaluate(o => {
        lineal.fight({
          mode: 'solo',
          a: lineal.boxer('marsh'),
          b: lineal.boxer('dolan'),
          level: 0,
          rounds: 3,
          secs: 90,
          human: [true, false],
          ...o,
        });
      }, opts);
      await page.waitForTimeout(500);
      await idle();
      await page.evaluate(() => {
        run(0.3);
        lineal.skip();
        run(9, L => L.G.bout.phase === 'fight');
        run(0.4);
      });
    },
    async close() {
      await browser.close();
      site.stop();
    },
  };
}

export function report() {
  let bad = 0,
    n = 0;
  return {
    ok(name, pass, seen = '') {
      n++;
      if (!pass) bad++;
      console.log(`${pass ? 'pass' : 'FAIL'}  ${name}${pass || seen === '' ? '' : `, got ${JSON.stringify(seen)}`}`);
    },
    end(errors = []) {
      for (const e of errors) console.log('page error:', String(e).slice(0, 400));
      console.log(bad || errors.length ? `${bad} of ${n} failed, ${errors.length} page errors` : `all ${n} passed`);
      process.exitCode = bad || errors.length ? 1 : 0;
    },
  };
}
