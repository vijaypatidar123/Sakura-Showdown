// Touch-only regression for interrupted presses, simultaneous contacts and timed gestures.
import { withBrowser, offline, installClock, logPage } from './browser-kit.mjs';
import assert from 'node:assert/strict';
await withBrowser(async (browser) => {
  const p = await browser.newPage({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const errors = [];
  logPage(p, errors);
  p.setDefaultTimeout(6000);
  await p.addInitScript(installClock);
  await p.goto(offline);
  // Timestamp contacts with the simulated input clock, independent of host GPU speed.
  let timestamp = Date.now() / 1000;
  const tick = async (n) => {
    timestamp += n / 120;
    await p.evaluate((n) => advance(n), n);
  };
  const tap = (id) => p.locator('[data-act="' + id + '"]').tap();
  const cdp = await p.context().newCDPSession(p);
  const send = (type, ...touchPoints) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp });
  const target = async (selector, id, offset = 0) => {
    const b = await p.locator(selector).boundingBox();
    return { x: b.x + b.width * (0.5 + offset), y: b.y + b.height / 2, id };
  };
  const press = async (contact, ticks = 5, end = 'touchEnd') => {
    await send('touchStart', contact);
    await tick(ticks);
    await send(end);
  };
  const hp = async () => +(await p.locator('.b1 small').textContent());
  const stage = async (name) =>
    assert.equal(await p.locator('.coach').getAttribute('data-target'), name);
  await tap('practice');
  await tap('go');
  await tick(32);
  const run = await target('.p0 .stick', 1, 0.34);
  const attack = await target('.p0 [data-action=light]', 2);
  const power = await target('.p0 [data-action=skill]', 3);
  const kick = await target('.p0 [data-action=kick]', 4);
  const star = await target('.p0 [data-action=star]', 5);
  const retreat = await target('.p0 .stick', 6);
  await press(run, 104);
  await stage('light');
  await press(attack, 10, 'touchCancel');
  await tick(88);
  await stage('light');
  assert.equal(await hp(), 1000);
  assert.equal(await p.locator('.holding,.pressed').count(), 0);
  await press(attack);
  await tick(80);
  await stage('heavy');
  await press(run, 36);
  await press(attack, 32);
  await tick(14);
  assert.match(await p.locator('.b0 .technique strong').textContent(), /heavy/i);
  await tick(114);
  await stage('kick');
  await press(run, 64);
  await press(kick);
  await tick(84);
  await stage('guard');
  await tick(230);
  await stage('grab');
  const beforeThrow = await hp();
  await send('touchStart', run);
  await tick(12);
  assert.equal(await p.locator('.p0 .in-range span').textContent(), 'Throw');
  assert.equal(await p.locator('.b1 .ward:visible').count(), 1);
  await send('touchStart', run, attack);
  await tick(5);
  await send('touchEnd');
  await tick(46);
  assert.match(await p.locator('.b0 .technique strong').textContent(), /Throw/);
  await tick(95);
  assert.equal(await hp(), beforeThrow - 44);
  await stage('dodge');
  // Two 50 ms taps separated by 90 ms.
  await press(retreat, 6);
  await tick(11);
  await press(retreat, 6);
  await tick(14);
  assert.equal(await p.locator('.p0 .stick.recovering').count(), 1);
  await tick(55);
  await stage('star');
  await press(star);
  await tick(120);
  await stage('skill');
  await press(power);
  await tick(150);
  await stage('super');
  assert.equal(await p.locator('.p0 .ultimate').count(), 1);
  // Neither a short tap nor a canceled hold should spend a ready super.
  await press(power);
  await tick(25);
  assert.equal(await p.locator('.b0 .charge.ready').count(), 1);
  await send('touchStart', power);
  await tick(26);
  assert.equal(await p.locator('.p0 .holding').count(), 1);
  await send('touchCancel');
  await tick(70);
  assert.equal(await p.locator('.b0 .charge.ready').count(), 1);
  const beforeSuper = await hp();
  await press(power, 49);
  await tick(8);
  assert.equal(await p.locator('.b0 .charge.spent').count(), 1);
  assert.equal(await p.locator('.p0 .tip:visible').count(), 0);
  await tick(108);
  assert.equal(await hp(), beforeSuper - 300);
  await tick(170);
  assert.ok(await p.locator('[data-act=challenge]').isVisible());
  assert.deepEqual(errors, []);
  await p.close();
  console.log(
    'Touch-only lesson, throw through guard, hold and cancel, 300 HP super, heavy, double-tap dodge passed.',
  );
});
