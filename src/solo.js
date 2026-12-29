import { cast } from './data.js';

// Choose the rivals once, so changing difficulty never reshuffles a run.
export function arcadeRoute(hero, random = Math.random) {
  const ids = cast.map((f) => f.id).filter((id) => id !== hero);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids;
}

export function newStats() {
  return { hits: 0, blocks: 0, perfect: 0, chain: 0, longest: 0, last: -Infinity };
}

export function track(stats, e, time) {
  if (e.type === 'hit') {
    if (e.side === 0) {
      stats.hits++;
      stats.chain = time - stats.last < 1.28 ? stats.chain + 1 : 1;
      stats.last = time;
      stats.longest = Math.max(stats.longest, stats.chain);
    } else stats.chain = 0;
  } else if (e.type === 'block' || e.type === 'perfect') {
    if (e.side === 0 || e.defense === 'clash') stats.chain = 0;
    else if (e.type === 'perfect') stats.perfect++;
    else stats.blocks++;
  }
}

export function finishDuel(m, save, streak, run) {
  const won = m.winner === 0;
  const cleared = !!run && won && run.index === run.ids.length - 1;
  const advance = !!run && won && !cleared;
  streak = won ? streak + 1 : 0;
  if (won) save.wins++;
  save.best = Math.max(save.best, streak);
  if (cleared) save.champions |= 1 << m.fighters[0].id;
  return { streak, cleared, advance };
}
