// The ribbon is built from the two ends of the actual weapon, not projected
// onto the floor. All trails and impact accents share one dynamic draw call.
import * as T from 'three';
import { cast } from './data.js';

const tau = 2 * Math.PI;
const clamp = (v) => Math.max(0, Math.min(1, v));
const mix = (a, b, k) => a + (b - a) * k;
const color = (c) => new T.Color(c);
const white = color(0xfffdea),
  blue = color(0x70edff),
  gold = color(0xffc139),
  azure = color(0x188cff),
  indigo = color(0x0d2277);
const facets = [
  [0, 1],
  [0.73, 0.82],
  [1, 0.64],
  [0.92, 0.04],
  [0.74, -0.42],
  [0.43, -0.74],
  [0, -1],
  [-0.43, -0.74],
  [-0.74, -0.42],
  [-0.92, 0.04],
  [-1, 0.64],
  [-0.73, 0.82],
];
const colors = cast.map((f) => color(f.color));
const V = () => new T.Vector3();
const up = new T.Vector3(0, 1, 0);
const local = (out, p, U, u, V, v) => out.copy(p).addScaledVector(U, u).addScaledVector(V, v);

// The simulation stays at 60Hz. A contact borrows a few milliseconds from
// the next animation frame. Held keys and taps are kept during this interval.
export function hitStop(e) {
  if (e.type === 'perfect') return e.defense === 'dodge' ? 0.032 : 0.083;
  if (e.type === 'block') return e.action === 'heavy' ? 0.056 : 0.038;
  if (e.type === 'clash') return 0.116;
  if (e.type !== 'hit') return 0;
  if (e.throw) return 0.057;
  if (e.action === 'super') return 0.148;
  if (e.action === 'counter') return 0.108;
  if (e.action === 'star') return 0.018;
  if (e.action === 'heavy' || e.damage >= 60) return 0.094;
  return e.action === 'kick' ? 0.062 : 0.043;
}

function batch(scene) {
  const capacity = 12000;
  const geo = new T.BufferGeometry();
  const pos = new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage);
  const shade = new T.BufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  geo.setAttribute('color', shade);
  const material = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  });
  const surface = new T.Mesh(geo, material);
  surface.frustumCulled = false;
  surface.renderOrder = 19;
  scene.add(surface);
  let n = 0;
  function point(p, c, o) {
    pos.setXYZ(n, p.x, p.y, p.z);
    shade.setXYZW(n++, c.r, c.g, c.b, o);
  }
  // The four corners go around the perimeter. Each pair has its own tint.
  function strip(a, b, c, d, col, opacity, end = col, fade = opacity) {
    if (n + 6 > capacity) return;
    point(a, col, opacity);
    point(b, col, opacity);
    point(c, end, fade);
    point(c, end, fade);
    point(d, end, fade);
    point(a, col, opacity);
  }
  function draw() {
    geo.setDrawRange(0, n);
    surface.visible = n > 0;
    if (n)
      for (const a of [pos, shade]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, n * a.itemSize);
        a.needsUpdate = true;
      }
    n = 0;
  }
  return { strip, draw };
}

function ribbon() {
  const samples = Array.from({ length: 18 }, () => ({ base: V(), tip: V(), age: 1 }));
  let head = -1,
    action = '',
    last = 0;
  const a = V(),
    b = V(),
    c = V(),
    d = V();
  function clear() {
    head = -1;
    action = '';
    for (const item of samples) item.age = 1;
  }
  function render(strip, f, socket, dt, reduced) {
    const hard = f.action === 'heavy',
      kick = f.action === 'kick';
    const length = (hard ? 0.204 : kick ? 0.15 : 0.129) * (reduced ? 0.58 : 1);
    for (const item of samples) item.age += dt;
    if (socket.active) {
      if (action !== f.action || f.clock < last) clear();
      action = f.action;
      last = f.clock;
      const prev = samples[head];
      if (!prev || prev.tip.distanceToSquared(socket.tip) > 0.0008 || prev.age > 0.033) {
        head = (head + 1) % samples.length;
        const entry = samples[head];
        entry.tip.copy(socket.tip);
        entry.base.copy(socket.base);
        entry.age = 0;
      }
    }
    if (head < 0) return;
    const col = colors[f.id];
    for (let i = 1; i < samples.length; i++) {
      const x = samples[(head + samples.length - i) % samples.length],
        y = samples[(head + samples.length + 1 - i) % samples.length];
      if (y.age >= length || x.age > 0.3) break;
      const old = (1 - clamp(x.age / length)) ** 1.25,
        recent = (1 - clamp(y.age / length)) ** 1.25;
      // Never connect two distant locations with a spurious slash after a warp.
      if (x.tip.distanceToSquared(y.tip) > 4) continue;
      const power = (reduced ? 0.52 : 1) * (f.action === 'star' ? 0.55 : 1);
      a.lerpVectors(x.base, x.tip, 0.08 + 0.67 * (1 - old));
      b.lerpVectors(y.base, y.tip, 0.08 + 0.67 * (1 - recent));
      strip(x.tip, y.tip, b, a, col, power * 0.75 * recent, col, 0);
      c.lerpVectors(x.tip, x.base, 0.064 * old);
      d.lerpVectors(y.tip, y.base, 0.064 * recent);
      strip(x.tip, y.tip, d, c, white, power * recent, col, power * 0.82 * recent);
      a.lerpVectors(x.tip, x.base, -0.12 * old);
      b.lerpVectors(y.tip, y.base, -0.12 * recent);
      strip(x.tip, y.tip, b, a, col, 0.58 * power * recent, col, 0);
    }
  }
  return { render, clear };
}

export function makeActionFX(scene) {
  const { strip, draw } = batch(scene);
  const trails = [ribbon(), ribbon(), ribbon(), ribbon()];
  const right = V(),
    vertical = V(),
    face = V(),
    forward = V();
  const a = V(),
    b = V(),
    c = V(),
    d = V(),
    o = V(),
    q = V(),
    u = V(),
    v = V();
  const hits = [];
  const grounded = [true, true];
  function clear() {
    hits.length = 0;
    grounded.fill(true);
    for (const trail of trails) trail.clear();
    draw();
  }
  function event(e) {
    if (!['hit', 'perfect', 'block', 'catch', 'clash'].includes(e.type)) return;
    const defense = e.type === 'block' || e.type === 'perfect';
    const strong =
      e.action === 'heavy' || e.action === 'super' || e.type === 'clash' || e.throw || e.damage >= 60;
    const ultimate = e.type === 'clash' || (e.type === 'hit' && e.action === 'super');
    const life = ultimate ? 0.56 : defense ? 0.36 : strong ? 0.42 : 0.28;
    hits.push({ e, defense, strong, ultimate, age: 0, life, origin: V() });
    if (hits.length > 10) hits.shift();
  }
  // Narrow tapered diamonds and open rings, laid out on a world-space plane.
  function line(p, x, y, dx, dy, w, col, alpha, axisX = right, axisY = vertical) {
    const k = w / (Math.hypot(dx, dy) || 1);
    local(a, p, axisX, x, axisY, y);
    local(b, p, axisX, x + dx * 0.24 - dy * k, axisY, y + dy * 0.24 + dx * k);
    local(c, p, axisX, x + dx, axisY, y + dy);
    local(d, p, axisX, x + dx * 0.24 + dy * k, axisY, y + dy * 0.24 - dx * k);
    strip(a, b, c, d, col, alpha);
  }
  function arc(p, X, Y, rx, ry, start, end, w, col, alpha, count = 19) {
    for (let i = 0; i <= count; i++) {
      const t = i / count,
        angle = mix(start, end, t);
      const thickness = w * Math.sin(t * Math.PI);
      const x = Math.cos(angle),
        y = Math.sin(angle);
      local(c, p, X, rx * x, Y, ry * y);
      local(d, p, X, (rx - thickness) * x, Y, (ry - thickness) * y);
      if (i) strip(a, c, d, b, col, alpha);
      a.copy(c);
      b.copy(d);
    }
  }
  // The crest bows toward the incoming weapon. Its flank stays broad enough
  // to read from the side as the camera rotates into the depth axis.
  function guard(f, other, contact, reduced) {
    const age = contact?.age ?? 1;
    const perfect = contact?.e.type === 'perfect';
    const rim = perfect ? gold : blue;
    const impulse = clamp(1 - age / 0.29);
    const opacity = contact?.e.automatic ? clamp((f.blockTime ?? 0) / 0.1) : 1;
    if (!opacity) return;
    const response = reduced ? 0 : Math.sin(23 * age) * impulse;
    forward.set(f.fx, 0, f.fz);
    const side = forward.dot(right);
    // The tighter the spacing the closer to the arm the shield comes.
    const gap = Math.hypot(f.x - other.x, f.z - other.z);
    const reach = Math.min(other.action === 'guard' ? 0.29 * gap : 0.36 * gap, 0.68);
    const width = 0.49 - 0.21 * Math.abs(side);
    const scale = 1 + 0.11 * response;
    o.set(f.x, 1.44, f.z)
      .addScaledVector(forward, reach - 0.065 * response)
      .addScaledVector(face, 0.4);
    u.copy(right)
      .multiplyScalar(width * scale)
      .addScaledVector(face, -0.18 * side);
    v.copy(up).multiplyScalar(0.55 * scale);
    q.copy(o).addScaledVector(forward, 0.087).addScaledVector(face, 0.08);
    if (contact && !contact.placed) {
      contact.origin.copy(q).addScaledVector(face, 0.24);
      contact.placed = true;
    }
    for (let i = 0; i < facets.length; i++) {
      const [x, y] = facets[i],
        [nx, ny] = facets[(i + 1) % facets.length];
      local(a, o, u, x, v, y);
      local(b, o, u, nx, v, ny);
      strip(a, b, q, q, i % 2 ? azure : indigo, opacity * (0.31 + 0.23 * impulse), rim, opacity * 0.12);
      // Inner bezel and white glints on the bevel.
      c.lerpVectors(b, q, 0.089);
      d.lerpVectors(a, q, 0.089);
      strip(a, b, c, d, rim, opacity * 0.95, azure, opacity * 0.63);
      if (i % 3 !== 1) {
        c.lerpVectors(b, q, 0.029);
        d.lerpVectors(a, q, 0.029);
        strip(a, b, c, d, white, opacity * 0.96);
      }
      c.lerpVectors(b, q, 0.174);
      d.lerpVectors(a, q, 0.174);
      a.lerp(q, 0.14);
      b.lerp(q, 0.14);
      strip(a, b, c, d, rim, opacity * 0.8);
    }
    // The central lozenge follows the defender's forearms, even on a push.
    line(q, -0.02, -0.38, 0, 0.79, 0.31, rim, opacity * 0.97, u, v);
    line(q, -0.02, -0.18, 0, 0.43, 0.16, indigo, opacity * 0.94, u, v);
    for (const dir of [-1, 1])
      line(q, 0.1 * dir, -0.04, 0.52 * dir, 0.32, 0.088, white, opacity * 0.82, u, v);
  }
  function deflect(hit, reduced) {
    const { e, age, life, origin } = hit;
    const t = clamp(age / life),
      fade = 1 - t;
    const perfect = e.type === 'perfect';
    const col = perfect ? gold : blue;
    const dir = right.x * e.fx + right.z * e.fz < 0 ? 1 : -1;
    if (!hit.placed) {
      // The burst leaves the shield and hangs in space as the body recoils.
      origin.set(e.x, 1.44, e.z).addScaledVector(face, 0.72);
      origin.x -= e.fx * 0.59;
      origin.z -= e.fz * 0.59;
      hit.placed = true;
    }
    const radius = 0.15 + (1 - fade ** 3) * (perfect ? 0.84 : 0.64) * (reduced ? 0.65 : 1);
    arc(origin, right, vertical, radius * 0.69, radius, -1.8, 1.8, 0.044, col, fade);
    arc(origin, right, vertical, radius * 0.69, radius, 1.65, 4.63, 0.054, white, fade);
    if (perfect && !reduced)
      arc(origin, right, vertical, radius * 0.9, radius * 1.23, 0.3, 5.8, 0.043, blue, fade);
    // Shards bounce back into the attack, leaving the defender visible.
    const shards = reduced ? 4 : perfect ? 14 : 9;
    for (let j = 0; j < shards; j++) {
      const angle = 2.75 * (j / (shards - 1) - 0.5);
      const x = dir * Math.cos(angle),
        y = Math.sin(angle);
      const reach = (reduced ? 0.48 : 1) * (0.61 + 0.36 * Math.cos(j * 4));
      const travel = (1 - fade * fade) * reach;
      const length = (perfect ? 0.48 : 0.31) * reach * fade;
      line(
        origin,
        x * travel,
        y * travel - t * t * 0.42,
        x * length,
        y * length,
        0.048 * fade,
        j % 2 ? col : white,
        fade,
      );
    }
    const flash = clamp(1 - t * 2.7);
    if (flash > 0) {
      line(origin, -0.14 * dir, 0, 0.62 * dir, 0, 0.085, col, flash);
      line(origin, 0, -0.22, 0, 0.7, 0.062, white, flash);
    }
  }
  function shock(hit, reduced) {
    const { e, age, life, origin, ultimate } = hit;
    const t = clamp(age / life),
      fade = 1 - t;
    const col = colors[e.id];
    const scale = ultimate ? 1.5 : e.throw ? 0.86 : 1;
    // A compression ring on the ground gives the contact a sense of mass.
    o.set(e.x, 0.06, e.z);
    u.set(-right.z, 0, right.x);
    const radius = (0.15 + 1.12 * (1 - fade ** 3)) * scale;
    if (!reduced)
      for (let i = 0; i < 4; i++) {
        const start = (i * tau) / 4 + 0.28 * t;
        arc(o, right, u, radius, radius, start, start + 1.46, 0.105 * fade, col, 0.88 * fade, 12);
        if (ultimate)
          arc(
            o,
            right,
            u,
            radius * 0.77,
            radius * 0.77,
            start + 0.28,
            start + 1.67,
            0.053,
            white,
            fade,
            12,
          );
      }
    if (reduced || e.throw) return;
    // Draw through the hit along the attack axis. Restrict the vertical
    // spread so a distant fighter's eyes stay readable during hit stop.
    const dir = right.x * e.fx + right.z * e.fz < 0 ? -1 : 1;
    const count = ultimate ? 10 : 6;
    for (let j = 0; j < count; j++) {
      const r = (j % 2 ? 1 : -1) * (0.046 + j * 0.046);
      const x = dir * (1 - fade * fade) * scale * (0.6 + 0.39 * Math.cos(5 * j));
      const length = dir * scale * fade * (0.84 + 0.33 * Math.cos(2.37 * j));
      const h = r * (0.74 + t);
      line(origin, x, h, length, r * 0.58, 0.032 * fade, col, 0.86 * fade);
      line(origin, x, h, length * 0.85, r * 0.49, 0.012 * fade, white, fade);
    }
    if (ultimate) {
      const r = scale * (0.25 + 0.71 * (1 - fade ** 2));
      for (let j = 0; j < 3; j++) {
        const a = (j * tau) / 3 + t;
        arc(origin, right, vertical, r, r * 0.85, a, a + 1.86, 0.057, col, fade, 15);
      }
    }
  }
  function burst(hit, reduced, models) {
    const { e, age, life, strong, defense, origin } = hit;
    const t = clamp(age / life),
      fade = 1 - t;
    if (defense && e.defense === 'guard') return deflect(hit, reduced);
    if (defense && e.defense === 'dodge') {
      // An escape has no point of impact. Leave a pale after-image.
      const r = 0.33 + 0.43 * t;
      o.set(e.x, 1.2, e.z).addScaledVector(face, 0.22);
      for (const sign of [-1, 1]) {
        const angle = sign > 0 ? -0.85 : Math.PI - 0.85;
        arc(o, right, vertical, r * 0.63, r, angle, angle + 1.75, 0.043, blue, fade);
      }
      return;
    }
    const col = defense ? gold : colors[e.id];
    const grab = e.type === 'catch';
    const size = (reduced ? 0.6 : 1) * (grab ? 0.45 : hit.ultimate ? 1.48 : strong ? 1.17 : 0.86);
    if (!hit.placed) {
      let y = e.throw ? 1.74 : e.action === 'star' ? 1.08 : 1.46;
      const socket = models[e.side].trails[0];
      if (socket.active) {
        // Use the leading foot (or Raito's knee) for kicks. For a long
        // blade, find where its edge reaches the opponent's front.
        const { tip, base } = socket;
        if (e.action === 'kick') y = tip.y;
        if (e.action === 'heavy' || e.action === 'light') {
          const len = (tip.x - base.x) * e.fx + (tip.z - base.z) * e.fz;
          const along = (e.x - base.x) * e.fx + (e.z - base.z) * e.fz - 0.18;
          const t = Math.abs(len) < 0.035 ? 0.78 : clamp(along / len);
          y = Math.min(1.73, Math.max(1.03, mix(base.y, tip.y, t)));
        }
      }
      // The visible edge of the target faces the attack. Draw just forward
      // of that surface so a weapon cannot entirely hide its own hit spark.
      origin.set(e.x, y, e.z).addScaledVector(face, 0.39);
      if (!e.throw) {
        origin.x -= e.fx * 0.18;
        origin.z -= e.fz * 0.18;
      }
      hit.placed = true;
    }
    if (strong && !defense) shock(hit, reduced);
    const rad = size * (0.105 + 0.46 * (1 - fade ** 3));
    const core = clamp(1 - t * 2.28);
    const dir = right.x * e.fx + right.z * e.fz < 0 ? -1 : 1;
    const lead = (e.action === 'kick' ? 0.54 : e.action === 'heavy' ? -0.62 : 0.12) * dir;
    if (!reduced) {
      arc(origin, right, vertical, rad, rad, lead + 0.24, lead + 2.86, 0.033, col, fade * 0.95);
      arc(origin, right, vertical, rad, rad, lead + 3.18, lead + 5.8, 0.057, col, fade * 0.92);
    }
    const total = reduced ? 5 : strong ? 18 : 11;
    for (let j = 0; j < total; j++) {
      const angle = lead + j * 2.39996;
      const x = Math.cos(angle),
        y = Math.sin(angle);
      const k = 0.56 + 0.4 * Math.sin(j * 2.27 + 1.4);
      const range = (0.26 + 0.8 * k) * size;
      const p = (1 - fade ** 2) * range + 0.026;
      const len = range * (0.12 + 0.55 * fade) * fade;
      const width = size * (j % 3 ? 0.018 : 0.033) * fade;
      const tail = t * t * 0.39;
      line(origin, x * p, y * p - tail, x * len, y * len, width, j % 3 ? col : white, fade);
      if (j % 2 === 0)
        line(origin, x * p, y * p - tail, x * len * 0.94, y * len * 0.94, width * 0.44, white, fade);
    }
    if (core <= 0) return;
    const scale = size * (0.75 + 0.25 * core);
    for (let j = 0; j < 8; j++) {
      const angle = lead + (j * Math.PI) / 4;
      const len = (j % 2 === 0 ? 0.44 : 0.24) * scale * (0.4 + 0.6 * core);
      const dx = Math.cos(angle) * len,
        dy = Math.sin(angle) * len;
      line(origin, -dx * 0.2, -dy * 0.2, dx * 1.25, dy * 1.25, 0.082 * scale, col, core);
      line(origin, -dx * 0.17, -dy * 0.17, dx, dy, 0.042 * scale, white, Math.sqrt(core));
    }
  }
  // Give a foreshortened swing a readable silhouette too. Sweep highlights
  // use the same attack clock and reach as the weapon. They never deal damage.
  function accent(f, reduced, socket) {
    const hard = f.action === 'heavy',
      kick = f.action === 'kick';
    if (!hard && !kick && f.action !== 'light') return;
    const delta = f.clock - f.move[0];
    const start = hard ? 0.148 : 0.078,
      tail = hard ? 0.254 : 0.18;
    if (delta < -start || delta > tail) return;
    const reveal = clamp((delta + start) / (start + 0.03));
    const fade = 1 - clamp((delta - 0.022) / (tail - 0.022));
    const opacity = (reduced ? 0.31 : 0.91) * fade;
    const reach = Math.min(2.8, f.move[2]) * (kick ? 0.9 : f.id === 3 ? 1 : 0.92);
    const col = colors[f.id];
    o.set(f.x, 0, f.z).addScaledVector(face, 0.16);
    // Fists and jabs drive straight ahead. The sickle's weight crackles
    // along the thrown chain while the naginata leaves a narrow ice glint.
    if (!kick && (f.id === 2 || (!hard && f.id === 3) || (hard && f.id === 4))) {
      const y = f.id === 2 ? 1.56 : 1.43;
      const x = reach * reveal;
      local(q, o, forward, x, up, y);
      for (let j = 0; j < 6; j++) {
        const h = (j % 2 ? 1 : -1) * (0.068 + j * 0.048);
        line(
          q,
          -x * 0.67,
          h,
          x * (0.79 - j * 0.037),
          -h * 0.39,
          0.049,
          col,
          opacity * 0.8,
          forward,
          up,
        );
        line(q, -x * 0.59, h, x * (0.71 - j * 0.037), -h * 0.39, 0.013, white, opacity, forward, up);
      }
      if (f.id === 2) {
        for (let j = 0; j < 3; j++) {
          local(q, o, forward, x * (0.58 + j * 0.18), up, y);
          arc(q, right, vertical, 0.13 + j * 0.027, 0.42 - j * 0.064, 0.48, 5.47, 0.036, col, opacity);
        }
      }
      return;
    }
    // Offset the second cutting edge for paired kunai and twin fans.
    const count = !kick && (f.id === 1 || f.id === 5) ? 2 : 1;
    for (let j = 0; j < count; j++) {
      const down = kick ? f.id === 2 : hard ? f.id !== 1 || j === 1 : j === 1;
      const depth = kick
        ? socket.active
          ? Math.max(0.38, socket.tip.y - 0.19)
          : 0.84
        : hard
          ? 1.56
          : 0.88;
      const bottom = kick ? 0.19 : hard ? 0.93 : 1.05;
      const y0 = bottom + (down ? depth : 0),
        endY = bottom + (down ? 0 : depth);
      const lead = 0.35 * clamp(delta / tail);
      const offset = j * (f.id === 5 ? 0.19 : 0.05);
      const extent = clamp(reveal * 1.16 - j * 0.12);
      const width = (kick ? 0.135 : hard ? 0.245 : 0.126) * fade;
      const N = 24;
      const position = (out, t, bias) => {
        const rise = down ? t : 1 - t;
        const h = down ? t * t : 1 - (1 - t) ** 1.8;
        const x = (0.16 + 0.87 * Math.sin(t * 1.7)) * reach;
        const y = mix(y0, endY, h) - offset;
        local(out, o, forward, x - bias * (0.38 + 0.62 * t), up, y - bias * (0.98 - rise * 1.2));
        out.addScaledVector(face, 0.11 * Math.sin(Math.PI * t));
      };
      if (extent <= lead) continue;
      for (let layer = 0; layer < (reduced ? 2 : 4); layer++) {
        for (let k = 0; k <= N; k++) {
          const s = k / N,
            t = mix(lead, extent, s);
          const taper = Math.sin(s * Math.PI) ** 0.74;
          const w = width * taper;
          const outside = layer === 2 ? -0.061 : layer === 3 ? -0.001 : layer === 1 ? -0.012 : 0;
          const inside =
            outside + w * (layer === 0 ? 1.55 : layer === 1 ? 0.36 : layer === 2 ? 0.085 : -0.45);
          position(c, t, outside);
          position(d, t, inside);
          if (k) {
            if (layer === 0) strip(a, c, d, b, col, opacity * 0.91, col, 0);
            if (layer === 1) strip(a, c, d, b, white, opacity, col, opacity * 0.84);
            if (layer === 2) strip(a, c, d, b, col, opacity * 0.9);
            if (layer === 3) strip(a, c, d, b, col, opacity * 0.65, col, 0);
          }
          a.copy(c);
          b.copy(d);
        }
      }
    }
  }
  function wake(f, reduced) {
    const t = clamp(f.progress * 1.15),
      col = colors[f.id];
    const len = Math.min(1.8, Math.hypot(f.x - f.startX, f.z - f.startZ));
    if (len < 0.1 || reduced) return;
    o.set(f.x, 0.04, f.z);
    u.set(-f.dx, 0, -f.dz);
    v.set(f.dz, 0, -f.dx);
    for (let i = 0; i < 8; i++) {
      const spread = (i % 2 ? 1 : -1) * (0.075 + i * 0.041);
      const x = Math.min(len, 0.12 + i * 0.025);
      const y = 0.14 + i * 0.19;
      local(q, o, v, spread, face, 0.21);
      line(
        q,
        x,
        y,
        len * (0.6 + 0.36 * Math.cos(i * 3.8)),
        0.13,
        0.018,
        i % 3 ? col : white,
        (1 - t) * 0.97,
        u,
        up,
      );
    }
  }
  function landing(f, age) {
    o.set(f.x, 0.051, f.z);
    const r = 0.25 + age * 2;
    for (let i = 0; i < 4; i++)
      arc(
        o,
        right,
        u.set(-right.z, 0, right.x),
        r,
        r,
        i * 1.57,
        i * 1.57 + 1.42,
        0.07,
        gold,
        0.76 * (1 - age / 0.32),
      );
  }
  function update(actors, models, camera, clock, dt, reduced) {
    right.setFromMatrixColumn(camera.matrixWorld, 0);
    vertical.setFromMatrixColumn(camera.matrixWorld, 1);
    face.setFromMatrixColumn(camera.matrixWorld, 2);
    for (const [i, f] of actors.entries()) {
      forward.set(f.fx, 0, f.fz);

      const pair = models[i].sampleTrails();
      for (let j = 0; j < 2; j++) trails[i * 2 + j].render(strip, f, pair[j], dt, reduced);
      accent(f, reduced, pair[0]);

      if (f.action === 'dodge') wake(f, reduced);
      if (f.action === 'thrown' && f.progress < 0.8) grounded[i] = false;
      else if (!grounded[i]) {
        grounded[i] = true;
        if (!reduced) hits.push({ floor: true, age: 0, life: 0.32, x: f.x, z: f.z });
      }
    }
    // Draw both shields after both sets of slash trails so either player
    // can see the parry. The newest contact owns its side's crest.
    for (const f of actors) {
      if (f.action !== 'guard' && !(f.blockTime > 0)) continue;
      let contact;
      for (let i = hits.length - 1; i >= 0; i--) {
        const e = hits[i].e;
        if (e?.defense === 'guard' && e.side !== f.side) {
          contact = hits[i];
          break;
        }
      }
      guard(f, actors[1 - f.side], contact, reduced);
    }
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i];
      if (h.floor) landing(h, h.age);
      else burst(h, reduced, models);
      h.age += dt;
      if (h.age >= h.life) hits.splice(i, 1);
    }
    draw();
  }
  return { clear, event, update };
}
