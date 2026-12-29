// Smoke-test the public page or the self-contained release using the same inputs.
import { withBrowser, logPage, offline, installClock } from './browser-kit.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const kind = process.argv[2] || 'webkit';
const target = process.argv[3] || offline;
await withBrowser(async (browser) => {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, hasTouch: true });
  const errors = [];
  logPage(p, errors);
  p.setDefaultTimeout(10000);
  await p.addInitScript(installClock);
  const res = await p.goto(target, { timeout: 20000 });
  if (target.startsWith('https:')) {
    assert.equal(res.status(), 200);
    assert.ok((await res.body()).equals(readFileSync(new URL(offline))), 'Online release differs');
  }
  assert.equal(await p.title(), 'Sakura Showdown');
  await p.locator('[data-act=cpu]').waitFor();
  assert.match(await p.locator('h1').textContent(), /SAKURA\s+SHOWDOWN/);
  const shot = (name) =>
    p.screenshot({
      path: '.qa/' + kind + '-site-' + name + '.jpg',
      quality: 94,
      animations: 'disabled',
    });
  const tick = (n) => p.evaluate((n) => window.advance(n), n);
  const tap = (id) => p.locator('[data-act="' + id + '"]').tap();
  await shot('desktop');
  await p.setViewportSize({ width: 390, height: 844 });
  await shot('mobile');
  await tap('cpu');
  await tap('go');
  await p.locator('[data-level="1"]').tap();
  await tap('go');
  await tick(200);
  assert.equal(await p.locator('.pad').count(), 1);
  assert.match(await p.locator('.b1 .row strong').textContent(), /CPU/);
  await p.setViewportSize({ width: 844, height: 390 });
  await p.locator('.p0 [data-action=star]').tap();
  await tick(28);
  assert.ok(Number(await p.locator('.p0 [data-action=star] b').textContent()) > 0);
  await shot('duel');
  await tap('pause');
  await tap('leave');
  await tap('run');
  await tap('go');
  assert.equal(await p.locator('[data-preview]').count(), 5);
  assert.deepEqual(errors, []);
  console.log(
    kind,
    'Title, desktop, portrait, landscape, single CPU fight, touch controls and Arcade lineup passed.',
  );
  await p.close();
}, kind);
