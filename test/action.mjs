// Use the guided CPU to measure contact poses and exact damage under controlled conditions.
import { withBrowser, offline, installClock, logPage } from './browser-kit.mjs';
import { cast } from '../src/data.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const kind = process.argv[2] || 'webkit';
const folder = '.qa/action/' + kind;
fs.mkdirSync(folder, { recursive: true });
await withBrowser(async (browser) => {
  const p = await browser.newPage({ viewport: { width: 1060, height: 596 }, hasTouch: true });
  p.setDefaultTimeout(6000);
  const errors = [];
  logPage(p, errors);
  await p.addInitScript(installClock);
  await p.goto(offline);
  const act = (name) => p.locator('[data-act="' + name + '"]').click();
  const tick = (n) => p.evaluate((n) => advance(n), n);
  const attack = async (name) => {
    if (name !== 'heavy') return p.locator('.p0 [data-action="' + name + '"]').tap();
    await p.locator('.p0 [data-action=light]').hover();
    await p.mouse.down();
    await tick(28); // Hold Attack through the 220 ms threshold.
    await p.mouse.up();
  };
  const snap = (n) =>
    p.screenshot({ path: folder + '/' + n + '.jpg', quality: 94, animations: 'disabled' });
  const hp = async (i = 1) => +(await p.locator('.b' + i + ' small').textContent());
  const stage = () => p.locator('.coach').getAttribute('data-target');
  const approach = async (n) => {
    await p.keyboard.down('d');
    await tick(n);
    await p.keyboard.up('d');
    await tick(6);
  };
  const record = [];
  for (const f of cast) {
    await act('practice');
    await p.locator('[data-id="' + f.id + '"]').click();
    await act('go');
    await tick(36);
    const actions = await p
      .locator('[data-action]')
      .evaluateAll((buttons) => buttons.map((b) => b.dataset.action).sort());
    assert.deepEqual(actions, ['kick', 'light', 'skill', 'star']);
    const rival = await p.locator('.b1 .row strong').textContent();
    const cpuId = cast.findIndex((g) => rival.toLowerCase().includes(g.name.toLowerCase()));
    assert.ok(cpuId >= 0, rival);
    await approach(118);
    await snap(f.name + '-stand');
    const sequence = async (action, windup, expected) => {
      assert.equal(await stage(), action);
      const before = await hp();
      await attack(action);
      await tick(windup - (action === 'heavy' ? 10 : 6));
      await snap(f.name + '-' + action + '-start');
      assert.equal(await hp(), before, 'damage must follow the windup');
      for (let i = 0; i < 7; i++) await tick(2);
      await snap(f.name + '-' + action + '-hit');
      assert.equal(before - (await hp()), expected, f.name + ' failed to land ' + action);
      const readout = await p.locator('.b0 .technique').textContent();
      assert.ok(readout.toLowerCase().includes(action) || /hits/i.test(readout), readout);
      await tick(14);
      await snap(f.name + '-' + action + '-follow');
      await tick(action === 'kick' ? 58 : 120);
      return before - (await hp());
    };
    const lightDamage = [25, 22, 30, 24, 25, 22];
    const light = await sequence('light', [16, 12, 20, 20, 16, 14][f.id], lightDamage[f.id]);
    await approach(36);
    const heavy = await sequence(
      'heavy',
      [44, 36, 52, 42, 46, 40][f.id],
      [55, 46, 67, 48, 52, 46][f.id],
    );
    await approach(68);
    const kick = await sequence('kick', [18, 24, 28, 24, 22, 20][f.id], [27, 28, 37, 27, 27, 26][f.id]);
    assert.equal(await stage(), 'guard');
    await tick(28);
    assert.ok(await p.locator('.b0 .ward').isVisible(), 'Idle guard unavailable');
    await snap(f.name + '-guard');
    const before = await hp(0);
    for (let i = 0; i < 40 && (await stage()) === 'guard'; i++) await tick(6);
    assert.equal(await stage(), 'grab');
    await snap(f.name + '-block');
    assert.equal(before - (await hp(0)), Math.floor(lightDamage[cpuId] * 0.11));
    assert.match(await p.locator('.b0 .technique').textContent(), /block\s*auto guard/i);
    await tick(80);
    await p.keyboard.down('d');
    await tick(10);
    assert.equal(await p.locator('.p0 .in-range').count(), 1);
    await attack('light');
    await p.keyboard.up('d');
    await tick(136);
    assert.equal(await stage(), 'dodge');
    await p.keyboard.press('q');
    await tick(18);
    await snap(f.name + '-dodge');
    assert.match(await p.locator('.b0 .technique').textContent(), /dodge/i);
    assert.deepEqual(errors, []);
    await act('pause');
    await act('leave');
    record.push({ name: f.name, light, heavy, kick });
    if (process.argv.includes('--quick')) break;
  }
  console.log(kind, record);
  fs.writeFileSync(folder + '/moves.json', JSON.stringify(record, null, 2));
  await p.close();
}, kind);
