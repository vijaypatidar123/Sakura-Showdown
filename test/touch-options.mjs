// Check the actual touch layout, a near miss and a settings round trip.
import assert from 'node:assert/strict';
import { withBrowser, logPage, installClock, offline } from './browser-kit.mjs';
import { mkdirSync } from 'node:fs';
const kind = process.argv[2] || 'webkit';
const origin = process.argv[3] || offline;
const output = '.qa/touch-' + kind;
mkdirSync(output, { recursive: true });
await withBrowser(async (browser) => {
  const p = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  p.setDefaultTimeout(10000);
  logPage(p, errors);
  await p.addInitScript(installClock);
  await p.goto(origin, { timeout: 6000 });
  const tap = (id) => p.locator('[data-act="' + id + '"]').tap();
  const tick = (n) => p.evaluate((n) => advance(n), n);
  const shot = (name) =>
    p.screenshot({ path: output + '/' + name + '.jpg', quality: 95, animations: 'disabled' });
  const xl = p.locator('[data-option=xl]');
  const light = p.locator('.p0 [data-action=light]');
  const before = async () => {
    await p.evaluate(() => {
      for (const [key, value] of [
        ['B', 21],
        ['R', 47],
        ['L', 47],
      ]) {
        document.documentElement.style.setProperty('--in' + key, value + 'px');
      }
      window.dispatchEvent(new Event('resize'));
    });
  };
  await before();
  await tap('cpu');
  await tap('go');
  await tap('go');
  await tick(196);
  const b = await light.boundingBox();
  await p.touchscreen.tap(420, 260);
  await tick(6);
  assert.equal(await p.locator('.b0 .technique').innerText(), '');
  // WebKit rounds touch coordinates to whole pixels. Pick an integer
  // strictly outside the rim, on the Light side of the five-pixel gap.
  const x = Math.round(b.x + b.width / 2),
    y = Math.floor(b.y) - 1;
  const gap = await p.evaluate(([x, y]) => document.elementFromPoint(x, y).className, [x, y]);
  assert.match(gap, /matrix/);
  await p.touchscreen.tap(x, y);
  await tick(6);
  assert.match(await p.locator('.b0 .technique').innerText(), /light/i);
  assert.equal(await p.locator('.pressed').count(), 0);
  await tap('pause');
  await tap('settings');
  assert.equal(await xl.getAttribute('aria-pressed'), 'false');
  await xl.tap();
  assert.equal(await xl.getAttribute('aria-pressed'), 'true');
  await shot('settings');
  await tap('close');
  await tap('resume');
  await tick(65);
  const large = await light.boundingBox();
  assert.ok(large.width > b.width);
  await tap('pause');
  await tap('leave');
  await p.reload();
  await before();
  await tap('settings');
  assert.equal(await xl.getAttribute('aria-pressed'), 'true');
  await tap('close');
  await tap('cpu');
  await tap('go');
  await tap('go');
  await tick(196);
  const main = await light.boundingBox();
  await shot('extra-large');
  assert.ok(main.width > 77);
  await p.locator('.p0 [data-action=star]').tap();
  await tick(48);
  const charge = await p
    .locator('.p0 [data-action=star]')
    .evaluate((button) => parseInt(button.style.getPropertyValue('--fill')));
  assert.ok(charge > 0 && charge < 100);
  assert.deepEqual(errors, []);
  console.log(
    kind,
    'empty space ignored, edge tap registered, XL saved across reload, cooldown',
    charge,
    'normal then XL',
    b.width,
    large.width,
    'solo XL',
    main.width,
  );
  await p.close();
}, kind);
