import assert from 'node:assert/strict';
import { canThrow, createMatch, step, GRAB_REACH } from '../src/combat.js';

const dt = 1 / 60;
const cmd = (action, extra = {}) => ({ action, ...extra });
function duel(id = 0, rival = 1, d = 1.1) {
  const m = createMatch(id, rival, 0);
  m.fighters[0].x = -d / 2;
  m.fighters[1].x = d / 2;
  return m;
}
function advance(m, n, first = {}, second = {}) {
  const events = [];
  for (let i = 0; i < n; i++) {
    const inputs = [first, second].map((v) =>
      typeof v === 'function' ? v(i) : i ? { ...v, action: '' } : v,
    );
    step(m, inputs, dt);
    events.push(...m.events);
  }
  return events;
}
function press(m, action, n = 60) {
  return advance(m, n, cmd(action));
}
function skill(id, d = 1.1) {
  const m = duel(id, 0, d);
  m.fighters[0].energy = 50;
  return m;
}
// Fighters retain readable silhouettes while pressing forward. Grabs may
// close the remaining distance for the linked hold.
{
  const m = duel(0, 2, 2.4);
  advance(m, 72, { x: 1 }, { x: -1 });
  const [a, b] = m.fighters;
  assert.ok(Math.abs(b.x - a.x - 1.16) < 1e-5);
  assert.ok(press(m, 'grab').some((e) => e.type === 'catch'));
}
for (let id = 0; id < 6; id++) {
  for (const action of ['light', 'heavy', 'kick', 'grab']) {
    const m = duel(id);
    const hit = press(m, action).find((e) => e.type === 'hit');
    assert.ok(hit && hit.damage > 0, id + ' ' + action + ' should land');
    assert.equal(m.fighters[0].energy, 25);
    assert.equal(m.fighters[1].hp, 1000 - hit.damage);
    const guard = duel(id);
    advance(guard, 12, {}, { guard: true });
    advance(guard, 60, cmd(action), { guard: true });
    assert.equal(guard.fighters[0].energy, action === 'grab' ? 25 : 0);
    assert.ok(guard.fighters[1].hp >= (action === 'grab' ? 950 : 990));
  }
  const star = duel(id, 0, 3.9);
  const events = press(star, 'star', 260);
  const damage = 1000 - star.fighters[1].hp;
  assert.ok(damage > 0 && damage <= 40, 'star damage ' + id + '=' + damage);
  assert.equal(star.fighters[0].energy, 0);
  assert.equal(events.filter((e) => e.type === 'attack').length, 1);
  assert.ok(star.fighters[0].starCD > 3.6);
  assert.equal(press(star, 'star', 221).filter((e) => e.type === 'attack').length, 0);
  assert.equal(star.fighters[0].starCD, 0);
  assert.equal(press(star, 'star', 1)[0].type, 'attack');

  const m = duel(id, 1, 2);
  advance(m, 1150);
  press(m, 'super', 49);
  assert.equal(m.fighters[0].superReady, false);
  assert.equal(m.fighters[0].superUsed, false);
  assert.equal(advance(m, 1)[0].type, 'ready');
  assert.equal(m.time, 20);
  assert.equal(m.fighters[0].superReady, true);
  const opening = advance(m, 41, cmd('super'), { guard: true });
  assert.equal(opening[0].type, 'warn');
  assert.equal(m.warnings.length, 1);
  assert.equal(m.fighters[1].hp, 1000);
  assert.equal(advance(m, 1, {}, { guard: true })[0].hit, true);
  assert.equal(m.fighters[1].hp, 700);
  assert.equal(m.fighters[0].superUsed, true);
  assert.equal(m.fighters[0].superReady, false);
  advance(m, 120);
  press(m, 'super', 60);
  assert.equal(m.warnings.length, 0);
  assert.equal(m.fighters[1].hp, 700);
  const escaped = duel(id, 0, 2);
  escaped.time = 20;
  press(escaped, 'super', 33);
  const missed = advance(escaped, 9, {}, cmd('dodge', { x: -1 }));
  assert.equal(missed.find((e) => e.type === 'release').hit, false);
  assert.equal(escaped.fighters[1].hp, 1000);
  assert.equal(escaped.fighters[0].superUsed, true);
  const clash = duel(id, id, 2);
  clash.time = 20;
  assert.ok(advance(clash, 42, cmd('super'), cmd('super')).some((e) => e.type === 'clash'));
  assert.ok(clash.fighters.every((f) => f.superUsed && f.hp === 1000));
}

// Releasing the controls primes auto guard after six ticks. The actual
// blocking pose only lasts for the impact, and never locks out a response.
const neutral = { autoGuard: true };
const manual = { ...neutral, guard: true };
const walking = { ...neutral, x: -1 };
{
  const m = duel();
  const [, t] = m.fighters;
  advance(m, 5, {}, neutral);
  assert.equal(t.autoReady, false);
  advance(m, 1, {}, neutral);
  assert.equal(t.autoReady, true);
  assert.equal(t.action, 'idle');
  const blocked = advance(m, 8, cmd('light'), neutral).find((e) => e.type === 'block');
  assert.equal(blocked.defense, 'guard');
  assert.equal(blocked.automatic, true);
  assert.equal(t.action, 'guard');
  assert.equal(t.blockTime, 0.26);
  advance(m, 16, {}, neutral);
  assert.equal(t.blockTime, 0);
  assert.equal(t.action, 'idle');
  assert.equal(t.autoReady, true);
  advance(m, 1, {}, walking);
  assert.equal(t.autoReady, false);
  assert.equal(t.moving, true);

  const reply = duel();
  advance(reply, 8, cmd('light'), neutral);
  advance(reply, 1, {}, cmd('kick', neutral));
  const defender = reply.fighters[1];
  assert.equal(defender.action, 'kick');
  assert.equal(defender.blockTime, 0);
  assert.equal(defender.autoReady, false);
}

// Kaien's light lands on tick eight and his heavy on tick twenty-two.
// Check both edges of the deliberate step-and-release window, including
// short stick taps that should never earn a perfect block.
for (const [label, action, defense, result, damage, automatic] of [
  ['neutral', 'light', neutral, 'block', 2, true],
  ['holding guard', 'heavy', manual, 'block', 6, false],
  ['heavy chip', 'heavy', neutral, 'block', 6, true],
  ['raised guard', 'light', manual, 'perfect', 0, false],
  ['walking', 'light', walking, 'hit', 25],
  ['charging a button', 'light', { autoGuard: false }, 'hit', 25],
  ['tiny step', 'light', (i) => (i < 2 ? walking : neutral), 'block', 2, true],
  ['late release', 'light', (i) => (i < 5 ? walking : neutral), 'hit', 25],
  ['committed step', 'light', (i) => (i < 6 ? walking : neutral), 'perfect', 0, true],
  ['last parry tick', 'heavy', (i) => (i < 14 ? walking : neutral), 'perfect', 0, true],
  ['expired parry', 'heavy', (i) => (i < 13 ? walking : neutral), 'block', 6, true],
]) {
  const m = duel();
  const [a, t] = m.fighters;
  const contacts = advance(m, action === 'light' ? 8 : 22, cmd(action), defense).filter((e) =>
    ['block', 'perfect', 'hit'].includes(e.type),
  );
  assert.equal(contacts.length, 1, label);
  const [e] = contacts;
  assert.equal(e.type, result, label);
  assert.equal(e.automatic, automatic, label);
  assert.equal(e.damage, damage, label);
  assert.equal(t.hp, 1000 - damage, label);
  assert.equal(a.energy, result === 'hit' ? 25 : 0, label);
  assert.equal(t.energy, result === 'perfect' ? 25 : 0, label);
  if (result !== 'hit') assert.equal(e.defense, 'guard', label);
  if (result === 'perfect') assert.ok(a.vx < 0 && t.vx === 0, label);
  if (result === 'block') assert.ok(t.vx > 0, label);
}
{
  // Raito's planted star and a light attack resolve two ticks apart.
  // Raising guard once must not award resonance twice.
  const m = duel(4, 1, 1.16);
  press(m, 'star', 30);
  const pin = m.objects.find((o) => o.type === 'pin');
  advance(m, Math.round(pin.life / dt) - 6);
  const contacts = advance(m, 8, cmd('light'), manual).filter((e) => e.defense === 'guard');
  assert.deepEqual(
    contacts.map((e) => [e.type, e.action, e.damage]),
    [
      ['perfect', 'star', 0],
      ['block', 'light', 2],
    ],
  );
  assert.equal(m.fighters[1].energy, 25);
  const ko = duel();
  ko.fighters[1].hp = 2;
  advance(ko, 8, cmd('light'), neutral);
  assert.equal(ko.winner, 0, 'Chip damage can end a duel');
}

// Forward is relative to the rival after the stick is rotated into world
// space. Check both slots, depth-axis approaches and the exact reach limit.
for (const side of [0, 1]) {
  for (let id = 0; id < 6; id++) {
    const m = duel(id, id);
    const a = m.fighters[side];
    const t = m.fighters[1 - side];
    const angle = (id * Math.PI) / 4 + side * Math.PI;
    const x = Math.cos(angle);
    const z = Math.sin(angle);
    t.x = (x * GRAB_REACH) / 2;
    t.z = (z * GRAB_REACH) / 2;
    a.x = -t.x;
    a.z = -t.z;
    advance(m, 7, neutral, neutral);
    assert.equal(t.autoReady, true);
    assert.ok(canThrow(a, t, { x, z }));
    assert.ok(!canThrow(a, t, { x: -x, z: -z }));
    assert.ok(!canThrow(a, t, { x: z, z: -x }));
    assert.ok(!canThrow(a, t, { x: 0.3 * x, z: 0.3 * z }));
    const tap = cmd('light', { ...neutral, context: { x, z } });
    const events = side ? advance(m, 30, neutral, tap) : advance(m, 30, tap, neutral);
    assert.ok(events.some((e) => e.type === 'catch' && e.side === side));
    assert.ok(events.some((e) => e.type === 'hit' && e.throw && e.damage === 44));
    assert.equal(t.hp, 956);
    assert.ok(!t.autoReady && !canThrow(a, t, { x, z }));
    assert.ok(!events.some((e) => e.defense === 'guard'));
  }
}
for (const [distance, context, action] of [
  [GRAB_REACH + 0.01, { x: 1, z: 0 }, 'light'],
  [1.2, { x: 0, z: 1 }, 'light'],
  [1.2, { x: -1, z: 0 }, 'light'],
  [1.2, { x: 1, z: 0 }, 'heavy'],
]) {
  const m = duel(0, 1, distance);
  advance(m, 1, cmd(action, { context }), neutral);
  assert.equal(m.fighters[0].action, action, 'Unrelated attacks must not convert to a throw');
}
for (const protection of [
  { dodgeTime: 0.1 },
  { throwLock: 0.1 },
  { action: 'hit' },
  { action: 'held' },
  { action: 'thrown' },
  { action: 'super', clock: 0.7 },
]) {
  const [a, t] = duel().fighters;
  assert.equal(canThrow(a, { ...t, ...protection }, { x: 1, z: 0 }), false);
}
for (let id = 0; id < 6; id++) {
  // Projectiles share the guard rules, including delayed traps. Supers
  // always penetrate a passive guard inside the telegraphed strike area.
  const ranged = duel(id, 1, 3.9);
  const starEvents = advance(ranged, 260, cmd('star'), neutral);
  const chip = [4, 4, 4, 3, 4, 2][id];
  assert.ok(starEvents.some((e) => e.type === 'block' && e.automatic && e.damage === chip));
  assert.equal(ranged.fighters[1].hp, 1000 - chip);
  assert.equal(ranged.fighters[1].energy, 0);
  const m = duel(id, 1, 2);
  m.time = 20;
  const events = advance(m, 42, cmd('super'), neutral);
  assert.ok(events.some((e) => e.type === 'hit' && e.action === 'super' && e.damage === 300));
  assert.ok(!events.some((e) => e.defense === 'guard'));
  assert.equal(m.fighters[1].hp, 700);
  assert.equal(m.fighters[1].autoReady, false);
}
console.log('Auto guard, timed defense, chip damage, contextual throws and super bypass passed.');

// The grab must actually catch a moving guard, restrain it, and only deal
// damage on release. Exercise both sides, all six rigs and oblique angles.
for (let id = 0; id < 6; id++)
  for (const side of [0, 1]) {
    const m = duel(id, id, 2.06);
    const f = m.fighters[side],
      t = m.fighters[1 - side];
    const angle = (id * Math.PI) / 3;
    f.x = -Math.cos(angle) * 1.03;
    f.z = -Math.sin(angle) * 1.03;
    t.x = -f.x;
    t.z = -f.z;
    const defending = { guard: true, x: Math.cos(angle), z: Math.sin(angle) };
    const play = (n, a, b) => (side === 0 ? advance(m, n, a, b) : advance(m, n, b, a));
    const catchEvents = play(13, cmd('grab'), defending);
    assert.equal(
      catchEvents.filter((e) => e.type === 'catch' && e.side === side).length,
      1,
      'catch a retreating guard',
    );
    assert.equal(f.holding, true);
    assert.equal(t.action, 'held');
    const gap = () => Math.hypot(f.x - t.x, f.z - t.z);
    assert.ok(Math.abs(gap() - 0.97) < 0.02);
    play(12, {}, cmd('heavy'));
    assert.equal(t.hp, 1000);
    assert.equal(f.energy, 0);
    assert.equal(t.action, 'held');
    const hits = play(6, {}, cmd('dodge')).filter((e) => e.type === 'hit');
    assert.equal(hits.length, 1);
    assert.equal(hits[0].throw, true);
    assert.equal(hits[0].damage, 44);
    assert.equal(f.holding, false);
    assert.equal(f.energy, 25);
    assert.equal(t.action, 'thrown');
    play(23, {}, {});
    assert.equal(t.action, 'idle');
    assert.equal(t.hp, 956);
    assert.ok(gap() > 2.4 && gap() < 3.1, 'land outside immediate grab range');
  }
{
  const edge = duel(0, 5, GRAB_REACH);
  assert.ok(press(edge, 'grab', 12).some((e) => e.type === 'catch'));
  const beyond = duel(0, 5, GRAB_REACH + 0.01);
  assert.ok(press(beyond, 'grab', 12).some((e) => e.reason === 'range'));
  const m = duel(1, 2, 1.65);
  assert.ok(
    press(m, 'grab', 30).some((e) => e.type === 'catch'),
    'should catch from normal sword distance',
  );
  const whiff = duel(0, 2, 3.9);
  const missed = press(whiff, 'grab', 12);
  assert.ok(missed.some((e) => e.type === 'miss' && e.reason === 'range'));
  assert.equal(whiff.fighters[1].hp, 1000);
  assert.equal(whiff.fighters[0].action, 'grab');
  advance(whiff, 25);
  assert.equal(whiff.fighters[0].action, 'idle');
  const escape = duel(0, 2);
  const evasion = advance(escape, 60, cmd('grab'), cmd('dodge'));
  assert.ok(evasion.some((e) => e.type === 'miss' && e.reason === 'dodge'));
  assert.equal(escape.fighters[1].hp, 1000);
  const mirror = duel(1, 2);
  advance(mirror, 60, cmd('grab'), cmd('grab'));
  assert.ok(mirror.fighters.every((f) => f.hp === 1000 && !f.holding));
}

// Keep both centers inside the circular arena even if the throw is directed
// straight into the wall. Exercise both forward grabs and Daigo's reverse throw.
for (const back of [false, true]) {
  for (let angle = 0; angle < 2 * Math.PI; angle += Math.PI / 8) {
    const m = duel(2, 3),
      [a, b] = m.fighters;
    a.energy = 50;
    const position = (f, r) => {
      f.x = r * Math.cos(angle);
      f.z = r * Math.sin(angle);
    };
    position(a, back ? 5.6 : 4.56);
    position(b, back ? 4.56 : 5.6);
    const action = back ? 'skill' : 'grab';
    let caught = 0,
      hits = 0;
    for (let tick = 0; tick < 61; tick++) {
      step(m, [tick === 0 ? cmd(action) : {}, { guard: true }]);
      for (const f of [a, b]) assert.ok(Math.hypot(f.x, f.z) <= 5.600001);
      if (b.action === 'held') {
        assert.equal(b.backThrow, back);
        assert.equal(a.heldId, 3);
        assert.equal(b.grabberId, 2);
        assert.ok(Math.abs(Math.hypot(a.x - b.x, a.z - b.z) - 0.97) < 0.00001);
      }
      for (const e of m.events) {
        if (e.type === 'catch') caught++;
        if (e.type === 'hit' && e.throw) hits++;
      }
    }
    assert.equal(caught, 1);
    assert.equal(hits, 1);
    assert.ok(Math.hypot(b.x - a.x, b.z - a.z) > GRAB_REACH && Math.hypot(b.x, b.z) > 5.5);
    assert.equal(a.energy, back ? 0 : 75);
    assert.equal(b.hp, back ? 909 : 956);
    assert.equal(m.grip, null);
  }
}
{
  // A defender who walks right back toward the thrower still gets a short
  // opportunity to act without being caught by a buffered repeat grab.
  const m = duel(0, 1);
  const rush = advance(m, 72, () => cmd('grab'), { x: -1 });
  assert.equal(rush.filter((e) => e.type === 'catch').length, 1);
  assert.ok(rush.some((e) => e.reason === 'protected'));
  assert.equal(m.fighters[1].hp, 956);
  assert.equal(m.fighters[1].action, 'idle');
  const ko = duel(1, 4);
  ko.fighters[1].hp = 44;
  press(ko, 'grab', 45);
  assert.equal(ko.winner, 0);
  assert.equal(ko.grip, null);
  assert.ok(ko.fighters.every((f) => !f.holding));
  const committed = duel(1, 0);
  committed.time = 20;
  const events = advance(committed, 51, cmd('grab'), cmd('super'));
  assert.ok(events.some((e) => e.reason === 'protected'));
  assert.ok(events.some((e) => e.type === 'release' && e.hit));
  assert.equal(committed.fighters[0].hp, 700);
}
console.log(
  'Grab tests passed on both sides, all 6 fighters, 32 wall throws, recovery, immunity, counters and KO.',
);

// Each super has a distinct spatial escape route even without invincibility.
for (const [id, d, x, z] of [
  [0, 2, 0, 1],
  [1, 2, 1, 1],
  [2, 1.7, 1, 0],
  [3, 2, -1, 0],
  [4, 2, 0, 1],
  [5, 1.1, -1, 1],
]) {
  const m = duel(id, 1, d);
  m.time = 20;
  const result = advance(m, 42, cmd('super'), { x, z });
  assert.equal(result.find((e) => e.type === 'release').hit, false, 'move clear of super ' + id);
}
{
  const m = duel(0);
  const [a, b] = m.fighters;
  press(m, 'light', 14);
  press(m, 'light', 30);
  assert.equal(a.energy, 25); // a linked Twin Sparks combo counts once
  assert.ok(a.charged);
  a.x = -1.58;
  b.x = 1.58;
  const before = b.hp;
  press(m, 'heavy', 50);
  assert.ok(!a.charged && b.hp < before);
  a.energy = 50;
  press(m, 'skill', 60);
  assert.ok(a.x > b.x && !a.energy, 'Fireline passes through the rival');
  const line = skill(0, 2);
  press(line, 'skill', 60);
  assert.ok(line.fighters[1].hp < 1000);
}
{
  const m = skill(1);
  press(m, 'skill', 37);
  assert.ok(m.fighters[0].recast);
  press(m, 'skill', 20);
  assert.ok(!m.fighters[0].recast && m.fighters[0].x > m.fighters[1].x);
  const hit = skill(1);
  press(hit, 'skill', 7);
  advance(hit, 12, {}, cmd('light'));
  assert.ok(!hit.fighters[0].recast, 'a rival strike destroys the fox');
  const dodge = duel(1, 0);
  advance(dodge, 6, {}, cmd('light'));
  press(dodge, 'dodge', 4);
  assert.equal(dodge.fighters[0].energy, 25);
  assert.ok(dodge.objects.some((o) => o.type === 'copy'));
}
{
  const m = duel(2, 1);
  advance(m, 60, cmd('heavy'), cmd('light'));
  assert.ok(
    m.fighters.every((f) => f.hp < 1000),
    'Daigo attacks through a light hit',
  );
  const grab = duel(2, 0);
  advance(grab, 60, cmd('heavy'), cmd('grab'));
  assert.equal(grab.fighters[1].hp, 1000);
  const flip = skill(2);
  advance(flip, 40, cmd('skill'), { guard: true });
  assert.ok(flip.fighters[1].x < flip.fighters[0].x);
}
{
  const m = duel(3, 1, 2.42);
  press(m, 'light', 40);
  assert.ok(m.objects.some((o) => o.type === 'ice'));
  const start = m.fighters[0].x;
  advance(m, 20, cmd('dodge', { x: -1 }));
  assert.ok(start - m.fighters[0].x > 2.5);
  const slide = skill(3, 5);
  press(slide, 'skill', 12);
  assert.equal(slide.fighters[0].recast, true);
  press(slide, 'skill', 40);
  assert.ok(slide.fighters[0].x < -0.8 && slide.fighters[1].hp === 1000);
  const frost = duel(3, 0, 3);
  press(frost, 'star', 60);
  assert.ok(frost.fighters[1].slow > 0);
}
{
  const m = skill(4, 3.2);
  press(m, 'heavy', 60);
  assert.ok(m.fighters[0].charged);
  press(m, 'skill', 45);
  assert.ok(m.fighters[1].x - m.fighters[0].x < 1.4);
  press(m, 'light', 40);
  assert.ok(!m.fighters[0].charged && m.fighters[1].x - m.fighters[0].x > 2);
  const reel = skill(4, 3.9);
  press(reel, 'star', 60);
  advance(reel, 45, cmd('skill', { hold: true }));
  assert.ok(!reel.objects.some((o) => o.type === 'pin') && reel.fighters[0].x > 1);
  assert.equal(reel.fighters[1].hp, 1000);
}
{
  const m = skill(5);
  const events = advance(m, 45, cmd('skill'), cmd('light'));
  assert.ok(events.some((e) => e.type === 'counter'));
  assert.equal(m.fighters[0].hp, 1000);
  assert.ok(m.fighters[1].hp < 1000);
  const grab = skill(5);
  advance(grab, 40, cmd('skill'), cmd('grab'));
  assert.ok(grab.fighters[0].hp < 1000);
  const star = duel(5, 0, 5);
  press(star, 'star', 73);
  assert.ok(press(star, 'light', 15).some((e) => e.type === 'charge'));
  assert.ok(star.objects.some((o) => o.reflected));
  advance(star, 150);
  assert.ok(star.fighters[1].hp >= 960);
}

// The planted anchor can miss a dodging rival near the boundary.
{
  const m = skill(4);
  m.fighters[0].x = 4.4;
  m.fighters[1].x = 5.55;
  advance(m, 40, cmd('star'), { z: 1 });
  const pin = m.objects.find((o) => o.type === 'pin');
  assert.ok(pin && Math.hypot(pin.x, pin.z) <= 5.600001);
  advance(m, 17, cmd('skill', { hold: true }));
  assert.ok(Math.hypot(m.fighters[0].x, m.fighters[0].z) <= 5.600001);
}

// Match ends, simultaneous input and buffered recovery.
{
  const m = duel();
  advance(m, 3600);
  assert.equal(m.time, 60);
  assert.equal(m.winner, 2);
  const done = m.fighters[0].x;
  press(m, 'light');
  assert.equal(m.fighters[0].x, done);
  assert.deepEqual(m.events, []);
  const timeout = duel();
  advance(timeout, 3590);
  advance(timeout, 10, {}, cmd('light'));
  assert.equal(timeout.time, 60);
  assert.equal(timeout.winner, 1);
  const tie = duel(1, 1);
  advance(tie, 25, cmd('light'), cmd('light'));
  assert.ok(tie.fighters.every((f) => f.hp === 1000));
  const buffered = duel();
  press(buffered, 'heavy', 41);
  assert.ok(press(buffered, 'light', 10).some((e) => e.type === 'attack' && e.action === 'light'));
  const denied = duel();
  for (const action of ['skill', 'super']) {
    assert.equal(press(denied, action, 60).length, 0);
    assert.ok(!denied.fighters[0].superUsed);
  }
  const knockout = duel(2, 0);
  knockout.fighters[1].hp = 49;
  press(knockout, 'heavy', 35);
  assert.equal(knockout.winner, 0);
  assert.equal(knockout.fighters[1].action, 'ko');
  assert.equal(knockout.fighters[0].action, 'win');
  const wall = duel();
  advance(wall, 240, { x: 1, z: 0.5 }, { x: 1, z: 0.5 });
  for (const f of wall.fighters) assert.ok(Math.hypot(f.x, f.z) <= 5.6 + 1e-6);
}
// Only the first input belongs to the player. An extra
// command cannot steer a CPU rival or change its choices.
for (const difficulty of [1, 2, 3]) {
  const a = createMatch(0, 3, difficulty, 509);
  const b = createMatch(0, 3, difficulty, 509);
  for (let i = 0; i < 360; i++) {
    step(a, [neutral]);
    step(b, [neutral, { x: 1, z: 1, action: 'heavy', guard: true }]);
  }
  assert.deepEqual(a, b);
}

// Until an observable windup has lasted long enough, the opponent's
// initial steering must be identical with or without an incoming heavy.
for (const difficulty of [1, 2, 3]) {
  for (let seed = 1; seed <= 32; seed++) {
    const a = createMatch(2, 5, difficulty, seed),
      b = createMatch(2, 5, difficulty, seed);
    for (const m of [a, b]) {
      m.fighters[0].x = -1;
      m.fighters[1].x = 1;
    }
    const ticks = Math.floor([0, 0.31, 0.23, 0.16][difficulty] / dt);
    for (let i = 0; i < ticks; i++) {
      step(a, [i ? {} : cmd('heavy')]);
      step(b);
      assert.deepEqual(a.brain.steer, b.brain.steer);
      assert.equal(a.fighters[1].action, b.fighters[1].action);
    }
  }
}

// Each committed heavy and throw must have a readable warning. Verify
// both the promised delay and the ability to interrupt a step-in.
const cpuStats = [];
let interrupted = false;
for (const difficulty of [1, 2, 3]) {
  let attacks = 0,
    grabs = 0,
    first = 0,
    blocks = 0,
    replies = 0;
  for (let i = 0; i < 36; i++) {
    const m = createMatch(1, i % 6, difficulty, 100 + i);
    let intent = null,
      opening = 0;
    for (let j = 0; j < 12 * 60; j++) {
      step(m, [neutral]);
      for (const e of m.events) {
        if (e.side !== 1) continue;
        if (e.type === 'intent') {
          assert.equal(m.brain.intent, e.action);
          assert.ok(e.lead >= 0.13 && e.lead < 0.39);
          assert.equal(intent, null);
          intent = { action: e.action, at: m.time + e.lead };
          if (
            !interrupted &&
            difficulty === 1 &&
            Math.hypot(m.fighters[0].z - m.fighters[1].z, m.fighters[0].x - m.fighters[1].x) < 1.5
          ) {
            const copy = structuredClone(m);
            const hits = press(copy, 'light', 8);
            assert.ok(hits.some((h) => h.type === 'hit' && h.side === 0));
            assert.equal(copy.brain.intent, '');
            assert.ok(!advance(copy, 20).some((h) => h.type === 'attack' && h.side === 1));
            interrupted = true;
          }
        }
        if (e.type === 'attack') {
          opening ||= m.time;
          attacks++;
          if (e.action === 'heavy' || e.action === 'grab' || (e.action === 'skill' && e.id === 2)) {
            assert.equal(intent?.action, e.action === 'heavy' ? 'heavy' : 'grab');
            assert.ok(m.time + 1e-6 >= intent.at && m.time < intent.at + dt + 1e-6);
            assert.equal(m.brain.intent, '');
            intent = null;
          }
        }
        if (e.type === 'catch') grabs++;
      }
    }
    assert.ok(opening >= [0, 1.09, 0.77, 0.58][difficulty]);
    first += opening;
    // Pressure with predictable quick strikes, then count real defensive
    // contacts and follow-ups instead of checking a private probability.
    const jab = createMatch(i % 6, Math.floor(i / 6), difficulty, 300 + i);
    let blockedAt = -1;
    for (let j = 0; j < 12 * 60; j++) {
      const [f, t] = jab.fighters;
      step(jab, [{ x: t.x - f.x, z: t.z - f.z, action: j % 10 ? '' : 'light', autoGuard: true }]);
      for (const e of jab.events) {
        if (e.side === 0 && e.defense === 'guard') {
          blocks++;
          blockedAt = j;
        }
        if (
          e.side === 1 &&
          e.type === 'attack' &&
          e.action === 'light' &&
          blockedAt >= 0 &&
          j - blockedAt <= 30
        ) {
          replies++;
          blockedAt = -1;
        }
      }
    }
  }
  assert.ok(grabs >= 36 && replies > 0);
  cpuStats.push({ difficulty, firstAttack: +(first / 36).toFixed(2), attacks, grabs, blocks, replies });
}
assert.ok(interrupted);
console.table(cpuStats);
for (let i = 1; i < 3; i++) {
  assert.ok(cpuStats[i - 1].firstAttack > cpuStats[i].firstAttack);
  assert.ok(cpuStats[i - 1].attacks < cpuStats[i].attacks);
}
assert.ok(cpuStats[2].blocks > cpuStats[0].blocks);
assert.ok(cpuStats[2].replies > cpuStats[0].replies);

function bot(m, i, tick) {
  const a = m.fighters[i],
    b = m.fighters[1 - i];
  const x = b.x - a.x,
    z = b.z - a.z,
    d = Math.hypot(x, z),
    orbit = 0.44 * Math.sin(tick * 0.047 + i);
  let action = '';
  if (tick % (i ? 19 : 23) === 0) {
    if (a.superReady) action = 'super';
    else if (a.energy >= 50 || a.recast) action = 'skill';
    else if (!a.starCD && d > 2.5) action = 'star';
    else
      action = ['light', 'heavy', 'kick', 'grab', 'heavy', 'light', 'dodge'][
        Math.floor(tick / 23 + i) % 7
      ];
  }
  return { x: x - orbit * z, z: z + orbit * x, action, guard: tick % 97 > 85 };
}
function play(id, rival, cpu, seed) {
  const m = createMatch(id, rival, cpu, seed),
    hits = [0, 0];
  for (let tick = 0; tick < 3600 && m.winner === null; tick++) {
    step(m, [bot(m, 0, tick), cpu ? {} : bot(m, 1, tick)]);
    for (const f of m.fighters) {
      assert.ok(Number.isFinite(f.hp) && f.hp >= 0 && f.hp <= 1000);
      assert.ok(Math.hypot(f.x, f.z) <= 5.600001);
      assert.ok(Math.abs(Math.hypot(f.fx, f.fz) - 1) < 1e-5);
      assert.ok(f.progress >= 0 && f.progress <= 1);
      assert.ok(f.energy >= 0 && f.energy <= 100 && f.energy % 25 === 0);
      assert.ok(f.starCD >= 0 && f.starCD <= 8);
    }
    for (const o of [...m.events, ...m.objects, ...m.warnings]) {
      assert.ok(Number.isFinite(o.x) && Number.isFinite(o.z) && o.id === m.fighters[o.side].id);
      if (o.type === 'hit') {
        hits[o.side]++;
        if (o.action === 'super') assert.equal(o.damage, 300);
      }
    }
  }
  assert.ok(m.winner !== null && m.time <= 60);
  return { winner: m.winner, hp: m.fighters.map((f) => f.hp), time: m.time, hits };
}
assert.deepEqual(play(2, 4, 2, 35), play(2, 4, 2, 35));
const stats = [];
for (let cpu = 0; cpu <= 3; cpu++) {
  const fights = [];
  for (let id = 0; id < 6; id++)
    for (let enemy = 0; enemy < 6; enemy++)
      fights.push(play(id, enemy, cpu, 3001 + enemy * 61 + id * 127));
  stats.push({
    mode: ['Scripted', 'Easy', 'Normal', 'Hard'][cpu],
    duels: fights.length,
    wins: fights.filter((f) => f.winner === 0).length,
    supersUnlocked: fights.filter((f) => f.time >= 20).length,
    meanSeconds: Math.round((fights.reduce((s, f) => s + f.time, 0) / fights.length) * 10) / 10,
  });
  assert.ok(fights.reduce((sum, f) => sum + f.hits[0], 0) > 36);
  assert.ok(fights.reduce((sum, f) => sum + f.hits[1], 0) > 36);
}
console.table(stats);
console.log(
  'Verified all kits, 300 HP supers and counters, scripted practice, timeout, knockout and deterministic CPU across 144 matchups.',
);

// Repeatable stress cases with simultaneous buttons, direction changes and abilities.
const moves = ['kick', 'light', 'grab', 'heavy', 'skill', 'dodge', 'star', 'skill', 'super'];
let ticks = 0;
for (let c = 0; c < 366; c++) {
  const m = createMatch(c % 6, Math.floor(c / 6) % 6, c % 4, c);
  let seed = c;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const starDamage = [0, 0];
  for (let j = 0; j < 3600 && m.winner === null; j++) {
    const controls = m.fighters.map((f, i) => {
      const t = m.fighters[1 - i],
        d = Math.hypot(f.x - t.x, f.z - t.z) + 0.01;
      return {
        x: (t.x - f.x) / d + random() - 0.5,
        z: (t.z - f.z) / d + random() - 0.5,
        action: random() < 0.86 ? '' : moves[Math.floor(random() * moves.length)],
        guard: random() < 0.1,
        hold: random() < 0.16,
      };
    });
    step(m, controls);
    ticks++;
    if (m.grip) {
      const held = m.fighters[1 - m.grip.side];
      assert.ok(held.action === 'held' || held.action === 'thrown');
      assert.equal(m.fighters[m.grip.side].holding, held.action === 'held');
    } else
      assert.ok(m.fighters.every((f) => !f.holding && f.action !== 'held' && f.action !== 'thrown'));
    for (const e of m.events) {
      if (e.type === 'attack' && e.action === 'star') starDamage[e.side] = 0;
      if (e.type === 'hit' && e.action === 'star') {
        starDamage[e.side] += e.damage;
        assert.ok(starDamage[e.side] <= 40);
      }
    }
    for (const f of m.fighters) {
      assert.ok(Math.hypot(f.x, f.z) <= 5.600001, 'outside arena on seed ' + c + ' tick ' + j);
      assert.ok(f.hp >= 0 && f.energy >= 0 && f.progress >= 0 && f.progress <= 1 && f.starCD >= 0);
    }
  }
  assert.ok(m.winner !== null);
}
console.log('366 seeded stress matches passed (' + ticks + ' ticks).');

// Practice must allow a learner to stop and read without timing out, earning
// a free super or extending the expiry of a buffered input.
{
  const m = createMatch(4, 1, 0);
  m.practice = true;
  for (let i = 0; i < 3900; i++) step(m, [i === 3601 ? { action: 'super' } : {}]);
  assert.equal(m.time, 65);
  assert.equal(m.winner, null);
  assert.equal(m.fighters[0].buffer, null);
  assert.equal(m.fighters[0].superReady, false);
}
