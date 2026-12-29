import { hitStop } from './action.js';
import { makeProjectiles } from './projectiles.js';
import './platform.js';
import { lesson } from './lesson.js';
import { cast, modes } from './data.js';
import { arcadeRoute, newStats, track, finishDuel } from './solo.js';
import * as menu from './menu.js';
import { button } from './icons.js';
import { unlock, sound, music, mix } from './music.js';
import { makeView } from './view.js';
import { makeSupers } from './supers.js';
import { createMatch, step } from './combat.js';
import {
  announce,
  combatEvent,
  combatTip,
  bindInput,
  inputs,
  gestures,
  fightUI,
  clearInput,
  setActive,
  updateHUD,
} from './input.js';
const ui = document.querySelector('#ui'),
  dialog = document.querySelector('#dialog'),
  canvas = document.querySelector('#world'),
  notice = document.querySelector('#notice');
const host = window.SakuraPlatform;
let s,
  picks = [0, 1],
  run = null,
  stats,
  score,
  practice = false,
  coach,
  side = 0,
  streak = 0,
  screen = '',
  popup = '',
  view,
  m,
  last = 0,
  frame = 0,
  acc = 0,
  count = 0,
  finish = 0,
  noticeTTL = 0,
  failed = false;
function inform(msg) {
  notice.textContent = msg;
  notice.hidden = false;
  noticeTTL = 4;
}
function audio() {
  mix(s, host.audioEnabled && !failed, screen === 'fight' && !popup);
  document.body.classList.toggle('reduced', !!s?.reduced);
  document.body.classList.toggle('xl', !!s?.xl);
}
function state(to) {
  screen = to;
  ui.dataset.screen = to;
  document.body.classList.toggle('fighting', to === 'fight' || to === 'result');
  setActive(false);
  audio();
}
function home() {
  run = null;
  practice = false;
  coach = null;
  view?.clear();
  m = null;
  state('home');
  ui.innerHTML = menu.home(s);
}
function choose(i, focus = false) {
  if (m) {
    view?.clear();
    m = null;
  }
  side = i;
  state('choose');
  ui.innerHTML = menu.select(picks, side, s, practice, run);
  if (focus) ui.querySelector('[data-id="' + picks[side] + '"]').focus({ preventScroll: true });
}
function modal(name, tab = 0) {
  const pause = screen === 'fight',
    reopen = !!popup;
  popup = name;
  audio();
  setActive(false);
  const body =
    name === 'help'
      ? menu.controls(tab, screen === 'home')
      : name === 'settings'
        ? menu.settings(s)
        : name === 'pause'
          ? menu.pause(picks, practice)
          : name === 'complete'
            ? menu.graduated(cast[picks[0]].name)
            : name === 'error'
              ? '<h3>Graphics unavailable</h3><p>This arena needs WebGL 2. Try enabling graphics acceleration in your browser.</p>'
              : menu.moves(name === 'preview' ? tab : picks[name === 'book' ? side : +name.at(-1)]);
  dialog.dataset.page = name;

  dialog.innerHTML =
    '<div class="sheet">' +
    body +
    (name === 'complete'
      ? ''
      : button(
          'close',
          pause && name !== 'pause' ? 'Back' : 'Close',
          pause && name !== 'pause' ? 'back' : 'cross',
        )) +
    '</div>';
  dialog.setAttribute('aria-label', dialog.querySelector('h3').textContent);
  if (!reopen) dialog.showModal();
  dialog.querySelector('.sheet').scrollTop = 0;
}
function close(force = false) {
  if (popup === 'complete' && !force) {
    act('leave');
    return;
  }
  if (screen === 'fight' && popup !== 'pause' && !force) {
    modal('pause');
    return;
  }
  popup = '';
  dialog.close();
  dialog.innerHTML = '';
  last = 0;
  audio();

  setActive(screen === 'fight' && count <= 0 && !finish && !host.paused);
}
function start() {
  if (failed) {
    modal('error');
    return;
  }
  state('fight');
  if (run) picks[1] = run.ids[run.index];
  fightUI(ui, picks);
  stats = newStats();
  score = null;
  m = createMatch(...picks, practice ? 0 : s.difficulty, Math.floor(Math.random() * 4294967296));
  coach = practice ? lesson(ui, m) : null;
  try {
    view ??= makeView(canvas, [makeSupers, makeProjectiles]);
    const moon = run && run.index % 2 ? !s.moon : s.moon;
    view.start(m, moon ? 'moon' : 'sunset');
    count = practice ? 0 : 1.25;
    last = acc = finish = 0;
    if (practice) setActive(true);
    else {
      const title = ui.querySelector('.announce');
      title.classList.add('intro');
      title.dataset.subtitle =
        (run ? 'Fight ' + (run.index + 1) + ' / ' + run.ids.length + ' · ' : '') +
        modes[s.difficulty - 1] +
        ' · ' +
        (moon ? 'Moonrise' : 'Sunset');
      announce('Ready', 2);
    }
    updateHUD(m, 0, view.draw(m, 0, s.reduced), view.toWorld);
  } catch (e) {
    host.report();
    console.error(e);
    home();
    modal('error');
  }
}
function results() {
  score = finishDuel(m, s, streak, run);
  streak = score.streak;
  host.save();
  state('result');
  sound(score.cleared ? 'champion' : m.winner === 0 ? 'victory' : m.winner === 1 ? 'defeat' : 'draw');
  ui.innerHTML = menu.result(m, s, run, score, stats);
}
function battle(dt) {
  if (count > 0) {
    count = Math.max(0, count - dt);
    if (!count) {
      setActive(true);
      sound('start');
      delete ui.querySelector('.announce').dataset.subtitle;
      announce('Fight', 0.53);
    }
  } else if (finish) {
    finish += dt;
    for (const f of m.fighters) f.progress = Math.min(1, finish * 2.6);
    if (finish > 1.5) {
      results();
      return;
    }
  } else {
    gestures(dt);
    acc += dt;
    while (acc >= 1 / 60) {
      acc -= 1 / 60;
      const commands = view.toWorld(inputs());
      view.capture(m);
      step(m, coach ? coach.commands(commands[0], 1 / 60) : commands);
      if (coach?.update(1 / 60)) {
        modal('complete');
        break;
      }
      let stop = 0;
      for (const e of m.events) {
        stop = Math.max(stop, hitStop(e));
        track(stats, e, m.time);
        combatEvent(e, m, s.hints);
        view.event(e, s.reduced);
        sound(e.type, e, m.fighters[e.side]?.move?.[0]);
        if (e.type === 'catch') combatTip(e.side, 'Caught!', 0.52);
        if (e.type === 'miss')
          combatTip(
            e.side,
            { range: 'Move closer', dodge: 'Dodged', protected: 'Try after recovery' }[e.reason],
            1,
          );

        if (!practice && s.hints) {
          if (e.type === 'block' && e.defense === 'guard' && e.side === 0)
            combatTip(0, 'Throw · Forward + Attack', 1);
          if (e.type === 'perfect' && e.defense === 'guard' && e.side === 1)
            combatTip(0, 'Perfect · Strike now', 0.85);
          if (e.type === 'ready') combatTip(0, 'Super · Hold Power', 1.7);
          if (e.type === 'intent' && e.side === 1)
            combatTip(
              0,
              e.action === 'grab' ? 'Dodge the throw' : 'Release to block',
              e.lead + (e.action === 'grab' ? 0.18 : 0.28),
            );
        }
        if (e.type === 'clash') announce('Bell clash', 0.68);
      }
      // Keep the exact strike sample on screen as impacts expand. No key
      // queue is consumed until the first live tick resumes both fighters.
      if (stop > 0 && m.winner === null) {
        view.capture(m);
        acc -= stop;
      }
      if (m.winner !== null) {
        finish = 0.001;
        setActive(false);
        ui.querySelector('.announce').classList.add('intro');
        announce(m.time >= 60 ? 'Time up' : 'K.O.', 1.42);
        break;
      }
    }
  }
  // Give the finishing blow a short follow-through. Keep HUD and round time independent.
  const poseStep = finish && m.time < 60 && !s.reduced && finish < 0.43 ? dt * 0.45 : dt;
  updateHUD(m, dt, view.draw(m, poseStep, s.reduced, acc * 60), view.toWorld);
}
function loop(t) {
  frame = 0;
  if (host.paused) return;
  const dt = last ? Math.max(0, Math.min(0.1, (t - last) / 1000)) : 0;
  last = t;
  if (!notice.hidden && (noticeTTL -= dt) <= 0) notice.hidden = true;
  music();
  if (screen === 'fight' && !popup && !failed) battle(dt);
  frame = requestAnimationFrame(loop);
}
function resize() {
  clearInput();
  if (view && m && !host.paused && !failed) {
    view.resize();
    const pts = view.draw(m, 0, s.reduced);
    if (screen === 'fight') updateHUD(m, 0, pts, view.toWorld);
  }
}
function act(id) {
  switch (id) {
    case 'practice':
      if (popup) close(true);
      run = null;
      practice = true;
      choose(0);
      break;
    case 'challenge':
      close(true);
      practice = false;
      coach = null;
      choose(1);
      break;
    case 'cpu':
    case 'run':
      practice = false;
      run = id === 'run' ? { index: 0, ids: [] } : null;
      choose(0);
      break;
    case 'go':
      if (!side) {
        if (picks[1] === picks[0]) picks[1] = (picks[0] + 1) % 6;
        if (run) run.ids = arcadeRoute(picks[0]);
        if (practice) start();
        else choose(1);
      } else start();
      break;
    case 'home':
      home();
      break;
    case 'back':
      if (side) choose(0);
      else home();
      break;
    case 'leave':
      if (!practice) streak = 0;
      close(true);
      home();
      break;
    case 'change':
      if (run) run.index = 0;
      choose(0);
      break;
    case 'theme':
      s.moon = !s.moon;
      host.save();
      choose(1);
      break;
    case 'advance':
      if (!score?.advance || !run) break;
      run.index++;
      start();
      break;
    case 'rematch':
      if (run) run = { index: 0, ids: arcadeRoute(picks[0]) };
      start();
      break;
    case 'resume':
    case 'close':
      close();
      break;
    case 'pause':
      if (!finish) modal(id);
      break;
    case 'move0':
    case 'move1':
    case 'book':
    case 'help':
    case 'settings':
      modal(id);
      break;
  }
}
document.addEventListener('click', (e) => {
  if (!s || host.paused) return;
  const b = e.target.closest('button');
  if (!b || b.hasAttribute('data-action')) return;
  unlock();
  sound('ui');
  const { id, act: name, level, option, guide, preview } = b.dataset;
  if (guide != null) {
    modal('help', +guide);
    dialog.querySelector('[data-guide="' + guide + '"]').focus({ preventScroll: true });
    return;
  }
  if (preview != null) {
    modal('preview', +preview);
    return;
  }
  if (id != null) {
    picks[side] = +id;
    choose(side, e.detail === 0);
  } else if (level) {
    s.difficulty = +level;
    host.save();
    choose(1);
    if (!e.detail) ui.querySelector('[data-level="' + level + '"]').focus();
  } else if (option) {
    s[option] = !s[option];
    host.save();
    modal('settings');
    if (screen === 'fight') {
      if (option === 'xl') resize();
      if (option === 'hints' && !s.hints) ui.querySelector('.tip').hidden = true;
    }
    dialog.querySelector('[data-option="' + option + '"]').focus({ preventScroll: true });
  } else if (name) act(name);
});
dialog.addEventListener('cancel', (e) => {
  e.preventDefault();
  if (!host.paused) close();
});
// Include hybrid laptops with a mouse as their primary pointer.
const coarse = matchMedia('(any-pointer: coarse)');
function detectTouch() {
  document.body.classList.toggle('touch', navigator.maxTouchPoints > 0 || coarse.matches);
}
detectTouch();
coarse.addEventListener?.('change', () => {
  detectTouch();
  resize();
});
bindInput(ui);
let pendingPause = false;
window.addEventListener('keyup', (e) => {
  if (e.key === 'Escape') {
    if (pendingPause && screen === 'fight' && !popup && !host.paused) act('pause');
    pendingPause = false;
  }
});
window.addEventListener('keydown', (e) => {
  if (!s || host.paused || e.repeat || popup) return;
  if (e.key === 'Escape') {
    if (screen === 'fight') pendingPause = true;
    else if (screen === 'choose') act('back');
    else if (screen === 'result') home();
    return;
  }
  if (screen === 'choose' && e.key.startsWith('Arrow')) {
    if (run && side) {
      const cards = [...ui.querySelectorAll('[data-preview]')];
      const i = cards.indexOf(document.activeElement);
      const step = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1;
      cards[i < 0 ? 0 : (i + step + cards.length) % cards.length].focus();
      e.preventDefault();
      return;
    }
    const cols = getComputedStyle(ui.querySelector('.roster')).gridTemplateColumns.split(' ').length;
    const n = { ArrowDown: cols, ArrowUp: -cols, ArrowLeft: -1, ArrowRight: 1 }[e.key];
    picks[side] = (picks[side] + n + 6) % 6;
    choose(side, true);
    e.preventDefault();
  }
  if (e.key === 'Enter' && (!e.target.closest('button') || e.target.closest('[data-id]'))) {
    e.preventDefault();
    unlock();
    if (screen === 'home') act('cpu');
    else if (screen === 'choose') act('go');
    else if (screen === 'result') act(score?.advance ? 'advance' : 'rematch');
  }
});
window.addEventListener('resize', resize);
if (window.ResizeObserver) new ResizeObserver(resize).observe(document.querySelector('#game'));
canvas.addEventListener('webglcontextlost', (e) => {
  e.preventDefault();
  failed = true;
  setActive(false);
  audio();
  inform('Graphics paused. Waiting for recovery…');
});
canvas.addEventListener('webglcontextrestored', () => {
  failed = false;
  notice.hidden = true;
  resize();
  if (screen === 'fight' && !finish && popup !== 'complete') modal('pause');
  audio();
});
async function boot() {
  s = await host.boot({
    onAudio: audio,
    onIssue: inform,
    onPause() {
      document.body.classList.add('suspended');
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
      setActive(false);
      audio();
    },
    onResume() {
      document.body.classList.remove('suspended');
      if (!s) return;
      audio();
      resize();
      setActive(screen === 'fight' && !popup && !count && !finish);
      if (!frame) frame = requestAnimationFrame(loop);
    },
  });
  home();
  host.ready();
  frame = requestAnimationFrame(loop);
}
boot();
