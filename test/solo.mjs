import assert from 'node:assert/strict';
import { arcadeRoute, newStats, track, finishDuel } from '../src/solo.js';
import { cast } from '../src/data.js';

const save = { wins: 0, best: 0, champions: 0 };
for (const { id } of cast) {
  const other = cast.filter((f) => f.id !== id).map((f) => f.id);
  const ids = arcadeRoute(id, () => 0);
  assert.deepEqual([...ids].sort(), other);
  assert.deepEqual(
    arcadeRoute(id, () => 0.99999),
    other,
  );
  const fighters = [{ id }];
  let streak = 0;
  for (const index of ids.keys()) {
    const run = { ids, index };
    const before = { ...save };
    for (const winner of [1, 2]) {
      assert.deepEqual(finishDuel({ fighters, winner }, save, streak, run), {
        streak: 0,
        cleared: false,
        advance: false,
      });
      assert.deepEqual(save, before);
    }
    const result = finishDuel({ fighters, winner: 0 }, save, streak, run);
    assert.deepEqual(result, { streak: index + 1, cleared: index === 4, advance: index < 4 });
    streak = result.streak;
    assert.equal(save.champions, before.champions | (index === 4 ? 1 << id : 0));
  }
}
assert.deepEqual(save, { wins: 30, best: 5, champions: 63 });
const quick = { wins: 0, best: 0, champions: 0 };
assert.deepEqual(finishDuel({ winner: 0 }, quick, 5, null), {
  streak: 6,
  cleared: false,
  advance: false,
});
assert.deepEqual(quick, { wins: 1, best: 6, champions: 0 });

const stats = newStats();
const event = (time, type, side, defense) => track(stats, { type, side, defense }, time);
event(0, 'hit', 0);
event(0.5, 'hit', 0);
event(1, 'block', 0, 'guard');
event(1.2, 'hit', 0);
event(1.3, 'hit', 1);
event(1.5, 'hit', 0);
event(1.7, 'block', 1, 'guard');
event(2, 'perfect', 1, 'guard');
event(2.3, 'block', 1, 'clash');
event(2.5, 'hit', 0);
event(4, 'hit', 0);
assert.deepEqual(stats, { hits: 6, blocks: 1, perfect: 1, chain: 1, longest: 2, last: 4 });
console.log(
  'All six Arcade routes, victories, losses, draws, trophies, streaks and fight recap passed.',
);
