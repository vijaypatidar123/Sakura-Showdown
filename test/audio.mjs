// Render the real synthesis graph on a virtual audio device. No speaker or network access.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { withBrowser } from './browser-kit.mjs';
const source = readFileSync('src/music.js', 'utf8');
await withBrowser(async (browser) => {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const timeout = setTimeout(() => void page.close().catch(() => {}), 8000);
  const result = await page
    .evaluate(async (source) => {
      const { mix, unlock, sound, music } = await import('data:text/javascript;base64,' + source);
      const rate = 48000,
        interval = 1.3;
      const ctx = new OfflineAudioContext(1, rate * 48, rate);
      let now = 0,
        sources = 0;
      window.AudioContext = class {
        constructor() {
          return new Proxy(ctx, {
            get(target, key) {
              if (key === 'state') return 'running';
              if (key === 'currentTime') return now;
              if (key === 'createBufferSource' || key === 'createOscillator')
                return (...args) => {
                  sources++;
                  return target[key](...args);
                };
              const value = target[key];
              return typeof value === 'function' ? value.bind(target) : value;
            },
          });
        }
      };
      // Repeatable source noise makes the envelope checks reproducible.
      let seed = 21338;
      Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
      const settings = { music: false, sfx: true };
      mix(settings, true, true);
      unlock();
      const cues = [];
      function cue(label, type, fields = {}, startup) {
        now = cues.length * interval;
        const before = sources;
        sound(type, { id: 0, side: 0, ...fields }, startup);
        cues.push({ label, at: now, sources: sources - before });
      }
      for (const [action, delay] of [
        ['light', 0.13],
        ['heavy', 0.36],
        ['kick', 0.15],
        ['grab', 0.18],
        ['dodge', 0],
        ['skill', 0.11],
        ['star', 0.14],
      ])
        cue(action, 'attack', { action }, delay);
      for (const action of ['light', 'heavy', 'kick', 'star']) cue(action + 'Hit', 'hit', { action });
      for (const type of ['catch', 'perfect', 'block', 'warn', 'clash', 'ready', 'counter'])
        cue(type, type);
      const prior = sources;
      sound('hit', { action: 'counter' });
      const duplicates = [sources - prior];
      cue('throw', 'hit', { action: 'grab', throw: true });
      cue('super', 'release', { hit: true, action: 'super' });
      const beforeHit = sources;
      sound('hit', { action: 'super' });
      duplicates.push(sources - beforeHit);
      cue('swap', 'swap');
      const beforeSwap = sources;
      sound('swap', { side: 0 });
      duplicates.push(sources - beforeSwap);
      for (let id = 0; id < 6; id++) {
        cue('weapon' + id, 'attack', { action: 'heavy', id }, 0.33);
        now += 0.33;
        sound('hit', { id, action: 'heavy' });
      }
      cue('readyAndClash', 'ready');
      sound('warn', { id: 2, side: 0 });
      sound('warn', { id: 4, side: 1 });
      now += 0.7;
      sound('clash', { id: 2, side: 0 });
      cue('pausedThrow', 'hit', { action: 'grab', throw: true });
      now += 0.05;
      mix(settings, true, false);
      mix(settings, true, true);
      mix({ ...settings, sfx: false }, true, true);
      cue('effectsOff', 'attack', { action: 'light' });
      mix({ music: true, sfx: true }, false, true);
      cue('muted', 'warn');
      music();
      mix({ music: true, sfx: false }, true, true);
      cue('musicOnly', 'start');
      music();
      const buffer = await ctx.startRendering();
      const data = buffer.getChannelData(0);
      for (const metric of cues) {
        const { at } = metric;
        let peak = 0,
          energy = 0,
          count = 0,
          late = 0,
          peakTime = 0;
        for (let j = 0; j < rate * 1.2; j++) {
          const a = data[Math.round(at * rate) + j],
            amp = Math.abs(a);
          if (amp > peak) {
            peak = amp;
            peakTime = j / rate;
          }
          if (j > rate * 0.31 && j < rate * 0.39) late = Math.max(late, amp);
          energy += a * a;
          if (amp > 0.006) count++;
        }
        Object.assign(metric, {
          peak,
          late,
          peakTime,
          rms: Math.sqrt(energy / (rate * 1.2)),
          audible: count / rate,
        });
      }
      return { cues, duplicates };
    }, Buffer.from(source).toString('base64'))
    .finally(() => clearTimeout(timeout));
  const cue = (label) => result.cues.find((c) => c.label === label);
  if (process.env.SHOW_LEVELS) console.table(result.cues);
  for (let id = 0; id < 6; id++)
    assert.ok(cue('weapon' + id).late > 0.2, 'weak contact for fighter ' + id);
  assert.deepEqual(errors, []);
  assert.deepEqual(result.duplicates, [0, 0, 0]);
  for (const row of result.cues) {
    assert.ok(
      row.peak < 0.98 && Number.isFinite(row.rms),
      'clipping or invalid sample on ' + row.label,
    );
    if (['muted', 'effectsOff'].includes(row.label)) assert.equal(row.peak, 0);
    else assert.ok(row.rms > 0.003, 'too quiet ' + row.label);
  }
  assert.ok(
    cue('light').peakTime < 0.13 && cue('heavy').peakTime > 0.23 && cue('heavy').peakTime < 0.36,
  );
  assert.ok(cue('heavyHit').rms > cue('lightHit').rms && cue('kickHit').rms > cue('lightHit').rms);
  assert.ok(cue('throw').late > 0.15);
  assert.equal(cue('pausedThrow').late, 0);
  assert.ok(cue('super').rms > cue('heavyHit').rms);
  console.log(
    result.cues.length,
    'offline audio cues passed including mute, pause, attack timing and duplicate checks.',
  );
  await page.close();
}, process.argv[2] || 'chromium');
