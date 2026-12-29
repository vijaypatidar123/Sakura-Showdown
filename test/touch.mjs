// Inspect actual touch targets after rotation. Pass --baseline on a previous build to
// collect comparison shots without requiring the new minimum button sizes.
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { withBrowser, offline, installClock, logPage } from './browser-kit.mjs';

const kind = process.argv[2] || 'chromium';
const baseline = process.argv.includes('--baseline');
const dir = '.qa/touch-' + kind + (baseline ? '-before' : '');
mkdirSync(dir, { recursive: true });
const failures = [],
  measurements = [];
const sizes = [
  // width, height, top, right, bottom, left
  [844, 390, 0, 47, 21, 47],
  [390, 844, 47, 0, 34, 0],
  [667, 375, 0, 0, 0, 0],
  [375, 667, 0, 0, 0, 0],
  [1024, 768, 0, 0, 20, 0],
  [768, 1024, 0, 0, 20, 0],
];

function inspect([w, h, top, right, bottom, left]) {
  [top, right, bottom, left].forEach((n, i) =>
    document.documentElement.style.setProperty('--in' + 'TRBL'[i], n + 'px'),
  );
  window.dispatchEvent(new Event('resize'));
  window.advance(2);
  const nodes = [...document.querySelectorAll('.stick,[data-action],[data-act=pause]')];
  const issues = [];
  const targets = nodes.map((el) => {
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2,
      y = r.top + r.height / 2;
    const action = el.dataset.action || el.dataset.act || 'stick';
    const player = el.closest('.pad')?.dataset.player;
    const name = (player ?? '') + action;
    const diameter = Math.min(r.width, r.height);
    if (r.left < left - 1 || r.right > w - right + 1 || r.top < top - 1 || r.bottom > h - bottom + 1)
      issues.push(name + ' outside safe area');
    // A nominal 48 px button can still be partly covered by a sibling.
    const d = diameter * 0.4;
    for (const [dx, dy] of [
      [0, 0],
      [d, 0],
      [-d, 0],
      [0, d],
      [0, -d],
    ]) {
      if (!el.contains(document.elementFromPoint(x + dx, y + dy))) {
        issues.push(name + ' blocked at ' + [dx, dy]);
        break;
      }
    }
    return { name, action, x, y, diameter, rect: r };
  });
  for (const [i, a] of targets.entries()) {
    for (const b of targets.slice(i + 1)) {
      const x = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
      const y = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (Math.min(x, y) > 1) issues.push(a.name + ' overlaps ' + b.name);
    }
  }
  const min = (list) => Math.round(Math.min(...list.map((t) => t.diameter)) * 10) / 10;
  const actions = targets.filter((t) => !['stick', 'pause'].includes(t.action));
  return {
    count: targets.length,
    issues,
    smallest: min(actions),
    main: min(actions.filter((t) => ['kick', 'light'].includes(t.action))),
    stick: min(targets.filter((t) => t.action === 'stick')),
  };
}

await withBrowser(async (browser) => {
  const p = await browser.newPage({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 844, height: 390 },
  });
  logPage(p, failures);
  p.setDefaultTimeout(5000);
  await p.addInitScript(installClock);
  await p.goto(offline);
  const menu = (id) => p.locator('[data-act="' + id + '"]').tap();
  const tick = (n) => p.evaluate((n) => advance(n), n);
  const shot = (name) =>
    p.screenshot({ path: dir + '/' + name + '.jpg', quality: 90, animations: 'disabled' });
  for (const mode of ['solo', 'practice']) {
    await menu(mode === 'solo' ? 'cpu' : 'practice');
    await menu('go');
    if (mode === 'solo') await menu('go');
    await tick(190);
    assert.equal(await p.locator('.pad').count(), 1);
    assert.equal(await p.locator('.p0 .stick').count(), 1);
    for (const size of sizes) {
      const [width, height] = size;
      await p.setViewportSize({ width, height });
      const name = mode + '-' + width + 'x' + height;
      const { count, issues, ...stats } = await p.evaluate(inspect, size);
      if (count !== 6) issues.push('missing controls');
      const min = 48;
      if (!baseline && stats.smallest < min) issues.push('action under ' + min + ' px');
      if (!baseline && stats.main < 54) issues.push('small primary action');
      if (!baseline && stats.stick < min * 1.8) issues.push('small joystick');
      if (issues.length) failures.push({ name, issues });
      measurements.push({ name, ...stats });
      await shot(name);
    }
    if (mode === 'solo') {
      await p.setViewportSize({ width: 844, height: 390 });
      await p.evaluate(inspect, sizes[0]);
      const light = p.locator('.p0 [data-action=light]');
      if (kind === 'chromium') {
        // Chromium's touch protocol keeps both contacts down until touchEnd.
        const cdp = await p.context().newCDPSession(p);
        // Keep the tap duration independent of the time spent writing the screenshot.
        let timestamp = Date.now() / 1000;
        const touch = (type, ...touchPoints) =>
          cdp.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp });
        const point = async (locator, id, offset = 0) => {
          const { x, y, width, height } = await locator.boundingBox();
          return { x: x + width * (0.5 + offset), y: y + height * 0.5, id };
        };
        const stick = p.locator('.p0 .stick');
        const start = await point(stick, 1);
        const right = await point(stick, 1, 0.35);
        await touch('touchStart', start);
        timestamp += 0.02;
        await touch('touchMove', right);
        // The CPU closes distance too. A forward tap at this range must become a throw.
        await tick(20);
        timestamp += 20 / 120;
        await touch('touchStart', right, await point(light, 2));
        await tick(6);
        assert.ok(
          await light.evaluate((b) => b.classList.contains('pressed')),
          'second touch should press Light',
        );
        assert.ok(
          (await point(p.locator('.p0 .knob'), 1)).x > start.x + 5,
          'joystick should stay displaced',
        );
        assert.equal(await light.locator('span').textContent(), 'Throw');
        await shot('move-and-attack');
        timestamp += 0.05;
        await touch('touchEnd');
        await tick(8);
        assert.equal(await p.locator('.pressed').count(), 0);
        assert.match(await p.locator('.b0 .technique').textContent(), /grab|throw/i);
      } else {
        await light.tap();
        await tick(14);
        assert.match(await p.locator('.b0 .technique').textContent(), /light/i);
      }
    }
    await menu('pause');
    await menu('leave');
  }
  await p.close();
}, kind);
console.table(measurements);
writeFileSync(dir + '/measurements.json', JSON.stringify({ measurements, failures }, null, 2) + '\n');
assert.deepEqual(failures, []);
