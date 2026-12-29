import { withBrowser, logPage, offline } from './browser-kit.mjs';
import assert from 'node:assert/strict';
const kind = process.argv[2] || 'webkit';
await withBrowser(async (b) => {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  let errors = [];
  p.setDefaultTimeout(4000);
  logPage(p, errors);
  await p.goto(offline);
  await p.locator('[data-act=cpu]').click();
  for (const id of [4, 3]) {
    await p.locator('[data-id="' + id + '"]').click();
    await p.locator('[data-act=go]').click();
  }
  await p.waitForFunction(() => document.querySelector('.clock strong')?.textContent === '59');
  await p.keyboard.down('d');
  await p.waitForTimeout(380);
  await p.keyboard.up('d');
  await p.evaluate(() => {
    const samples = (window.samples = []);
    let last;
    function frame(t) {
      if (last) samples.push(t - last);
      last = t;
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  });
  for (const key of [
    'c',
    'g',
    'a',
    'e',
    't',
    'f',
    'q',
    'g',
    'd',
    'r',
    'Space',
    'c',
    'w',
    'a',
    's',
    'e',
    'f',
    'g',
  ]) {
    await p.keyboard.down(key);
    await p.waitForTimeout(196);
    await p.keyboard.up(key);
  }
  const stats = await p.evaluate(() => {
    const sorted = window.samples.slice().sort((a, b) => a - b);
    const avg = sorted.reduce((a, b) => a + b, 0) / sorted.length;
    return {
      frames: sorted.length,
      meanFPS: Math.round(1000 / avg),
      medianMS: sorted[Math.floor(sorted.length * 0.5)],
      p95MS: sorted[Math.floor(sorted.length * 0.95)],
      longFrames: sorted.filter((x) => x > 50).length,
    };
  });
  console.log(kind, stats);
  assert.ok(stats.frames > 0);
  assert.deepEqual(errors, []);
  await p.close();
}, kind);
