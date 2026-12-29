// Records what a bout sounds like, in real time, as separate tracks for loudness.py:
//   node tools/test/record.mjs <prefix> [seconds]    then    python3 tools/test/loudness.py <prefix>
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from '../serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const [, , out = 'bout', seconds = 40] = process.argv,
  TRACKS = ['mix', 'talk', 'crowd', 'fx', 'ring', 'music'];
const site = await serve(),
  browser = await chromium.launch({
    args: [
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--ignore-gpu-blocklist',
      '--autoplay-policy=no-user-gesture-required',
    ],
  }),
  page = await (await browser.newContext({ viewport: { width: 320, height: 180 } })).newPage();
page.on('pageerror', e => console.log('page error:', e.stack.slice(0, 600)));

await page.addInitScript(() => {
  localStorage.setItem('lineal.v1', JSON.stringify({ set: { q: 'low' } }));
  // tap(node, name): keep everything that passes through an audio node
  const connect = AudioNode.prototype.connect;
  window.tracks = {};
  window.tap = (node, name) => {
    const c = node.context,
      sp = c.createScriptProcessor(4096, 2, 2),
      list = (tracks[name] = []);
    sp.onaudioprocess = e => {
      if (!window.recording) return;
      const L = e.inputBuffer.getChannelData(0),
        R = e.inputBuffer.getChannelData(1),
        o = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) {
        o[i * 2] = Math.max(-32768, Math.min(32767, L[i] * 32767));
        o[i * 2 + 1] = Math.max(-32768, Math.min(32767, R[i] * 32767));
      }
      list.push(o);
    };
    connect.call(node, sp);
    connect.call(sp, c.destination);
  };
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to instanceof AudioDestinationNode && this instanceof DynamicsCompressorNode) window.master = this;
    return connect.call(this, to, ...rest);
  };
});
await page.goto(`${site.base}/index.html`);
await page.waitForFunction(() => !document.getElementById('enter')?.hidden, null, { timeout: 120000 });
await page.evaluate(() => {
  lineal.audio.start();
  lineal.enter();
});
await page.waitForFunction(() => !lineal.busy && ['talk', 'ring', 'sfx'].every(k => lineal.audio.B[k]), null, { timeout: 60000 });
await page.evaluate(() => {
  lineal.fight({
    mode: 'watch',
    a: lineal.boxer('marsh'),
    b: lineal.boxer('dolan'),
    level: 2,
    rounds: 3,
    secs: 90,
    human: [false, false],
  });
});
await page.waitForTimeout(500);
await page.waitForFunction(() => !lineal.busy, null, { timeout: 60000 });
await page.evaluate(() => {
  const G = lineal.G,
    A = lineal.audio,
    event = G.event.bind(G);
  G.g.render = () => {}; // drawing is off, so the bout runs at full speed on a slow machine
  tap(master, 'mix');
  for (const k of ['talk', 'crowd', 'fx', 'ring', 'music']) tap(k === 'crowd' ? A.duckG[0] : A.bus[k], k);
  window.events = [];
  window.t0 = performance.now();
  G.event = (name, e) => {
    events.push([performance.now() - t0, name, (e && (e.type || e.phase || e.n)) || '']);
    event(name, e);
  };
  window.recording = true;
});
await page.waitForTimeout(seconds * 1000);
const { events, rate } = await page.evaluate(() => {
  window.recording = false;
  return { events: window.events, rate: lineal.audio.ctx.sampleRate };
});
fs.writeFileSync(`${out}_ev.json`, JSON.stringify(events));
for (const k of TRACKS) {
  const text = await page.evaluate(name => {
    let s = '';
    for (const x of tracks[name]) {
      const u = new Uint8Array(x.buffer);
      for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
    }
    return btoa(s);
  }, k);
  const d = Buffer.from(text, 'base64'),
    h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + d.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 4, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(d.length, 40);
  fs.writeFileSync(`${out}_${k}.wav`, Buffer.concat([h, d]));
}
console.log(`recorded ${seconds} s at ${rate} Hz, ${events.length} events`);
await browser.close();
site.stop();
