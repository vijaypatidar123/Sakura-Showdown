import * as T from 'three';
import { makeArena } from './arena.js';
import { makeFighter, fighterHeight as stature } from './fighters.js';
import { makeActionFX } from './action.js';
const v = new T.Vector3(),
  pi = Math.PI;
const clamp = (a, l, h) => Math.min(h, Math.max(l, a));
function floor(scene, i) {
  const group = new T.Group();
  function disc(geometry, color, alpha, y) {
    const m = new T.Mesh(
      geometry,
      new T.MeshBasicMaterial({ color, opacity: alpha, transparent: true, depthWrite: false }),
    );
    m.rotation.x = -pi / 2;
    m.position.y = y;
    group.add(m);
    return m;
  }
  disc(new T.CircleGeometry(0.58, 32), 0x0a031a, 0.48, 0.012).scale.set(1, 0.74, 1);
  disc(new T.CircleGeometry(0.38, 24), 0x09051b, 0.53, 0.017).scale.set(1, 0.82, 1);
  disc(new T.RingGeometry(0.57, 0.595, 48), i ? 0x60ebff : 0xff6244, 0.93, 0.021);
  scene.add(group);
  return group;
}
const mix = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);

// A critically damped follower. Integrate the response analytically so the
// camera follows the same path at 30, 60 or 120 Hz without an overshoot.
class Follow {
  reset(value) {
    this.value = value;
    this.rate = 0;
    return value;
  }
  move(goal, speed, dt) {
    if (this.value == null) return this.reset(goal);
    const d = this.value - goal,
      u = this.rate + speed * d,
      decay = Math.exp(-speed * dt);
    this.rate = (this.rate - u * speed * dt) * decay;
    return (this.value = goal + (d + u * dt) * decay);
  }
}

// Keep render samples separate from fixed-step collisions and input. Only
// movement and continuous pose clocks interpolate. New actions fire immediately.
export function makeMotion(initial) {
  const previous = {},
    sample = Object.create(initial);
  let yaw = Math.atan2(initial.fx, initial.fz),
    direction = initial.side ? 1 : -1;
  let travel = 1,
    startX = 0,
    startZ = 0;
  function crossing(f) {
    // A discrete positional skill can fire between two render frames.
    if (Math.hypot(f.x - previous.x, f.z - previous.z) > 0.58) {
      startX = sample.x;
      startZ = sample.z;
      travel = 0;
      previous.x = f.x;
      previous.z = f.z;
    }
  }
  function capture(f) {
    crossing(f);
    previous.fx = f.fx;
    previous.fz = f.fz;
    previous.x = f.x;
    previous.z = f.z;
    previous.clock = f.clock;
    previous.progress = f.progress;
    previous.action = f.action;
  }
  capture(initial);
  function read(f, alpha, dt, end) {
    if (end) alpha = 1;
    crossing(f);
    travel = Math.min(1, travel + dt / 0.119);
    sample.x = mix(startX, mix(previous.x, f.x, alpha), smooth(travel));
    sample.z = mix(startZ, mix(previous.z, f.z, alpha), smooth(travel));
    const continuous = previous.action === f.action && previous.clock <= f.clock && !end;
    sample.clock = continuous ? mix(previous.clock, f.clock, alpha) : f.clock;
    sample.progress = continuous ? mix(previous.progress, f.progress, alpha) : f.progress;
    // Unwrapped yaw avoids a 360-degree spin across the -PI / PI boundary.
    // Keep a chosen shoulder through a near-180-degree reversal.
    const grip = f.holding || f.action === 'held' || f.action === 'thrown';
    const goal = grip
      ? Math.atan2(mix(previous.fx, f.fx, alpha), mix(previous.fz, f.fz, alpha))
      : Math.atan2(f.fx, f.fz);
    let turn = Math.atan2(Math.sin(goal - yaw), Math.cos(goal - yaw));
    if (Math.abs(turn) > pi - 0.16 && Math.sign(turn) !== direction)
      turn = direction * (pi * 2 - Math.abs(turn));
    else if (Math.abs(turn) > 0.03) direction = Math.sign(turn);
    const maxSpeed = grip ? 40 : 18.5;
    // A held pair already shares one authored pivot. Following it exactly
    // keeps palms on the opponent during a reverse throw.
    const response = grip ? 1 : 1 - Math.exp(-36 * dt);
    yaw += clamp(turn * response, -maxSpeed * dt, maxSpeed * dt);
    sample.fx = Math.sin(yaw);
    sample.fz = Math.cos(yaw);
    sample.yaw = yaw;
    return sample;
  }
  return { capture, read };
}

// One camera owns the view and the inverse transform used by movement.
// Framing is solved in camera space, including perspective on the nearer actor.
export class DuelCamera {
  camera = new T.PerspectiveCamera(34, 1, 0.07, 160);
  panX = new Follow();
  panZ = new Follow();
  pitch = new Follow();
  orbit = new Follow();
  zoom = new Follow();
  orbitSide = 1;
  kick = 0;
  impulse = 0;
  reset() {
    this.orbit.reset(0);
    this.pitch.reset(null);
    this.zoom.reset(null);
    this.panX.reset(null);
    this.panZ.reset(null);
    this.orbitSide = 1;
    this.kick = 0;
    this.impulse = 0;
  }
  frame(w, h, box, limits) {
    const tall = box.width / box.height < 1.15;
    const { top, bottom, freeWidth } = limits;
    this.camera.aspect = w / h;
    this.camera.fov = clamp(35 / Math.pow(this.camera.aspect / 1.68, 0.36), 29, 56);
    const focal = (0.5 * h) / Math.tan((this.camera.fov * pi) / 360);
    this.layout = { w, h, box, tall, top, bottom, freeWidth, focal };
    this.camera.updateProjectionMatrix();
    this.camera.projectionMatrix.elements[9] = (2 * box.y + top + bottom) / h - 1;
    this.camera.projectionMatrix.elements[8] = 1 - (2 * (box.x + (limits.shift || 0)) + box.width) / w;
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.zoom.reset(null);
  }
  impact(strength) {
    this.kick = Math.max(this.kick * Math.exp(-23 * this.impulse), strength);
    this.impulse = 0;
  }
  update(a, b, dt, reduced) {
    const { box, tall, top, bottom, freeWidth, focal } = this.layout;
    const dx = a.x - b.x,
      dz = a.z - b.z;
    // Hold the same orbit through an exchange. Reverse only once there is
    // enough lateral separation to see the other side of the duel.
    const len2 = dx * dx + dz * dz;
    if (Math.abs(dx) > Math.max(0.65, 0.83 * Math.abs(dz)) && Math.abs(dz) > 0.08)
      this.orbitSide = dx * dz > 0 ? -1 : 1;
    const aligned = (dz * dz) / (len2 + 0.44);
    const angle = this.orbit.move(this.orbitSide * aligned ** 1.38 * (reduced ? 0.22 : 0.68), 7.4, dt);
    const cs = Math.cos(angle),
      sn = Math.sin(angle);
    const depth = dx * sn + dz * cs;
    const steepness = (depth * depth) / (len2 + 0.32);
    const elev = this.pitch.move((tall ? 0.165 : 0.124) + steepness * (reduced ? 0.39 : 0.51), 10, dt);
    const se = Math.sin(elev),
      ce = Math.cos(elev);
    const panX = this.panX.move((a.x + b.x) * 0.5, 32, dt);
    const panZ = this.panZ.move((a.z + b.z) * 0.5, 32, dt);
    const body = Math.max(stature[a.id], stature[b.id]);
    const cy = body * 0.51;
    const halfH = Math.max((bottom - top) * 0.5, 1);
    // A shoulder margin gives weapons space without scaling down small duels.
    // A second outer frame stops fast dodges leaving the camera's frustum.
    // A recoiling head and the rear foot can extend well beyond the hip.
    // Reserve more space at the edges when width limits the shot.
    const portrait = clamp((0.98 - box.width / box.height) / 0.32, 0, 1);
    const margin = (tall ? 0.58 : 0.48) + portrait * 0.24;
    let ideal = 0,
      minimum = 0;
    const actors = [a, b];
    // Start making room for a throw during its wind-up. Follow through to
    // the final width during flight, so a fast launch can't snap the zoom.
    const victim = actors.find((f) => f.action === 'held' || f.action === 'thrown');
    const windup = victim?.action === 'held' ? smooth(victim.progress) : 1;
    const spread = !victim
      ? 0
      : victim.action === 'held'
        ? 1.14
        : mix(1.14, 1.38, smooth(victim.progress));
    for (const f of actors) {
      const x = f.x - panX,
        z = f.z - panZ;
      const side = Math.abs(x * cs - z * sn),
        near = x * sn + z * cs;
      const reach = mix(side, Math.max(side, spread), windup);
      const lifted =
        f.action === 'held'
          ? mix(body, stature[f.id] + (f.backThrow ? 0.76 : 0.5), windup)
          : f.visualHeight || 0;
      const head = Math.max(body, lifted) - cy + 0.093,
        foot = cy + 0.063;
      const actual = (f.visualHeight ?? stature[f.id]) - cy + 0.025;
      const headDepth = near * ce + head * se,
        footDepth = near * ce - foot * se;
      const up = head * ce - near * se,
        down = foot * ce + near * se;
      ideal = Math.max(
        ideal,
        ((reach + margin) * 2 * focal) / freeWidth + headDepth,
        ((up + 0.042) * focal) / halfH + headDepth,
        ((down + 0.049) * focal) / halfH + footDepth,
      );
      minimum = Math.max(
        minimum,
        ((side + 0.37 + portrait * 0.3) * 2 * focal) / box.width + headDepth,
        ((actual * ce - near * se) * focal) / (halfH + 6) + near * ce + actual * se,
        ((down - 0.06) * focal) / (halfH + 6) + footDepth,
      );
    }
    // Bias the contact framing toward the outer safe frame. A delayed
    // release carries the closer shot through the recovery of the move.
    const accent = reduced ? 0 : this.kick * Math.exp(-9 * this.impulse) * 0.94;
    // Pull back to show the warning, then snap toward the hit on release.
    const charging = actors.find((f) => f.action === 'super' && f.clock < 0.7);
    if (charging && !reduced) ideal *= 1 + 0.073 * smooth(charging.clock / 0.65);
    const distance = Math.max(
      minimum,
      this.zoom.move(ideal * (1 - accent), ideal > this.zoom.value ? 18 : 13, dt),
    );
    // Continue from the framed distance after fast dashes. Otherwise the
    // spring would briefly pull in when the outer frame stops moving.
    this.zoom.value = distance;
    // A short damped impulse replaces high-frequency random camera jitter.
    this.impulse += dt;
    const t = this.impulse;
    const amount = reduced ? 0 : this.kick * Math.exp(-23 * t);
    const cx = panX + amount * Math.sin(44 * t),
      y = cy + amount * 0.68 * Math.sin(51 * t);
    const cam = this.camera;
    cam.position.set(cx + distance * sn * ce, y + distance * se, panZ + distance * cs * ce);
    cam.lookAt(cx, y, panZ);
    cam.updateMatrixWorld();
  }
  toWorld(input) {
    const angle = this.orbit.value || 0,
      c = Math.cos(angle),
      s = Math.sin(angle);
    for (const i of input) {
      const { x, z } = i;
      i.x = x * c + z * s;
      i.z = z * c - x * s;
      if (i.context) {
        const d = i.context;
        i.context = { x: d.x * c + d.z * s, z: d.z * c - d.x * s };
      }
    }
    return input;
  }
}

function framing(box, practice) {
  const { width, height } = box;
  const tall = width / height < 1.15;
  const bounds = (sel) => document.querySelector(sel)?.getBoundingClientRect();
  const pad = bounds('.p0 .matrix');
  const bar = bounds('.bar');
  const coach = bounds('.coach');
  const label = bounds('.marker')?.height || 0;
  let top = bar ? bar.bottom - box.y + label + 5 : height * 0.17;
  let bottom = height - Math.max(10, height * 0.036);
  let shift = 0;
  let freeWidth = width * 0.94;
  if (tall) {
    bottom = pad ? pad.top - box.y - 5 : height * 0.74;
  } else if (pad) {
    // Reserve lateral space for the stick and attack buttons in widescreen.
    freeWidth = Math.max(width * 0.65, width - 1.56 * (box.right - pad.left));
  }
  // Balance the shot between the two thumbs when the attack bank is wider
  // than the stick. The framing follows the measured controls on rotation.
  if (!tall && pad) {
    const stick = bounds('.p0 .stick');
    const gap = pad.left - stick.right;
    shift = clamp((pad.left + stick.right - box.left - box.right) / 2, -width * 0.065, 0);
    freeWidth = Math.max(width * 0.43, gap + width * 0.045);
  }
  if (practice) {
    if (!tall && height < 450) bottom = Math.min(bottom, coach ? coach.top - box.y - 5 : height * 0.81);
    else top = Math.max(top, coach ? coach.bottom - box.y + label + 3 : top + height * 0.07);
  }
  return {
    top: Math.min(height * 0.32, top),
    bottom: Math.max(height * 0.64, bottom),
    freeWidth,
    shift,
    label,
  };
}

export function makeView(canvas, extensions = []) {
  const render = new T.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: 'high-performance',
  });
  const scene = new T.Scene(),
    rig = new DuelCamera();
  const arena = makeArena(scene),
    effects = extensions.map((create) => create(scene)),
    actionFX = makeActionFX(scene);
  const marks = [0, 1].map((i) => floor(scene, i));
  let characters = [],
    tracks = [],
    w = 0,
    h = 0,
    clock = 0,
    gameBox,
    limits,
    practice = false,
    fraction = 1;
  let lowerLabel = null;

  function resize() {
    w = canvas.clientWidth;
    h = canvas.clientHeight;
    if (!w || !h) return;
    gameBox = document.querySelector('#game').getBoundingClientRect();
    if (!gameBox.width || !gameBox.height) return;
    limits = framing(gameBox, practice);
    rig.frame(w, h, gameBox, limits);
    const scale = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2250000 / (w * h)));
    render.setSize(Math.round(w * scale), Math.round(h * scale), false);
  }
  function clear() {
    for (const actor of characters) {
      scene.remove(actor.root);
      actor.dispose();
    }
    characters = [];
    tracks = [];
    effects.forEach((x) => x.clear());
    actionFX.clear();
  }
  function start(m, theme) {
    clear();
    practice = !!m.practice;
    arena.setTheme(theme);
    for (const f of m.fighters) {
      const a = makeFighter(f.id, f.side);
      characters.push(a);
      scene.add(a.root);
      tracks.push(makeMotion(f));
    }
    clock = 0;
    fraction = 1;
    lowerLabel = null;
    rig.reset();
    resize();
  }
  function event(e, reduced) {
    for (const x of effects) x.event?.(e);
    actionFX.event(e);
    if (['hit', 'block', 'perfect', 'counter'].includes(e.type)) {
      if (!reduced)
        rig.impact(
          e.action === 'super'
            ? 0.115
            : e.action === 'heavy' || e.damage >= 80
              ? 0.078
              : e.type === 'perfect'
                ? 0.055
                : 0.032,
        );
    }
    if (['release', 'clash'].includes(e.type) && !reduced)
      rig.impact(e.hit || e.type === 'clash' ? 0.105 : 0.035);
  }
  function capture(m) {
    tracks[0].capture(m.fighters[0]);
    tracks[1].capture(m.fighters[1]);
  }
  function draw(m, dt, reduced, alpha = fraction) {
    if (w !== innerWidth || h !== innerHeight) resize();
    if (!w || !h || !gameBox?.height || !gameBox.width)
      return [
        { x: 0, y: 0 },
        { x: 0, y: 0 },
      ];
    clock += dt;
    fraction = clamp(alpha, 0, 1);
    const actors = tracks.map((track, i) => {
      const f = track.read(m.fighters[i], fraction, dt, m.winner !== null);
      const actor = characters[i];
      actor.root.position.set(f.x, 0, f.z);
      actor.root.rotation.y = f.yaw;
      actor.pose(f, clock, dt);
      f.visualHeight = actor.height ?? stature[f.id];
      const mark = marks[i],
        air = clamp(actor.elevation || 0, 0, 1);
      mark.position.set(f.x, 0, f.z);
      // Telegraph a committed heavy or throw at the CPU's feet before contact.
      const intent = i === 1 && m.brain?.intent;
      const ring = mark.children[2];
      ring.material.color.setHex(
        intent ? (intent === 'grab' ? 0xff8369 : 0xffdf75) : i ? 0x60ebff : 0xff6244,
      );
      const pulse = intent ? (reduced ? 1.09 : 1.11 + 0.09 * Math.sin(33 * clock)) : 1;
      ring.scale.set(pulse, pulse, 1);
      mark.children[0].material.opacity = 0.48 - 0.23 * air;
      mark.children[1].material.opacity = 0.53 - 0.41 * air;
      mark.children[1].scale.set(1 - air * 0.21, 0.82 - air * 0.18, 1);

      return f;
    });
    rig.update(actors[0], actors[1], dt, reduced);
    arena.update(reduced ? 0 : clock, dt);
    const pts = actors.map((f) => {
      v.set(f.x, f.visualHeight + 0.14, f.z).project(rig.camera);
      return {
        width: gameBox.width,
        x: clamp((v.x + 1) * w * 0.5 - gameBox.x, 18, gameBox.width - 18),
        y: clamp((1 - v.y) * h * 0.5 - gameBox.y, limits.top - 2, gameBox.height - 5),
      };
    });
    // Separate labels vertically when sprites cross instead of snapping them
    // from one side of the opponent to the other.
    const gap = clamp(Math.min(gameBox.width, gameBox.height) * 0.08, 36, 72);
    const yPad = limits.label + 3;
    const closeX = 1 - smooth(clamp((Math.abs(pts[0].x - pts[1].x) / gap - 0.5) * 2, 0, 1));
    const offset = Math.max(0, yPad - Math.abs(pts[0].y - pts[1].y)) * closeX;
    if (offset > 0) {
      // Lock the label order until they separate to avoid a one-frame swap
      // when same-height fighters cross. Prefer the space above the hair.
      lowerLabel ??= pts[0].y > pts[1].y ? 0 : 1;
      const upper = pts[1 - lowerLabel];
      const room = Math.min(offset, upper.y - limits.top + 2);
      upper.y -= room;
      pts[lowerLabel].y += offset - room;
    } else lowerLabel = null;
    actionFX.update(actors, characters, rig.camera, clock, dt, reduced);
    effects.forEach((x) => x.update(m, clock, dt, reduced));
    render.render(scene, rig.camera);
    return pts;
  }
  return { start, capture, draw, event, resize, clear, toWorld: (input) => rig.toWorld(input) };
}
