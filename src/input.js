import { keys, actions, cast } from './data.js';
import { canThrow, STAR_COOLDOWN, DODGE_COOLDOWN } from './combat.js';
import { icon, button } from './icons.js';
const dirs = ['KeyA', 'KeyD', 'KeyW', 'KeyS'];
const code = (k) => (k === 'Space' ? k : 'Key' + k);
const keyboard = keys.map(code);
const down = new Set(),
  touch = new Map();
let queue = null,
  axes = [0, 0],
  pad,
  active = false,
  hud = [],
  shout,
  timer,
  ttl = 0,
  markers = [],
  labelsHP = [];
// Each button has a single owner until release or cancellation.
const controls = [
  ['star', 'Star', 'Throw a ninja star'],
  ['skill', 'Power', 'Tap for skill. Hold when gold for Super'],
  ['kick', 'Kick', 'Kick at close range'],
  ['light', 'Attack', 'Tap to strike. Hold for Heavy. Move toward a close rival and tap to throw'],
];
const holdTime = { light: 0.22, skill: 0.36 };
const controlFor = { heavy: 'light', grab: 'light', super: 'skill' };
const buttonFor = (pad, action) => pad.buttons[controlFor[action] || action];
const text = (node, s) => {
  if (node.textContent !== String(s)) node.textContent = s;
};
const playerColor = ['#ff795f', '#61e8ff'];
export function fightUI(ui, ids) {
  const labels = ['YOU', 'CPU'];
  const bars = ids.map(
    (id, i) =>
      '<div class="bar b' +
      i +
      '" style="--tint:' +
      playerColor[i] +
      '"><div class="avatar art f' +
      id +
      '"></div><div class="gauge"><div class="row"><strong>' +
      labels[i] +
      ' · ' +
      cast[id].name +
      '</strong><i class="ward" aria-label="Guard ready" hidden>' +
      icon('guard') +
      '</i><i class="charge">' +
      icon('super') +
      '<b>20</b></i><small>1000</small></div><div class="health"><em></em><i></i></div><div class="meter"><i></i></div></div><div class="technique" hidden><strong></strong><span></span></div></div>',
  );
  const actionsHTML = controls
    .map(
      ([a, name, hint]) =>
        `<button aria-label="${name}. ${hint}" title="${hint}" data-action="${a}">${icon(a)}${a === 'light' ? icon('grab') : a === 'skill' ? icon('super') : ''}<span>${name}</span><kbd>${keys[actions.indexOf(a)]}</kbd><b></b></button>`,
    )
    .join('');
  ui.innerHTML = `<div class="live solo">
    <div class="hud">${bars[0]}<div class="clock"><strong>60</strong>${button('pause', 'Pause')}</div>${bars[1]}</div>
    <div class="announce" aria-live="polite"></div>
    ${labels.map((l, i) => `<div class="marker" style="--tint:${playerColor[i]}">${l}</div><div class="damage"></div>`).join('')}
    <div class="pad p0" style="--tint:${playerColor[0]}">
      <div class="stick" aria-label="Move or double-tap to dodge">
        <div class="knob">${icon('move')}</div>
        <div class="compass">${['W', 'A', 'S', 'D'].map((k) => `<kbd>${k}</kbd>`).join('')}</div>
      </div>
      <div class="matrix">${actionsHTML}<div class="tip" role="status" hidden></div></div>
    </div>
  </div>`;
  pad = {
    stick: ui.querySelector('.stick'),
    knob: ui.querySelector('.knob'),
    buttons: Object.fromEntries(
      [...ui.querySelectorAll('[data-action]')].map((b) => [b.dataset.action, b]),
    ),
    tip: ui.querySelector('.tip'),
    duration: 0,
  };
  hud = [...ui.querySelectorAll('.bar')].map((p) => ({
    bar: p,
    health: p.querySelector('.health i'),
    chip: p.querySelector('.health em'),
    ward: p.querySelector('.ward'),
    charge: p.querySelector('.charge'),
    seconds: p.querySelector('.charge b'),
    callout: p.querySelector('.technique'),
    move: p.querySelector('.technique strong'),
    detail: p.querySelector('.technique span'),
    remaining: 0,
    hpFraction: 1,
    chipDelay: 0,
    lastHit: -Infinity,
    combo: 0,
    energy: p.querySelector('.meter i'),
    hp: p.querySelector('small'),
  }));
  labelsHP = [...ui.querySelectorAll('.damage')].map((node) => ({ node, t: 0 }));
  markers = [...ui.querySelectorAll('.marker')];
  timer = ui.querySelector('.clock strong');
  shout = ui.querySelector('.announce');
  ttl = 0;
  clearInput();
}
export function combatTip(i, message, duration = 1.15) {
  if (i !== 0 || !pad) return;
  const p = pad;
  text(p.tip, message);
  p.duration = duration;
  p.tip.hidden = false;
}
export function announce(s, duration = 1) {
  text(shout, s);
  shout.hidden = !s;
  if (!s) shout.classList.remove('intro');
  ttl = duration;
}
function technique(i, action, name = '', duration = 0.76) {
  const h = hud[i];
  h.intent = '';
  h.callout.classList.remove('intent');
  text(h.move, action);
  text(h.detail, name);
  h.callout.hidden = false;
  h.remaining = duration;
  h.callout.classList.toggle('power', action === 'Super' || action === 'skill');
}
export function combatEvent(e, m, hints) {
  const { side, action, type } = e;
  const f = cast[e.id];
  const h = hud[side],
    defender = 1 - side;
  if (type === 'intent') {
    if (hints && !m.practice && side === 1) {
      const grab = action === 'grab';
      technique(1, grab ? 'Throw' : 'Heavy', grab ? 'Dodge' : 'Block', e.lead);
      h.intent = action;
      h.callout.classList.add('intent');
    }
  } else if (type === 'attack') {
    technique(side, action, f[action] || '', action === 'heavy' ? 0.96 : 0.73);
  } else if (type === 'end') {
    pad.tip.hidden = true;
  } else if (type === 'warn') {
    technique(side, 'Super', f.superName, 1.46);
    if (side === 0) pad.tip.hidden = true;
    if (hints && !m.practice && m.fighters[defender].action !== 'super')
      combatTip(defender, 'Dodge · Double-tap stick', 0.7);
  } else if (type === 'catch') technique(side, 'Throw', action === 'skill' ? f.skill : '', 0.88);
  else if (type === 'counter') technique(side, 'Counter', f.skill);
  else if (type === 'block' || type === 'perfect') {
    if (e.defense === 'clash') {
      hud[0].combo = hud[1].combo = 0;
      technique(0, 'Clash');
      technique(1, 'Clash');
      return;
    }
    technique(
      defender,
      type === 'perfect' ? 'Perfect' : 'Block',
      e.defense === 'dodge' ? 'Dodge' : e.automatic ? 'Auto guard' : 'Guard',
    );
    h.combo = 0;
  } else if (type === 'hit') {
    const label = labelsHP[defender];
    label.t = 0.68;
    text(label.node, '−' + e.damage);
    label.node.classList.toggle('bigHit', e.damage >= 44);
    hud[defender].combo = 0;
    h.combo = m.time - h.lastHit < 1.28 ? h.combo + 1 : 1;
    h.lastHit = m.time;
    if (h.combo >= 2 && action !== 'super') {
      technique(side, h.combo + ' hits', f[action] || action, 0.91);
    }
  }
}
export function updateHUD(m, dt, points, toWorld) {
  if (m.winner !== null) pad.tip.hidden = true;
  timer.classList.toggle('lastSeconds', !m.practice && m.time >= 50);
  text(timer, m.practice ? '∞' : Math.max(0, Math.ceil(60 - m.time)));
  const uiWidth = points[0].width || innerWidth;
  const [movement] = toWorld([direction()]);

  if (ttl > 0 && (ttl -= dt) <= 0) announce('', 0);
  for (const [i, f] of m.fighters.entries()) {
    const h = hud[i],
      p = points[i];
    if (h.intent && h.intent !== m.brain?.intent) {
      h.intent = '';
      h.remaining = 0;
      h.callout.hidden = true;
    }
    if (f.action === 'guard' && h.remaining <= 0) technique(i, 'Guard', '', 0.18);
    if (h.remaining > 0) {
      h.remaining = Math.max(0, h.remaining - dt);
      h.callout.style.opacity = Math.min(1, h.remaining / 0.16);
      h.callout.hidden = h.remaining === 0;
    }
    markers[i].style.transform = 'translate(-50%,-100%) translate(' + p.x + 'px,' + p.y + 'px)';
    const popup = labelsHP[i];
    if (popup.t > 0) {
      popup.t = Math.max(0, popup.t - dt);
      const drift = p.x < uiWidth / 2 ? -1 : 1;
      const age = 1 - popup.t / 0.68;
      const gap = Math.min(uiWidth * 0.145, innerHeight * 0.252, 172);
      const edge = Math.min(72, Math.max(36, uiWidth * 0.11));
      const x = Math.max(edge, Math.min(uiWidth - edge, p.x + drift * gap));
      // On narrow screens the impact label has less room to the side.
      // Lift it above the hairline, keeping the actor marker readable.
      const lift = uiWidth < innerHeight * 0.8 ? -6 : Math.min(innerHeight * 0.072, 42);
      const y = p.y + lift - Math.min(innerHeight * 0.055, 38) * age;
      const zoom = document.body.classList.contains('reduced')
        ? 1
        : 1 + 0.31 * Math.sin(Math.PI * Math.min(1, age * 3.6));
      popup.node.style.transform =
        'translate(-50%,0) translate(' + x + 'px,' + y + 'px) scale(' + zoom + ')';
      popup.node.style.opacity = Math.min(1, popup.t * 5);
    }
    h.bar.classList.toggle('danger', f.hp > 0 && f.hp <= 300);
    text(h.hp, Math.max(0, Math.ceil(f.hp)));
    const fraction = Math.max(0, f.hp / 1000);
    if (h.hpFraction > fraction) h.chipDelay = 0.29;
    h.hpFraction = fraction;
    h.health.style.transform = 'scaleX(' + fraction + ')';
    if ((h.chipDelay -= dt) <= 0) h.chip.style.transform = h.health.style.transform;
    h.energy.style.transform = 'scaleX(' + f.energy / 100 + ')';
    h.ward.hidden = !(f.autoReady || f.action === 'guard');
    h.ward.classList.toggle('parry', f.timedGuard > 0 || f.blockTime > 0);
    const seconds = f.superUsed ? '×' : f.superReady ? '' : m.practice ? '–' : Math.ceil(20 - m.time);
    text(h.seconds, seconds);
    h.charge.classList.toggle('ready', f.superReady);
    h.charge.classList.toggle('spent', f.superUsed);
    if (i !== 0) continue;
    if (pad.duration > 0 && (pad.duration -= dt) <= 0) pad.tip.hidden = true;
    const { star, skill, light } = pad.buttons;
    const grab = canThrow(f, m.fighters[1], movement) && (f.action === 'idle' || f.action === 'guard');
    if (grab !== pad.throwing) {
      light.classList.toggle('in-range', grab);
      pad.throwing = grab;
      text(light.querySelector('span'), grab ? 'Throw' : 'Attack');
    }
    pad.stick.classList.toggle('recovering', f.dodgeCD > 0);
    progress(pad.stick, 1 - f.dodgeCD / DODGE_COOLDOWN);
    if (pad.superReady !== f.superReady) {
      pad.superReady = f.superReady;
      text(skill.querySelector('span'), f.superReady ? 'Hold' : 'Power');
      text(skill.querySelector('kbd'), f.superReady ? 'V' : 'T');
    }
    skill.classList.toggle('ultimate', f.superReady);
    const ready = f.recast || f.energy >= 50;
    skill.classList.toggle('ready', ready);
    skill.classList.toggle('dim', !ready && !f.superReady);
    star.classList.toggle('dim', f.starCD > 0);
    text(star.lastChild, Math.ceil(f.starCD) || '');
    text(skill.lastChild, f.recast ? '↻' : ready || f.superReady ? '' : f.energy + '/50');
    progress(star, 1 - f.starCD / STAR_COOLDOWN);
    progress(skill, f.energy / 50);
    pad.cooldown = Math.ceil(f.starCD);
    pad.skill = ready;
    pad.remaining = seconds;
  }
}
function progress(button, value) {
  const fill = Math.round(Math.min(1, Math.max(0, value)) * 100) + '%';
  if (button.style.getPropertyValue('--fill') !== fill) button.style.setProperty('--fill', fill);
}
export function setActive(on) {
  active = on;
  if (!on) clearInput();
}
function knob(x, z) {
  axes = [x, z];
  if (pad) {
    pad.stick.classList.toggle('steering', !!(x || z));
    pad.knob.style.transform = 'translate(' + x * 62 + '%,' + z * 62 + '%)';
  }
}
const signed = (a, b) => Number(down.has(b)) - Number(down.has(a));
function direction() {
  const [a, b, c, d] = dirs;
  if (axes.some(Boolean)) return { x: axes[0], z: axes[1] };
  return { x: signed(a, b), z: signed(c, d) };
}
function request(action, context = null, hold = false) {
  if (action === 'star' && pad.cooldown) return combatTip(0, 'Star in ' + pad.cooldown + 's', 0.62);
  if (action === 'skill' && !pad.skill)
    return combatTip(0, pad.superReady ? 'Hold Power for Super' : 'Skill needs 50 energy', 0.8);
  if (action === 'super' && !pad.superReady)
    return combatTip(0, pad.remaining === '×' ? 'Super spent' : 'Super in ' + pad.remaining + 's', 0.7);
  queue = { action, context, hold };
}
function pressVisual(action) {
  const b = buttonFor(pad, action);
  if (!b) return;
  const pressed =
    keyboard.some((code, j) => down.has(code) && buttonFor(pad, actions[j]) === b) ||
    [...touch.values()].some((r) => r.b === b);
  b.classList.toggle('pressed', pressed);
}
export function clearInput() {
  down.clear();
  touch.clear();
  queue = null;
  if (!pad) return;
  pad.lastTap = null;
  knob(0, 0);
  for (const b of Object.values(pad.buttons)) {
    b.classList.remove('pressed', 'holding');
    b.style.removeProperty('--hold');
  }
}
function resolveHold(r) {
  if (r.fired) return;
  r.fired = true;
  if (r.action === 'light') request('heavy');
  else if (r.canSuper) request('super');
  else request('skill', null, true);
}
export function gestures(dt) {
  for (const r of touch.values()) {
    if (!holdTime[r.action] || r.fired) continue;
    r.age += dt;
    const t = r.age / holdTime[r.action];
    r.b.classList.toggle('holding', t > 0.13);
    r.b.style.setProperty('--hold', Math.min(100, Math.floor(t * 100)) + '%');
    if (t >= 1) resolveHold(r);
  }
}
export function inputs() {
  const move = direction();
  if (!axes.some(Boolean))
    pad.knob.style.transform = 'translate(' + move.x * 55 + '%,' + move.z * 55 + '%)';
  const cmd = queue || {};
  queue = null;
  const winding = [...touch.values()].some((r) => holdTime[r.action] && !r.fired);
  return [
    {
      ...move,
      action: cmd.action || '',
      context: cmd.context,
      guard: down.has(keyboard[7]),
      autoGuard: !winding,
      hold: cmd.hold || (cmd.action !== 'skill' && down.has(keyboard[1])),
    },
  ];
}
function key(e) {
  if (!active || e.altKey || e.metaKey || e.ctrlKey) return;
  const on = e.type === 'keydown';

  const j = keyboard.indexOf(e.code);
  if (j < 0 && !dirs.includes(e.code)) return;
  e.preventDefault();
  if (e.repeat) return;
  if (on) down.add(e.code);
  else down.delete(e.code);
  if (j < 0) return;
  const action = actions[j];
  pressVisual(action);
  if (on && action !== 'guard') request(action, action === 'light' ? direction() : null);
}
function move(e) {
  const r = touch.get(e.pointerId);
  if (!r || r.action !== 'move') return;
  const rect = r.b.getBoundingClientRect();
  const radius = e.pointerType === 'touch' ? Math.min(42, 0.32 * rect.width) : 0.36 * rect.width;
  const x = (e.clientX - rect.x - rect.width / 2) / radius;
  const z = (e.clientY - rect.y - rect.height / 2) / radius;
  const l = Math.hypot(x, z),
    n = l < 0.12 ? Infinity : Math.max(l, 1);
  knob(x / n, z / n);
}
function up(e) {
  const r = touch.get(e.pointerId);
  if (!r) return;
  touch.delete(e.pointerId);
  const { action, b } = r;
  const elapsed = e.timeStamp - r.start;
  const end = e.type === 'pointerup';
  if (action === 'move') {
    pad.lastTap = end && !r.fired && !r.chord && elapsed < 215 ? e.timeStamp : null;
    knob(0, 0);
    return;
  }
  if (end && !r.fired && holdTime[action]) {
    if (elapsed >= holdTime[action] * 1000) resolveHold(r);
    else {
      const dir = direction();
      request(action, action === 'light' ? (Math.hypot(dir.x, dir.z) > 0.36 ? dir : r.dir) : null);
    }
  }
  b.classList.remove('holding');
  b.style.removeProperty('--hold');
  pressVisual(action);
}
// Only bridge narrow gaps *inside* the action bank. Direct hits win,
// and a thumb landing in the empty arena never triggers an action.
function touchTarget(e) {
  const direct = e.target.closest('.stick,[data-action]');
  if (direct || e.pointerType !== 'touch') return direct;
  const bank = e.target.closest('.matrix');
  if (!bank) return null;
  let nearest = null,
    gap = 5;
  for (const button of Object.values(pad.buttons)) {
    const { x, y, width } = button.getBoundingClientRect();
    const r = width / 2;
    const distance = Math.hypot(e.clientX - x - r, e.clientY - y - r) - r;
    if (distance < gap && distance < r * 0.18) {
      nearest = button;
      gap = distance;
    }
  }
  return nearest;
}

export function bindInput(ui) {
  window.addEventListener('keydown', key);
  window.addEventListener('keyup', key);
  window.addEventListener('blur', clearInput);
  ui.addEventListener('contextmenu', (e) => e.preventDefault());
  ui.addEventListener('pointerdown', (e) => {
    if (!active || e.button !== 0) return;
    const b = touchTarget(e);
    if (!b) return;
    e.preventDefault();
    const action = b.dataset.action || 'move';
    if ([...touch.values()].some((r) => r.b === b)) return;
    const r = {
      b,
      action,
      dir: direction(),
      canSuper: pad.superReady,
      start: e.timeStamp,
      age: 0,
      fired: false,
    };
    touch.set(e.pointerId, r);
    b.setPointerCapture(e.pointerId);
    if (action === 'move') {
      r.chord = [...touch.values()].some((other) => other.action !== 'move');
      move(e);
      const last = pad.lastTap;
      if (last !== null && e.timeStamp - last >= 0 && e.timeStamp - last < 295) {
        r.fired = true;
        request('dodge', direction());
        pad.lastTap = null;
      }
    } else {
      pad.lastTap = null;
      for (const other of touch.values()) if (other.action === 'move') other.chord = true;
      pressVisual(action);
      if (!holdTime[action]) request(action);
    }
  });
  ui.addEventListener('pointermove', move);
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    ui.addEventListener(name, up);
  ui.addEventListener('click', (e) => {
    if (!active || e.detail !== 0) return;
    const b = e.target.closest('[data-action]');
    if (!b) return;
    request(b.dataset.action, b.dataset.action === 'light' ? direction() : null);
  });
}
