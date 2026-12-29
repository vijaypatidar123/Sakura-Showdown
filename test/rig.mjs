// Check the production poses in model space without WebGL or a running game.
import assert from 'node:assert/strict';
import { Box3 } from 'three';
import { createMatch, step } from '../src/combat.js';
import { fighterHeight, makeFighter } from '../src/fighters.js';

const dt = 1 / 60;
let frames = 0;
function pose(actor, f, t) {
  actor.pose(f, t, dt);
  actor.root.updateMatrixWorld();
  assert.ok(Number.isFinite(actor.height + actor.elevation));
  actor.root.traverse((part) => assert.ok(part.matrixWorld.elements.every(Number.isFinite)));
  frames++;
}

const actions = [
  'walk',
  'guard',
  'light',
  'heavy',
  'kick',
  'skill',
  'super',
  'hit',
  'dodge',
  'star',
  'win',
  'ko',
];
const bounds = new Box3();
for (const id of fighterHeight.keys()) {
  for (const side of [0, 1]) {
    const actor = makeFighter(id, side);
    const f = { id, side, action: 'idle', x: 0, z: 0, fx: 1, fz: 0 };
    actor.root.traverse((part) => {
      if (!part.geometry) return;
      for (const { array } of Object.values(part.geometry.attributes))
        assert.ok(array.every(Number.isFinite), 'Invalid geometry for ' + id);
    });
    for (let i = 0; i < 120; i++) {
      pose(actor, f, dt * i);
      bounds.setFromObject(actor.root, true);
      assert.ok(Math.abs(bounds.min.y) < 0.001, 'Model left the floor in idle ' + id);
      assert.ok(Math.abs(actor.height - fighterHeight[id]) < 0.03, 'Height drift in idle ' + id);
    }
    let t = 2;
    for (const action of actions) {
      f.moving = action === 'walk';
      f.action = f.moving ? 'idle' : action;
      let bracedHeight, reboundHeight;
      for (let i = 0; i <= 48; i++) {
        if (f.moving) {
          f.x += 0.06 * Math.cos(i / 8);
          f.z += 0.06 * Math.sin(i / 8);
        }
        if (action === 'guard') f.blockTime = i < 18 ? 0 : Math.max(0, 0.26 - (i - 18) * dt);
        f.progress = i / 48;
        pose(actor, f, (t += dt));
        if (action === 'guard') {
          if (i === 17) bracedHeight = actor.height;
          if (i === 22) reboundHeight = actor.height;
          if (i === 48) {
            assert.ok(bracedHeight - reboundHeight > 0.06, 'Impact must compress the guard');
            assert.ok(actor.height - reboundHeight > 0.05, 'Guard must recover while held');
          }
        }
      }
    }
    actor.dispose();
  }
}

let throws = 0;
for (const id of fighterHeight.keys()) {
  for (const target of fighterHeight.keys()) {
    for (const action of id === 2 ? ['grab', 'skill'] : ['grab']) {
      const m = createMatch(id, target, 0);
      const [a, b] = m.fighters;
      a.energy = 100;
      a.x = -0.55;
      b.x = 0.55;
      const rigs = [makeFighter(id, 0), makeFighter(target, 1)];
      let held = 0,
        peak = 0,
        prev = 0;
      for (let i = 0; i < 80; i++) {
        step(m, [i ? {} : { action }, {}], dt);
        rigs.forEach((actor, j) => pose(actor, m.fighters[j], i * dt));
        const y = rigs[1].elevation;
        if (b.action === 'held') held = Math.max(held, y);
        if (b.action === 'thrown') peak = Math.max(peak, y);
        assert.ok(Math.abs(y - prev) < 0.21, 'Abrupt vertical change during throw');
        prev = y;
      }
      assert.ok(held > 0.18 && peak > held + 0.15 && prev < 0.001, 'Lift, toss and landing');
      rigs.forEach((actor) => actor.dispose());
      throws++;
    }
  }
}
console.log('Checked', frames, 'fighter poses, both sides and', throws, 'throws');

// Sample where a rendered trail would actually land on the simulation's
// first damage tick. Rotate and translate the root on both sides so a socket
// accidentally left in local coordinates cannot pass this check.
let strikes = 0;
for (const id of fighterHeight.keys()) {
  for (const side of [0, 1]) {
    const actor = makeFighter(id, side);
    actor.root.position.set(-2.11, 0, 0.76);
    const heading = side ? -1 : 1;
    actor.root.rotation.y = (heading * Math.PI) / 2;
    for (const action of ['light', 'heavy', 'kick', 'star', 'super']) {
      const match = createMatch(id, id, 0);
      const f = match.fighters[side];
      const t = match.fighters[1 - side];
      f.x = heading * -0.57;
      t.x = -f.x;
      f.superReady = true;
      const cmd = [];
      cmd[side] = { action };
      let tip, contactFrame;
      for (let frame = 0; frame < 100; frame++) {
        step(match, frame ? [] : cmd, dt);
        pose(actor, f, frame * dt);
        if (action === 'super') {
          bounds.setFromObject(actor.root, true);
          assert.ok(bounds.min.y > -0.01, 'Super below the arena floor ' + id);
        }
        const sockets = actor.sampleTrails();
        assert.equal(sockets, actor.trails);
        const [main, off] = sockets;
        if (f.action === 'idle') {
          assert.ok(!main.active && !off.active);
          break;
        }
        if (!tip && f.clock + 1e-7 >= f.move[0]) {
          assert.equal(f.action, action);
          assert.ok(main.active);
          assert.ok(main.base.distanceTo(main.tip) > 0.15);
          const melee = ['light', 'heavy', 'kick'].includes(action);
          if (melee) {
            const forward = (main.tip.x - actor.root.position.x) * heading;
            const depth = main.tip.z - actor.root.position.z;
            assert.ok(Math.abs(forward - f.move[2]) < 0.4, id + ' ' + action + ' misses target reach');
            assert.ok(Math.abs(depth) < 0.32, id + ' ' + action + ' misses centre line');
            assert.ok(main.tip.y > 0.08);
            const dual =
              action !== 'kick' && (id === 1 || (action === 'heavy' && (id === 2 || id === 5)));
            assert.equal(off.active, dual);
          }
          tip = main.tip.clone();
          contactFrame = frame;
        }
        if (tip && frame <= contactFrame + 2) {
          assert.ok(
            main.active && main.tip.distanceTo(tip) < 0.04,
            id + ' ' + action + ' dropped contact early',
          );
        }
      }
      assert.ok(tip, 'No strike point');
      strikes++;
    }
    actor.dispose();
  }
}
console.log('Checked', strikes, 'world-space strike timings, contact holds and trail resets');
