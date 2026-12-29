import * as THREE from 'three';
import { seeded, skyline, platformArt, petals, flare } from './arena-art.js';

const { sin, cos, PI } = Math,
  tau = PI * 2;
const iron = 0x222137,
  wood = 0x73263a,
  lacquer = 0xb93442,
  gilt = 0xe59c58,
  onyx = 0x161529;
function texture(canvas) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
function mesh(scene, geometry, material, x = 0, y = 0, z = 0) {
  const child = new THREE.Mesh(geometry, material);
  child.position.set(x, y, z);
  scene.add(child);
  return child;
}

// Static architecture is baked into one vertex-colored draw with painted shading.
// Keep geometry in world units and colors in linear light.
class Stage {
  positions = [];
  colors = [];
  indices = [];
  shades = new Map();
  color(hex) {
    if (!this.shades.has(hex)) this.shades.set(hex, new THREE.Color(hex));
    return this.shades.get(hex);
  }
  quad(a, b, c, d, col, grade = 1) {
    const base = this.positions.length / 3;
    const { r, g, b: blue } = this.color(col);
    for (const v of [a, b, c, d]) {
      this.positions.push(...v);
      this.colors.push(r * grade, g * grade, blue * grade);
    }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  box(x, y, z, w, h, d, color) {
    const x0 = x - w / 2,
      x1 = x + w / 2,
      y0 = y - h / 2,
      y1 = y + h / 2,
      z0 = z - d / 2,
      z1 = z + d / 2;
    const a = [x0, y0, z1],
      b = [x1, y0, z1],
      c = [x1, y1, z1],
      e = [x0, y1, z1];
    const f = [x0, y0, z0],
      g = [x1, y0, z0],
      j = [x1, y1, z0],
      k = [x0, y1, z0];
    this.quad(a, b, c, e, color);
    this.quad(g, f, k, j, color, 0.5);
    this.quad(f, a, e, k, color, 0.85);
    this.quad(b, g, j, c, color, 0.62);
    this.quad(e, c, j, k, color, 1.26);
    this.quad(f, g, b, a, color, 0.46);
  }
  // Vertical cylinder or tapered beam. Optional offset at the top.
  tube(x, y, z, r, h, col, n = 10, r2 = r, dx = 0, dz = 0) {
    const pt = (i, t = 0) => [
      x + dx * t + sin((i * tau) / n) * (t ? r2 : r),
      y + h * t,
      z + dz * t + cos((i * tau) / n) * (t ? r2 : r),
    ];
    const { r: red, g, b } = this.color(col);
    const center = this.positions.length / 3;
    this.positions.push(x + dx, y + h, z + dz);
    this.colors.push(red, g, b);
    for (let i = 0; i < n; i++) {
      const luminance = 0.8 + 0.35 * cos((i * tau) / n + 0.76);
      this.positions.push(...pt(i), ...pt(i, 1));
      for (let j = 0; j < 2; j++) this.colors.push(red * luminance, g * luminance, b * luminance);
      const a = center + 1 + i * 2,
        next = center + 1 + ((i + 1) % n) * 2;
      this.indices.push(a, next, next + 1, a, next + 1, a + 1, a + 1, next + 1, center);
    }
  }
  beam(a, b, r, col) {
    const v = new THREE.Vector3(...a),
      axis = new THREE.Vector3(...b).sub(v).normalize();
    const u = new THREE.Vector3()
      .crossVectors(
        axis,
        Math.abs(axis.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0),
      )
      .normalize()
      .multiplyScalar(r);
    const w = new THREE.Vector3().crossVectors(axis, u);
    const point = (p, i) => [
      p[0] + u.x * cos(i) + w.x * sin(i),
      p[1] + u.y * cos(i) + w.y * sin(i),
      p[2] + u.z * cos(i) + w.z * sin(i),
    ];
    for (let i = 0; i < 4; i++) {
      const t = i * PI * 0.5,
        s = t + PI * 0.5;
      this.quad(point(a, t), point(a, s), point(b, s), point(b, t), col, i % 2 ? 0.75 : 1);
    }
  }
  build(scene) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setIndex(this.indices);
    // Keep shrine silhouettes behind the warmer gold trim on the fighters.
    return mesh(
      scene,
      geo,
      new THREE.MeshBasicMaterial({ color: 0xbab8dd, vertexColors: true, side: THREE.DoubleSide }),
    );
  }
}

// Batched cards for blossom clusters on 3D branches, and light bloom.
class Cards {
  points = [];
  colors = [];
  uv = [];
  indices = [];
  add(x, y, z, w, h, tint = 1, roll = 0, yaw = 0) {
    const base = this.points.length / 3;
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const dx = (u - 0.5) * w,
        dy = (v - 0.5) * h;
      const across = dx * cos(roll) - dy * sin(roll);
      this.points.push(
        x + across * cos(yaw),
        y + dy * cos(roll) + dx * sin(roll),
        z + across * sin(yaw),
      );
      this.uv.push(u, v);
      this.colors.push(tint, tint, tint);
    }
    this.indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
  build(scene, map, bloom = false) {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.points, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setIndex(this.indices);
    const props = bloom
      ? { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.5 }
      : { color: 0xaca9d5, alphaTest: 0.5 };
    return mesh(
      scene,
      geo,
      new THREE.MeshBasicMaterial({
        map,
        vertexColors: true,
        side: THREE.DoubleSide,
        forceSinglePass: true,
        ...props,
      }),
    );
  }
}

function lantern(m, g, x, y, z, s) {
  m.tube(x, y - 0.285 * s, z, 0.15 * s, s * 0.07, onyx, 8);
  m.tube(x, y - 0.22 * s, z, 0.15 * s, s * 0.08, 0xf28641, 8, 0.2 * s);
  m.tube(x, y - 0.14 * s, z, 0.2 * s, s * 0.28, 0xffd984, 8);
  m.tube(x, y + 0.14 * s, z, 0.2 * s, s * 0.08, 0xff9946, 8, 0.15 * s);
  m.tube(x, y + 0.22 * s, z, 0.15 * s, s * 0.06, onyx, 8);
  for (const h of [-0.116, 0, 0.116]) m.tube(x, y + h * s, z, 0.204 * s, s * 0.012, 0xd57546, 8);
  m.tube(x, y - 0.5 * s, z, 0.028 * s, s * 0.22, lacquer, 6, 0.016 * s);
  g.add(x, y, z + 0.19 * s, 1.68 * s, 1.68 * s);
}

function torii(m, glow) {
  const z = -8.7;
  for (const sign of [-1, 1]) {
    const x = sign * 2.24;
    m.tube(x, -2, z, 0.3, 2.2, onyx, 12);
    m.tube(x, 0.13, z, 0.218, 4.12, lacquer, 14, 0.177, -sign * 0.16);
    for (const y of [0.16, 0.84, 3.96, 4.1])
      m.tube(x - sign * (y * 0.04), y, z, 0.237, 0.083, gilt, 12);
    m.tube(x - sign * 0.026, 0.21, z, 0.238, 0.62, iron, 12);
    m.tube(x - sign * 0.168, 3.99, z, 0.3, 0.14, onyx, 12, 0.39);
    // Red votive streamers and pendant lanterns.
    const lx = sign * 2.9;
    m.tube(lx, 3.46, z + 0.06, 0.014, 0.87, 0x522237, 5);
    lantern(m, glow, lx, 3.21, z + 0.06, 1.13);
    m.box(sign * 1.98, 3.4, z + 0.19, 0.78, 0.094, 0.106, gilt);
  }
  m.box(0, 3.5, z, 5.95, 0.21, 0.27, lacquer);
  m.box(0, 3.4, z, 5.99, 0.044, 0.3, wood);
  m.box(0, 3.51, z + 0.141, 5.93, 0.021, 0.018, gilt);
  // Sweeping upper beams and black lacquer ridge.
  for (let i = -9; i < 9; i++) {
    const x = i / 9,
      x2 = (i + 1) / 9;
    const edge = (u, y, h, w, d) => [u * w, y + 0.36 * u ** 4 + h, z + d];
    for (const [y, h, w, d, c] of [
      [4.11, 0.2, 3.42, 0.25, lacquer],
      [4.3, 0.05, 3.52, 0.29, gilt],
      [4.35, 0.19, 3.64, 0.315, iron],
    ]) {
      m.quad(edge(x, y, 0, w, d), edge(x2, y, 0, w, d), edge(x2, y, h, w, d), edge(x, y, h, w, d), c);
      m.quad(
        edge(x, y, 0, w, d),
        edge(x2, y, 0, w, d),
        edge(x2, y, 0, w, -d),
        edge(x, y, 0, w, -d),
        c,
        0.49,
      );
      m.quad(
        edge(x, y, h, w, d),
        edge(x2, y, h, w, d),
        edge(x2, y, h, w, -d),
        edge(x, y, h, w, -d),
        c,
        1.32,
      );
    }
  }
  m.box(0, 3.808, z + 0.17, 0.54, 0.766, 0.118, gilt);
  m.box(0, 3.808, z + 0.24, 0.46, 0.689, 0.025, onyx);
  // Repeat the six-petal floor crest on the gate's gilded plaque.
  for (let i = 0; i < 6; i++) {
    const a = (i * tau) / 6;
    const petal = (r, w) => [r * sin(a) + w * cos(a), 3.81 + r * cos(a) - w * sin(a), z + 0.26];
    m.quad(petal(0.05, 0), petal(0.11, 0.044), petal(0.19, 0), petal(0.11, -0.044), gilt);
  }
  // Braided rope and silk shide.
  const rope = (x) => [x, 3.014 + 0.052 * x * x, z + 0.17];
  for (let i = -12; i < 12; i++) m.beam(rope(i * 0.18), rope((i + 1) * 0.18), 0.036, 0xad6a3c);
  for (let i = -3; i <= 3; i++) {
    const [x, y, d] = rope(i * 0.49);
    m.box(x, y - 0.055, d, 0.071, 0.134, 0.071, gilt);
    for (let j = 0; j < 3; j++) {
      const yy = y - 0.1 - j * 0.078;
      m.quad(
        [x - 0.048, yy, d],
        [x + 0.043, yy, d],
        [x + 0.101, yy - 0.116, d],
        [x + 0.02, yy - 0.116, d],
        0xffdeb8,
        0.86,
      );
    }
  }
}

function pagoda(m, glow, x, y, z, levels, s) {
  const box = (a, b, c, w, h, d, col) =>
    m.box(x + a * s, y + b * s, z + c * s, w * s, h * s, d * s, col);
  // The far footings sit entirely below the waterline.
  if (y + 0.25 * s > -1.85) {
    box(0, -0.11, 0, 4.38, 0.34, 4.38, onyx);
    box(0, 0.1, 0, 4.14, 0.22, 4.14, iron);
    box(0, 0.22, 0, 4.22, 0.045, 4.22, gilt);
  }
  const lift = (u, v) => 0.38 * (u ** 4 + v ** 4);
  const point = (u, v, h, r, dy = 0) => [x + r * u * s, y + s * (h + dy + lift(u, v)), z + r * v * s];
  for (let j = 0; j < levels; j++) {
    const h = j * 1.77,
      r = 2.8 - j * 0.24;
    box(0, h + 0.35, 0, 1.11 * r, 1.5, 1.11 * r, 0x2f2038);
    box(0, h + 0.52, 0, 1.13 * r, 0.6, 1.13 * r, j % 2 ? 0xf19161 : 0xe2775a);
    // Paint the window bars on the three visible walls. Each needs just
    // one flat face at this distance, saving thousands of hidden faces.
    for (const [nx, nz] of [
      [0, 1],
      [-1, 0],
      [1, 0],
    ]) {
      const bar = (u, v) => [
        x + s * (u * nz + nx * r * 0.57),
        y + s * (h + v),
        z + s * (u * nx + nz * r * 0.57),
      ];
      for (let n = -6; n <= 6; n++) {
        const u = n * r * 0.09;
        m.quad(
          bar(u - 0.033, 0.17),
          bar(u + 0.033, 0.17),
          bar(u + 0.033, 0.87),
          bar(u - 0.033, 0.87),
          0x49283b,
        );
      }
    }
    for (const sign of [-1, 1]) {
      box(sign * r * 0.592, h + 0.55, 0.586 * r, 0.18, 1.29, 0.18, wood);
      box(sign * r * 0.592, h + 0.16, 0.586 * r, 0.2, 0.05, 0.2, gilt);
      box(0, h + 0.11 + sign * 0.12, 0.627 * r, 1.35 * r, 0.08, 0.11, wood);
    }
    box(0, h - 0.16, 0, 1.42 * r, 0.16, 1.42 * r, iron);
    box(0, h - 0.26, 0, 1.44 * r, 0.043, 1.44 * r, 0xbb694d);
    // The four roof planes taper upward from flared corners.
    for (let face = 0; face < 4; face++) {
      const a = (face * PI) / 2;
      const p = (u, l, level = 0) =>
        point((u * cos(a) - sin(a)) * l, (u * sin(a) + cos(a)) * l, h + 1.58, r, level);
      for (let k = 0; k < 10; k++) {
        const u = k * 0.2 - 1,
          v = u + 0.2;
        m.quad(p(u, 1), p(v, 1), p(v, 0.61, 0.38), p(u, 0.61, 0.38), face % 2 ? 0x27223e : 0x343052);
        m.quad(p(u, 0.61, 0.38), p(v, 0.61, 0.38), p(v, 0.23, 1.17), p(u, 0.23, 1.17), 0x403051);
        m.quad(p(u, 1), p(v, 1), p(v, 1, -0.14), p(u, 1, -0.14), 0x19172f);
        m.quad(p(u, 1, -0.14), p(v, 1, -0.14), p(v, 0.41, -0.52), p(u, 0.41, -0.52), 0x372037);
        m.quad(
          p(u, 1.003, -0.1),
          p(v, 1.003, -0.1),
          p(v, 1.003, -0.137),
          p(u, 1.003, -0.137),
          0xed955d,
        );
      }
      m.beam(p(1, 1, -0.01), p(1, 0.56, 0.46), 0.04 * s, 0xab6452);
      m.beam(p(1, 0.56, 0.46), p(1, 0.22, 1.18), 0.04 * s, 0xab6452);
      if (face < 2) {
        const [lx, ly, lz] = p(1, 1, -0.15);
        m.tube(lx, ly - 0.51 * s, lz, 0.018 * s, 0.52 * s, onyx, 5);
        lantern(m, glow, lx, ly - 0.64 * s, lz, 0.62 * s);
      }
    }
  }
  const top = y + (levels * 1.77 + 0.77) * s;
  m.tube(x, top, z, 0.58 * s, 1.18 * s, iron, 8, 0.03 * s);
  m.tube(x, top + 0.5 * s, z, 0.044 * s, 1.8 * s, gilt, 8, 0.002 * s);
  for (let i = 0; i < 6; i++)
    m.tube(x, top + (0.75 + 0.18 * i) * s, z, (0.24 - i * 0.026) * s, 0.061 * s, gilt, 8);
}

function cherry(m, flowers, rand, x, y, z, s, side) {
  // Low, uneven islands anchor the trees in the lake on an elevated camera.
  m.tube(x, -2.12, z, 1.74 * s, 0.49, iron, 9, 1.44 * s);
  m.tube(x, -1.64, z, 1.44 * s, 0.18, 0x292e49, 9, 1.16 * s);
  for (let i = 0; i < 7; i++) {
    const a = (i * tau) / 7,
      size = (0.32 + 0.13 * cos(i * 3.4)) * s;
    m.tube(x + cos(a) * 1.5 * s, -1.94, z + sin(a) * 1.5 * s, size, size, 0x2f2942, 6, size * 0.64);
  }
  const branch = (a, b, r1, r2) => {
    const at = (t) => a.map((k, i) => k + (b[i] - k) * t);
    const mid = at(0.56);
    mid[0] += 0.21 * (rand() - 0.5);
    mid[1] += 0.25 * (rand() - 0.5);
    for (const [from, to, r, R] of [
      [a, mid, r1, (r1 + r2) / 2],
      [mid, b, (r1 + r2) / 2, r2],
    ]) {
      m.tube(...from, r, to[1] - from[1], 0x351d36, 5, R, to[0] - from[0], to[2] - from[2]);
    }
  };
  const spine = [x + 0.45 * side * s, y + 2.05 * s, z + 0.14 * s],
    crown = [x - 0.15 * side * s, y + 3.44 * s, z - 0.06 * s];
  branch([x, y, z], spine, 0.36 * s, 0.24 * s);
  branch(spine, crown, 0.23 * s, 0.14 * s);
  for (let b = 0; b < 11; b++) {
    const ord = b / 11,
      a = b * 2.4,
      r = (3.2 - ord * 1.8) * s;
    const source = ord < 0.44 ? spine : crown;
    const end = [x + r * cos(a), y + (3 + ord * 2.02 + rand() * 0.64) * s, z + r * sin(a) * 0.64];
    branch(source, end, 0.14 * s, 0.045 * s);
    for (let k = 0; k < 4; k++) {
      const tip = [
        end[0] + (rand() - 0.5) * 1.9 * s,
        end[1] + (0.12 + rand() * 0.81) * s,
        end[2] + (rand() - 0.5) * 1.42 * s,
      ];
      branch(end, tip, 0.058 * s, 0.009 * s);
      const size = s * (1.32 + 0.63 * rand());
      flowers.add(
        ...tip,
        size * 1.36,
        size * (0.73 + 0.18 * rand()),
        0.49 + 0.38 * rand() + 0.22 * ord,
        rand() * 0.38 - 0.19,
        rand() * 1.02 - 0.51,
      );
    }
  }
}

function shrine(scene) {
  const m = new Stage(),
    glow = new Cards(),
    flowers = new Cards(),
    rand = seeded(92);
  // Dark stepped foundation and the copper collar below the tile edge.
  for (const [r, y, h, col] of [
    [6.5, -2.0, 0.59, iron],
    [6.31, -1.41, 0.06, gilt],
    [6.19, -1.35, 0.21, onyx],
    [5.94, -1.14, 0.86, 0x352336],
    [6.02, -0.28, 0.17, iron],
    [6.0, -0.11, 0.054, gilt],
    [6, -0.056, 0.047, onyx],
  ])
    m.tube(0, y, 0, r, h, col, 80);
  m.box(0, -0.86, -8.48, 5.9, 1.37, 4.52, iron);
  for (let k = 0; k < 6; k++) {
    const z = -6.12 - k * 0.32,
      y = -0.11 + k * 0.115;
    m.box(0, y - 0.08, z, 3.4, 0.15, 0.32, 0x39324f);
    m.box(0, y - 0.025, z + 0.16, 3.4, 0.016, 0.02, 0xa9745d);
  }
  for (const side of [-1, 1]) {
    pagoda(m, glow, side * 8.45, -1.8, -11.16, side < 0 ? 4 : 3, 0.96);
    pagoda(m, glow, side * 15.85, -2.3, -18.5, side < 0 ? 3 : 5, 1.11);
    cherry(m, flowers, rand, side * 6.25, -1.78, -6.77, 0.94, side);
    cherry(m, flowers, rand, side * 10.95, -1.9, -3.95, 1.15, -side);
    cherry(m, flowers, rand, side * 12, -1.88, -10.84, 0.97, side);
  }
  // Railing only at the back. No foreground object can block a player.
  for (const side of [-1, 1]) {
    let previous;
    for (let i = 0; i < 6; i++) {
      const a = 0.26 + i * 0.246;
      const x = side * 6.46 * sin(a),
        z = -6.46 * cos(a);
      m.tube(x, -1.85, z, 0.104, 2.55, wood, 8);
      m.tube(x, 0.58, z, 0.139, 0.13, onyx, 8);
      m.tube(x, 0.71, z, 0.106, 0.075, gilt, 8, 0.02);
      if (previous) {
        for (const h of [-0.07, 0.16, 0.45]) {
          m.beam([previous.x, h, previous.z], [x, h, z], 0.065, lacquer);
          if (h === 0.45)
            m.beam([previous.x, h + 0.057, previous.z], [x, h + 0.057, z], 0.022, 0xf4915b);
        }
      }
      if (i % 2 === 0) {
        m.box(x, 0.786, z, 0.36, 0.073, 0.36, iron);
        m.box(x, 1.01, z, 0.253, 0.39, 0.253, 0xffca77);
        for (const d of [-1, 1])
          for (const e of [-1, 1]) m.box(x + d * 0.122, 1.01, z + e * 0.122, 0.029, 0.39, 0.029, wood);
        m.tube(x, 1.2, z, 0.332, 0.17, iron, 4, 0.058);
        m.tube(x, 1.368, z, 0.049, 0.093, gilt, 6, 0.005);
        glow.add(x, 1.01, z + 0.153, 1.36, 1.36);
      }
      previous = { x, z };
    }
  }
  torii(m, glow);
  return {
    buildings: m.build(scene).material,
    blossoms: flowers.build(scene, texture()).material,
    lamps: glow.build(scene, texture(flare()), true).material,
  };
}

// Reflect the same painted skyline on the water, with wind-driven ripples.
function lake(scene, sky) {
  const material = new THREE.ShaderMaterial({
    uniforms: { skyline: { value: sky }, clock: { value: 0 } },
    vertexShader: `
      varying vec3 vWorld;
      void main(){
        vec4 point=modelMatrix*vec4(position,1.);
        vWorld=point.xyz;
        gl_Position=projectionMatrix*viewMatrix*point;
      }`,
    fragmentShader: `
      uniform sampler2D skyline;
      uniform float clock;
      varying vec3 vWorld;
      void main(){
        vec3 eye=vWorld-cameraPosition;
        float depth=max(1.,-eye.z);
        vec2 p=vWorld.xz;
        float swell=sin(2.6*p.x+18.3*p.y+clock)*.5
                  +sin(4.1*p.x-22.4*p.y+clock*1.8)*.25
                  +sin(2.*p.x+7.42*p.y+clock*1.1)*.15;
        vec2 uv=.5+vec2(cameraPosition.x+eye.x*(cameraPosition.z+44.)/depth,
                        2.*vWorld.y-cameraPosition.y-eye.y*(cameraPosition.z+44.)/depth)/vec2(128.,51.2);
        uv+=vec2(.015,.066)*swell;
        vec3 reflected=texture2D(skyline,clamp(uv,vec2(.01),vec2(.99))).rgb;
        float glint=smoothstep(.72,.9,swell);
        vec3 base=vec3(.021,.028,.082);
        vec3 light=reflected*.42*(1.-smoothstep(.65,.9,uv.y));
        // Back-project a reflected ray to the nearest pagoda windows.
        // Vary the streaks with the same waves as the distant city lights.
        vec2 pier=p+eye.xz*((.5-vWorld.y)/max(-eye.y,.1));
        vec2 delta=(vec2(abs(pier.x),pier.y)-vec2(8.45,-9.6)+swell*vec2(.76,1.8))*vec2(.66,.37);
        light+=vec3(.48,.15,.038)*(.32+.14*swell)/(1.+dot(delta,delta));
        gl_FragColor=vec4(base+light+vec3(.064,.052,.083)*glint,1.);
        #include <colorspace_fragment>
      }`,
  });
  const water = mesh(scene, new THREE.PlaneGeometry(148, 76), material, 0, -1.85, -6);
  water.rotation.x = -PI * 0.5;
  return material.uniforms.clock;
}

function driftingPetals(scene) {
  const rand = seeded(409);
  const points = [],
    colors = [],
    idx = [];
  const patches = Array.from({ length: 100 }, (_, i) => {
    const x = rand() * 17 - 8.5,
      speed = 0.35 + rand() * 0.46;
    const c = new THREE.Color(i % 3 ? 0xf4949c : 0xffbd9a),
      size = 0.024 + rand() * 0.039;
    for (let j = 0; j < 4; j++) {
      points.push(0, 0, 0);
      colors.push(c.r, c.g, c.b);
    }
    const k = 4 * i;
    idx.push(k, k + 1, k + 2, k, k + 2, k + 3);
    return { x, speed, z: -8 + rand() * 13.4, size, phase: rand() * tau };
  });
  const geo = new THREE.BufferGeometry();
  const p = new THREE.Float32BufferAttribute(points, 3);
  p.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', p);
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  const shower = mesh(
    scene,
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  );
  shower.frustumCulled = false;
  function update(t) {
    let k = 0;
    for (const patch of patches) {
      const { speed, phase } = patch;
      const a = phase + t * speed,
        u = sin(a * 3),
        v = cos(a * 3);
      const x = patch.x + sin(a) * 0.78 + u * 0.29,
        y = 6 - ((phase * 3 + t * speed) % 6),
        z = patch.z + v * 0.46;
      const size = patch.size * Math.min(1, y * 3) * Math.min(1, Math.abs(x) * 0.26 + 0.22);
      p.setXYZ(k++, x + u * size, y + v * size, z);
      p.setXYZ(k++, x + v * size * 0.46, y - u * size * 0.46, z + size * 0.31);
      p.setXYZ(k++, x - u * size, y - v * size, z);
      p.setXYZ(k++, x - v * size * 0.42, y + u * size * 0.42, z - size * 0.58);
    }
    p.needsUpdate = true;
  }
  return { update, tint: shower.material.color };
}

export function makeArena(scene) {
  scene.background = new THREE.Color(0x201e49);
  const fill = new THREE.HemisphereLight(0xffefea, 0x8fa2ff, 1.55);
  const key = new THREE.DirectionalLight(0xffedda, 1.75);
  const rim = new THREE.DirectionalLight(0xb6dfff, 1.85);
  key.position.set(-4, 7, 5);
  rim.position.set(4, 4, -6);
  scene.add(fill, key, rim);
  const sky = texture();
  // Pad the panorama for very tall devices and the camera's widest orbit.
  // UVs in the middle retain the art scale used by the water reflection.
  sky.wrapS = THREE.MirroredRepeatWrapping;
  sky.repeat.set(3, 4);
  sky.offset.set(-1, -1.5);
  mesh(
    scene,
    new THREE.PlaneGeometry(384, 204.8),
    new THREE.MeshBasicMaterial({ map: sky, color: 0xddd7f4 }),
    0,
    0,
    -44,
  );
  const floor = texture();
  floor.anisotropy = 4;
  const platform = mesh(
    scene,
    new THREE.CircleGeometry(6, 144),
    new THREE.MeshBasicMaterial({ map: floor, color: 0xd1d8f2 }),
  );
  platform.rotation.x = -PI * 0.5;
  const waterTime = lake(scene, sky);
  const { buildings, blossoms, lamps } = shrine(scene);
  const leaves = driftingPetals(scene);
  // Reuse all geometry, materials and texture slots across rematches. The sky
  // and the water shader share the same texture, including its new pixels.
  let night, lastTime;
  function setTheme(name) {
    const next = name === 'moon';
    if (night === next) return;
    night = next;
    for (const [map, draw] of [
      [sky, skyline],
      [floor, platformArt],
      [blossoms.map, petals],
    ]) {
      map.image = draw(night, map.image);
      map.needsUpdate = true;
    }
    buildings.color.setHex(night ? 0x979edc : 0xbab8dd);
    platform.material.color.setHex(night ? 0xb0cbff : 0xd1d8f2);
    leaves.tint.setHex(night ? 0x98c9ff : 0xffffff);
    lastTime = undefined;
  }
  function update(t) {
    if (night === undefined) setTheme('sunset');
    if (t === lastTime) return;
    lastTime = t;
    waterTime.value = t;
    lamps.opacity = (night ? 0.83 : 0.5) + 0.024 * sin(3.4 * t) + 0.013 * sin(7.25 * t);
    leaves.update(t);
  }
  return { update, setTheme };
}
