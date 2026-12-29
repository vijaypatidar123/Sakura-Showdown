// Live SDK and public test suite. Only the game origin is fulfilled inside
// Playwright from the local ZIP. No web server, upload or SDK mocks.
import { withBrowser } from './browser-kit.mjs';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const full = process.argv.includes('--score');
const limit = full ? 105000 : 26500;
const origin = 'https://localhost:8000/';
const archive = 'release/Sakura-Showdown-Playables.zip';
const checksum = () => createHash('sha256').update(fs.readFileSync(archive)).digest('hex');
const hash = checksum();
const csp =
  "default-src 'none'; script-src 'report-sample' 'self' 'unsafe-eval' 'unsafe-inline' blob: https://www.youtube.com/game_api/v0 https://www.youtube.com/game_api/v0/ https://www.youtube.com/game_api/v1 https://www.youtube.com/game_api/v1/; object-src 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; img-src 'self' blob: data:; media-src 'self' blob:; font-src 'self' data: https://fonts.googleapis.com https://fonts.gstatic.com; connect-src 'self' blob: data:; sandbox allow-pointer-lock allow-same-origin allow-scripts; base-uri 'self'; manifest-src 'self'; worker-src 'self' blob:";
const types = {
  html: 'text/html',
  css: 'text/css',
  js: 'application/javascript',
  webp: 'image/webp',
  woff2: 'font/woff2',
};
const unzip = (...args) => execFileSync('unzip', args, { maxBuffer: 8e6, timeout: 2000 });
const files = new Map(
  unzip('-Z1', archive)
    .toString()
    .trim()
    .split('\n')
    .map((name) => [name, unzip('-p', archive, name)]),
);
assert.equal(checksum(), hash, 'The ZIP changed while the game files were being read');
console.log('Testing ZIP SHA-256', hash);
const run = full ? 'sdk-score' : 'sdk-live';
await withBrowser(async (browser) => {
  const page = await browser.newPage({ viewport: { width: 1600, height: 1070 } });
  const deadline = setTimeout(() => void page.close().catch(() => {}), limit);
  page.setDefaultTimeout(5000);
  const errors = [];
  let captured = false;
  page.on('pageerror', (error) => errors.push(error.message.slice(0, 180)));
  await page.route(origin + '**', (route) => {
    const name = new URL(route.request().url()).pathname.slice(1) || 'index.html';
    const body = files.get(name);
    if (!body) return route.abort();
    return route.fulfill({
      body,
      contentType: types[name.split('.').at(-1)],
      headers: { 'Content-Security-Policy': csp },
    });
  });
  const suite = page.locator('devsite-youtube-playables-test-suite');
  const url = suite.locator('input[type=url]');
  const report = () =>
    suite.locator('*').evaluateAll((nodes) =>
      nodes
        .filter((n) => n.children.length === 0 && n.innerText)
        .map((n) => n.innerText.trim())
        .join(' '),
    );
  async function snapshot() {
    await url.scrollIntoViewIfNeeded({ timeout: 1500 });
    const result = await report();
    fs.writeFileSync(
      '.qa/' + run + '.txt',
      'ZIP SHA-256: ' + hash + '\n' + result + '\nPage errors: ' + JSON.stringify(errors) + '\n',
    );
    console.log(
      'Suite',
      result.slice(0, 620),
      result.match(/Score sent was valid: \d+/g)?.at(-1) || '',
    );
    await page.screenshot({ path: '.qa/' + run + '.png', timeout: 2600 });
    captured = true;
    return result;
  }
  const control = async (text) => {
    const buttons = suite.locator('button');
    const labels = (await buttons.allInnerTexts()).map((x) => x.trim());
    assert.ok(labels.includes(text), 'Missing suite control ' + text + ' in ' + JSON.stringify(labels));
    await buttons.nth(labels.indexOf(text)).click();
  };
  try {
    await page.goto('https://developers.google.com/youtube/gaming/playables/test_suite', {
      waitUntil: 'domcontentloaded',
      timeout: 11500,
    });
    await url.fill(origin + 'index.html');
    const [game] = await Promise.all([
      page.waitForEvent('framenavigated', { predicate: (f) => f.url().startsWith(origin) }),
      url.press('Enter'),
    ]);
    const click = (act) => game.locator('[data-act="' + act + '"]').click();
    await click('settings');
    assert.ok(await game.evaluate(() => SakuraPlatform.hosted && !!window.ytgame));
    const music = game.locator('[data-option="music"]');
    const original = await music.getAttribute('aria-pressed');
    await music.click();
    assert.notEqual(await music.getAttribute('aria-pressed'), original);
    await music.click();
    assert.equal(await music.getAttribute('aria-pressed'), original);
    await click('close');
    await control('screen_rotation');
    await game.waitForFunction(() => innerWidth > innerHeight);
    await control('volume_up');
    await game.waitForFunction(() => !SakuraPlatform.audioEnabled);
    await control('pause');
    await game.waitForFunction(() => SakuraPlatform.paused);
    await control('play_arrow');
    await game.waitForFunction(() => !SakuraPlatform.paused);
    if (!(await game.evaluate(() => SakuraPlatform.audioEnabled))) await control('volume_off');
    await game.waitForFunction(() => SakuraPlatform.audioEnabled);
    console.log('Live SDK host rotated, muted, paused, resumed and unmuted successfully.');
    assert.equal(await game.locator('[data-act=local]').count(), 0);
    await click('cpu');
    await game.locator('[data-id="3"]').click();
    await click('go');
    await game.locator('[data-id="0"]').click();
    await game.locator('[data-level="1"]').click();
    await click('go');
    await game.locator('.clock strong').waitFor();
    await game.waitForFunction(
      () => Number(document.querySelector('.clock strong')?.textContent) < 60,
      null,
      { timeout: 8500 },
    );
    console.log('Nagi vs Kaien started on Easy.');
    assert.equal(await game.locator('.pad').count(), 1);
    assert.equal(await game.locator('.p0 [data-action]').count(), 4);
    assert.match(await game.locator('.b1 .row strong').textContent(), /CPU/i);
    assert.ok(Number(await game.locator('.b0 .charge b').textContent()) > 0);
    await page.keyboard.press('KeyE');
    await page.keyboard.down('KeyD');
    for (let i = 0; i < 9; i++) {
      await page.waitForTimeout(250);
      if (Number(await game.locator('.b1 small').textContent()) <= 976) break;
      // Forward + Attack will throw a guarding rival at close range.
      await page.keyboard.press(i % 2 ? 'KeyF' : 'KeyG');
    }
    await page.keyboard.up('KeyD');
    await game.waitForFunction(
      () => Number(document.querySelector('.b1 small')?.textContent) <= 976,
      null,
      {
        timeout: 5000,
      },
    );
    console.log('Landed damage through game controls.');
    if (full) {
      // A score is generated by a genuine CPU win. Steer toward the opponent
      // from visible labels, and use the same keyboard attacks as a player.
      let count = 0;
      while (await game.locator('.clock strong').count()) {
        const state = await game.evaluate(() => {
          const markers = [...document.querySelectorAll('.marker')].map((m) =>
            m.getBoundingClientRect(),
          );
          if (markers.length !== 2) return null;
          return {
            dx: markers[1].x - markers[0].x,
            dz: markers[1].y - markers[0].y,
            ready: !!document.querySelector('.b0 .charge.ready'),
          };
        });
        if (!state) break;
        const choose = (value, negative, positive) =>
          Math.abs(value) < 18 ? null : value < 0 ? negative : positive;
        const motion = [choose(state.dx, 'KeyA', 'KeyD'), choose(state.dz, 'KeyW', 'KeyS')];
        for (const key of ['KeyA', 'KeyD', 'KeyW', 'KeyS']) {
          if (motion.includes(key)) await page.keyboard.down(key);
          else await page.keyboard.up(key);
        }
        await page.keyboard.press(state.ready ? 'KeyV' : count++ % 4 === 0 ? 'KeyG' : 'KeyF');
        await page.waitForTimeout(200);
      }
      await game.locator('.end').waitFor();
      console.log('Result:', await game.locator('.end').innerText());
    }
    await page.waitForTimeout(300);
    if (full) {
      // The public suite samples the JS heap on a timer after startup.
      for (let attempt = 0; attempt < 26 && !(await report()).includes('JS heap size'); attempt++) {
        await page.waitForTimeout(500);
      }
    }
    const result = await snapshot();
    const totals = result.match(/MUST\s+(\d+)\s*\/\s*(\d+)\s+passed/);
    assert.ok(totals && Number(totals[2]) >= 5, 'Missing mandatory checks');
    assert.equal(totals[1], totals[2], 'Required SDK checks incomplete');
    assert.match(result, /check_circle\s+gameReady called within 5 seconds/);
    const writes = [...result.matchAll(/Saved data: (\{[^}]+\})/g)].map((m) => JSON.parse(m[1]));
    assert.ok(
      writes.some((save) => save.music === false) && writes.some((save) => save.music === true),
      'Missing SDK music toggles',
    );
    assert.ok(
      writes.some((save) => save.difficulty === 1),
      'Missing SDK difficulty save',
    );
    console.log('Music and difficulty saves confirmed in the SDK events log');
    if (full) {
      assert.match(result, /check_circle\s+sendScore/);
      assert.match(result, /Score sent was valid: 1\b/);
      assert.ok(
        writes.some((save) => save.wins === 1 && save.best === 1),
        'A victory was not saved',
      );
      assert.match(result, /check_circle\s+JS heap size/);
    }
    assert.deepEqual(errors, []);
    if (hash !== checksum())
      console.warn('The release changed during gameplay. Evidence refers to the SHA-256 shown above.');
  } catch (err) {
    if (!captured && !page.isClosed()) await snapshot().catch(() => {});
    throw err;
  } finally {
    clearTimeout(deadline);
    if (!page.isClosed()) await page.close();
  }
}, 'chromium');
