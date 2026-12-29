// Check the rendered triangles at wind-up, contact and fade on both sides.
import { Scene, PerspectiveCamera } from 'three';
import assert from 'node:assert/strict';
import { hitStop, makeActionFX } from '../src/action.js';
import { createMatch, step } from '../src/combat.js';
import { makeFighter } from '../src/fighters.js';
import { cast } from '../src/data.js';

const pause = (action) => hitStop({ type: 'hit', action });
assert.ok(0 < pause('light') && pause('light') < pause('kick'));
assert.ok(pause('kick') < pause('heavy') && pause('heavy') < pause('super'));
assert.equal(hitStop({ type: 'miss' }), 0);
assert.equal(hitStop({ type: 'attack' }), 0);

const scene = new Scene();
const camera = new PerspectiveCamera();
camera.position.set(2, 3, 6);
camera.lookAt(0, 1, 0);
camera.updateMatrixWorld();
const fx = makeActionFX(scene);
const batch = scene.children[0];
const dt = 1 / 60;
let count = 0;
for (const { id } of cast) {
  const actors = [makeFighter(id, 0), makeFighter(id, 1)];
  for (const action of ['light', 'heavy', 'kick']) {
    for (const side of [0, 1]) {
      for (const reduced of [false, true]) {
        const m = createMatch(id, id, 0);
        m.fighters[0].x = -0.6;
        m.fighters[1].x = 0.6;
        let windup = false,
          contacts = 0,
          follow = false;
        fx.clear();
        assert.equal(batch.visible, false);
        const commands = [{}, {}];
        commands[side].action = action;
        for (let i = 0; i < 84; i++) {
          step(m, i ? [] : commands, dt);
          for (const f of m.fighters) {
            const actor = actors[f.side];
            actor.root.position.set(f.x, 0, f.z);
            actor.root.rotation.y = Math.atan2(f.fx, f.fz);
            actor.pose(f, i * dt, dt);
          }
          for (const e of m.events) fx.event(e);
          fx.update(m.fighters, actors, camera, i * dt, dt, reduced);
          const { drawRange, attributes } = batch.geometry;
          const n = drawRange.count;
          assert.ok(n < attributes.position.count);
          assert.equal(batch.visible, n > 0);
          for (const attr of [attributes.position, attributes.color]) {
            assert.ok(attr.array.subarray(0, n * attr.itemSize).every(Number.isFinite));
          }
          if (m.events.some((e) => e.type === 'hit')) {
            contacts++;
            assert.ok(n > 0 && windup, 'Missing cue at or before ' + id + ' ' + action);
          } else if (n) {
            if (contacts) follow = true;
            else windup = true;
          }
        }
        assert.equal(contacts, 1);
        assert.ok(follow);
        assert.equal(batch.visible, false, 'Stale trail after recovery');
        count++;
      }
    }
  }
  actors.forEach((actor) => actor.dispose());
}
console.log(
  count,
  'strikes passed with full and reduced effects, including wind-up, contact and fade.',
);
