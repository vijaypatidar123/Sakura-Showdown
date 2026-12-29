// Wait for the CPU to commit and verify its warning on the actual fight screen.
import { withBrowser, offline, installClock, logPage } from './browser-kit.mjs';
import assert from 'node:assert/strict';
const kind = process.argv[2] || 'webkit';
await withBrowser(async (browser) => {
  const p = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  p.setDefaultTimeout(5000);
  logPage(p, errors);
  await p.addInitScript(installClock);
  await p.addInitScript(() => {
    let seed = 2468;
    Math.random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  });
  await p.goto(offline);
  const tap = (name) => p.locator('[data-act="' + name + '"]').tap();
  const launch = async () => {
    await tap('cpu');
    await p.locator('[data-id="1"]').tap();
    await tap('go');
    await p.locator('[data-id="2"]').tap();
    await p.locator('[data-level="2"]').tap();
    await tap('go');
  };
  await launch();
  const seen = new Set();
  for (let n = 0; n < 36 && seen.size < 2; n++) {
    const cue = await p.evaluate(() => {
      for (let i = 0; i < 30; i++) {
        advance(4);
        const note = document.querySelector('.b1 .technique.intent:not([hidden])');
        if (note)
          return {
            move: note.querySelector('strong').textContent,
            tip: document.querySelector('.p0 .tip:not([hidden])')?.textContent,
          };
      }
    });
    if (!cue || seen.has(cue.move)) continue;
    assert.equal(cue.tip, cue.move === 'Throw' ? 'Dodge the throw' : 'Release to block');
    await p.screenshot({
      path: '.qa/' + kind + '-warn-' + cue.move + '.jpg',
      quality: 94,
      animations: 'disabled',
    });
    seen.add(cue.move);
    // Move once the CPU has shown an anti-guard throw so it also tries conventional strikes.
    if (cue.move === 'Throw') await p.keyboard.down('d');
  }
  await p.keyboard.up('d');
  assert.deepEqual([...seen].sort(), ['Heavy', 'Throw']);
  await tap('pause');
  await tap('leave');
  await tap('settings');
  await p.locator('[data-option=hints]').tap();
  await tap('close');
  await p.reload();
  await p.locator('[data-act=run]').waitFor();
  assert.equal(await p.evaluate(() => JSON.parse(localStorage['sakura-showdown.v1']).hints), false);
  await tap('run');
  await tap('go');
  await p.locator('[data-level="3"]').tap();
  await tap('go');
  const labels = await p.evaluate(() => {
    const unexpected = [];
    for (let i = 0; i < 1200; i++) {
      advance(8);
      if (document.querySelector('.end')) break;
      const label = document.querySelector(
        '.b1 .technique.intent:not([hidden]), .p0 .tip:not([hidden])',
      );
      if (label) unexpected.push(label.textContent);
    }
    return [...new Set(unexpected)];
  });
  assert.deepEqual(labels, []);
  assert.equal(await p.locator('.scores h2').textContent(), 'Defeat');
  assert.equal(await p.locator('[data-act=advance]').count(), 0);
  assert.match(await p.locator('[data-act=rematch]').textContent(), /New run/);
  assert.equal(await p.evaluate(() => JSON.parse(localStorage['sakura-showdown.v1']).champions), 0);
  await tap('rematch');
  assert.match(await p.locator('.announce').getAttribute('data-subtitle'), /Fight 1 \/ 5/);
  assert.deepEqual(errors, []);
  await p.close();
  console.log(
    'CPU heavy and throw warnings, saved tips preference, Arcade defeat, no trophy and restart verified.',
  );
}, kind);
