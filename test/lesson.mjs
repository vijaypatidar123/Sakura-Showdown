// Use the same keyboard and pointer handlers that the released game consumes.
import { withBrowser, offline, installClock, logPage } from './browser-kit.mjs';
import assert from 'node:assert/strict';
const engine = process.argv[2] || 'chromium';
await withBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1024, height: 650 }, hasTouch: true });
  page.setDefaultTimeout(12000);
  const errors = [];
  logPage(page, errors);
  await page.addInitScript(installClock);
  await page.goto(offline);
  const act = (name) => page.locator('[data-act="' + name + '"]').click();
  const tap = (name) => page.locator('.p0 [data-action="' + name + '"]').tap();
  const tick = (n) => page.evaluate((n) => window.advance(n), n);
  const hold = async (button, duration) => {
    const b = page.locator('.p0 [data-action="' + button + '"]');
    await b.hover();
    await page.mouse.down();
    await tick(16);
    assert.ok(await b.evaluate((el) => el.classList.contains('holding')));
    await tick(duration - 16);
    await page.mouse.up();
    assert.equal(await page.locator('.pressed,.holding').count(), 0);
  };
  const approach = async (n = 36) => {
    await page.keyboard.down('d');
    await tick(n);
    await page.keyboard.up('d');
  };
  const snap = (name) =>
    page.screenshot({
      path: '.qa/' + engine + '-lesson-' + name + '.jpg',
      quality: 94,
      animations: 'disabled',
    });
  const hp = async (side) => Number(await page.locator('.b' + side + ' .row small').textContent());
  const lesson = async (name) =>
    assert.equal(await page.locator('.coach').getAttribute('data-target'), name);
  assert.equal(await page.locator('[data-act=local]').count(), 0);
  await act('help');
  assert.equal(
    await page.locator('[data-act=practice]').count(),
    2,
    'Home and guide should both offer hands-on practice',
  );
  await snap('guide');
  await page.locator('dialog [data-act=practice]').click();
  await act('book');
  await snap('moves');
  await act('close');
  await act('go');
  await tick(270);
  await lesson('move');
  await page.keyboard.down('d');
  await tick(102);
  await page.keyboard.up('d');
  await lesson('light');
  await tap('light');
  await tick(80);
  await lesson('heavy');
  await approach();
  await hold('light', 36);
  await tick(125);
  await lesson('kick');
  await approach(64);
  await tap('kick');
  await tick(84);
  await lesson('guard');
  // Release the stick as Sumi starts a strike to earn a perfect block.
  await page.keyboard.down('d');
  for (let i = 0; i < 48; i++) {
    await tick(4);
    if ((await page.locator('.b1 .technique strong').textContent()).toLowerCase() === 'light') break;
  }
  await page.keyboard.up('d');
  await tick(20);
  assert.equal(await hp(0), 1000);
  assert.match(await page.locator('.b0 .technique').textContent(), /perfect/i);
  await snap('block');
  await tick(90);
  await lesson('grab');
  await snap('throw');
  await act('pause');
  await act('help');
  await act('close');
  await act('resume');
  const guarded = await hp(1);
  assert.ok(await page.locator('.b1 .ward').isVisible());
  await page.keyboard.down('d');
  await tick(12);
  assert.ok(await page.locator('.p0 [data-action=light].in-range').count());
  await tap('light');
  await page.keyboard.up('d');
  await tick(42);
  assert.equal(await hp(1), guarded, 'hold precedes damage');
  await snap('hold');
  await tick(96);
  assert.equal(await hp(1), guarded - 44);
  await lesson('dodge');
  await page.locator('.p0 .stick').dblclick({ delay: 10 });
  await tick(14);
  assert.ok(await page.locator('.p0 .stick.recovering').count());
  await tick(55);
  await lesson('star');
  await tap('star');
  await tick(121);
  await lesson('skill');
  await tap('skill');
  await tick(150);
  await lesson('super');
  const beforeSuper = await hp(1);
  await hold('skill', 54);
  await tick(260);
  await page.locator('[data-act=challenge]').waitFor();
  assert.equal(await hp(1), beforeSuper - 300);
  await snap('done');
  await act('challenge');
  await act('back');
  await act('back');
  assert.equal(await page.locator('.score b').textContent(), '0');
  await act('cpu');
  await act('go');
  await page.locator('[data-level="1"]').click();
  await act('go');
  await tick(168);
  await page.keyboard.press('c');
  await tick(47);
  assert.match(await page.locator('.p0 .tip').textContent(), /closer/i);
  assert.equal(await hp(1), 1000);
  await act('pause');
  await act('leave');
  assert.deepEqual(errors, []);
  await page.close();
  console.log(
    engine,
    'ten practice steps, guide, unscored exit, perfect block, missed grab hint, throw through CPU guard passed',
  );
}, engine);
