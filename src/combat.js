// All distances are arena units. Timers run only on a fixed simulation tick.
const EPS = 1e-7,
  RADIUS = 5.6,
  BODY = 1.16;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const down = (value, dt) => (value <= dt + EPS ? 0 : value - dt);
const idle = (f) => f.action === 'idle' || f.action === 'guard';
const melee = new Set(['light', 'heavy', 'kick', 'grab']);
const valid = new Set([...melee, 'skill', 'star', 'super', 'dodge']);

// Startup, total duration, reach, damage, cosine of half-angle. In roster order.
const light = [
  [0.13, 0.39, 1.83, 25, 0.46],
  [0.1, 0.34, 1.46, 22, 0.36],
  [0.16, 0.44, 1.6, 30, 0.5],
  [0.16, 0.42, 2.46, 24, 0.75],
  [0.12, 0.38, 1.58, 25, 0.5],
  [0.11, 0.36, 1.66, 22, 0.45],
];
const heavy = [
  [0.36, 0.77, 2.08, 55, 0.5],
  [0.29, 0.75, 1.8, 46, 0.48],
  [0.43, 0.89, 1.84, 67, 0.15],
  [0.35, 0.8, 2.63, 48, -0.1],
  [0.37, 0.86, 2.86, 52, -0.15],
  [0.32, 0.72, 2.02, 46, -0.45],
];
const kick = [
  [0.15, 0.46, 1.5, 27, 0.45],
  [0.19, 0.48, 1.64, 28, -1],
  [0.23, 0.56, 1.78, 37, -1],
  [0.2, 0.53, 1.54, 27, 0.44],
  [0.17, 0.45, 1.61, 27, 0.43],
  [0.16, 0.46, 1.63, 26, 0.36],
];
const skill = [
  [0.11, 0.6, 0, 0, 0],
  [0.1, 0.39, 0, 0, 0],
  [0.24, 0.92, 1.6, 91, 0.22],
  [0.09, 0.69, 2.2, 72, 0.55],
  [0.23, 0.69, 5.5, 60, 0.82],
  [0.03, 0.64, 0, 0, 0],
];
const moves = { light, heavy, kick, skill };
// Includes the forward step. The HUD and simulation use the same distance.
export const GRAB_REACH = 2.4;
export const STAR_COOLDOWN = 8;
export const DODGE_COOLDOWN = 0.77;
const GRIP = 0.97,
  HOLD = 0.28,
  FLIGHT = 0.36;
const grab = [0.18, 0.86, 1.34, 44, 0.32],
  castStar = [0.14, 0.45],
  dash = [0, 0.39],
  superMove = [0.7, 1.5];

function fighter(id, side) {
  return {
    id,
    side,
    x: side ? 1.95 : -1.95,
    z: 0,
    fx: side ? -1 : 1,
    fz: 0,
    hp: 1000,
    energy: 0,
    starCD: 0,
    superUsed: false,
    superReady: false,
    action: 'idle',
    progress: 0,
    moving: false,
    recast: false,
    charged: false,
    clock: 0,
    duration: 0,
    dx: 0,
    dz: 0,
    vx: 0,
    vz: 0,
    slow: 0,
    dodgeCD: 0,
    dodgeTime: 0,
    guardTime: 0,
    neutralTime: 0,
    stepTime: 0,
    timedGuard: 0,
    blockTime: 0,
    autoReady: false,
    holding: false,
    throwLock: 0,
    streak: 0,
    lastAttack: 'light',
    buffer: null,
    spentDefense: false,
  };
}
export function createMatch(id0, id1, cpu, seed = 1) {
  return {
    fighters: [fighter(id0, 0), fighter(id1, 1)],
    cpu,
    seed: seed >>> 0,
    time: 0,
    events: [],
    objects: [],
    warnings: [],
    grip: null,
    uid: 0,
    winner: null,
    // Difficulty zero is reserved for the lesson partner and scripted tests.
    brain: cpu
      ? {
          think: 0,
          nextMove: [0, 1.1, 0.78, 0.59][cpu],
          direction: 1,
          turn: 0,
          steer: {},
          warning: 0,
          intent: '',
          fireAt: 0,
          lastMove: '',
          lastAt: 0,
          anticipate: 0,
          checked: false,
          guardTime: 0,
          answerUntil: 0,
        }
      : null,
  };
}

function transient(m, f, type, extra) {
  return { uid: ++m.uid, type, id: f.id, side: f.side, x: f.x, z: f.z, fx: f.fx, fz: f.fz, ...extra };
}
function event(m, f, type, extra) {
  m.events.push(transient(m, f, type, { action: f.action, ...extra }));
}
function spawn(m, f, type, life, extra) {
  const o = transient(m, f, type, { age: 0, life, y: 0, ...extra });
  m.objects.push(o);
  return o;
}
const owned = (m, f, type) => m.objects.find((o) => o.side === f.side && o.type === type && o.life > 0);
function change(f, action, duration = 0) {
  if (action !== 'guard' && !(action === 'idle' && f.action === 'guard')) {
    f.autoReady = false;
    f.timedGuard = f.blockTime = f.neutralTime = f.stepTime = 0;
  }
  f.action = action;
  f.holding = false;
  f.clock = 0;
  f.duration = duration;
  f.progress = 0;
  f.resolved = false;
  f.armor = false;
  f.moving = false;
}
function bind(f) {
  const len = Math.hypot(f.x, f.z);
  if (len > RADIUS) {
    f.x *= RADIUS / len;
    f.z *= RADIUS / len;
  }
}
function advance(f, dx, dz) {
  f.x += dx;
  f.z += dz;
  bind(f);
}
function aim(f, t) {
  const d = dist(f, t);
  if (d > EPS) {
    f.fx = (t.x - f.x) / d;
    f.fz = (t.z - f.z) / d;
  }
}
function separate(a, b) {
  // A fire dash crosses the target instead of bulldozing it through the arena.
  if ([a, b].some((f) => f.id === 0 && f.action === 'skill' && f.clock > 0.08 && f.clock < 0.48))
    return;
  // Keep ordinary silhouettes apart. The grip sequence owns both positions.
  if (a.holding || b.holding || a.action === 'thrown' || b.action === 'thrown') return;
  const reachIn = isGrab(a) ? a : isGrab(b) ? b : null;
  const clearance =
    reachIn && !reachIn.resolved
      ? BODY - (BODY - GRIP) * Math.min(1, reachIn.clock / reachIn.move[0])
      : BODY;
  for (let i = 0; i < 3; i++) {
    const d = dist(a, b);
    if (d >= clearance) break;
    const offset = (clearance - d) / 2,
      x = d ? (a.x - b.x) / d : -1,
      z = d ? (a.z - b.z) / d : 0;
    advance(a, x * offset, z * offset);
    advance(b, -x * offset, -z * offset);
  }
}
function inArc(a, t, r, cos) {
  const d = dist(a, t);
  return d <= r + EPS && (t.x - a.x) * a.fx + (t.z - a.z) * a.fz >= cos * d - EPS;
}
function onLine(p, a, b, r) {
  const x = b.x - a.x,
    z = b.z - a.z;
  const s = clamp(((p.x - a.x) * x + (p.z - a.z) * z) / (x * x + z * z || 1), 0, 1);
  return Math.hypot(p.x - a.x - x * s, p.z - a.z - z * s) <= r;
}
function warn(m, f, t) {
  const center = { x: t.x, z: t.z },
    origin = { x: f.x, z: f.z };
  const defs = [
    ['line', origin, 0.88],
    ['cross', center, 0.68],
    ['circle', origin, 2.4],
    ['ring', origin, 3.95],
    ['triangle', center, 2.95],
    ['cone', origin, 5.2],
  ];
  const [type, point, r] = defs[f.id];
  const w = transient(m, f, type, { ...point, r, age: 0, life: 0.7 });
  if (f.id === 3) w.inner = 1.46;
  if (f.id === 4)
    w.points = [0, (2 * Math.PI) / 3, (-2 * Math.PI) / 3].map((a) => ({
      x: w.x + r * Math.cos(a),
      z: w.z + r * Math.sin(a),
    }));
  if (f.id === 5) w.angle = Math.PI / 3;
  m.warnings.push(w);
  f.superUsed = true;
  f.superReady = false;
  event(m, f, 'warn');
}
function inside(w, t) {
  const dx = t.x - w.x,
    dz = t.z - w.z;
  const across = Math.abs(dx * w.fz - dz * w.fx);
  switch (w.type) {
    case 'line':
      return across <= w.r;
    case 'cross':
      return across <= w.r || Math.abs(dx * w.fx + dz * w.fz) <= w.r;
    case 'circle':
      return dist(w, t) <= w.r;
    case 'ring':
      return dist(w, t) >= w.inner && dist(w, t) <= w.r;
    case 'triangle':
      return w.points.every((p, i) => {
        const q = w.points[(i + 1) % 3];
        return (q.x - p.x) * (t.z - p.z) - (q.z - p.z) * (t.x - p.x) >= -EPS;
      });
    case 'cone':
      return inArc(w, t, w.r, Math.cos(w.angle));
  }
}
function gain(f) {
  f.energy = Math.min(100, f.energy + 25);
}
function push(t, x, z, s) {
  t.vx = x * s;
  t.vz = z * s;
}
function defend(m, t) {
  if (t.spentDefense) return;
  t.spentDefense = true;
  gain(t);
  if (t.id === 1 && t.action === 'dodge') {
    spawn(m, t, 'copy', 0.6, { x: t.startX, z: t.startZ, action: t.lastAttack });
  }
}

// Resolve contact for weapons, grabs, counters and hazards through one path.
// Resonance gains are per exchange, never per projectile or animation frame.
function strike(m, f, t, action, damage, power, opts = {}) {
  const pos = { x: t.x, z: t.z, action, damage: 0 };
  const grabMove = action === 'grab' || opts.throw;
  const armored = t.action === 'heavy' && t.id === 2 && action === 'light' && t.armor && !t.resolved;
  if (t.dodgeTime > 0 && action !== 'counter') {
    defend(m, t);
    event(m, f, 'perfect', { ...pos, defense: 'dodge' });
    return false;
  }
  if (
    t.id === 5 &&
    t.action === 'skill' &&
    t.clock >= 0.03 &&
    t.clock < 0.36 &&
    !t.resolved &&
    !grabMove &&
    melee.has(action)
  ) {
    t.resolved = true;
    const side = t.side ? -1 : 1;
    t.x = f.x + side * f.fz * 1.17;
    t.z = f.z - side * f.fx * 1.17;
    bind(t);
    aim(t, f);
    event(m, t, 'counter');
    strike(m, t, f, 'counter', 82, 5);
    return false;
  }
  // Neutral defense is passive. Only committing to movement and releasing
  // just before contact, or deliberately raising Guard, earns a parry.
  if ((t.action === 'guard' || t.autoReady) && !grabMove && action !== 'super') {
    const automatic = t.autoReady;
    const perfect = !t.spentDefense && (automatic ? t.timedGuard > 0 : t.guardTime < 0.15);
    if (automatic && t.action !== 'guard') change(t, 'guard');
    t.blockTime = 0.26;
    if (perfect) {
      defend(m, t);
      if (melee.has(action)) push(f, -f.fx, -f.fz, 2.7);
    }
    const chip = perfect ? 0 : Math.floor(damage * 0.11);
    t.hp = Math.max(0, t.hp - chip);
    push(t, f.fx, f.fz, perfect ? 0 : action === 'heavy' ? (f.id === 0 ? 7 : 3.5) : 1.7);
    event(m, f, perfect ? 'perfect' : 'block', { ...pos, damage: chip, automatic, defense: 'guard' });
    return false;
  }
  t.hp = Math.max(0, t.hp - damage);
  if (!t.charged) t.streak = 0;
  if (melee.has(action)) {
    if (!opts.follow) gain(f);
    if (f.id === 0 && (action === 'light' || action === 'heavy') && ++f.streak === 2) {
      f.charged = true;
      event(m, f, 'charge');
    }
    if (f.id === 3 && (action === 'light' || action === 'heavy') && dist(f, t) > 2.03) {
      spawn(m, f, 'ice', 3, { x2: t.x, z2: t.z, r: 0.58 });
    }
    if (f.id === 4 && action === 'heavy' && dist(f, t) > 2.12) {
      f.charged = true;
      event(m, f, 'charge');
    } else if (f.id === 4 && action === 'light' && f.charged) {
      f.charged = false;
      power = 11;
    }
  }
  if (armored) t.armor = false;
  // A committed super continues through an ordinary hit. Damage can still end the round.
  // A lingering star still damages a grappling pair, but cannot leave either
  // fighter stranded halfway through the linked animation.
  if (!armored && !m.grip && (t.action !== 'super' || t.clock > 0.7 + EPS)) {
    change(t, 'hit', action === 'super' ? 0.52 : damage > 43 ? 0.27 : damage > 21 ? 0.17 : 0.12);
    push(t, f.fx, f.fz, power);
  }
  event(m, f, 'hit', { ...pos, damage, throw: !!opts.throw });
  return true;
}
function isGrab(f) {
  return f.action === 'grab' || (f.id === 2 && f.action === 'skill');
}

function catchRival(m, f, t, reach, angle) {
  const back = f.action === 'skill';
  const inReach = inArc(f, t, reach, angle);
  const protectedRival =
    t.throwLock > 0 || t.action === 'hit' || (t.action === 'super' && t.clock <= 0.7 + EPS);
  if (t.dodgeTime > 0 || !inReach || protectedRival) {
    if (t.dodgeTime > 0 && inReach) {
      defend(m, t);
      event(m, f, 'perfect', { defense: 'dodge', x: t.x, z: t.z, damage: 0 });
    }
    event(m, f, 'miss', { reason: t.dodgeTime > 0 ? 'dodge' : !inReach ? 'range' : 'protected' });
    // A miss leaves a punish window but skips the rest of the throw.
    f.duration = back ? 0.7 : 0.56;
    return;
  }
  aim(f, t);
  // Keep the pair together through the grab. A queued move from before the
  // catch must not fire (or use energy) while the defender is restrained.
  t.buffer = null;
  f.holding = f.connected = true;
  t.grabberId = f.id;
  t.backThrow = back;
  change(t, 'held', HOLD);
  push(f, 0, 0, 0);
  push(t, 0, 0, 0);
  m.grip = { side: f.side, x: (f.x + t.x) / 2, z: (f.z + t.z) / 2, fx: f.fx, fz: f.fz, back };
  event(m, f, 'catch', { x: t.x, z: t.z });
}

function positionThrow(m) {
  const g = m.grip;
  if (!g) return;
  const f = m.fighters[g.side],
    t = m.fighters[1 - g.side];
  if (t.action === 'held' && t.progress >= 1) {
    f.holding = false;
    strike(m, f, t, f.action, f.move[3], 0, { throw: true });
    change(t, 'thrown', FLIGHT);
    t.throwLock = FLIGHT + 0.48;
  }

  // Daigo pivots around the shared center for his back throw. The standard
  // throw drives the opponent forward and pushes the attacker back slightly.
  const airborne = t.action === 'thrown';
  const turn = g.back ? Math.PI * (airborne ? 1 : clamp(2 * t.progress - 1, 0, 1)) : 0;
  const fx = g.fx * Math.cos(turn) - g.fz * Math.sin(turn);
  const fz = g.fz * Math.cos(turn) + g.fx * Math.sin(turn);
  const travel = airborne ? (1 - (1 - t.progress) ** 2) * (2.76 - GRIP) : 0;
  const half = (GRIP + travel) / 2;

  // Clamp the midpoint in the direction of the throw, so a wall hit also
  // creates space for the defender instead of pinning both in a grab loop.
  const sideLimit = Math.sqrt(RADIUS ** 2 - half ** 2);
  const across = clamp(g.x * fz - g.z * fx, -sideLimit, sideLimit);
  const limit = Math.max(0, Math.sqrt(RADIUS ** 2 - across ** 2) - half);
  const along = clamp(g.x * fx + g.z * fz + 0.39 * travel, -limit, limit);
  f.x = (along - half) * fx + across * fz;
  f.z = (along - half) * fz - across * fx;
  t.x = (along + half) * fx + across * fz;
  t.z = (along + half) * fz - across * fx;
  f.fx = fx;
  f.fz = fz;
  t.fx = -fx;
  t.fz = -fz;
  if (airborne && t.progress >= 1) {
    change(t, 'idle');
    m.grip = null;
  }
}

function resolveWarnings(m, dt) {
  const due = [];
  for (const w of m.warnings) {
    w.age += dt;
    w.life = down(w.life, dt);
    if (w.life === 0) {
      const t = m.fighters[1 - w.side];
      due.push({ w, hit: inside(w, t) && t.dodgeTime === 0 });
    }
  }
  if (!due.length) return;
  m.warnings = m.warnings.filter((w) => w.life > 0);
  if (due.length === 2 && due.every((v) => v.hit)) {
    const a = m.fighters[0],
      b = m.fighters[1];
    event(m, a, 'clash', { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 });
    for (const f of [a, b]) {
      change(f, 'hit', 0.4);
      push(f, -f.fx, -f.fz, 5);
    }
    return;
  }
  for (const { w, hit } of due) {
    const f = m.fighters[w.side],
      t = m.fighters[1 - w.side];
    m.events.push({ ...w, type: 'release', shape: w.type, action: 'super', hit });
    if (hit) {
      strike(m, f, t, 'super', 300, 10);
      f.duration = 1.15;
    } else if (inside(w, t)) {
      defend(m, t);
      event(m, f, 'perfect', { defense: 'dodge', x: t.x, z: t.z, action: 'super', damage: 0 });
    }
  }
}

function throwStar(m, f, t) {
  const target = clamp(dist(f, t), 1.4, 7);
  for (const angle of f.id === 1 ? [-0.3, 0, 0.3] : [0]) {
    const cos = Math.cos(angle),
      sin = Math.sin(angle);
    const fx = f.fx * cos - f.fz * sin,
      fz = f.fz * cos + f.fx * sin;
    const fly = [0.94, 0.94, target / 7, target / 5, target / 9, 0.68][f.id];
    const x = f.x + fx * 0.39,
      z = f.z + fz * 0.39;
    spawn(m, f, 'star', f.id === 5 ? 2.5 : fly, {
      x,
      z,
      fx,
      fz,
      y: 1,
      ox: x,
      oz: z,
      fly,
      flight: 0,
      reach: target - 0.39,
      hits: 0,
      cd: 0,
    });
  }
}
function burst(m, f, o, t, damage, action = 'star') {
  event(m, f, 'burst', { x: o.x, z: o.z, r: o.r, action });
  if (dist(o, t) <= o.r) return strike(m, f, t, action, damage, 2.8);
}
function fanStar(m, f, t, o, dt) {
  o.flight += dt;
  o.cd = down(o.cd, dt);
  if (o.flight < o.fly) {
    const s = o.flight / o.fly,
      along = 4.7 * s,
      across = 0.94 * Math.sin(Math.PI * s) * (o.reflected ? -1 : 1);
    o.x = o.ox + along * o.fx + across * o.fz;
    o.z = o.oz + along * o.fz - across * o.fx;
  } else {
    const d = dist(o, f);
    if (d <= 0.42) {
      if (!o.reflected && f.action === 'light' && f.clock < 0.26) {
        o.reflected = true;
        o.flight = 0;
        o.life = 2.5;
        o.ox = o.x;
        o.oz = o.z;
        o.fx = f.fx;
        o.fz = f.fz;
        event(m, f, 'charge');
      } else o.life = 0;
      return;
    }
    o.x += (f.x - o.x) * Math.min(1, (dt * 9) / d);
    o.z += (f.z - o.z) * Math.min(1, (dt * 9) / d);
  }
  if (o.cd === 0 && o.hits < 2 && dist(o, t) < 0.57) {
    strike(m, f, t, 'star', 20, 1.4);
    o.cd = 0.32;
    o.hits++;
  }
}
function flyStar(m, f, t, o, dt) {
  const fox = owned(m, t, 'fox');
  if (fox && dist(o, fox) < 0.56) {
    fox.life = 0;
    event(m, f, 'burst', { x: fox.x, z: fox.z, r: 0.55, action: 'star' });
  }
  if (f.id === 5) return fanStar(m, f, t, o, dt);
  if (f.id === 0 || f.id === 1) {
    o.x += o.fx * 10 * dt;
    o.z += o.fz * 10 * dt;
    if (dist(o, t) < 0.56 || o.life === 0 || Math.hypot(o.x, o.z) > RADIUS) {
      if (f.id === 0) {
        spawn(m, f, 'flare', 0.38, { x: o.x, z: o.z, r: 1.25, y: 0.16 });
      } else if (dist(o, t) < 0.56) {
        strike(m, f, t, 'star', 40, 2);
        for (const s of m.objects) if (s.side === f.side && s.type === 'star') s.life = 0;
      }
      o.life = 0;
    }
    return;
  }
  const s = Math.min(1, o.age / o.fly);
  o.x = o.ox + o.fx * o.reach * s;
  o.z = o.oz + o.fz * o.reach * s;
  o.y = f.id === 2 ? 0.13 + 0.7 * Math.abs(Math.sin(s * Math.PI * 2)) : 1 - s * 0.8;
  if (o.life === 0) {
    // Land even a missed throw on the deck so a grapple never leaves it.
    bind(o);
    if (f.id === 2) {
      o.r = 1.37;
      burst(m, f, o, t, 40);
    }
    if (f.id === 3) spawn(m, f, 'frost', 2, { x: o.x, z: o.z, r: 1.32 });
    if (f.id === 4) spawn(m, f, 'pin', 3, { x: o.x, z: o.z, r: 1.66, y: 0.16 });
  }
}
function tickObjects(m, dt) {
  const count = m.objects.length;
  for (let i = 0; i < count; i++) {
    const o = m.objects[i];
    if (!o.life) continue;
    const f = m.fighters[o.side],
      t = m.fighters[1 - o.side];
    o.age += dt;
    o.life = down(o.life, dt);
    switch (o.type) {
      case 'star':
        flyStar(m, f, t, o, dt);
        break;
      case 'flare':
      case 'pin':
        if (!o.life) burst(m, f, o, t, 40);
        break;
      case 'frost':
        if (!o.triggered && dist(o, t) < o.r) {
          o.triggered = true;
          if (burst(m, f, o, t, 29)) t.slow = 2;
        }
        break;
      case 'fox':
        if (o.folding) {
          o.delay = down(o.delay, dt);
          if (!o.delay) {
            event(m, f, 'swap');
            f.x = o.x;
            f.z = o.z;
            aim(f, t);
            o.life = 0;
            event(m, f, 'swap');
          }
        } else {
          const ds = Math.min(7.1 * dt, o.range);
          advance(o, o.fx * ds, o.fz * ds);
          o.range -= ds;
          o.y = 0.3 + 0.12 * Math.abs(Math.sin(o.age * 14));
        }
        break;
      case 'fire':
        if (!o.life) {
          const end = { x: o.x2, z: o.z2 };
          event(m, f, 'burst', { action: 'skill', x: (o.x + o.x2) / 2, z: (o.z + o.z2) / 2, r: o.r });
          if (onLine(t, o, end, o.r)) strike(m, f, t, 'skill', 76, 5.6);
        }
        break;
    }
  }
  m.objects = m.objects.filter((o) => o.life > 0);
}
function canRecast(m, f) {
  if (f.id === 1) {
    const o = owned(m, f, 'fox');
    return !!(o && !o.folding);
  }
  return f.id === 3 && f.action === 'skill' && f.clock >= 0.11 && f.clock < 0.48;
}
function trigger(m, f, t, cmd) {
  const a = cmd.action;
  if (a === 'skill' && canRecast(m, f)) {
    if (f.id === 3) {
      change(f, 'idle');
      return true;
    }
    if (!idle(f)) return false;
    const o = owned(m, f, 'fox');
    o.folding = true;
    o.delay = 0.13;
    o.life = 0.14;
    return true;
  }
  const follow = a === 'light' && f.id === 0 && f.action === 'light' && f.clock >= 0.18 && !f.follow;
  const escape = a === 'dodge' && m.warnings.some((w) => w.side !== f.side) && f.action !== 'super';
  if (!idle(f) && !follow && !escape) return false;
  if (a === 'super' && (!f.superReady || t.action === 'hit')) return false;
  if (
    (a === 'star' && f.starCD > 0) ||
    (a === 'skill' && f.energy < 50) ||
    (a === 'dodge' && f.dodgeCD > 0)
  )
    return false;
  const move = moves[a]?.[f.id] || { grab, star: castStar, dodge: dash, super: superMove }[a];
  if (!move) return false;
  aim(f, t);
  change(f, a, move[1]);
  f.move = move;
  f.startX = f.x;
  f.startZ = f.z;
  f.follow = follow && f.connected;
  f.connected = false;
  f.laid = false;
  f.reel = cmd.hold;
  f.spentDefense = false;
  if (melee.has(a)) f.lastAttack = a;
  if (isGrab(f)) f.heldId = t.id;
  if (a === 'heavy' && f.id === 2) f.armor = true;
  if (a === 'heavy' && f.id === 0) {
    f.extended = f.charged;
    if (f.charged) {
      f.charged = false;
      f.streak = 0;
    }
  }
  if (a === 'star') f.starCD = STAR_COOLDOWN;
  if (a === 'skill') f.energy -= 50;
  if (a === 'dodge') {
    const len = Math.hypot(cmd.x, cmd.z);
    f.dx = len > 0.13 ? cmd.x / len : -f.fx;
    f.dz = len > 0.13 ? cmd.z / len : -f.fz;
    const ice =
      f.id === 3 &&
      m.objects.some(
        (o) =>
          o.type === 'ice' &&
          o.side === f.side &&
          Math.abs(f.dx * o.fx + f.dz * o.fz) > 0.78 &&
          onLine(f, o, { x: o.x2, z: o.z2 }, 0.85),
      );
    f.travel = ice ? 10.4 : 7.9;
    f.dodgeTime = 0.21;
    f.dodgeCD = DODGE_COOLDOWN;
  }
  if (a === 'super') warn(m, f, t);
  else event(m, f, 'attack', { action: a });
  return true;
}

// The left stick has already been rotated into world coordinates. A forward
// tap follows the rival through side changes, including on the depth axis.
export function canThrow(f, t, dir) {
  const d = dist(f, t);
  const push = Math.hypot(dir.x, dir.z);
  return (
    push > 0.36 &&
    d <= GRAB_REACH + EPS &&
    (t.x - f.x) * dir.x + (t.z - f.z) * dir.z >= d * push * 0.58 &&
    !t.throwLock &&
    t.action !== 'hit' &&
    t.action !== 'thrown' &&
    t.action !== 'held' &&
    !t.dodgeTime &&
    !(t.action === 'super' && t.clock <= 0.7 + EPS)
  );
}

function updateFighter(m, f, t, input, dt) {
  f.moving = false;
  for (const k of ['dodgeTime', 'dodgeCD', 'starCD', 'slow', 'throwLock']) f[k] = down(f[k], dt);
  if (f.duration > 0 && f.clock >= f.duration - EPS) change(f, 'idle');
  if (input.context && input.action === 'light' && canThrow(f, t, input.context)) {
    input = { ...input, action: 'grab' };
  }
  if (f.action !== 'held' && input.action && valid.has(input.action)) {
    f.buffer = {
      action: input.action,
      x: input.context?.x ?? (input.x || 0),
      z: input.context?.z ?? (input.z || 0),
      hold: !!input.hold,
      until: m.time + (input.action === 'super' ? 0.31 : input.action === 'grab' ? 0.25 : 0.18),
    };
  }
  if (f.buffer && (m.time > f.buffer.until || trigger(m, f, t, f.buffer))) f.buffer = null;
  if (idle(f)) {
    const x = input.x || 0,
      z = input.z || 0;
    const len = Math.hypot(x, z);
    f.blockTime = down(f.blockTime, dt);
    f.timedGuard = down(f.timedGuard, dt);
    const raised = input.guard && (f.action !== 'guard' || f.autoReady);
    const moving = len > 0.09;
    if (!input.guard && input.autoGuard && !moving) {
      if (f.stepTime >= 0.1 - EPS) {
        f.timedGuard = 0.13;
        f.spentDefense = false;
      }
      f.stepTime = 0;
      f.neutralTime += dt;
    } else {
      f.stepTime = moving && !input.guard ? f.stepTime + dt : 0;
      f.timedGuard = f.neutralTime = 0;
    }
    f.autoReady = f.timedGuard > 0 || f.neutralTime >= 0.1 - EPS;
    const action = input.guard || (f.autoReady && f.blockTime > 0) ? 'guard' : 'idle';
    if (f.action !== action) {
      if (action === 'idle') f.blockTime = 0;
      change(f, action);
    }
    if (raised) {
      f.guardTime = 0;
      f.spentDefense = false;
    }
    if (input.guard) f.guardTime += dt;
    const pace =
      [3.55, 4.1, 3.06, 3.48, 3.74, 3.81][f.id] * (f.slow ? 0.58 : 1) * (input.guard ? 0.4 : 1);
    if (len > 0.09) {
      f.moving = true;
      advance(f, (x * pace * dt) / Math.max(1, len), (z * pace * dt) / Math.max(1, len));
    }
  }
  advance(f, f.vx * dt, f.vz * dt);
  f.vx *= Math.exp(-8 * dt);
  f.vz *= Math.exp(-8 * dt);
  if (!f.duration) return;
  f.clock += dt;
  f.progress = Math.min(1, f.clock / f.duration);
  const a = f.action;
  if (a === 'dodge' && f.clock < 0.27) {
    advance(f, f.dx * f.travel * dt, f.dz * f.travel * dt);
  } else if (isGrab(f) && !f.resolved) {
    const [startup, , reach] = f.move;
    const stride = (a === 'grab' ? GRAB_REACH : 2.9) - reach;
    const ds = Math.min(
      Math.max(0, dist(f, t) - GRIP),
      (stride * Math.min(dt, startup - f.clock + dt)) / startup,
    );
    advance(f, f.fx * ds, f.fz * ds);
  } else if (melee.has(a) && f.clock <= f.move[0]) {
    const d = dist(f, t);
    const speed = a === 'heavy' && f.id === 1 ? 4.2 : a === 'kick' && f.id === 4 ? 3.45 : 1.8;
    if (d > f.move[2] * 0.84 && !(f.armor && a === 'heavy'))
      advance(f, f.fx * dt * speed, f.fz * dt * speed);
  } else if (a === 'skill') {
    if (f.id === 4 && input.hold && f.clock > 0.16) f.reel = true;
    if ((f.id === 0 || f.id === 3) && f.clock > 0.08 && f.clock < 0.48) {
      const speed = f.id === 0 ? 10 : 9;
      advance(f, f.fx * speed * dt, f.fz * speed * dt);
      const line = owned(m, f, f.id === 0 ? 'fire' : 'ice');
      if (line) {
        line.x2 = f.x + f.fx * 0.82;
        line.z2 = f.z + f.fz * 0.82;
      }
    }
  }
}
function resolveAction(m, f, t) {
  const a = f.action;
  if (a === 'skill' && f.id === 5) return; // Slipstream resolves only on a contact against the parry.
  if (
    f.resolved ||
    !f.move ||
    !valid.has(a) ||
    a === 'super' ||
    a === 'dodge' ||
    f.clock + EPS < f.move[0]
  )
    return;
  f.resolved = true;
  if (a === 'star') return throwStar(m, f, t);
  const [, , baseReach, damage, angle] = f.move;
  const reach = baseReach + (f.id === 0 && a === 'heavy' && f.extended ? 0.92 : 0);
  if (a === 'skill') {
    if (f.id === 0 || f.id === 3) {
      if (!f.laid) {
        spawn(m, f, f.id === 0 ? 'fire' : 'ice', f.id === 0 ? 0.47 : 3, {
          x: f.startX,
          z: f.startZ,
          x2: f.x + f.fx,
          z2: f.z + f.fz,
          r: f.id === 0 ? 0.88 : 0.6,
        });
        f.laid = true;
      }
      if (f.id === 0) return;
      if (!inArc(f, t, reach, angle)) {
        f.resolved = f.clock > 0.48;
        return;
      }
    }
    if (f.id === 1) {
      spawn(m, f, 'fox', 3, { range: dist(f, t) + 1.52, y: 0.32 });
      return;
    }
    if (f.id === 4 && f.reel) {
      const pin = owned(m, f, 'pin');
      if (pin) {
        event(m, f, 'swap');
        f.x = pin.x;
        f.z = pin.z;
        bind(f);
        aim(f, t);
        pin.life = 0;
        event(m, f, 'swap');
        return;
      }
    }
  }
  const fox = owned(m, t, 'fox');
  if (fox && inArc(f, fox, reach, angle)) {
    fox.life = 0;
    event(m, f, 'burst', { x: fox.x, z: fox.z, r: 0.7 });
  }
  if (isGrab(f)) return catchRival(m, f, t, reach, angle);
  if (!inArc(f, t, reach, angle)) return;
  const power = a === 'heavy' ? 5 : a === 'light' ? 1.8 : 4;
  const success = strike(m, f, t, a, damage, power, { follow: f.follow });
  f.connected = success;
  if (success && a === 'kick' && (f.id === 3 || f.id === 5)) push(f, -f.fx, -f.fz, 6.5);
  if (success && a === 'skill') {
    if (f.id === 4) {
      t.x = f.x + f.fx * 1.07;
      t.z = f.z + f.fz * 1.07;
      bind(t);
      push(t, 0, 0, 0);
    }
  }
}

// The computer makes ordinary input requests. Difficulty changes the time it
// needs to notice an attack, the openings it leaves, and how often it defends.
const levels = [
  null,
  { interval: 0.21, reaction: 0.31, defend: 0.19, rest: 0.99, lead: 0.32, evade: 0.19 },
  { interval: 0.14, reaction: 0.23, defend: 0.43, rest: 0.5, lead: 0.22, evade: 0.45 },
  { interval: 0.09, reaction: 0.16, defend: 0.65, rest: 0.16, lead: 0.13, evade: 0.72 },
];
const styles = [
  // Kaien chains quick hits. Sumi flanks. Daigo walks in for heavy strikes.
  { distance: 1.56, orbit: 0.41, heavy: 0.19, kick: 0.14 },
  { distance: 1.32, orbit: 0.74, heavy: 0.16, kick: 0.25 },
  { distance: 1.37, orbit: 0.23, heavy: 0.51, kick: 0.23 },
  // Nagi pokes at the tip. Raito alternates chain and hook. Ayame counters.
  { distance: 2.29, orbit: 0.34, heavy: 0.23, kick: 0.48 },
  { distance: 2.36, orbit: 0.52, heavy: 0.43, kick: 0.31 },
  { distance: 1.58, orbit: 0.57, heavy: 0.18, kick: 0.37 },
];
function roll(m) {
  m.seed = (Math.imul(m.seed, 1664525) + 1013904223) >>> 0;
  return m.seed / 4294967296;
}

// Learn from attacks that actually started. Missed button presses and buffered
// commands are private. A predicted block can be baited by changing rhythm.
function observe(m) {
  const b = m.brain;
  if (b.intent && (!idle(m.fighters[1]) || m.winner !== null)) {
    // A jab that interrupts the step earns a genuine opening. In particular,
    // don't replace a canceled heavy with a different strike on recovery.
    if (m.fighters[1].action === 'hit') b.nextMove = 0.22 + levels[m.cpu].rest * 0.42;
    b.intent = '';
  }
  for (const e of m.events) {
    if (e.side !== 0) continue;
    if (!melee.has(e.action)) {
      if (e.type === 'attack' || e.type === 'warn') {
        b.anticipate = 0;
        b.lastMove = '';
      }
      continue;
    }
    if (e.type === 'attack') {
      const gap = m.time - b.lastAt;
      b.anticipate =
        e.action === b.lastMove && gap < 1.55 && roll(m) < levels[m.cpu].defend ? m.time + gap : 0;
      b.lastAt = m.time;
      b.lastMove = e.action;
      b.checked = false;
    } else if (e.defense === 'guard' || e.defense === 'dodge') {
      b.answerUntil = m.time + 0.5;
    }
  }
}

function think(m, dt) {
  const [t, f] = m.fighters,
    b = m.brain;
  const level = levels[m.cpu],
    style = styles[f.id];
  const d = dist(f, t),
    x = (t.x - f.x) / (d || 1),
    z = (t.z - f.z) / (d || 1);
  b.guardTime = t.autoReady || t.action === 'guard' ? b.guardTime + dt : 0;
  b.think -= dt;
  b.turn -= dt;
  b.nextMove -= dt;
  function go(approach, orbit, action = '', guard = false, hold = false) {
    b.steer = { autoGuard: true, x: approach * x - orbit * z, z: approach * z + orbit * x, guard };
    return { ...b.steer, action, hold };
  }
  function fire(action, hold = false) {
    const move = moves[action]?.[f.id] || { grab, star: castStar, super: superMove }[action];
    b.nextMove = move[1] + level.rest * (0.72 + roll(m) * 0.61);
    b.answerUntil = 0;
    return go(0, 0, action, false, hold);
  }
  // Step in before a grab or heavy. Committing means a retreat can make
  // the attack miss, and an interrupt during the step cancels it outright.
  function commit(action) {
    const lead = level.lead + roll(m) * 0.06;
    b.intent = action === 'skill' ? 'grab' : action;
    b.committed = action;
    b.fireAt = m.time + lead;
    event(m, f, 'intent', { action: b.intent, lead });
    return go(0.39, b.direction * 0.09);
  }
  if (b.intent) return m.time + EPS < b.fireAt ? b.steer : fire(b.committed);
  if (b.think > EPS) return b.steer;
  b.think = level.interval * (0.8 + roll(m) * 0.4);
  if (b.turn <= 0) {
    b.direction = roll(m) < 0.5 ? 1 : -1;
    b.turn = 0.85 + roll(m) * 1.3;
  }
  // At the rim, turn the sidestep back toward open ground.
  const tangent = f.z * x - f.x * z;
  if (Math.hypot(f.x, f.z) > RADIUS - 0.7 && Math.abs(tangent) > 0.5) b.direction = -Math.sign(tangent);
  const side = b.direction;
  const danger = m.warnings.find((w) => w.side === 0);
  if (danger && b.warning !== danger.uid && danger.age >= level.reaction + 0.07) {
    b.warning = danger.uid;
    if (inside(danger, f) && !f.dodgeCD && roll(m) < level.evade) {
      if (danger.type === 'cross') return go(-1, side, 'dodge');
      if (danger.type === 'circle') return go(-1, 0, 'dodge');
      if (danger.type === 'ring') return go(d > 2.8 ? -1 : 1, 0, 'dodge');
      return go(0, side, 'dodge');
    }
  }
  if (!idle(f)) {
    // Twin Sparks links only on clean contact, through the same interrupt
    // window that a second tap of Attack uses.
    if (
      f.id === 0 &&
      f.action === 'light' &&
      !f.follow &&
      f.connected &&
      f.clock >= 0.2 &&
      roll(m) < level.defend
    )
      return fire('light');
    return go(0, 0);
  }
  if (f.recast && owned(m, f, 'fox')?.range < 0.7 && roll(m) < 0.55) return go(0, 0, 'skill');
  if (f.id === 5) {
    const fan = owned(m, f, 'star');
    if (fan && !fan.reflected && fan.flight >= fan.fly && dist(fan, f) < 1.65 && roll(m) < level.defend)
      return fire('light');
  }

  // Only one reaction roll per visible windup. Fast jabs must be anticipated.
  if (!b.checked && melee.has(t.action) && !t.resolved && t.clock >= level.reaction) {
    b.checked = true;
    if (d < t.move[2] + 0.38 && roll(m) < level.defend) {
      if (f.id === 5 && f.energy >= 50 && t.action !== 'grab') return fire('skill');
      if (!f.dodgeCD && (t.action === 'grab' || roll(m) < (f.id === 1 ? 0.69 : 0.26)))
        return go(-1, side * 0.5, 'dodge');
      b.think = 0.26;
      return go(0, 0, '', true);
    }
  }
  if (b.anticipate && m.time - b.lastAt >= level.reaction && m.time >= b.anticipate - 0.2) {
    const until = b.anticipate - m.time;
    b.anticipate = 0;
    if (until > -0.08 && d < 2.5) {
      if (b.lastMove === 'grab' && !f.dodgeCD) return go(-1, side * 0.45, 'dodge');
      if (f.id === 5 && f.energy >= 50 && until < 0.16) return fire('skill');
      b.think = until + 0.23;
      return go(0, 0, '', true);
    }
  }
  // Give the block a normal recovery beat, then reply quickly to pressure.
  const answer = b.answerUntil - m.time;
  if (
    answer > 0 &&
    answer <= 0.5 - level.reaction &&
    b.nextMove <= 0 &&
    d <= light[f.id][2] + 0.13 &&
    roll(m) < level.defend
  )
    return fire('light');
  const guarded = b.guardTime > level.reaction + 0.11;
  const charging = f.superReady && m.time >= 21 + level.rest;
  const ideal =
    charging && f.id === 3 ? 2.45 : guarded || (f.charged && f.id === 4) ? 1.6 : style.distance;
  if (b.nextMove <= 0) {
    if (
      charging &&
      t.action !== 'hit' &&
      !danger &&
      (f.id !== 2 || d < 2.31) &&
      (f.id !== 3 || (d > 1.5 && d < 3.92)) &&
      (f.id !== 5 || d < 4.7) &&
      (m.time > 29 || roll(m) < 0.43)
    )
      return fire('super');
    if (guarded && !t.throwLock && d <= 2.14 && roll(m) < (f.id === 2 ? 0.81 : 0.54))
      return commit(f.id === 2 && f.energy >= 50 ? 'skill' : 'grab');
    if (f.energy >= 50 && f.id !== 5 && d < [4.6, 4.9, 2.44, 5.1, 5.38][f.id] && roll(m) < 0.54) {
      if (f.id === 2) return commit('skill');
      const pin = f.id === 4 && owned(m, f, 'pin');
      return fire('skill', !!pin && d > 2.8 && dist(pin, t) < 1.8 && roll(m) < 0.5);
    }
    if (!f.starCD && (d > 2.9 || (d > 1.65 && roll(m) < 0.23))) return fire('star');
    const choice = roll(m);
    const jab = light[f.id][2] + 0.16;
    const reach = heavy[f.id][2] + (f.id === 0 && f.charged ? 1.1 : 0.28);
    if (f.charged && f.id === 4 && d <= jab) return fire('light');
    if (d <= reach && (choice < style.heavy || d > jab || (f.id === 0 && f.charged)))
      return commit('heavy');
    if (d <= kick[f.id][2] + 0.13 && choice > 1 - style.kick) return fire('kick');
    if (d <= jab) return fire('light');
  }
  if (d > ideal + 0.26) return go(1, side * (d > 3 ? 0.12 : 0.27));
  if (d < ideal - 0.34) return go(-0.65, side * 0.32);
  if (b.nextMove > 0.32 && roll(m) < 0.15) {
    b.think = 0.33;
    return go(0, 0, '', true);
  }
  return go(0, side * style.orbit);
}

export function step(m, inputs = [], dt = 1 / 60) {
  m.events.length = 0;
  if (m.winner !== null) return;
  m.time += dt;
  if (Math.abs(m.time - Math.round(m.time)) < EPS) m.time = Math.round(m.time);
  if (!m.practice && m.time >= 20 - EPS && !m.ready) {
    m.time = Math.max(20, m.time);
    m.ready = true;
    for (const f of m.fighters) f.superReady = true;
    event(m, m.fighters[0], 'ready');
  }
  const [a, b] = m.fighters;
  const p0 = inputs[0] || {},
    p1 = m.cpu ? think(m, dt) : inputs[1] || {};
  updateFighter(m, a, b, p0, dt);
  updateFighter(m, b, a, p1, dt);
  separate(a, b);
  for (const f of [a, b]) {
    if (
      idle(f) ||
      f.action === 'dodge' ||
      f.action === 'hit' ||
      (melee.has(f.action) && f.clock <= f.move[0] * 0.52)
    )
      aim(f, m.fighters[1 - f.side]);
  }
  resolveWarnings(m, dt);
  // Earlier startup takes priority. A same-tick tie between strikes recoils both.
  const clash = (f) =>
    melee.has(f.action) &&
    !f.resolved &&
    f.clock + EPS >= f.move[0] &&
    inArc(f, m.fighters[1 - f.side], f.move[2], f.move[4]);
  if (clash(a) && clash(b) && !a.armor && !b.armor) {
    event(m, a, 'block', { defense: 'clash', x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, damage: 0 });
    for (const f of [a, b]) {
      f.resolved = true;
      push(f, -f.fx, -f.fz, 4.4);
    }
  } else {
    resolveAction(m, a, b);
    resolveAction(m, b, a);
  }
  tickObjects(m, dt);
  positionThrow(m);
  separate(a, b);
  for (const f of [a, b]) f.recast = canRecast(m, f);
  if (!m.practice && (!a.hp || !b.hp || m.time >= 60 - EPS)) {
    m.grip = null;
    if (m.time >= 60 - EPS) m.time = 60;
    m.winner = a.hp === b.hp ? 2 : a.hp > b.hp ? 0 : 1;
    for (const f of [a, b]) {
      change(f, m.winner === 2 ? 'idle' : m.winner === f.side ? 'win' : 'ko');
      f.progress = 1;
    }
    event(m, m.fighters[m.winner] || a, 'end', { winner: m.winner });
  }
  if (m.cpu) observe(m);
}
