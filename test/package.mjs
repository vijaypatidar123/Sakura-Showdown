import { withBrowser, logPage, installClock, offline } from './browser-kit.mjs';
import { execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const kind = process.argv[2] || 'chromium';
const zip = fileURLToPath(new URL('Sakura-Showdown-Playables.zip', offline));
const csp = readFileSync('test/youtube.mjs', 'utf8')
  .match(/"default-src [^"]+"/)[0]
  .slice(1, -1);
const types = {
  webp: 'image/webp',
  js: 'application/javascript',
  css: 'text/css',
  html: 'text/html',
  woff2: 'font/woff2',
};
const unpack = (...args) => execFileSync('unzip', args, { maxBuffer: 4e6 });
const files = new Map(
  unpack('-Z1', zip)
    .toString()
    .trim()
    .split('\n')
    .map((f) => [f, unpack('-p', zip, f)]),
);
assert.ok(files.has('index.html'));
assert.ok(!/visibilitychange|localStorage|window\.advance/.test(files.get('game.js').toString()));
assert.doesNotMatch(files.get('game.js').toString(), /local duel|player 2|multiplayer|['"]P2['"]/i);
const sdk = `
const log=window.hostlog={order:[],save:[],issues:[]}
window.ytgame={
game:{firstFrameReady(){log.order.push('first')},gameReady(){log.order.push('ready')},async loadData(){log.order.push('load');return '{"v":1,"best":11,"wins":17}'},async saveData(d){log.save.push(JSON.parse(d))}},
system:{isAudioEnabled:()=>false,onAudioEnabledChange:f=>log.audio=f,onPause:f=>log.pause=f,onResume:f=>log.resume=f},
engagement:{sendScore:async({value})=>{log.score=value}},
health:{logError:()=>log.issues.push('error'),logWarning:()=>log.issues.push('warn')}}`;
await withBrowser(async (b) => {
  const p = await b.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    deviceScaleFactor: 1.5,
  });
  await p.addInitScript(installClock);
  const errors = [];
  logPage(p, errors);
  p.setDefaultTimeout(6000);
  await p.route('**/*', async (r) => {
    const u = new URL(r.request().url());
    if (u.href === 'https://www.youtube.com/game_api/v1')
      return r.fulfill({ body: sdk, contentType: types.js });
    const file = u.pathname.slice(1) || 'index.html';
    if (u.origin !== 'https://sakura.test' || !files.has(file)) {
      errors.push(u.href);
      return r.abort();
    }
    return r.fulfill({
      body: files.get(file),
      contentType: types[file.split('.').pop()],
      headers: { 'Content-Security-Policy': csp },
    });
  });
  await p.goto('https://sakura.test/');
  const tap = async (n) => p.locator('[data-act="' + n + '"]').tap();
  const tick = async (t) => p.evaluate((n) => advance(n), t);
  const hp = async (i) => +(await p.locator('.b' + i + ' small').textContent());
  const center = async (sel, id = 0) => {
    const { x, y, width, height } = await p.locator(sel).boundingBox();
    return { x: x + width / 2, y: y + height / 2, id };
  };
  const clock = () => p.locator('.clock strong').textContent();
  assert.equal(await p.locator('.score b').textContent(), '11');
  assert.deepEqual(await p.evaluate(() => hostlog.order), ['first', 'load', 'ready']);
  await tap('settings');
  await p.locator('[data-option=music]').tap();
  await tap('close');
  assert.equal(await p.evaluate(() => hostlog.save[0].music), false);
  assert.equal(await p.locator('[data-act=local]').count(), 0);
  await tap('cpu');
  await tap('go');
  const theme = p.locator('[data-act=theme]');
  const original = await theme.getAttribute('aria-pressed');
  await theme.tap();
  assert.notEqual(await theme.getAttribute('aria-pressed'), original);
  await p.locator('[data-level="1"]').tap();
  await tap('go');
  await tick(190);
  assert.equal(await p.locator('.pad').count(), 1);
  assert.equal(await p.locator('.p0 [data-action]').count(), 4);
  assert.match(await p.locator('.b1 .row strong').textContent(), /CPU/i);
  // Old right-hand shortcuts must be ignored. Check event consumption without
  // assuming a particular move or position from the independent CPU.
  await p.evaluate(() => {
    window.usedKeys = [];
    window.addEventListener('keydown', (e) => {
      if (e.defaultPrevented) usedKeys.push(e.code);
    });
  });
  for (const key of [
    'ArrowLeft',
    'ArrowRight',
    'ArrowUp',
    'ArrowDown',
    'j',
    'k',
    'i',
    'o',
    'p',
    'm',
    'u',
    'n',
    'l',
  ])
    await p.keyboard.press(key);
  assert.deepEqual(await p.evaluate(() => usedKeys), []);
  await p.keyboard.press('e');
  assert.deepEqual(await p.evaluate(() => usedKeys), ['KeyE']);
  await tick(26);
  assert.ok(+(await p.locator('.p0 [data-action=star] b').textContent()) > 0);
  await p.evaluate(() => {
    hostlog.audio(true);
    hostlog.pause();
  });
  const stopped = await clock();
  await tick(320);
  assert.equal(stopped, await clock());
  await p.setViewportSize({ width: 844, height: 390 });
  await p.evaluate(() => hostlog.resume());
  await tick(148);
  assert.ok(Number(await clock()) < +stopped);
  await tap('pause');
  await tap('leave');
  // The guided CPU provides a repeatable sequence for exact hit checks.
  await tap('practice');
  await p.locator('[data-id="0"]').tap();
  await tap('go');
  await tick(32);
  if (kind === 'chromium') {
    const session = await p.context().newCDPSession(p);
    const stick = await center('.p0 .stick', 1);
    stick.x += 42;
    const attack = await center('.p0 [data-action=light]', 2);
    const start = Date.now() / 1000;
    const touch = (type, offset, ...touchPoints) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints, timestamp: start + offset });
    await touch('touchStart', 0, stick);
    await tick(104);
    await touch('touchStart', 104 / 120, stick, attack);
    await tick(4);
    await touch('touchEnd', 108 / 120);
  } else {
    await p.keyboard.down('d');
    await tick(104);
    await p.keyboard.up('d');
    await p.locator('.p0 [data-action=light]').tap();
  }
  await tick(76);
  assert.equal(await hp(1), 975, 'Opening strike must deal 25 HP');
  await p.keyboard.down('d');
  await tick(36);
  await p.keyboard.up('d');
  await p.locator('.p0 [data-action=light]').hover();
  await p.mouse.down();
  await tick(30);
  await p.mouse.up();
  await tick(104);
  assert.equal(await hp(1), 920, 'Holding Attack must deal 55 HP');
  const before = await hp(1);
  await p.setViewportSize({ width: 390, height: 844 });
  await tick(6);
  assert.equal(before, await hp(1));
  await tap('pause');
  await tap('settings');
  await tap('close');
  await tap('resume');
  const { x, y } = await center('.p0 .stick');
  await p.mouse.move(x, y);
  await p.mouse.down();
  await p.mouse.move(x - 35, y + 18);
  await tick(80);
  await p.mouse.up();
  await tick(8);
  const enabled = await p.evaluate(() => SakuraPlatform.audioEnabled);
  assert.ok(enabled);
  await p.evaluate(() => hostlog.audio(false));
  assert.equal(await p.evaluate(() => SakuraPlatform.audioEnabled), false);
  await tap('pause');
  await tap('leave');
  await tap('cpu');
  await tap('go');
  assert.notEqual(await theme.getAttribute('aria-pressed'), original);
  await p.locator('[data-level="3"]').tap();
  assert.equal(await p.evaluate(() => hostlog.save.at(-1).difficulty), 3);
  assert.deepEqual(await p.evaluate(() => hostlog.issues), []);
  assert.deepEqual(errors, []);
  console.log(
    kind,
    'ZIP and CSP, simulated SDK saves, pause/resume, mute, touch and mouse damage, rotation and settings passed.',
  );
  await p.close();
}, kind);
