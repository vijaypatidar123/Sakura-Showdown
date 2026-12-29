import { withBrowser, logPage, offline, installClock } from './browser-kit.mjs';
import { writeFileSync, statSync } from 'node:fs';
import assert from 'node:assert/strict';

const kind = process.argv[2] || 'chromium';
const xl = process.argv.includes('--xl');
const prefix = '.qa/layout-' + kind + (xl ? '-xl' : '');
const buildTime = statSync(new URL(offline)).mtime.toISOString();
const quick = process.argv.includes('--quick');
const sizes = [
  [320, 480],
  [480, 320],
  [360, 1280],
  [1280, 360],
  [390, 844],
  [812, 375],
  [768, 768],
  [320, 320],
  [400, 400],
  [540, 440],
  [540, 450],
  [480, 400],
  [1024, 768],
  [1280, 720],
  [320, 480, 20, 0, 10, 0],
  [480, 320, 0, 22, 10, 22],
  [390, 844, 47, 0, 34, 0],
  [844, 390, 0, 47, 21, 47],
  ...(quick
    ? []
    : [
        [320, 568],
        [360, 640],
        [412, 915],
        [600, 960],
        [768, 1024],
        [834, 1194],
        [1024, 1366],
        [568, 320],
        [640, 360],
        [667, 375],
        [844, 390],
        [852, 393],
        [915, 412],
        [960, 600],
        [1366, 1024],
        [1366, 768],
        [1440, 900],
        [1920, 1080],
        [2560, 1080],
        [1024, 1024],
        [390, 480],
        [420, 440],
        [411, 357],
        [550, 450],
        [640, 515],
        [1180, 820],
        [603, 492, 21, 0, 21, 0],
        [320, 640, 44, 10, 30, 8],
        [640, 320, 0, 35, 16, 23],
        [1180, 820, 24, 40, 20, 0],
        [393, 852, 59, 0, 34, 0],
        // Cover split panes, compact screens and foldables in both orientations.
        [280, 653],
        [653, 280],
        [240, 320],
        [320, 240],
        [240, 240],
        [280, 280],
        [375, 260],
        [412, 280],
        [600, 240],
        [960, 270],
        [720, 540],
        [717, 512, 16, 0, 20, 0],
        [883, 738],
        [738, 883],
        // Immediately below and above each cluster of layout breakpoints.
        [454, 394],
        [455, 395],
        [519, 419],
        [520, 420],
        [539, 439],
        [540, 449],
        [496, 400],
        [460, 400],
        [458, 400],
      ]),
];
const failures = [],
  errors = [],
  stages = {},
  snapshots = [];
const report = () =>
  writeFileSync(
    prefix + '.json',
    JSON.stringify(
      {
        kind,
        buildTime,
        elapsedSeconds: (Date.now() - start) / 1000,
        sizes,
        stages,
        snapshots,
        failures,
        errors,
      },
      null,
      2,
    ),
  );
const label = (size) => size.join('x');
const frames = {
  home: [0, 3, 7, 17, 49, 52, 53, 57],
  help: [14, 53],
  powers: [0, 14],
  keys: [0],
  practice: [0, 1, 4, 5, 9, 13, 16, 17, 53],
  settings: [15, 53],
  choose: [1, 7, 17, 53],
  moves: [0],
  rival: [8, 15, 16, 52, 53],
  battle: [2, 3, 16, 17, 49, 52, 53],
  pause: [1, 53],
  runPick: [11, 16],
  runRival: [7, 16, 17, 53],
  rivalMoves: [0, 6, 7, 15, 16, 17],
  result: [0, 1, 53],
};
function inspect({ stage, size }) {
  const [, , t = 0, r = 0, b = 0, l = 0] = size;
  const root = document.documentElement;
  [t, r, b, l].forEach((n, i) => root.style.setProperty('--in' + 'TRBL'[i], n + 'px'));
  const game = document.querySelector('#game'),
    dialog = document.querySelector('#dialog');
  const q = (sel, parent = document) =>
    [...parent.querySelectorAll(sel)].filter((e) => e.getClientRects().length);
  const box = (e) => e.getBoundingClientRect();
  const name = (e) =>
    e.getAttribute('aria-label') ||
    e.dataset.act ||
    e.dataset.option ||
    e.dataset.level ||
    e.className ||
    e.textContent.slice(0, 18);
  const bad = [];
  const gameBox = box(game);
  const fmt = (o) => [o.left, o.top, o.width, o.height].map((v) => Math.round(v)).join(',');
  const contain = (a, b, kind = 'bounds', n = 1.5) => {
    const x = box(a),
      y = box(b);
    if (x.left < y.left - n || x.right > y.right + n || x.top < y.top - n || x.bottom > y.bottom + n)
      bad.push([kind, name(a), fmt(x), name(b), fmt(y)]);
  };
  const overlap = (a, b) => {
    const x = box(a),
      y = box(b);
    const dx = Math.min(x.right, y.right) - Math.max(x.left, y.left);
    const dy = Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top);
    if (dx > 1.5 && dy > 1.5) bad.push(['overlap', name(a), fmt(x), name(b), fmt(y)]);
  };
  const pairs = (elements) => {
    elements.forEach((e, i) => elements.slice(i + 1).forEach((f) => overlap(e, f)));
  };
  const center = (e) => {
    const x = box(e),
      hit = document.elementFromPoint(x.left + x.width / 2, x.top + x.height / 2);
    if (!hit || !e.contains(hit)) bad.push(['blocked', name(e), fmt(x), hit && name(hit)]);
  };
  const overflow = (e) => {
    if (e.scrollWidth > e.clientWidth + 2)
      bad.push(['horizontal overflow', name(e), e.scrollWidth, e.clientWidth]);
  };
  const required = {
    home: '.home',
    help: '.guideRows',
    powers: '.guideRows',
    keys: '.keygrid',
    practice: '.coach',
    settings: '.opts',
    moves: '.moveList',
    pause: '.pauseList',
    choose: '.select',
    rival: '.levels',
    runPick: '.select',
    runRival: '.levels',
    battle: '.live',
    rivalMoves: '.moveList',
    result: '.end',
  };
  if (!q(required[stage]).length)
    throw Error(stage + ' unavailable: ' + document.body.innerText.slice(0, 140));
  if (
    Math.abs(gameBox.x - l) > 1 ||
    Math.abs(gameBox.y - t) > 1 ||
    Math.abs(gameBox.right + r - innerWidth) > 1 ||
    Math.abs(gameBox.bottom + b - innerHeight) > 1
  )
    bad.push(['safe area not applied', fmt(gameBox)]);
  if (
    document.querySelector('[data-act=local],.dual,.pad.p1,[data-player="1"]') ||
    /local duel|player 2|\bp2\b|multiplayer/i.test(document.body.innerText)
  ) {
    bad.push(['unexpected second player option']);
  }
  if (dialog.open) {
    const sheet = q('.sheet')[0],
      close = q('button[data-act=close]', sheet)[0];
    sheet.scrollTop = 0;
    contain(dialog, game);
    overflow(sheet);
    const buttons = q('button', sheet);
    pairs(buttons);
    for (const button of buttons) {
      overflow(button);
      if (button !== close) button.scrollIntoView({ block: 'nearest' });
      contain(button, dialog, 'dialog control clipped');
      center(button);
    }
    sheet.scrollTop = 0;
    return bad;
  }
  const targets = q('#ui button,.stick');
  if (stage === 'battle' || stage === 'practice') {
    const actions = q('[data-action]')
      .map((e) => e.dataset.action)
      .sort();
    if (
      q('.pad').length !== 1 ||
      q('.p0 .stick').length !== 1 ||
      actions.join() !== 'kick,light,skill,star'
    )
      bad.push(['unexpected controls', actions]);
  }
  for (const e of targets) {
    contain(e, game);
    center(e);
    if (e.tagName === 'BUTTON') overflow(e);
    if (Math.min(box(e).width, box(e).height) < 22) bad.push(['tiny control', name(e), fmt(box(e))]);
  }
  const regions = q(
    '.score,.brand,.select h2,.weapon,.bar,.clock strong,.scores h2,.scores p,.scores .recap,.coach',
  );
  for (const e of regions) contain(e, game);
  pairs([...targets, ...regions]);
  for (const e of q('.fighter')) {
    for (const child of q('.fn,.marks', e)) contain(child, e, 'fighter label clipped');
    pairs(q('.fn,.marks', e));
  }
  for (const e of q('.row')) {
    pairs(q('strong,small', e));
    overflow(e);
  }
  return bad;
}
const start = Date.now();
try {
  await withBrowser(async (browser) => {
    const p = await browser.newPage({ viewport: { width: 960, height: 540 }, hasTouch: true });
    p.setDefaultTimeout(4500);
    logPage(p, errors);
    await p.addInitScript(installClock);
    await p.goto(offline);
    await p.locator('[data-act=cpu]').waitFor();
    await p.evaluate(async () => {
      await document.fonts.ready;
      // Measure settled controls after the title's entrance animation.
      const entrance = document.querySelector('.brand').getAnimations();
      await Promise.all(
        entrance.filter((a) => a.effect.getTiming().iterations === 1).map((a) => a.finished),
      );
    });
    const click = (act) => p.evaluate((id) => window.action(id), act);
    const advance = (ticks) => p.evaluate((n) => window.advance(n), ticks);
    async function sweep(stage) {
      stages[stage] = 0;
      for (const [i, size] of sizes.entries()) {
        const [width, height] = size;
        await p.setViewportSize({ width, height });
        const issues = await p.evaluate(inspect, { stage, size });
        if (issues.length) {
          if (!failures.some((v) => v.stage === stage))
            console.log(stage, label(size), JSON.stringify(issues.slice(0, 3)));
          failures.push({ stage, size, issues });
        }
        if (frames[stage]?.includes(i)) {
          if (['battle', 'practice'].includes(stage))
            await p.evaluate(() => {
              window.dispatchEvent(new Event('resize'));
              window.advance(1);
            });
          const path = prefix + '-' + stage + '-' + label(size) + '.jpg';
          await p.screenshot({ path, quality: 84, animations: 'disabled' });
          snapshots.push(path);
        }
        stages[stage]++;
      }
      console.log(
        stage,
        stages[stage],
        'sizes',
        failures.filter((f) => f.stage === stage).length,
        'failed',
      );
      report();
    }
    try {
      await sweep('home');
      await click('help');
      await sweep('help');
      await p.evaluate(() => document.querySelector('[data-guide="1"]').click());
      await sweep('powers');
      await p.evaluate(() => document.querySelector('[data-guide="2"]').click());
      await sweep('keys');
      await click('close');
      await click('settings');
      if (xl) {
        await p.locator('[data-option=xl]').tap();
        assert.equal(await p.locator('[data-option=xl]').getAttribute('aria-pressed'), 'true');
        assert.ok(await p.locator('body.xl').count());
      }
      await sweep('settings');
      await click('close');
      await click('practice');
      await click('go');
      await advance(68);
      await sweep('practice');
      await click('pause');
      await click('leave');
      await click('run');
      await sweep('runPick');
      await click('go');
      await sweep('runRival');
      await click('back');
      await click('back');
      await click('cpu');
      await sweep('choose');
      await click('book');
      await sweep('moves');
      await click('close');
      await click('go');
      await p.evaluate(() => document.querySelector('[data-id="0"]').click());
      await sweep('rival');
      await click('go');
      await advance(292);
      await sweep('battle');
      await click('pause');
      await sweep('pause');
      await click('move1');
      await sweep('rivalMoves');
      await click('close');
      await click('resume');
      if (!quick) {
        await p.setViewportSize({ width: 320, height: 320 });
        await advance(120 * 68);
        await sweep('result');
      }
    } finally {
      await p.close();
    }
  }, kind);
} finally {
  report();
}
console.log(
  kind,
  Object.values(stages).reduce((a, b) => a + b, 0),
  'screen checks in',
  Math.round((Date.now() - start) / 1000),
  's',
);
assert.deepEqual(errors, []);
assert.equal(failures.length, 0, 'See ' + prefix + '.json');
