// Original plucked pentatonic theme and synthesized fight sounds.
let ctx,
  master,
  theme,
  noise,
  next = 0,
  beat = 0,
  active = false,
  profile,
  allowed = false;
function note(f, d, v, kind = 'sine', end = f, t = ctx.currentTime) {
  const a = kind === 'noise' ? ctx.createBufferSource() : ctx.createOscillator();
  const vol = ctx.createGain();
  if (kind === 'noise') {
    a.buffer = noise;
    a.playbackRate.value = f;
  } else {
    a.type = kind;
    a.frequency.setValueAtTime(f, t);
    a.frequency.exponentialRampToValueAtTime(end, t + d);
  }
  vol.gain.setValueAtTime(0.00001, t);
  vol.gain.linearRampToValueAtTime(v, t + 0.005);
  vol.gain.exponentialRampToValueAtTime(0.00001, t + d);
  a.connect(vol).connect(theme);
  a.start(t);
  a.stop(t + d + 0.01);
}
export function unlock() {
  try {
    if (!ctx) {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      master = ctx.createGain();
      master.connect(ctx.destination);
      theme = ctx.createGain();
      theme.connect(master);
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      let p = 0;
      for (let i = 0; i < data.length; i++) data[i] = p = p * 0.74 + (Math.random() - 0.5) * 0.5;
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    master.gain.value = allowed ? 0.62 : 0;
    theme.gain.value = profile?.music ? 1 : 0;
  } catch {}
}
export function mix(settings, enabled, playing) {
  profile = settings;
  allowed = !!enabled;
  const leftFight = active && !playing;
  active = playing;
  if (!ctx || !master || !theme) return;
  master.gain.value = allowed ? 0.62 : 0;
  theme.gain.value = profile?.music ? 1 : 0;
  // Cancel pending impacts and tails on pause, including a throw's landing.
  // Re-enabling audio must not play an old hit in the menu or next round.
  if (!allowed || !profile?.sfx || leftFight) {
    for (const source of voices) source.stop(ctx.currentTime);
    voices.clear();
    lastSwap.fill(-1);
  }
}

const voices = new Set();
const lastSwap = [-1, -1];
const metal = [1240, 1870, 595, 2220, 1430, 1690];

// A short band-limited air sweep gives each swing a direction; percussion
// and bell partials are separate so misses never sound like a successful hit.
function voice(source, output, at, duration, level, rise) {
  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0, at);
  amp.gain.linearRampToValueAtTime(level, at + rise);
  amp.gain.exponentialRampToValueAtTime(level * 0.18, at + rise + (duration - rise) * 0.36);
  amp.gain.exponentialRampToValueAtTime(0.00001, at + duration);
  output.connect(amp).connect(master);
  source.onended = () => voices.delete(source);
  voices.add(source);
  source.start(at);
  source.stop(at + duration + 0.005);
}
function air(at, from, to, duration, level, rise = 0.006) {
  const source = ctx.createBufferSource(),
    filter = ctx.createBiquadFilter();
  source.buffer = noise;
  filter.type = 'bandpass';
  filter.Q.value = 0.92;
  filter.frequency.setValueAtTime(from, at);
  filter.frequency.exponentialRampToValueAtTime(to, at + duration);
  source.connect(filter);
  voice(source, filter, at, duration, level, rise);
}
function tone(at, from, to, duration, level, shape = 'sine', rise = 0.003) {
  const source = ctx.createOscillator();
  source.type = shape;
  source.frequency.setValueAtTime(from, at);
  source.frequency.exponentialRampToValueAtTime(to, at + duration);
  voice(source, source, at, duration, level, rise);
}
function bell(at, hz, duration, level) {
  for (const [i, ratio] of [1, 2.02, 2.68, 4.1].entries()) {
    const f = ratio * hz;
    tone(at, f, f * 0.991, duration * (1 - 0.17 * i), level / (1 + i));
  }
}
function swing(t, action, id, windup) {
  // Peak shortly before the contact frame. Long, rising heavy cuts, short
  // bright blade passes and lower, hollow kicks remain distinct on a phone.
  switch (action) {
    case 'light':
      air(t, 980, 5300, 0.18, 0.76, (windup || 0.13) * 0.58);
      tone(t, metal[id], metal[id] * 0.67, 0.125, 0.044, 'sine', 0.027);
      break;
    case 'heavy': {
      const lead = windup || 0.36;
      air(t, 190, 2700, lead + 0.1, 1.02, lead * 0.78);
      tone(t, 65, 169, lead, 0.115, 'triangle', lead * 0.63);
      break;
    }
    case 'kick':
      air(t, 1950, 265, 0.25, 0.88, (windup || 0.18) * 0.62);
      tone(t, 340, 110, 0.19, 0.085, 'triangle', 0.078);
      break;
    case 'dodge':
      air(t, 3100, 260, 0.265, 0.67, 0.038);
      air(t + 0.09, 520, 2100, 0.165, 0.38, 0.014);
      break;
    case 'star':
      air(t, 540, 4900, 0.245, 0.55, 0.11);
      tone(t + 0.074, 2280, 925, 0.226, 0.068, 'sine', 0.049);
      break;
    case 'grab':
      air(t, 580, 1480, 0.19, 0.54, 0.068);
      break;
    case 'skill':
      air(t, 230, 2650, 0.32, 0.62, 0.073);
      tone(t, metal[id] / 5, metal[id] * 0.74, 0.245, 0.086, 'triangle', 0.054);
      break;
  }
}
function impact(t, e) {
  // The super release and the counter already contain their own impact.
  if (e.action === 'super' || e.action === 'counter') return;
  if (e.throw) {
    air(t, 2200, 310, 0.312, 0.85, 0.052);
    tone(t, 235, 95, 0.27, 0.16, 'triangle');
    // The rig touches down 80% into a .36s flight after .057s hit stop.
    const land = t + 0.345;
    air(land, 820, 120, 0.22, 1.06);
    tone(land, 152, 41, 0.32, 0.51, 'triangle');
    tone(land, 313, 84, 0.105, 0.19);
    air(land + 0.047, 520, 145, 0.3, 0.54);
  } else if (e.action === 'kick') {
    air(t, 1180, 355, 0.11, 0.97);
    tone(t, 228, 49, 0.196, 0.49, 'triangle');
    tone(t, 510, 112, 0.075, 0.16);
  } else if (e.action === 'star') {
    air(t, 3850, 960, 0.11, 0.73);
    tone(t, 1570, 640, 0.13, 0.105);
    tone(t, 240, 87, 0.092, 0.23, 'triangle');
  } else {
    const heavy = e.action !== 'light',
      hz = metal[e.id] || metal[0];
    air(t, heavy ? 1720 : 3200, 480, heavy ? 0.21 : 0.105, 0.96);
    tone(t, heavy ? 144 : 316, heavy ? 39 : 97, heavy ? 0.33 : 0.146, heavy ? 0.5 : 0.3, 'triangle');
    tone(t, hz, hz * 0.83, heavy ? 0.26 : 0.127, 0.104);
    if (heavy) {
      tone(t, 345, 107, 0.105, 0.16);
      air(t + 0.018, 5400, 350, 0.19, 0.73);
      tone(t + 0.042, 172, 57, 0.235, 0.16, 'triangle');
    }
  }
}

// Each release keeps the fighter's timbre even when the rival escapes.
// Only a confirmed connection gets the shared bass drop and delayed thump.
function unleash(t, e) {
  const id = e.id ?? 0;
  air(t, 3100, 225, 0.47, 0.85);
  switch (id) {
    case 0: // Fire travelling along a hot blade
      air(t, 420, 4100, 0.36, 1.08, 0.08);
      tone(t, 1640, 435, 0.31, 0.105);
      air(t + 0.14, 860, 130, 0.56, 0.95);
      break;
    case 1: // Two interleaving folds
      for (let i = 0; i < 4; i++) {
        const at = t + 0.064 * i;
        air(at, 5400, 560, 0.137, 0.8);
        tone(at, 2480 - i * 280, 700, 0.123, 0.083);
      }
      break;
    case 2: // A cast bell with inharmonic partials
      bell(t, 196, 1.18, 0.18);
      tone(t + 0.052, 399, 392, 0.87, 0.089);
      air(t + 0.118, 640, 215, 0.6, 0.87);
      break;
    case 3: // A ring of ice lances
      for (const [i, hz] of [1479, 1975, 2217, 2959, 3949].entries()) {
        tone(t + i * 0.034, hz, hz * 0.971, 0.37, 0.096);
        air(t + i * 0.034, 6400, 2060, 0.096, 0.55);
      }
      break;
    case 4: // Three corners of a lightning circuit
      for (let i = 0; i < 3; i++) {
        const at = t + i * 0.081;
        tone(at, 1380 + 300 * i, 218, 0.113, 0.076, 'sawtooth');
        air(at, 4400, 145, 0.182, 1.15);
      }
      break;
    case 5: // Two broad gusts and the whistle of a fan
      air(t, 270, 2700, 0.41, 0.95, 0.118);
      air(t + 0.129, 2100, 180, 0.43, 1.02, 0.144);
      tone(t, 630, 1510, 0.36, 0.075, 'sine', 0.145);
      break;
  }
  if (e.hit) {
    tone(t, 180, 35, 0.49, 0.48, 'triangle');
    tone(t, 519, 93, 0.133, 0.15);
    tone(t + 0.097, 137, 45, 0.42, 0.27, 'triangle');
    air(t + 0.097, 670, 145, 0.42, 0.88);
  }
}

export function sound(type, e = {}, windup) {
  if (!allowed || !ctx || !master || !profile?.sfx) return;
  const t = ctx.currentTime;
  switch (type) {
    case 'champion':
    case 'victory':
    case 'defeat':
    case 'draw': {
      const motif = {
        champion: [440, 554, 660, 880, 1108, 1320],
        victory: [440, 660, 880],
        defeat: [392, 330, 220],
        draw: [392, 392],
      }[type];
      motif.forEach((hz, i) => bell(t + 0.116 * i, hz, i === motif.length - 1 ? 0.82 : 0.41, 0.105));
      break;
    }
    case 'ui':
      tone(t, 550, 880, 0.14, 0.1);
      tone(t, 1100, 1100, 0.12, 0.05);
      break;
    case 'attack':
      swing(t, e.action, e.id ?? 0, windup);
      break;
    case 'catch':
      air(t, 1680, 580, 0.112, 0.9);
      tone(t, 403, 131, 0.122, 0.27, 'triangle');
      tone(t + 0.024, 148, 78, 0.142, 0.19);
      break;
    case 'block':
      air(t, 3320, 730, 0.133, 0.94);
      bell(t, e.defense === 'clash' ? 1072 : 692, 0.35, 0.158);
      tone(t, 315, 90, 0.158, 0.23, 'triangle');
      break;
    case 'perfect':
      if (e.defense === 'dodge') {
        air(t, 1840, 340, 0.26, 0.66, 0.046);
        tone(t, 630, 1130, 0.198, 0.076);
      } else {
        air(t, 3680, 1650, 0.089, 0.79);
        bell(t, 1174, 0.42, 0.166);
        bell(t + 0.057, 1760, 0.38, 0.106);
        tone(t, 395, 148, 0.16, 0.196, 'triangle');
      }
      break;
    case 'hit':
      impact(t, e);
      break;
    case 'burst':
      // A star can burst harmlessly. Body impact belongs to the hit event.
      air(t, 4300, 490, 0.235, 0.52);
      break;
    case 'warn': {
      // The same bell always warns the defender. Each weapon then answers
      // with its own rising overtone before the release at 0.70 seconds.
      const hz = metal[e.id] || metal[0];
      bell(t, 311, 0.73, 0.175);
      air(t, 160, 2260, 0.67, 0.73, 0.55);
      tone(t + 0.09, hz / 8, hz / 2, 0.55, 0.108, 'triangle', 0.39);
      tone(t + 0.32, hz / 3, hz, 0.34, 0.062, 'sine', 0.24);
      break;
    }
    case 'ready':
      bell(t, 659, 0.36, 0.12);
      bell(t + 0.115, 988, 0.48, 0.105);
      break;
    case 'start':
      bell(t, 440, 0.82, 0.19);
      break;
    case 'end':
      bell(t + 0.08, 330, 1.18, 0.18);
      break;
    case 'clash':
      air(t, 3500, 230, 0.34, 1.05);
      bell(t, 588, 0.62, 0.19);
      tone(t, 198, 48, 0.29, 0.37, 'triangle');
      break;
    case 'release':
      unleash(t, e);
      break;
    case 'swap':
      // The simulation emits one marker at each end of the same teleport.
      if (t - lastSwap[e.side] < 0.04) break;
      lastSwap[e.side] = t;
      air(t, 430, 3490, 0.186, 0.57, 0.071);
      tone(t, 465, 1480, 0.173, 0.078);
      break;
    case 'counter':
      bell(t, 934, 0.32, 0.155);
      tone(t, 243, 62, 0.22, 0.38, 'triangle');
      air(t + 0.038, 2690, 260, 0.21, 0.83);
      tone(t + 0.058, 590, 132, 0.163, 0.13);
      break;
  }
}
const riff = [
  0, 7, 12, 14, 15, 14, 12, 7, 0, 3, 7, 10, 12, 10, 7, 3, -2, 5, 10, 12, 17, 15, 12, 10, 3, 7, 10, 12,
  14, 10, 7, 3,
];
export function music() {
  if (!allowed || !ctx || !profile?.music || ctx.currentTime < next - 0.06) return;
  const t = Math.max(next, ctx.currentTime),
    i = beat++ % 32;
  next = t + (active ? 0.205 : 0.325);
  if (i % 2 === 0 || active)
    note(220 * 2 ** (riff[i] / 12), 0.55, 0.082, 'triangle', 220 * 2 ** (riff[i] / 12), t);
  if (i % 8 === 0) note(i === 16 ? 98 : 110, 1.85, 0.12, 'sine', i === 16 ? 98 : 110, t);
  if (active && (i % 4 === 0 || i % 8 === 5)) note(120, 0.34, 0.28, 'sine', 38, t);
  if (active && i % 4 === 2) note(1.1, 0.12, 0.19, 'noise', 1, t);
}
