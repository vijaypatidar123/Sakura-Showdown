import { withBrowser, logPage, offline, installClock } from './browser-kit.mjs';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { cast } from '../src/data.js';
const kind = process.argv[2] || 'chromium',
  first = Number(process.argv[3] || 0),
  last = Number(process.argv[4] || 6);
const errors = [],
  scores = [];
await withBrowser(async (b) => {
  const p = await b.newPage({ viewport: { width: 800, height: 468 }, hasTouch: true });
  p.setDefaultTimeout(12000);
  logPage(p, errors);
  await p.addInitScript(installClock);
  await p.goto(offline);
  await p.locator('[data-act=cpu]').waitFor();
  const go = async (act) => p.locator('[data-act="' + act + '"]').click();
  const pick = async (id) => p.locator('[data-id="' + id + '"]').click();
  const tick = async (time) => p.evaluate((t) => advance(t), time);
  const snap = async (n) =>
    p.screenshot({ path: '.qa/' + kind + '-' + n + '.jpg', quality: 91, animations: 'disabled' });
  const summary = () =>
    p.evaluate(() => ({
      action: document.querySelector('#ui').dataset.screen,
      hp: [...document.querySelectorAll('.row small')].map((e) => +e.textContent),
      timer: +document.querySelector('.clock strong')?.textContent,
      super: document.querySelector('.b0 .charge b')?.textContent,
      ready: !!document.querySelector('.b0 .charge.ready'),
      skill: !!document.querySelector('.p0 [data-action=skill].ready'),
      recast: document.querySelector('.p0 [data-action=skill] b')?.textContent === '↻',
      call: document.querySelector('.announce')?.innerText,
      announce: document.querySelector('.scores h2')?.textContent,
    }));
  assert.equal(await p.locator('[data-act=local]').count(), 0);
  await go('cpu');
  for (let i = first; i < last; i++) {
    const name = cast[i].name;
    await pick(i);
    await go('go');
    await pick((i + 1) % 6);
    await p.locator('[data-level="1"]').click();
    await go('go');
    const labels = await p.locator('.row strong').allTextContents();
    assert.match(labels[0], new RegExp('YOU.*' + name, 'i'));
    assert.match(labels[1], new RegExp('CPU.*' + cast[(i + 1) % 6].name, 'i'));
    assert.equal(await p.locator('.pad').count(), 1);
    await tick(248);
    assert.equal(await p.locator('.p0 [data-action]').count(), 4);
    assert.ok(Number((await summary()).super) > 0);
    await snap(name + '-start');
    await p.locator('.p0 [data-action=star]').tap();
    await tick(32);
    assert.ok(+(await p.locator('.p0 [data-action=star] b').textContent()) > 0);
    await snap(name + '-star');
    if (i === 0) {
      await go('pause');
      let paused = await summary();
      await tick(144);
      assert.deepEqual(await summary(), paused);
      await go('move0');
      await go('close');
      await go('resume');
      await tick(12);
    }
    let fired = false,
      skilled = false,
      damaged = false,
      report;
    for (let n = 0; n < 156; n++) {
      report = await summary();
      if (report.action === 'result') break;
      if (report.hp[1] <= 978) damaged = true;
      if (!fired && report.ready) {
        const power = p.locator('.p0 [data-action=skill]');
        await power.hover();
        await p.mouse.down();
        await tick(46);
        await p.mouse.up();
        await tick(28);
        const q = await summary();
        if (q.super === '×') {
          assert.ok(!q.ready);
          fired = true;
          await snap(name + '-warn');
          await tick(91);
          await snap(name + '-burst');
        }
        continue;
      }
      if (!skilled && report.skill) {
        await p.locator('.p0 [data-action=skill]').tap();
        await tick(42);
        await snap(name + '-skill');
        const q = await summary();
        skilled = q.action === 'fight' && (!q.skill || q.recast);
        if (i === 1 && q.recast) {
          await p.locator('.p0 [data-action=skill]').tap();
          await tick(22);
        }
      }
      const dx = await p.evaluate(() => {
        const m = Array.from(document.querySelectorAll('.marker'), (a) => a.getBoundingClientRect().x);
        return m[1] - m[0];
      });
      const dir = dx > 0 ? 'd' : 'a';
      if (Math.abs(dx) > 85) await p.keyboard.down(dir);
      const key =
        n % 15 === 14
          ? 'e'
          : n % 12 === 7
            ? 'q'
            : n % 10 === 8
              ? 'r'
              : n % 6 === 4
                ? 'c'
                : n % 3 === 1
                  ? 'g'
                  : 'f';
      if (report.timer > 41 && report.hp[1] < 380) await p.keyboard.down('Space');
      else await p.keyboard.press(key);
      await tick(61);
      await p.keyboard.up(dir);
      await p.keyboard.up('Space');
      if (n === 4) await snap(name + '-mid');
    }
    const result = await summary();
    console.log(kind, name, result.announce, { fired, skilled, damaged }, errors.slice(0, 1));
    assert.equal(result.action, 'result');
    assert.ok(damaged);
    assert.ok(fired, name + ' should use their super');
    assert.ok(skilled, name + ' should use their skill');
    assert.deepEqual(errors, []);
    const recap = await p.locator('.recap b').allTextContents();
    assert.equal(recap.length, 4);
    assert.ok(recap.every((text) => /^\d+$/.test(text)));
    await snap(name + '-end');
    scores.push({
      name,
      rival: cast[(i + 1) % 6].name,
      outcome: result.announce,
      fired,
      skilled,
      damaged,
    });
    if (i < last - 1) await go('change');
  }
  await go('rematch');
  await tick(118); // Check reset during Ready, before a fast CPU can land its first hit.
  assert.equal((await summary()).hp[0], 1000);
  await go('pause');
  await go('leave');
  assert.equal(await p.locator('[data-act=local]').count(), 0);
  await go('run');
  await pick(0);
  await go('go');
  const route = await p
    .locator('[data-preview]')
    .evaluateAll((cards) => cards.map((c) => Number(c.dataset.preview)));
  assert.deepEqual([...route].sort(), [1, 2, 3, 4, 5], 'Arcade must feature every other CPU once');
  await p.locator('[data-preview]').first().tap();
  assert.equal(await p.locator('.moveList h3').textContent(), cast[route[0]].name);
  await go('close');
  await go('theme');
  await go('go');
  await tick(248);
  assert.equal(await p.locator('.p0 [data-action]').count(), 4);
  assert.equal(await p.locator('.pad').count(), 1);
  assert.match(await p.locator('.b1 .row strong').textContent(), /CPU/i);
  assert.match(await p.locator('.b1 .row strong').textContent(), new RegExp(cast[route[0]].name));
  await snap('run');
  await p.keyboard.press('Escape');
  await go('leave');
  await p.close();
  assert.deepEqual(errors, []);
  fs.writeFileSync('.qa/' + kind + '-play-' + first + '.json', JSON.stringify(scores, null, 2));
}, kind);
