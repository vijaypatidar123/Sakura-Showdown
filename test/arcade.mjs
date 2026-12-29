// Finish one Arcade Run with public inputs. No rematches, save injection, or game-state hooks.
import { withBrowser, offline, installClock, logPage } from './browser-kit.mjs';
import { cast } from '../src/data.js';
import { mkdirSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const kind = process.argv[2] || 'webkit';
const hero = 3; // Nagi has a long quick strike and a short-range dash.
const directory = '.qa/arcade/';
const prefix = directory + kind + '-';
mkdirSync(directory, { recursive: true });
await withBrowser(async (browser) => {
  const p = await browser.newPage({
    hasTouch: true,
    viewport: { width: 844, height: 390 },
    isMobile: true,
  });
  p.setDefaultTimeout(6000);
  const errors = [];
  logPage(p, errors);
  await p.addInitScript(installClock);
  // Use repeatable randomness for the draw and CPU decisions while running the ordinary AI.
  await p.addInitScript(() => {
    let seed = 74293;
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  });
  await p.goto(offline);
  const tap = (name) => p.locator('[data-act="' + name + '"]').tap();
  const tick = (n) => p.evaluate((n) => window.advance(n), n);
  const pick = (id) => p.locator('[data-id="' + id + '"]').tap();
  const snapshot = (name) =>
    p.screenshot({ path: prefix + name + '.jpg', quality: 93, animations: 'disabled' });
  const route = () =>
    p.locator('[data-preview]').evaluateAll((cards) => cards.map((c) => Number(c.dataset.preview)));
  const save = () => p.evaluate(() => JSON.parse(localStorage.getItem('sakura-showdown.v1')));
  const summary = () =>
    p.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const markers = Array.from(document.querySelectorAll('.marker'), (m) =>
        m.getBoundingClientRect(),
      );
      return {
        done: !!q('.end'),
        hp: Array.from(document.querySelectorAll('.row small'), (e) => +e.textContent),
        dx: markers[1]?.x - markers[0]?.x,
        dy: markers[1]?.y - markers[0]?.y,
        charged: !!q('.b0 .charge.ready'),
        skill: !!q('.p0 [data-action=skill].ready'),
        star: !!q('.p0 [data-action=star]:not(.dim)'),
        timer: +q('.clock strong')?.textContent,
      };
    });
  await tap('run');
  await pick(hero);
  await tap('go');
  const rivals = await route();
  assert.deepEqual(
    [...rivals].sort(),
    cast.map((f) => f.id).filter((id) => id !== hero),
  );
  await p.locator('[data-level="1"]').tap();
  await tap('theme');
  assert.deepEqual(await route(), rivals, 'Changing difficulty and lighting must keep the same draw');
  await snapshot('route');
  await tap('go');
  const results = [];
  for (const [index, rival] of rivals.entries()) {
    const name = cast[rival].name;
    const subtitle = await p.locator('.announce').getAttribute('data-subtitle');
    assert.match(subtitle, new RegExp('Fight ' + (index + 1) + ' / 5'));
    assert.match(subtitle, /Easy/);
    assert.match(subtitle, index % 2 ? /Sunset/ : /Moonrise/);
    assert.match(await p.locator('.b0 .row strong').textContent(), /YOU.*Nagi/i);
    assert.match(await p.locator('.b1 .row strong').textContent(), new RegExp('CPU.*' + name, 'i'));
    assert.equal(await p.locator('.pad').count(), 1);
    assert.deepEqual((await summary()).hp, [1000, 1000]);
    await tick(180);
    await snapshot('round-' + (index + 1));
    // Chase the on-screen CPU marker. Tap from a neutral stance for quick attacks,
    // mix in heavier cuts and use the skill or super when the HUD shows a charge.
    let hp = [],
      i = 0;
    for (; i < 240; i++) {
      const state = await summary();
      if (state.done) break;
      hp = state.hp;
      const { dx, dy } = state;
      const key = state.charged
        ? 'v'
        : state.skill
          ? 't'
          : state.star && Math.abs(dx) > 195
            ? 'e'
            : i % 5 === 4
              ? 'g'
              : 'f';
      await p.keyboard.press(key);
      const movement = [];
      if (Math.abs(dx) > 136) movement.push(dx > 0 ? 'd' : 'a');
      if (Math.abs(dy) > 66) movement.push(dy > 0 ? 's' : 'w');
      for (const k of movement) await p.keyboard.down(k);
      await tick(42);
      for (const k of movement) await p.keyboard.up(k);
    }
    assert.ok(i < 240, 'Arcade round did not end');
    const outcome = await p.locator('.scores h2').textContent();
    const champion = index === rivals.length - 1;
    await snapshot('result-' + (index + 1));
    const entry = { fight: index + 1, rival: name, subtitle, outcome, hp };
    results.push(entry);
    console.log(kind, entry);
    assert.equal(outcome, champion ? 'Champion' : 'Victory');
    const profile = await save();
    assert.equal(profile.best, index + 1);
    assert.equal(profile.wins, index + 1);
    assert.equal(profile.champions, champion ? 1 << hero : 0);
    if (!champion) {
      assert.match(
        await p.locator('[data-act=advance]').textContent(),
        new RegExp(cast[rivals[index + 1]].name),
      );
      await tap('advance');
    }
  }
  assert.equal(await p.locator('[data-act=advance]').count(), 0);
  await tap('home');
  await p.reload();
  await p.locator('[data-act=run]').waitFor();
  assert.equal((await save()).champions, 1 << hero);
  assert.equal(await p.locator('.score b').textContent(), '5');
  await snapshot('saved');
  await tap('run');
  assert.equal(await p.locator('.medal').count(), 1);
  assert.ok(await p.locator('[data-id="' + hero + '"] .medal').isVisible());
  await snapshot('medal');
  assert.deepEqual(errors, []);
  writeFileSync(prefix + 'matches.json', JSON.stringify(results, null, 2) + '\n');
  await p.close();
  console.log(kind, 'Arcade trophy and best streak survived reload.');
}, kind);
