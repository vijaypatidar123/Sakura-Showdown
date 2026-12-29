// The partner uses the regular command path. Only the highlighted lesson
// command and movement are enabled. No time limit, score or win counter.
import { cast, keys, actions } from './data.js';
import { GRAB_REACH, canThrow } from './combat.js';

export function lesson(ui, match) {
  match.practice = true;
  const [player, rival] = match.fighters;
  const fighter = cast[player.id];
  const stages = [
    ['move', 'Move toward your rival', 'Drag the stick toward the other fighter.'],
    ['light', 'Quick strike', 'Release the stick and tap Attack.'],
    ['heavy', 'Heavy strike', 'Hold Attack until the ring fills.'],
    ['kick', 'Make space', 'Tap Kick up close to push your rival back.'],
    ['guard', 'Block a strike', 'Let go of all controls. Your guard comes up automatically.'],
    ['grab', 'Break their guard', 'Push toward your rival and tap Attack when it turns green.'],
    ['dodge', 'Dodge back', 'Double-tap the center of the stick to retreat.'],
    ['star', 'Throw a ninja star', 'Tap Star for a ranged attack. It recharges in 8s.'],
    [
      'skill',
      fighter.skill,
      [
        'Tap Power to dash through your rival in flames.',
        'Tap Power to send out a paper fox.',
        'Tap Power up close for a reverse throw.',
        'Tap Power to skate forward and strike.',
        'Tap Power to pull your rival in.',
        'Tap Power up close to counter the next hit.',
      ][player.id],
    ],
    [
      'super',
      fighter.superName,
      player.id === 3
        ? 'Stay a few steps away. Hold the gold Power button to hit with the ice ring.'
        : 'Hold the gold Power button. A hit takes 300 HP.',
    ],
  ];
  const live = ui.querySelector('.live');
  live.classList.add('training');
  const coach = document.createElement('div');
  coach.className = 'coach';
  coach.setAttribute('role', 'status');
  live.append(coach);
  let index = 0,
    elapsed = 0,
    nextAttack = 0,
    endDelay = 0;
  let target,
    last = '',
    movePrompt = false,
    recovering = false,
    retry = false;
  const distance = () => Math.hypot(rival.x - player.x, rival.z - player.z);
  function display() {
    const [action, title, copy] = stages[index];
    const d = distance();
    const retreat = action === 'super' && player.id === 3 && d < 1.5;
    const approach =
      (['light', 'heavy', 'kick'].includes(action) && d > 1.45) ||
      (action === 'grab' && d > GRAB_REACH) ||
      (action === 'skill' && (player.id === 2 || player.id === 5) && d > 1.5) ||
      (action === 'super' && d > [10, 10, 2.4, 3.95, 10, 5][player.id]);
    const key = approach || retreat ? 'move' : action;
    const state = action + key + retreat + retry;
    if (last === state) return;
    last = state;
    movePrompt = key === 'move';
    const shortcut = key === 'move' ? 'WASD' : keys[actions.indexOf(key)];
    target?.classList.remove('lessonTarget');
    const physical =
      { guard: 'move', dodge: 'move', grab: 'light', heavy: 'light', super: 'skill' }[key] || key;
    target = ui.querySelector(physical === 'move' ? '.stick' : '[data-action="' + physical + '"]');
    target.classList.add('lessonTarget');
    coach.dataset.target = action;
    coach.innerHTML =
      '<span>' +
      (index + 1) +
      ' / ' +
      stages.length +
      '</span><div><strong>' +
      title +
      '</strong><kbd>' +
      shortcut +
      '</kbd><div>' +
      (retreat
        ? 'Take a step back to line up the ice ring.'
        : approach
          ? 'Move closer to get in range.'
          : retry
            ? 'Try again. Hit your rival for 300 HP.'
            : copy) +
      '</div></div>';
  }
  function commands(cmd, dt) {
    elapsed += dt;
    const [action] = stages[index];
    const d = distance();
    const bot = { guard: action === 'grab' };
    if (recovering || endDelay > 0) return [{}, {}];
    const approach =
      (action === 'guard' && d > 1.2) ||
      (action === 'skill' && (player.id === 2 || player.id === 5) && d > 1.22) ||
      (action === 'super' && player.id === 2 && d > 1.8 && !player.superUsed);
    if (approach) {
      bot.x = (player.x - rival.x) / d;
      bot.z = (player.z - rival.z) / d;
    }
    if (action === 'guard') {
      if (!approach && elapsed > nextAttack) {
        bot.action = 'light';
        nextAttack = elapsed + 1.48;
      }
      player.hp = 1000;
    }
    if (action === 'skill' && player.id === 5 && cmd.action === 'skill' && d < 1.51) {
      // A melee attack lets Ayame demonstrate her counter.
      bot.action = 'light';
    }
    if (action === 'light') cmd.context = null;
    if (
      action === 'grab' &&
      cmd.action === 'light' &&
      cmd.context &&
      canThrow(player, rival, cmd.context)
    )
      cmd.action = 'grab';
    if (cmd.action !== action || (movePrompt && action !== 'grab')) cmd.action = '';
    if (action !== 'guard') cmd.guard = false;
    return [cmd, bot];
  }
  function update(dt) {
    if (endDelay > 0) {
      endDelay -= dt;
      return endDelay <= 0;
    }
    const [action] = stages[index];
    const pass =
      action === 'move'
        ? player.moving && distance() < 1.34
        : match.events.some((e) => {
            if (action === 'guard')
              return e.side === 1 && ['block', 'perfect'].includes(e.type) && player.action === 'guard';
            if (e.side !== 0 || e.action !== action) return false;
            if (action === 'super') return e.type === 'release';
            return e.type === (['light', 'heavy', 'kick', 'grab'].includes(action) ? 'hit' : 'attack');
          });
    if (action === 'super' && match.events.some((e) => e.type === 'release' && !e.hit)) {
      retry = true;
      player.superReady = true;
      player.superUsed = false;
      display();
      return false;
    }
    if (pass || recovering) {
      player.buffer = null;
      if (action === 'super') {
        endDelay = 1.2;
        target.classList.remove('lessonTarget');
        coach.hidden = true;
        return false;
      }
      recovering = !['idle', 'guard'].includes(player.action) || rival.action === 'hit';
      if (recovering) return false;
      index++;
      elapsed = 0;
      nextAttack = 1;
      if (stages[index][0] === 'skill') player.energy = Math.max(50, player.energy);
      if (stages[index][0] === 'super') player.superReady = true;
    }
    display();
    return false;
  }
  display();
  return { commands, update };
}
