import { withBrowser, offline, installClock, logPage } from './browser-kit.mjs';
import { cast } from '../src/data.js';
import assert from 'node:assert/strict';
const engine = process.argv[2] || 'webkit';
await withBrowser(async (browser) => {
  const p = await browser.newPage({ viewport: { width: 412, height: 867 }, hasTouch: true });
  p.setDefaultTimeout(4000);
  const errors = [];
  logPage(p, errors);
  await p.addInitScript(installClock);
  await p.goto(offline);
  await p.locator('[data-act=practice]').waitFor();
  const act = (name) => p.evaluate((s) => action(s), name);
  const tick = (n) => p.evaluate((n) => advance(n), n);
  const hud = () =>
    p.evaluate(() => ({
      lesson: document.querySelector('.coach')?.dataset.target,
      text: document.querySelector('.coach')?.textContent,
      effect: document.querySelector('.lessonTarget')?.dataset.action,
      hp: document.querySelector('.b1 small')?.textContent,
      done: !!document.querySelector('[data-act=challenge]'),
    }));
  for (let id = 0; id < 6; id++) {
    await act('practice');
    await p.locator('[data-id="' + id + '"]').click();
    await act('go');
    await tick(32);
    await p.keyboard.down('d');
    await tick(114);
    await p.keyboard.up('d');
    let seen = [],
      lastHP,
      frames = 0,
      done = false;
    while (frames++ < 50) {
      const status = await hud();
      if (status.done) {
        done = true;
        break;
      }
      if (!seen.includes(status.lesson)) seen.push(status.lesson);
      const toward = async () =>
        await p.evaluate(
          () =>
            document.querySelectorAll('.marker')[0].getBoundingClientRect().x <
            document.querySelectorAll('.marker')[1].getBoundingClientRect().x,
        );
      if (status.lesson === 'dodge') {
        if (!(await p.locator('.p0 .stick.recovering').count()))
          await p.locator('.p0 .stick').dblclick();
      } else if (status.lesson !== 'guard') {
        if (status.effect) {
          const b = p.locator('.p0 [data-action="' + status.effect + '"]');
          if (status.lesson === 'grab') {
            const k = (await toward()) ? 'd' : 'a';
            await p.keyboard.down(k);
            await b.tap();
            await p.keyboard.up(k);
          } else if (['super', 'heavy'].includes(status.lesson)) {
            if (status.lesson === 'super' && !lastHP) lastHP = +status.hp;
            await b.hover();
            await p.mouse.down();
            await tick(status.lesson === 'super' ? 50 : 32);
            await p.mouse.up();
          } else await b.tap();
        } else {
          const reverse = status.text?.includes('step back');
          const key = (await toward()) !== !!reverse ? 'd' : 'a';
          await p.keyboard.down(key);
          await tick(28);
          await p.keyboard.up(key);
        }
      }
      await tick(56);
    }
    const status = await hud();
    console.log(
      cast[id].name,
      frames,
      seen.join(' '),
      lastHP,
      status.hp,
      done ? 'completed' : status.text,
    );
    assert.ok(done);
    assert.deepEqual(seen, [
      'light',
      'heavy',
      'kick',
      'guard',
      'grab',
      'dodge',
      'star',
      'skill',
      'super',
    ]);
    assert.equal(
      lastHP - Number(status.hp),
      300,
      cast[id].name + ' super must remove 30% of maximum HP',
    );
    await act('leave');
  }
  assert.deepEqual(errors, []);
  await p.close();
}, engine);
