// Reproducible gameplay highlights using normal duel controls and a 60 fps capture clock.
// The optional export captures game sounds to an offline audio buffer in lockstep.
import { withBrowser, logPage, offline, installClock } from './browser-kit.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const index = Number(process.argv[2] || 0),
  base = '.qa/clip' + index + '/';
const fighters = [
  [0, 1],
  [2, 3],
  [4, 5],
][index];
fs.mkdirSync(base, { recursive: true });
// Each shot is a real CPU duel. Capture a five-second window around the first super.
const inputs = [
  { 0: 'e', 15: '+d', 35: '-d', 38: 'f', 63: 'g', 108: 'r', 144: 'f' },
  { 0: '+d', 15: 'c', 18: '-d', 63: 'r', 98: 'g', 147: 'e' },
  { 0: 'g', 28: '+d', 58: '-d', 62: 'r', 94: 'e', 132: 'f' },
][index];
const dry = process.argv.includes('--dry');
const seed = Number(process.argv[3]) || [321, 321, 771][index];
await withBrowser(async (browser) => {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true });
  const errs = [];
  logPage(p, errs);
  p.setDefaultTimeout(4500);
  await p.addInitScript(installClock);
  await p.addInitScript(() => {
    window.when = 0;
    window.AudioContext = class {
      constructor() {
        const ctx = (window.offlineMix = new OfflineAudioContext(1, 7 * 48000, 48000));
        return new Proxy(ctx, {
          get(o, k) {
            if (k === 'currentTime') return when;
            if (k === 'state') return 'running';
            const x = o[k];
            return typeof x === 'function' ? x.bind(o) : x;
          },
        });
      }
    };
  });
  await p.goto(offline);
  const click = (name) => p.locator('[data-act="' + name + '"]').click();
  await click('cpu');
  for (const [side, id] of fighters.entries()) {
    await p.locator('[data-id="' + id + '"]').click();
    if (side === 0) await click('go');
  }
  await p.locator('[data-level="1"]').click();
  if (index === 1) await click('theme');
  await p.evaluate((seed) => {
    const orig = Math.random;
    Math.random = () => {
      Math.random = orig;
      return seed / 4294967296;
    };
    try {
      action('go');
    } finally {
      Math.random = orig;
    }
    advance(120 * 19.5);
  }, seed);
  assert.equal(await p.locator('.p0 [data-action]').count(), 4);
  assert.equal(await p.locator('.pad').count(), 1);
  const target = p.locator('.b1 small');
  let beforeSuper,
    launched,
    resolved,
    previous = '';
  for (let n = 0; n < 300; n++) {
    const fire = !launched && n > 102 && n % 5 === 0 && (await p.locator('.b0 .charge.ready').count());
    if (fire) beforeSuper = Number(await target.textContent());
    const k = fire ? 'v' : inputs[n];
    if (k) {
      if (k[0] === '+') await p.keyboard.down(k.slice(1));
      else if (k[0] === '-') await p.keyboard.up(k.slice(1));
      else await p.keyboard.press(k);
    }
    await p.evaluate((n) => {
      window.when = 2 + n / 60;
      advance(2);
    }, n);
    if (!launched && n > 102 && n % 5 === 0 && (await p.locator('.b0 .charge.spent').count()))
      launched = n;
    if (n === launched + 64) resolved = beforeSuper - Number(await target.textContent());
    if (dry && n % 10 === 0) {
      const line = await p.evaluate(() =>
        [
          ...document.querySelectorAll(
            '.row small, .technique:not([hidden]) strong, .b0 .charge.ready b',
          ),
        ]
          .map((e) => e.innerText)
          .join(' '),
      );
      if (previous !== line) console.log(n, line);
      previous = line;
    }
    if (!dry) await p.screenshot({ path: base + String(n).padStart(3, '0') + '.jpg', quality: 93 });
  }
  console.log('Trial', index, seed, 'super frame', launched, 'damage', resolved);
  if (dry) {
    await p.close();
    return;
  }
  assert.equal(resolved, 300, 'Super damage');
  assert.equal(await p.locator('.b0 .charge.spent').count(), 1);
  console.log(
    'Highlight',
    fighters,
    await p.locator('.row small').allTextContents(),
    await p.locator('.charge b').allTextContents(),
  );
  const audio = await p.evaluate(async () => {
    const buffer = await window.offlineMix.startRendering(),
      a = buffer.getChannelData(0).slice(96000);
    let data = '';
    const bytes = new Uint8Array(a.buffer);
    for (let i = 0; i < bytes.length; i += 16000)
      data += String.fromCharCode(...bytes.subarray(i, i + 16000));
    return btoa(data);
  });
  fs.writeFileSync(base + 'audio.f32', Buffer.from(audio, 'base64'));
  assert.deepEqual(errs, []);
  await p.close();
}, 'webkit');
