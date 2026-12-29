// Render live combat objects in their simulation coordinates. The flight of a
// returning fan, the delayed pulse and the ends of a dash are read from the sim.
import * as T from 'three';
import { makeFighter } from './fighters.js';

const { sin, cos, PI } = Math,
  TAU = 2 * PI;
const palette = [0xff4314, 0xff358e, 0xffad28, 0x28dcff, 0xb863ff, 0x28ffb6];
const pearl = [0xffefa0, 0xffecfa, 0xfff1a5, 0xd2fcff, 0xf7dbff, 0xbaffdc];
const shade = [0xb22734, 0xadd8ff, 0xa44912, 0x1c64ff, 0x6822ff, 0x00aaa1];
const white = 0xfffef9,
  black = 0x171327,
  rose = 0xec1640,
  gold = 0xffc331;
const colors = new Map();
const sat = (v) => Math.min(1, Math.max(0, v));
const between = (a, b, u) => [
  a[0] + (b[0] - a[0]) * u,
  a[1] + (b[1] - a[1]) * u,
  a[2] + (b[2] - a[2]) * u,
];

// One dynamic draw for all opaque meshes, another for translucent telegraphs.
// Colors use linear interpolation and avoid external texture dependencies.
class Batch {
  count = 0;
  constructor(scene, transparent) {
    const geometry = new T.BufferGeometry();
    this.pos = new T.BufferAttribute(new Float32Array(12288 * 3), 3).setUsage(T.DynamicDrawUsage);
    this.col = new T.BufferAttribute(new Float32Array(12288 * 4), 4).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position', this.pos);
    geometry.setAttribute('color', this.col);
    const material = new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      transparent,
      depthWrite: !transparent,
    });
    material.forceSinglePass = true;
    this.mesh = new T.Mesh(geometry, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = transparent ? 3 : 0;
    scene.add(this.mesh);
    this.flush();
  }
  v(point, col, alpha = 1) {
    let linear = colors.get(col);
    if (!linear) {
      linear = new T.Color(col);
      colors.set(col, linear);
    }
    this.pos.setXYZ(this.count, point[0], point[1], point[2]);
    this.col.setXYZW(this.count++, linear.r, linear.g, linear.b, alpha);
  }
  tri(a, b, c, col, alpha = 1, tipAlpha = alpha) {
    if (this.count + 3 > this.pos.count) return;
    this.v(a, col, alpha);
    this.v(b, col, alpha);
    this.v(c, col, tipAlpha);
  }
  quad(a, b, c, d, col, alpha = 1) {
    this.tri(a, b, c, col, alpha);
    this.tri(a, c, d, col, alpha);
  }
  // A tapered ribbon normal to the projected travel direction. A path
  // crossing in depth still has a visible width when seen from the front.
  line(a, b, head, tail, col, alpha = 1) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1] - 0.24 * (b[2] - a[2]);
    const angle = Math.atan2(dy, dx),
      x = -sin(angle),
      y = cos(angle);
    const p = (v, w) => [v[0] + x * w, v[1] + y * w, v[2]];
    this.quad(p(a, head), p(b, tail), p(b, -tail), p(a, -head), col, alpha);
  }
  flush() {
    this.mesh.visible = this.count !== 0;
    this.mesh.geometry.setDrawRange(0, this.count);
    if (this.count)
      for (const a of [this.pos, this.col]) {
        a.clearUpdateRanges();
        a.addUpdateRange(0, this.count * a.itemSize);
        a.needsUpdate = true;
      }
    this.count = 0;
  }
  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
// Store only distinct simulation positions, so 60Hz and 120Hz displays
// produce equal-length trails. The last few samples survive contact.
function remember(paths, o) {
  let path = paths.get(o.uid);
  if (!path) {
    path = { id: o.id, points: [], last: -1, age: 0 };
    paths.set(o.uid, path);
  }
  if (path.last === o.age) return;
  path.last = o.age;
  const first = path.points[0];
  // Let the tail catch up when a fox has reached its destination.
  if (first && Math.hypot(o.x - first[0], o.z - first[2]) < 0.01) first[3] = o.age;
  else path.points.unshift([o.x, o.y, o.z, o.age]);
  while (path.points.length > 14 || o.age - path.points.at(-1)[3] > 0.19) path.points.pop();
}
function trail(b, path) {
  const { id, points, age } = path;
  const fade = sat(1 - age / 0.16);
  const width = id === 1 ? 0.104 : id === 2 ? 0.146 : 0.179;
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1],
      p = points[i];
    const head = width * sat(1 - (points[0][3] - a[3]) / 0.19),
      tail = width * sat(1 - (points[0][3] - p[3]) / 0.19);
    const alpha = (fade * head) / width;
    b.line(a, p, head * 1.37, tail * 1.37, shade[id], alpha * 0.72);
    b.line(a, p, head, tail, palette[id], alpha);
    b.line(a, p, head * 0.4, tail * 0.4, pearl[id], alpha);
    const flick = (point, s) => [point[0], point[1] + s * (0.21 + 0.08 * sin(point[3] * 31)), point[2]];
    if (id === 4) {
      const zig = (v) => [v[0], v[1] + 0.17 * sin(v[3] * 118), v[2]];
      b.line(zig(a), zig(p), 0.029, 0.024, white, alpha);
    } else if (id === 0 || id === 5) {
      for (const s of [-1, 1])
        b.line(flick(a, s), flick(p, s), head * 0.16, tail * 0.16, pearl[id], alpha);
    } else if (i % 3 === 0) {
      const tip = flick(p, i % 2 ? -1 : 1);
      if (id === 1) b.tri(p, between(p, a, 0.66), tip, white, alpha, 0.28 * alpha);
      else glint(b, tip, 0.183, pearl[id], alpha);
    }
  }
}
function ring(batch, center, outer, inner, col, opacity, segments = 40, segmentsOn = 1, phase = 0) {
  const pt = (a, r) => [center[0] + cos(a) * r, center[1], center[2] + sin(a) * r];
  for (let j = 0; j < segments; j++) {
    const a = (TAU * j) / segments + phase,
      b = a + (TAU * segmentsOn) / segments;
    if (inner <= 0.001) batch.tri(pt(a, outer), pt(b, outer), center, col, opacity);
    else batch.quad(pt(a, outer), pt(b, outer), pt(b, inner), pt(a, inner), col, opacity);
  }
}
function glint(batch, center, r, col, alpha) {
  for (let i = 0; i < 4; i++) {
    const a = i * PI * 0.5;
    const p = (x, y) => [
      center[0] + cos(a) * x + sin(a) * y,
      center[1] + sin(a) * x - cos(a) * y,
      center[2],
    ];
    batch.tri(p(0.1 * r, 0), p(-0.1 * r, 0), p(0, r), col, alpha, 0);
  }
}
function paperBird(b, o, t, reduced) {
  const flap = reduced ? 0.1 : sin(t * 23) * 0.147;
  const p = (x, y, z) => [o.x + o.fz * x + o.fx * z, o.y + y, o.z - o.fx * x + o.fz * z];
  for (let s of [-1, 1]) {
    const root = p(0.034 * s, 0.041, -0.05),
      tail = p(0.11 * s, 0.11, -0.227),
      nose = p(0, 0.034, 0.204);
    const tip = p(0.339 * s, 0.066 + flap, -0.105),
      edge = p(0.215 * s, 0.034 + flap * 0.64, -0.114);
    b.tri(nose, root, tip, white);
    b.tri(tip, root, edge, 0xff4593);
    b.tri(nose, p(0, -0.083, -0.066), root, 0xffd3ee);
    b.tri(root, p(0, -0.071, -0.073), tail, rose);
  }
}
function star(solid, glass, o, t, reduced) {
  const { x, y, z, id } = o,
    spin = reduced ? 0.61 : t * (id === 5 ? 10 : 15);
  const cw = pearl[id],
    tone = palette[id],
    deep = shade[id];
  const radius = [0.409, 0.334, 0.401, 0.422, 0.427, 0.45][id];
  const n = [4, 4, 6, 6, 3, 5][id];
  const pitch = id === 2 ? 0.33 : id === 5 ? 0.629 : 1.067;
  const pt = (a, r, e = 0) => [
    x + r * cos(a),
    y + r * sin(a) * sin(pitch) + e * cos(pitch),
    z + r * sin(a) * cos(pitch) - e * sin(pitch),
  ];
  if (id === 1) paperBird(solid, o, t, reduced);
  else {
    for (let i = 0; i < n; i++) {
      const da = TAU / n,
        angle = i * da + spin;
      const point = (u, v, d = 0) => pt(angle + da * u, radius * v, d);
      const left = point(-0.5, 0.419),
        right = point(0.5, 0.419),
        tip = point(id === 5 ? 0.426 : 0.054, 1);
      const center = point(0, 0.42, 0.038),
        core = point(0, 0.07, 0.065);
      solid.tri(left, right, core, cw);
      if (id === 2) {
        const a = point(-0.296, 0.956),
          b = point(0.29, 0.956);
        solid.quad(left, a, b, right, tone);
        solid.tri(a, b, center, cw);
        solid.tri(left, center, right, deep);
      } else if (id === 4) {
        const a = point(-0.252, 0.591),
          b = point(0.065, 0.609),
          c = point(-0.068, 0.417);
        solid.tri(left, a, core, cw);
        solid.tri(a, c, tip, tone);
        solid.tri(c, tip, b, cw);
        solid.tri(c, right, b, deep);
      } else if (id === 5) {
        const pivot = point(-0.017, 0.69),
          bend = point(0.45, 0.748);
        solid.tri(left, center, pivot, tone);
        solid.quad(pivot, tip, bend, center, cw);
        solid.tri(center, bend, right, deep);
        solid.tri(bend, right, point(0.44, 0.604), gold);
      } else {
        solid.tri(left, center, tip, cw);
        solid.tri(center, right, tip, tone);
        if (id === 3) {
          solid.tri(point(0, 0.482), point(0, 0.674), point(0.26, 0.781), white);
          solid.tri(point(0, 0.482), point(0, 0.674), point(-0.26, 0.781), white);
        }
      }
      solid.tri(left, right, pt(0, 0, -0.061), deep);
      solid.tri(point(-0.5, 0.261, 0.065), point(0.5, 0.261, 0.065), pt(0, 0, 0.072), black);
      solid.tri(point(-0.5, 0.119, 0.075), point(0.5, 0.119, 0.075), pt(0, 0, 0.081), white);
    }
  }
  if (id !== 1) {
    for (let i = 0; i < 22; i++) {
      const a = spin * 0.64 + (i * TAU) / 22,
        b = a + TAU / 22;
      glass.quad(
        pt(a, radius * 0.64),
        pt(b, radius * 0.64),
        pt(b, radius * 0.97),
        pt(a, radius * 0.97),
        deep,
        0.35,
      );
      if (i % 11 < 7)
        glass.quad(
          pt(a, radius * 0.93),
          pt(b, radius * 0.93),
          pt(b, radius * 1.04),
          pt(a, radius * 1.04),
          cw,
          0.93,
        );
    }
  }
  glint(glass, [x, y, z + 0.056], radius * 1.49, cw, 0.64);
  ring(glass, [x, 0.032, z], radius * 0.88, 0, tone, 0.53, 12);
}

function fox(solid, glass, o, t, reduced) {
  const hop = reduced ? 0 : sin(o.age * 14) * 0.091;
  const p = (x, y, z) => [
    o.x + (x * o.fz + z * o.fx) * 1.23,
    o.y + 0.04 + y * 1.21,
    o.z + (z * o.fz - x * o.fx) * 1.23,
  ];
  const muzzle = p(0, 0.004, 0.528),
    top = p(0, 0.286, 0.28),
    chin = p(0, -0.027, 0.267),
    fore = p(0, 0.133, 0.192),
    rear = p(0, 0.097, -0.179);
  const fold = o.folding ? 0.203 : 0;
  for (let s of [-1, 1]) {
    const corner = p(s * 0.213, 0.173, 0.261),
      ear = p(s * 0.193, 0.499 - fold, 0.226 - fold);
    const cheek = p(s * 0.181, 0.014, 0.279),
      inner = p(s * 0.041, 0.21, 0.34);
    solid.tri(muzzle, corner, top, white);
    solid.tri(muzzle, corner, cheek, 0xffdae4);
    solid.tri(chin, cheek, muzzle, 0xf2b7d4);
    solid.tri(top, fore, corner, 0xe4cdec);
    solid.tri(inner, ear, corner, white);
    solid.tri(between(inner, ear, 0.43), ear, between(corner, ear, 0.43), rose);
    solid.tri(
      p(s * 0.063, 0.115, 0.455),
      p(s * 0.124, 0.173, 0.395),
      p(s * 0.111, 0.091, 0.392),
      black,
    );
    const neck = p(s * 0.149, -0.024, 0.166),
      flank = p(s * 0.146, -0.01, -0.158),
      belly = p(0, -0.136, -0.091);
    solid.quad(fore, neck, flank, rear, white);
    solid.tri(fore, corner, neck, rose);
    solid.tri(chin, cheek, neck, rose);
    solid.tri(neck, flank, belly, 0xfccade);
    solid.tri(neck, belly, p(s * 0.129, -0.253 + hop, 0.23 + s * hop), white);
    solid.tri(flank, belly, p(s * 0.096, -0.241 - hop, -0.229 - s * hop), 0xfaecff);
    const stem = p(0, 0.071, -0.25),
      tip = p(0, 0.477 + hop, -0.699),
      edge = p(s * 0.123, 0.206 + hop, -0.517);
    solid.tri(flank, stem, edge, 0xfccade);
    solid.tri(rear, stem, edge, white);
    solid.tri(stem, tip, edge, white);
    solid.tri(between(stem, tip, 0.62), tip, between(edge, tip, 0.47), rose);
  }
  solid.tri(p(0, -0.006, 0.562), p(0.052, 0.034, 0.523), p(-0.052, 0.034, 0.523), black);
  ring(glass, [o.x, 0.026, o.z], 0.475, 0.43, 0xff5698, 0.9, 24, 0.773, t * 0.67);
  ring(glass, [o.x, 0.022, o.z], 0.428, 0, 0xff5698, 0.23, 18);
  for (let i = 0; i < 4; i++) {
    const a = t * 3 + i * 1.576;
    glint(glass, p(sin(a) * 0.37, 0.14 + cos(a) * 0.146, -0.48 + sin(a) * 0.22), 0.137, white, 0.87);
  }
  // The folding animal marks the swap destination, even once stationary.
  if (o.folding) {
    ring(glass, [o.x, 0.057, o.z], 0.83, 0.75, white, 0.92, 16, 0.73, t * 1.85);
    for (let i = 0; i < 6; i++) {
      const a = t * 3 + (i * TAU) / 6;
      const q = (v, h) => p(0.57 * cos(a + v), h, 0.57 * sin(a + v));
      glass.tri(q(-0.3, -0.24), q(0.3, -0.24), q(0.14, 0.79), palette[1], 0.85, 0);
    }
  }
}
function area(solid, glass, o, t) {
  const { x, z, r, id, type } = o,
    col = palette[id],
    hi = pearl[id],
    deep = shade[id],
    center = [x, 0.036, z];
  const pulse = 0.5 + 0.5 * cos(t * (o.life < 0.46 ? 27 : 11));
  const alpha = o.triggered ? 0.35 : 1;
  ring(glass, center, r, 0, col, (0.28 + 0.18 * pulse) * alpha);
  ring(glass, center, r, r - 0.095, hi, alpha * 0.95);
  ring(glass, center, r - 0.071, r - 0.124, col, alpha * 0.971, 32, 0.677, t * 0.54);
  if (type === 'frost') {
    for (let k = 0; k < 6; k++) {
      const pt = (s, a) => [x + s * cos((k * TAU) / 6 + a), 0.046, z + s * sin((k * TAU) / 6 + a)];
      glass.tri(pt(0.147, -0.57), pt(0.147, 0.57), pt(r * 0.868, 0), hi, alpha * 0.821);
      for (let s of [-1, 1])
        glass.tri(pt(0.431, 0), pt(0.69, 0), pt(0.872, s * 0.272), hi, alpha * 0.71);
    }
  } else {
    const duration = type === 'pin' ? 3 : 0.38;
    ring(
      glass,
      center,
      (r - 0.128) * sat(o.life / duration),
      Math.max(0, (r - 0.128) * sat(o.life / duration) - 0.042),
      hi,
      0.9,
      28,
    );
    const pt = (a, s, h) => [x + s * cos(a), h, z + s * sin(a)];
    for (let j = 0; j < 5; j++) {
      const a = (j * TAU) / 5 + t * 2;
      solid.tri(
        pt(a - 0.62, 0.18, 0.097),
        pt(a + 0.62, 0.18, 0.097),
        pt(a, 0.026, 0.63 + pulse * 0.177),
        col,
      );
      solid.tri(
        pt(a - 0.73, 0.174, 0.139),
        pt(a - 0.57, 0.199, 0.142),
        pt(a, 0.05, 0.55 + pulse * 0.177),
        hi,
      );
      glass.tri(
        pt(a - 0.456, 0.252, 0.14),
        pt(a + 0.468, 0.251, 0.14),
        pt(a, 0.556, 0.88 + cos(t * 6 + j) * 0.234),
        deep,
        0.944,
        0,
      );
    }
    glint(glass, [x, 0.336, z + 0.135], 0.59, hi, 1);
  }
}
function trace(solid, glass, o, t) {
  const { x, z, x2, z2, r, id } = o,
    col = palette[id],
    hi = pearl[id];
  const dx = x2 - x,
    dz = z2 - z,
    l = Math.hypot(dx, dz) || 1;
  const pt = (u, v, h = 0.046) => [x + dx * u + (dz / l) * v, h, z + dz * u - (dx / l) * v];
  const alpha = id === 3 ? sat(o.life * 4) : 1;
  glass.quad(pt(0, r), pt(1, r), pt(1, -r), pt(0, -r), col, 0.473 * alpha);
  glass.quad(pt(0, 0.084), pt(1, 0.084), pt(1, -0.084), pt(0, -0.084), hi, 0.91 * alpha);
  // The simulation measures distance to the segment including both round ends.
  for (const s of [-1, 1]) {
    const end = (a, d) => pt((s + 1) / 2 + (s * d * sin(a)) / l, d * cos(a));
    for (let i = 0; i < 14; i++) {
      const a = (i * PI) / 14,
        b = ((i + 1) * PI) / 14;
      glass.tri(end(a, r), end(b, r), end(0, 0), col, 0.473 * alpha);
      glass.quad(end(a, r), end(b, r), end(b, r - 0.063), end(a, r - 0.063), hi, alpha);
    }
  }
  for (const s of [-1, 1]) {
    glass.quad(
      pt(0, s * r),
      pt(1, s * r),
      pt(1, s * (r - 0.059)),
      pt(0, s * (r - 0.059)),
      hi,
      0.948 * alpha,
    );
    for (let j = 0; j < 11; j++) {
      const u = (j + 0.5) / 11,
        ht = 0.303 + 0.28 * sin(j * 1.789 + s + t * 8);
      if (id === 0) {
        glass.tri(
          pt(u - 0.05, s * 0.106),
          pt(u + 0.039, s * 0.39),
          pt(u - 0.146, s * 0.087, 0.382 + ht),
          col,
          0.997,
          0,
        );
        glass.tri(
          pt(u - 0.06, s * 0.179),
          pt(u + 0.041, s * 0.16),
          pt(u - 0.091, s * 0.116, 0.13 + ht * 0.58),
          hi,
          0.96,
          0,
        );
      } else {
        const peak = pt(u - 0.086, s * r * 0.93, 0.21 + ht * 0.55);
        glass.tri(
          pt(u - 0.073, s * r),
          pt(u + 0.063, s * r),
          peak,
          shade[id],
          0.94 * alpha,
          0.41 * alpha,
        );
        glass.tri(pt(u, s * r * 0.68), pt(u + 0.063, s * r), peak, col, 0.72 * alpha, 0.95 * alpha);
        glass.tri(
          pt(u - 0.054, s * r),
          pt(u + 0.032, s * r),
          pt(u - 0.115, 0, 0.184 + ht * 0.189),
          hi,
          0.713 * alpha,
          0.208 * alpha,
        );
      }
    }
  }
}

// Skills use the live action clock. Keep the casting ribbons below the
// shoulders so contact with the opponent is visible through each effect.
function skill(b, f, other, pin, t) {
  const { id, clock, x, z, fx, fz } = f;
  const p = (s, h, d) => [x + s * fz + d * fx, h, z - s * fx + d * fz];
  const c = palette[id],
    hi = pearl[id];
  if (id === 0 || id === 3) {
    const fade = sat(clock / 0.12) * sat((0.59 - clock) / 0.16);
    const reach = Math.min(Math.hypot(x - f.startX, z - f.startZ), 1.94);
    for (const s of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const h = 0.41 + k * 0.32,
          w = s * (0.32 + 0.08 * k);
        const root = p(w, h, 0.18),
          end = p(w * 1.6, h - 0.2 + 0.11 * sin(11 * t + k), -reach * (1.16 - k * 0.22));
        b.line(root, end, 0.15, 0, c, 0.89 * fade);
        b.line(root, end, 0.056, 0, hi, fade);
      }
    }
    return;
  }
  if (id === 1) {
    const fade = sat((0.35 - clock) * 7);
    for (let i = 0; i < 8; i++) {
      const a = (i * TAU) / 8 + t * 4,
        h = 0.32 + sin(a) * 0.32;
      const paper = (u, d) => p(cos(a + u) * 0.38, h + u, 0.31 + clock * 3 + d);
      b.tri(paper(0, 0.19), paper(0.13, 0), paper(-0.13, -0.14), i % 2 ? hi : c, fade, 0.18 * fade);
    }
    return;
  }
  if (id === 2) {
    // Brass arcs describe the reverse throw around the actual grip pivot.
    const mid = f.holding ? 0.48 : 0,
      fade = sat((0.68 - clock) * 6);
    for (const s of [-1, 1]) {
      let last;
      for (let i = 0; i <= 14; i++) {
        const u = i / 14,
          a = 2.46 * u + t * 4;
        const q = p(s * 0.94 * cos(a), 0.34 + u * 0.79, mid + s * 0.94 * sin(a));
        if (last) {
          b.line(last, q, 0.15 * u, 0.15 * u, shade[id], 0.87 * fade);
          b.line(last, q, 0.071 * u, 0.071 * u, hi, fade);
        }
        last = q;
      }
    }
    return;
  }
  if (id === 4) {
    // The hook follows its original heading and retracts at contact. A
    // held command changes the destination to the planted Storm Pin.
    const anchor = f.reel && pin;
    const dist = Math.min(Math.hypot(other.x - x, other.z - z), f.move[2]);
    const end = anchor ? [pin.x, 0.37, pin.z] : p(0, 0.97, dist);
    const start = p(0.22, 1.14, 0.28);
    const u = sat(clock / 0.23) * sat((0.43 - clock) / 0.2);
    if (!u) return;
    const reach = between(start, end, u);
    let last = start;
    const parts = Math.max(3, Math.ceil((anchor ? 5 : dist) * u * 5));
    for (let i = 1; i <= parts; i++) {
      const s = i / parts,
        q = between(start, reach, s);
      q[1] += (0.15 * sin(PI * s) + 0.074 * sin(4.2 * i + t * 18)) * sin(PI * s);
      b.line(last, q, 0.107, 0.107, shade[4], 0.8);
      b.line(last, q, i % 2 ? 0.062 : 0.038, i % 2 ? 0.062 : 0.038, c);
      b.line(last, q, 0.022, 0.022, white);
      last = q;
    }
    glint(b, reach, 0.53, hi, 1);
    return;
  }
  // Ayame's two folding fans close into a wind shield during her parry.
  const fade = sat((0.43 - clock) * 10);
  for (const s of [-1, 1]) {
    const fan = (u, r) => {
      const a = u * 1.94 - 0.64 + 0.25 * sin(13 * t);
      return p(s * (0.09 + 0.53 * r * cos(a)), 0.76 + 0.72 * r * sin(a), 0.33 + r * 0.57 * cos(a));
    };
    for (let i = 0; i < 9; i++) {
      const a = i / 9,
        d = (i + 1) / 9;
      b.quad(fan(a, 0.14), fan(d, 0.14), fan(d, 1), fan(a, 1), i % 2 ? shade[id] : c, 0.56 * fade);
      b.quad(fan(a, 0.92), fan(d, 0.92), fan(d, 1), fan(a, 1), hi, 0.98 * fade);
    }
  }
}

// Detached beats survive the frame in which their simulation object is
// consumed (a gong bounce, a mine bursting, a swap or a successful parry).
function beat(b, e, u, reduced) {
  const { x, z, id } = e,
    c = palette[id],
    hi = pearl[id],
    fade = 1 - u * u;
  const reach = e.r ?? 0.86;
  const r = reach * (reduced ? 0.88 : 0.25 + 0.75 * (1 - (1 - u) ** 3));
  const center = [x, 0.061, z];
  ring(b, center, r, Math.max(0, r - 0.093), hi, 0.98 * fade, 32);
  ring(b, center, r * 0.87, 0, c, 0.39 * fade, 24);
  const h = e.type === 'swap' ? 1.46 : e.type === 'counter' ? 1.26 : 0.77;
  if (e.from && !reduced) {
    const start = [e.from.x, 0.67, e.from.z],
      end = [x, 0.68, z];
    let prev = start;
    for (let i = 1; i <= 16; i++) {
      const s = i / 16,
        q = between(start, end, s);
      q[1] += sin(PI * s) * (0.42 + 0.11 * sin(i * (id === 4 ? 4 : 1) + u * 6));
      b.line(prev, q, 0.13, 0.13, c, fade * 0.73);
      b.line(prev, q, 0.038, 0.038, hi, fade);
      prev = q;
    }
  }
  for (let i = 0; i < 12; i++) {
    const a = (i * TAU) / 12;
    const p = (angle, k, y) => [x + r * k * cos(a + angle), y, z + r * k * sin(a + angle)];
    const shift = reduced ? 0 : u * 0.74;
    const peak = p(shift, 0.79, h * (0.75 + 0.25 * sin(7 * i)) * (reduced ? 0.68 : 1 - u * 0.43));
    b.tri(p(-0.21, 0.77, 0.07), p(0.18, 0.77, 0.07), peak, c, fade, 0);
    b.line(p(0, 0.68, 0.09), peak, 0.034, 0.007, hi, fade);
  }
}

function echo(scene, side) {
  const copy = makeFighter(1, side);
  const mat = new T.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    color: 0xff95c7,
  });
  copy.root.traverse((n) => {
    if (n.isMesh) n.material = mat;
  });
  scene.add(copy.root);
  return {
    update(o, t, dt) {
      copy.root.position.set(o.x, 0, o.z);
      copy.root.rotation.y = Math.atan2(o.fx, o.fz);
      copy.pose({ ...o, progress: sat(o.age / 0.57) }, t, dt);
      mat.opacity = 0.63 * sat(o.life * 4);
    },
    dispose() {
      copy.root.removeFromParent();
      copy.dispose();
      mat.dispose();
    },
  };
}

export function makeProjectiles(scene) {
  const solid = new Batch(scene, false),
    glass = new Batch(scene, true);
  const echoes = new Map(),
    flight = new Map();
  const beats = [];
  function event(e) {
    if (!['swap', 'counter', 'burst'].includes(e.type)) return;
    const last = beats.at(-1);
    // Swaps emit paired departure and arrival events on the same tick.
    const from =
      e.type === 'swap' && last?.age === 0 && last.e.type === 'swap' && last.e.side === e.side
        ? last.e
        : null;
    beats.push({ e: { ...e, from }, age: 0 });
  }
  function update(match, t, dt, reduced = false) {
    const seen = new Set();
    const phase = reduced ? 0 : t;
    for (const f of match.fighters) {
      if (f.action !== 'skill') continue;
      const pin = f.id === 4 && match.objects.find((o) => o.type === 'pin' && o.side === f.side);
      skill(glass, f, match.fighters[1 - f.side], pin, phase);
    }
    for (const o of match.objects) {
      seen.add(o.uid);
      if (o.type === 'star') {
        if (!reduced) remember(flight, o);
        star(solid, glass, o, phase, reduced);
      } else if (o.type === 'fox') {
        if (!reduced) remember(flight, o);
        fox(solid, glass, o, phase, reduced);
      } else if (o.type === 'ice' || o.type === 'fire') trace(solid, glass, o, phase);
      else if (o.type === 'copy') {
        if (!echoes.has(o.uid)) echoes.set(o.uid, echo(scene, o.side));
        echoes.get(o.uid).update(o, t, dt);
      } else if (o.type === 'frost' || o.type === 'pin' || o.type === 'flare')
        area(solid, glass, o, phase);
    }
    for (const [uid, path] of flight) {
      if (!seen.has(uid)) path.age += dt;
      if (reduced || path.age >= 0.16) flight.delete(uid);
      else trail(glass, path);
    }
    for (let i = beats.length - 1; i >= 0; i--) {
      const hit = beats[i];
      beat(glass, hit.e, hit.age / 0.31, reduced);
      hit.age += dt;
      if (hit.age >= 0.31) beats.splice(i, 1);
    }
    for (const [uid, copy] of echoes)
      if (!seen.has(uid)) {
        copy.dispose();
        echoes.delete(uid);
      }
    solid.flush();
    glass.flush();
  }
  function clear() {
    for (const copy of echoes.values()) copy.dispose();
    beats.length = 0;
    flight.clear();
    echoes.clear();
    solid.flush();
    glass.flush();
  }
  return {
    event,
    update,
    clear,
    dispose() {
      clear();
      solid.dispose();
      glass.dispose();
    },
  };
}
