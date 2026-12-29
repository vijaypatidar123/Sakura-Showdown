import { cast, keys, actions, modes } from './data.js';
import { icon, button, crest } from './icons.js';
const tools = () => '<div class="tools">' + button('settings', 'Settings') + '</div>';
export function home(s) {
  const titles = cast.filter((f) => s.champions & (1 << f.id)).length;
  return `<div class="home">
    <div class="nav"><span class="score">${icon('trophy')}Best streak <b>${s.best}</b></span>${tools()}</div>
    <div class="hcol"><div class="brand">${crest}<h1>SAKURA <em>SHOWDOWN</em></h1></div>
    <div class="menu">
      <button class="primary big" data-act="cpu">${icon('cpu')}VS Computer${icon('next')}</button>
      <button class="big secondary" data-act="run">${icon('path')}Arcade Run<small>${titles ? titles + '/6 won' : '5 rivals'}</small>${icon('next')}</button>
      <div class="learn">${button('practice', 'Practice', 'target', 'plain')}${button('help', 'How to play', 'moves', 'plain')}</div>
    </div></div>
    <div class="drift" aria-hidden="true">${Array.from({ length: 11 }, (_, i) => `<i style="left:${(i * 19) % 91}%;animation-delay:${-i * 1.63}s;animation-duration:${6 + (i % 5)}s"></i>`).join('')}</div>
  </div>`;
}
const levels = (difficulty) =>
  `<div class="levels" aria-label="CPU difficulty">${modes.map((m, i) => `<button aria-pressed="${i + 1 === difficulty}" data-level="${i + 1}">${m}</button>`).join('')}</div>`;
const theme = (moon) =>
  `<button data-act="theme" title="Switch arena lighting" aria-label="Switch arena lighting" aria-pressed="${moon}" class="arenaChoice secondary">${icon(moon ? 'moon' : 'sun')}<span>${moon ? 'Moonrise' : 'Sunset'}</span></button>`;
export function select(picks, side, s, practice, run) {
  const id = picks[side],
    f = cast[id];
  const which = practice
    ? 'Practice'
    : run
      ? side
        ? 'Arcade Run'
        : 'Arcade · Pick fighter'
      : side
        ? 'Choose CPU rival'
        : 'Choose fighter';
  const nav = `<div class="nav">${button('back', 'Back')}<h2>${which}</h2>${side ? theme(s.moon) : button('help', 'How to play')}</div>`;
  if (run && side) {
    const cards = run.ids
      .map(
        (
          id,
          i,
        ) => `<button class="fighter art f${id}" data-preview="${id}" aria-label="View ${cast[id].name}’s moves" style="--color:${cast[id].color}">
        <span class="marks"><b>${i + 1}</b></span><span class="fn">${cast[id].name}<small>${cast[id].element}</small></span></button>`,
      )
      .join('');
    return `<div class="select route">${nav}
      <div class="roster">${cards}<div class="routeTitle"><strong>${cast[picks[0]].name}</strong><span>Win five CPU fights in a row</span></div></div>
      <div class="pick">${levels(s.difficulty)}<button class="primary go" data-act="go">Start run${icon('next')}</button></div></div>`;
  }
  const chips = cast
    .map((g) => {
      const active = g.id === id,
        chosen = side === 1 && picks[0] === g.id;
      const mark = [chosen || (!side && active) ? 'YOU' : '', side && active ? 'CPU' : ''].filter(
        Boolean,
      );
      return (
        '<button class="fighter art f' +
        g.id +
        '" data-id="' +
        g.id +
        '" aria-label="' +
        g.name +
        '" aria-pressed="' +
        active +
        '" style="--color:' +
        g.color +
        '">' +
        (mark.length
          ? '<span class="marks">' +
            mark.map((t) => `<b class="${t === 'CPU' ? 'cpuMark' : 'youMark'}">${t}</b>`).join('') +
            '</span>'
          : '') +
        (s.champions & (1 << g.id)
          ? '<span class="medal" title="Arcade champion">' + icon('trophy') + '</span>'
          : '') +
        '<span class="fn">' +
        g.name +
        '<small>' +
        g.element +
        '</small></span></button>'
      );
    })
    .join('');
  return (
    '<div class="select">' +
    nav +
    '<div class="roster">' +
    chips +
    '</div><div class="pick" style="--color:' +
    f.color +
    '"><div class="weapon"><strong>' +
    f.title +
    '</strong><span>' +
    f.weapon +
    '<span class="role"> · ' +
    ['Fast combos', 'Switch places', 'Power throws', 'Long reach', 'Pull rivals in', 'Counterattacks'][
      id
    ] +
    '</span></span></div>' +
    button('book', 'Moves', 'moves', 'secondary moves') +
    (side ? levels(s.difficulty) : '') +
    '<button class="primary go" data-act="go">' +
    (practice ? 'Start lesson' : side ? 'Fight' : run ? 'See rivals' : 'Pick rival') +
    icon('next') +
    '</button></div></div>'
  );
}
const basics = [
  ['move', 'Move', 'Drag the stick or use WASD to move. You always face your rival.'],
  ['light', 'Attack', 'Tap for a quick strike. Release the stick first if you’re close.'],
  ['heavy', 'Heavy', 'Hold Attack until the ring fills.'],
  ['kick', 'Kick', 'Kick at close range to create space.'],
  [
    'guard',
    'Guard',
    'Let go to block. Release the stick just before impact for a perfect block and 25 energy.',
  ],
  ['grab', 'Throw', 'Push toward a close rival and tap Attack when it turns green. Throws beat guard.'],
  ['dodge', 'Dodge', 'Double-tap the stick. Tap the center to retreat or an edge to dash that way.'],
];
const powers = [
  [
    'star',
    'Star',
    'Throw a ninja star from a distance. Each fighter has a different one. Recharges in 8 seconds.',
  ],
  [
    'skill',
    'Skill',
    'Tap Power to spend 50 energy. Melee hits, perfect blocks and dodges fill the blue bar.',
  ],
  [
    'super',
    'Super',
    'After 20 seconds, hold the gold Power button. A hit takes 300 HP (30%). You get one attempt per round.',
  ],
  [
    'dodge',
    'Escape',
    'When the ground lights up, dash clear of the marked area. Guard cannot stop a super.',
  ],
];
const guideRows = (rows) =>
  '<div class="guideRows">' +
  rows
    .map(([a, title, desc]) => '<div>' + icon(a) + '<div><b>' + title + '</b> ' + desc + '</div></div>')
    .join('') +
  '</div>';
export function controls(tab, canPractice) {
  const pages = ['Basics', 'Powers', 'Keys'];
  const keysGrid = `<p>Move with WASD. Release to block. The shortcuts below trigger each move directly.</p><div class="keygrid"><b>Action</b><b>Key</b>
    ${[['move', 'W A S D'], ...[4, 5, 3, 7, 8, 6, 0, 1, 2].map((i) => [actions[i], keys[i]]), ['pause', 'Esc']].map(([a, k]) => `<span>${icon(a)}${{ grab: 'Throw', light: 'Attack', skill: 'Power' }[a] || a}</span><kbd>${k}</kbd>`).join('')}</div>`;
  return (
    '<h3>How to play</h3><div class="guideTabs" role="group" aria-label="Guide section">' +
    pages
      .map(
        (name, i) =>
          '<button data-guide="' + i + '" aria-pressed="' + (i === tab) + '">' + name + '</button>',
      )
      .join('') +
    '</div>' +
    (canPractice ? button('practice', 'Try guided practice', 'target', 'primary lessonLink') : '') +
    (tab === 2
      ? keysGrid
      : tab === 1
        ? guideRows(powers)
        : '<p>Beat the CPU by knockout or lead on health after <b>60 seconds</b>. In Arcade Run, win five in a row to earn a trophy for your fighter.</p>' +
          guideRows(basics))
  );
}
export function moves(id) {
  const f = cast[id];
  const list = [
    ['light', f.light, 'Tap Attack.'],
    ['heavy', f.heavy, 'Hold Attack.'],
    ['kick', f.kick, 'Tap Kick up close.'],
    ['grab', 'Grab and throw', 'Push toward a close rival and tap Attack.'],
    ['star', f.star, f.throwing + ' Recharges in 8s.'],
    ['skill', f.skill, 'Tap Power · 50 energy. ' + f.use],
    ['super', f.superName, 'Hold Power after 20s. ' + f.evade],
    ['passive', f.trait, f.passive],
  ];
  return (
    '<div class="bio" style="--color:' +
    f.color +
    '"><div class="portrait art f' +
    id +
    '"></div><div class="moveList"><h3>' +
    f.name +
    '</h3><p>' +
    f.title +
    ' · ' +
    f.weapon +
    '</p>' +
    list
      .map(
        ([k, n, d]) =>
          '<div><small>' +
          k +
          '</small><b>' +
          n +
          '</b>' +
          (k === 'passive' ? '' : '<kbd>' + keys[actions.indexOf(k)] + '</kbd>') +
          '<p>' +
          d +
          '</p></div>',
      )
      .join('') +
    '</div></div>'
  );
}
export function graduated(name) {
  return (
    '<h3>Lesson complete</h3><p>You landed ' +
    name +
    '’s super. In a real duel, tap Power at 50 energy for a skill. After 20 seconds, hold Power for a super. A hit takes 300 HP.</p><div class="menu"><button class="primary" data-act="challenge">Choose a CPU rival ' +
    icon('next') +
    '</button><button class="secondary" data-act="practice">Practice again</button><button class="plain" data-act="leave">Main menu</button></div>'
  );
}
export const settings = (s) =>
  '<h3>Settings</h3><div class="opts">' +
  [
    ['music', 'Music'],
    ['sfx', 'Sound effects'],
    ['reduced', 'Reduce motion'],
    ['hints', 'Combat tips'],
    ...(document.body.classList.contains('touch') ? [['xl', 'Extra large controls']] : []),
  ]
    .map(
      ([id, n]) =>
        '<button data-option="' +
        id +
        '" aria-pressed="' +
        s[id] +
        '">' +
        n +
        '<b>' +
        (s[id] ? 'On' : 'Off') +
        '</b></button>',
    )
    .join('') +
  '</div><p>' +
  s.wins +
  ' CPU wins · Best streak ' +
  s.best +
  '</p>';
export const pause = (ids, practice) =>
  '<h3>Paused</h3><div class="pauseList"><button class="primary" data-act="resume">' +
  icon('play') +
  'Resume</button><div class="inline">' +
  button('move0', cast[ids[0]].name, 'moves', 'secondary') +
  button('move1', cast[ids[1]].name, 'moves', 'secondary') +
  '</div><div class="inline">' +
  button('help', 'Controls', 'help', 'secondary') +
  button('settings', 'Settings', 'settings', 'secondary') +
  '</div><button class="plain" data-act="leave">Leave ' +
  (practice ? 'practice' : 'duel') +
  '</button></div>';
export function result(m, save, run, score, stats) {
  const { winner: w, fighters } = m,
    winner = fighters[w === 2 ? 0 : w];
  const { advance, cleared, streak } = score;
  const title = cleared ? 'Champion' : w === 2 ? 'Draw' : w === 0 ? 'Victory' : 'Defeat';
  const next = advance ? cast[run.ids[run.index + 1]] : null;
  const caption =
    w === 2 ? 'Evenly matched' : cast[winner.id].name + ' wins with ' + Math.ceil(winner.hp) + ' HP';
  const note = run
    ? cleared
      ? 'Arcade trophy earned'
      : 'Arcade · Fight ' + (run.index + 1) + ' / ' + run.ids.length
    : m.time >= 60
      ? 'Time up'
      : 'Knockout';
  const measures = [
    ['Hits', stats.hits],
    ['Best combo', stats.longest],
    ['Blocks', stats.blocks],
    ['Perfect', stats.perfect],
  ];
  return `<div class="end"><div class="scores ${w === 1 ? 'loss' : ''}">
    <p class="outcome">${note}</p><h2>${title}</h2><p>${caption}</p>
    <div class="recap" aria-label="Your performance">${measures.map(([label, n]) => `<div><b>${n}</b>${label}</div>`).join('')}</div>
    <p class="streak">${icon('trophy')} Streak ${streak} · Best ${save.best}</p>
    <div class="menu"><button class="big primary" data-act="${advance ? 'advance' : 'rematch'}">${advance ? 'Next · ' + next.name : run ? 'New run' : 'Rematch'} ${icon('next')}</button>
      <button class="secondary" data-act="change">${run ? 'Pick fighter' : 'Change fighters'}</button><button class="plain" data-act="home">Main menu</button>
    </div></div></div>`;
}
