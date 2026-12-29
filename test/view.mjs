// Exercise the production sampler and projection without a GPU. The browser
// suite covers the HUD and screenshots at actual CSS safe-area boundaries.
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { DuelCamera, makeMotion } from '../src/view.js';
import { createMatch, step } from '../src/combat.js';
import { fighterHeight, makeFighter } from '../src/fighters.js';

const near = (a, b, tolerance = 1e-6) =>
  assert.ok(Math.abs(a - b) <= tolerance, a + ' differs from ' + b);
const p = new Vector3();
const fixtures = [
  [1200, 700, 0, 0, 120, 662, 830],
  [812, 375, 44, 0, 82, 350, 540],
  [390, 844, 0, 47, 100, 570, 358],
  [320, 480, 0, 0, 85, 320, 300],
  [768, 768, 0, 0, 255, 579, 700],
  [320, 240, 0, 0, 72, 166, 292],
  [360, 1280, 0, 0, 275, 1070, 337],
  [1280, 360, 0, 0, 82, 244, 1160],
];
let samples = 0,
  maxDelta = 0;
function setup([w, h, x, y, top, bottom, freeWidth]) {
  const rig = new DuelCamera();
  rig.reset();
  rig.frame(w, h, { x, y, width: w - 2 * x, height: h - 2 * y }, { top, bottom, freeWidth });
  return rig;
}
function verifyCamera(rig, actors, frameTime = 1 / 60, reduced = false) {
  const { w, h, box, top, bottom } = rig.layout;
  const [a, b] = actors;
  rig.update(a, b, frameTime, reduced);
  const cam = rig.camera;
  for (const f of actors) {
    const height = f.visualHeight ?? fighterHeight[f.id];
    for (const y of [0, height]) {
      p.set(f.x, y, f.z).project(cam);
      assert.ok(Number.isFinite(p.x + p.y + p.z));
      const px = (p.x + 1) * w * 0.5 - box.x,
        py = (1 - p.y) * h * 0.5 - box.y;
      assert.ok(
        px >= 0 && px <= box.width && py >= top - 11 && py <= bottom + 11,
        JSON.stringify({ px, py, top, bottom, w, h, id: f.id, action: f.action }),
      );
    }
  }
  const [right] = rig.toWorld([{ x: 1, z: 0 }]);
  p.set(right.x, 0, right.z).applyQuaternion(cam.quaternion.clone().invert());
  near(p.x, 1);
  near(p.z, 0);
  samples++;
}
for (const size of fixtures) {
  const camera = setup(size);
  const [a, b] = createMatch(0, 2, 0).fighters;
  // Cross between camera depth and lateral axes, hitting both arena edges.
  let lastYaw = 0,
    lastElevation = 0;
  for (let i = 0; i <= 820; i++) {
    const r = 0.48 + 5.1 * Math.sin(i * 0.009) ** 2;
    a.x = -r * Math.cos(i * 0.025);
    a.z = r * Math.sin(i * 0.025);
    b.x = -a.x;
    b.z = -a.z;
    if (i === 370) camera.impact(0.07);
    verifyCamera(camera, [a, b]);
    assert.ok(Math.abs(camera.orbit.value - lastYaw) < 0.045);
    if (i) assert.ok(Math.abs(camera.pitch.value - lastElevation) < 0.04);
    lastYaw = camera.orbit.value;
    lastElevation = camera.pitch.value;
  }
}
// Even a full reversal must not make a model flip in one frame.
for (const rate of [30, 60, 90, 120, 144]) {
  const f = createMatch(0, 1, 0).fighters[0],
    track = makeMotion(f);
  const start = f.x;
  let lastYaw = track.read(f, 1, 0).yaw;
  f.fx = -1;
  for (let i = 1; i <= rate; i++) {
    const actor = track.read(f, 1, 1 / rate);
    assert.ok(Math.abs(actor.yaw - lastYaw) <= 18.501 / rate);
    lastYaw = actor.yaw;
  }
  near(Math.sin(lastYaw), -1);
  track.capture(f);
  f.x += 0.1;
  near(track.read(f, 0.5, 1 / rate).x, start + 0.05);
  near(f.x, start + 0.1);
}
// A pin swap can happen between two fixed steps on a slower display. Preserve
// the previous screen pose, land at the target, and leave combat untouched.
{
  const f = createMatch(4, 1, 0).fighters[0],
    track = makeMotion(f);
  const start = track.read(f, 1, 0).x;
  track.capture(f);
  f.x = 3.7;
  track.capture(f);
  const first = track.read(f, 0, 1 / 60).x;
  assert.ok(start < first && first < 0);
  for (let i = 0; i < 8; i++) track.read(f, 1, 1 / 60);
  near(track.read(f, 0.5, 1 / 60).x, 3.7);
  near(f.x, 3.7);
}
// A rush and a dodge must keep both combatants in frame, without popping
// back toward the center the instant the move stops.
for (const action of ['skill', 'dodge']) {
  const m = createMatch(0, 3, 0),
    [a, b] = m.fighters;
  a.x = -0.49;
  b.x = 0.49;
  a.energy = 100;
  const tracks = m.fighters.map(makeMotion);
  const rigs = fixtures.map(setup);
  const distances = [];
  for (let frame = 0; frame < 64; frame++) {
    tracks.forEach((track, j) => track.capture(m.fighters[j]));
    step(m, [frame ? {} : { action, x: -1, z: 0 }, {}]);
    const state = tracks.map((track, j) => track.read(m.fighters[j], 1, 1 / 60));
    for (const [k, cam] of rigs.entries()) {
      verifyCamera(cam, state);
      const history = (distances[k] ??= []);
      history.push(cam.zoom.value);
      const [x, y, z] = history.slice(-3);
      if (z && y < x && z > y) assert.ok(Math.min(x, z) / y < 1.005, 'Zoom bounced when the rush ended');
    }
  }
}
// Check frame-by-frame grip, lift, release, knockback and camera framing
// across ordinary and reverse throws, also at faster display refresh rates.
for (const back of [false, true]) {
  const id = back ? 2 : 1;
  const m = createMatch(id, 0, 0),
    [a, b] = m.fighters;
  a.x = -0.65;
  b.x = 0.65;
  a.energy = 100;
  const actors = m.fighters.map((f) => makeFighter(f.id, f.side));
  const motions = m.fighters.map(makeMotion);
  const rigs = fixtures.map(setup);
  let held = 0,
    thrown = 0;
  const previous = [];
  for (let i = 0; i < 150; i++) {
    for (let j = 0; j < 2; j++) motions[j].capture(m.fighters[j]);
    step(m, [i === 0 ? { action: back ? 'skill' : 'grab' } : {}, {}]);
    for (const alpha of [0, 0.5]) {
      const state = motions.map((track, j) => {
        const f = track.read(m.fighters[j], alpha, 1 / 120, false);
        const model = actors[j];
        model.pose(f, (i + alpha) / 60, 1 / 120);
        f.visualHeight = model.height;
        assert.ok(Number.isFinite(f.visualHeight));
        return f;
      });
      held += Number(state[1].action === 'held');
      thrown += Number(state[1].action === 'thrown');
      for (const [k, cam] of rigs.entries()) {
        verifyCamera(cam, state, 1 / 120);
        const dist = cam.camera.position.distanceTo(
          new Vector3(
            cam.panX.value,
            Math.max(fighterHeight[id], fighterHeight[0]) * 0.51,
            cam.panZ.value,
          ),
        );
        if (previous[k]) maxDelta = Math.max(maxDelta, Math.abs(dist / previous[k] - 1));
        previous[k] = dist;
      }
    }
  }
  assert.ok(held && thrown);
  actors.forEach((o) => o.dispose());
}
assert.ok(maxDelta < 0.025, `One-frame throw zoom jump of ${maxDelta}`);
console.log(
  'Duel camera samples',
  samples,
  'maximum per-frame throw zoom change',
  (maxDelta * 100).toFixed(2) + '%',
);
