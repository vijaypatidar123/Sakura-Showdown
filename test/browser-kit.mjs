import { chromium, webkit, firefox } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
fs.mkdirSync('.qa', { recursive: true });
export const offline = pathToFileURL(
  path.resolve(
    process.env.SAKURA_PREVIEW ? '.qa/next/release/Sakura-Showdown.html' : 'release/Sakura-Showdown.html',
  ),
).href;
export function logPage(p, errors) {
  p.on('pageerror', (e) => errors.push(e.stack));
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 250));
  });
}
export async function withBrowser(cb, kind = 'chromium') {
  const cmd = { chromium, webkit, firefox }[kind];
  const record = {
    pid: process.pid,
    purpose: 'Bounded Sakura Showdown UI test',
    cwd: process.cwd(),
    ports: [],
    session: 'sakura-qa-' + kind + '-' + process.pid + '-' + Date.now(),
    command: process.argv,
    browser: kind,
    started: new Date().toISOString(),
  };
  const log = () =>
    fs.writeFileSync('.qa/' + record.session + '.json', JSON.stringify(record, null, 2));
  log();
  const b = await cmd.launch({
    args: kind === 'chromium' ? ['--enable-unsafe-swiftshader'] : [],
    headless: true,
    timeout: 9000,
  });
  const children = () => {
    const lines = execFileSync('ps', ['-axo', 'pid=,ppid=,pgid=,lstart=,comm='], { encoding: 'utf8' })
      .trim()
      .split('\n')
      .map((l) => l.trim().split(/ +/));
    const ids = new Set([String(process.pid)]);
    for (let i = 0; i < 6; i++) for (let [pid, ppid] of lines) if (ids.has(ppid)) ids.add(pid);
    return lines.filter((l) => ids.has(l[0]) && !l.at(-1).endsWith('ps')).map((l) => l.join(' '));
  };
  try {
    record.family = children();
    log();
    await cb(b);
  } finally {
    record.family = [...new Set(record.family.concat(children()))];
    log();
    await b.close();
    await new Promise((resolve) => setTimeout(resolve, 180));
    const live = record.family
      .filter((l) => +l.split(' ')[0] !== process.pid)
      .filter((l) => {
        try {
          process.kill(+l.split(' ')[0], 0);
          return true;
        } catch {
          return false;
        }
      });
    record.survivors = live;
    record.closed = new Date().toISOString();
    log();
    if (live.length) throw Error('Inspect browser process cleanup: ' + live);
    console.log('Verified browser cleanup', record.session);
  }
}

// Test clock controls frame timing. Input still goes through the public controls.
export function installClock() {
  const frames = new Map();
  let id = 0,
    now = 100;
  window.requestAnimationFrame = (f) => {
    frames.set(++id, f);
    return id;
  };
  window.cancelAnimationFrame = (n) => frames.delete(n);
  window.advance = (ticks) => {
    do {
      const n = Math.min(8, ticks);
      now += (n * 1000) / 120;
      ticks -= n;
      const bag = [...frames.values()];
      frames.clear();
      for (const f of bag) f(now);
    } while (ticks > 0);
  };
  window.action = (id) => {
    let b = document.querySelector('[data-act="' + id + '"]');
    if (!b || b.disabled) throw Error('Missing ' + id + ' on ' + document.body.innerText);
    b.click();
  };
}
