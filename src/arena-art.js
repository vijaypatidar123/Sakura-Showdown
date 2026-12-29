// Repaint the same surfaces when the time of day changes. Units are canvas pixels.
const tau = Math.PI * 2;
export function seeded(seed) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
}
function canvas(w, h = w, surface) {
  const el = surface || document.createElement('canvas');
  el.width = w;
  el.height = h;
  return el.getContext('2d');
}
function disk(g, x, y, r, color) {
  g.beginPath();
  g.arc(x, y, r, 0, tau);
  g.fillStyle = color;
  g.fill();
}
function vertical(g, y0, y1, ...colors) {
  const grd = g.createLinearGradient(0, y0, 0, y1);
  colors.forEach((col, i) => grd.addColorStop(i / (colors.length - 1), col));
  return grd;
}
function halo(g, x, y, r, c) {
  const s = g.createRadialGradient(x, y, 0, x, y, r);
  s.addColorStop(0, c + 'ec');
  s.addColorStop(0.26, c + '72');
  s.addColorStop(1, c + '00');
  g.fillStyle = s;
  g.fillRect(x - r, y - r, r * 2, r * 2);
}
// Paper lanterns above the far side of the lake. Placement is independent
// of the terrain seed so the skyline stays fixed between the two settings.
function skyLanterns(g) {
  const rand = seeded(584);
  for (let i = 0; i < 115; i++) {
    const x = rand() * 2560,
      y = 144 + rand() * 320,
      r = 1.6 + rand() ** 3 * 5;
    if (Math.hypot(x - 1280, y - 454) < 129) continue;
    g.save();
    g.translate(x, y);
    g.rotate(0.2 * rand() - 0.1);
    g.scale(r, r);
    g.globalAlpha = 0.46 + r / 18;
    halo(g, 0, 0, 5.8, '#f84f2e');
    g.beginPath();
    g.moveTo(-0.84, -1.2);
    g.quadraticCurveTo(0, -1.52, 0.84, -1.2);
    g.lineTo(0.61, 0.94);
    g.lineTo(-0.61, 0.94);
    g.fillStyle = vertical(g, -1.2, 1, '#e73f38', '#ff993b', '#fff2a1');
    g.fill();
    g.fillStyle = '#bb5a34';
    g.fillRect(-0.59, 0.94, 1.18, 0.2);
    g.restore();
  }
}

export function skyline(night = false, surface) {
  const g = canvas(2560, 1024, surface),
    rand = seeded(873),
    mid = 1280;
  g.fillStyle = night
    ? vertical(g, 0, 588, '#04091e', '#081039', '#122964', '#24528a', '#779ad8')
    : vertical(g, 0, 588, '#090e2d', '#131945', '#342668', '#8e427f', '#ff8a83');
  g.fillRect(0, 0, 2560, 1024);
  for (let i = 0; i < 1200; i++) {
    const x = rand() * 2560,
      y = rand() * 420;
    g.fillStyle = i % 3 ? '#c9e5ff80' : '#f8d9aa7a';
    g.fillRect(x, y, 1 + rand(), 1 + rand());
    if (i % 36 === 0) {
      halo(g, x, y, 9, '#83b6ff');
      g.fillStyle = '#fffbf0';
      g.fillRect(x - 5, y, 10, 1);
      g.fillRect(x, y - 6, 1, 12);
    }
  }
  const moon = night ? 441 : 452,
    r = night ? 84 : 70;
  halo(g, mid, moon, 445, night ? '#488ed6' : '#ff9470');
  halo(g, mid, moon, 155, night ? '#7fcdf4' : '#ffb465');
  if (night) {
    g.beginPath();
    g.arc(mid, moon, r * 1.42, 0, tau);
    g.strokeStyle = '#cdf3ff44';
    g.lineWidth = 2;
    g.stroke();
  }
  disk(g, mid, moon, r + 2, night ? '#e1fbff' : '#fffbd6');
  disk(
    g,
    mid,
    moon,
    r,
    night
      ? vertical(g, moon - r, moon + r, '#efffff', '#b4efff', '#77b6ea')
      : vertical(g, moon - r, moon + r, '#fffde3', '#ffedb6', '#ffbc90'),
  );
  g.save();
  g.clip();
  for (let i = 0; i < 95; i++)
    disk(
      g,
      mid + (rand() - 0.5) * 155,
      moon + (rand() - 0.5) * 155,
      rand() * 14,
      night ? '#3b90c322' : '#ff926410',
    );
  g.restore();
  for (let i = 0; i < 72; i++) {
    const x = rand() * 2560,
      y = 220 + rand() * 245,
      w = rand() * 250 + 60;
    const under = y > 343;
    g.fillStyle = night ? '#172e6566' : under ? '#e4828a6c' : '#6248838a';
    if (Math.abs(x - mid) < 125 && Math.abs(y - 452) < 44) continue;
    g.beginPath();
    g.moveTo(x - w, y);
    for (let j = -1; j <= 1; j += 0.1) g.lineTo(x + j * w, y - (2 + rand() * 11) * (1 - j * j));
    g.lineTo(x + w * 0.55, y + 4);
    g.lineTo(x - w * 0.48, y + 3);
    g.fill();
    g.fillStyle = night ? '#86c7e06c' : under ? '#ffcf9388' : '#ffafa468';
    g.fillRect(x - w * 0.5, y + 4, w * 0.8, 1);
  }
  if (night) skyLanterns(g);
  // Layered mountains with backlit peaks.
  for (let k = 0; k < 3; k++) {
    let y = 0;
    g.beginPath();
    g.moveTo(0, 1024);
    for (let x = 0; x <= 2570; x += 7) {
      y = y * 0.84 + rand() * 8 - 4;
      g.lineTo(
        x,
        492 + 38 * k + y - 64 * Math.abs(Math.sin((x - mid) / 167 + k * 1.3)) - 16 * Math.sin(x / 27),
      );
    }
    g.lineTo(2560, 1024);
    g.closePath();
    g.fillStyle = night ? ['#37568d', '#273c79', '#192860'][k] : ['#8d5489', '#67447c', '#403465'][k];
    g.fill();
    g.strokeStyle = night ? '#80dfff96' : '#ef9c9c60';
    g.lineWidth = 2;
    g.stroke();
  }
  // Neon towers, kept low in the middle to silhouette the shrine gate.
  for (let k = 0; k < 3; k++) {
    const base = 583 + 32 * k;
    for (let x = -20; x < 2560;) {
      const w = Math.floor(12 + rand() * (25 + 6 * k)),
        h = Math.round(
          20 +
            rand() * 76 +
            Math.pow(rand(), 2) * (214 - 52 * k) * Math.min(1, Math.abs(x - mid) / 355),
        );
      const y = base - h,
        face = w * 0.7;
      const edge = ['#ff85da', '#88dbfd', '#ffb385', '#b18dff'][Math.floor(rand() * 4)];
      const body = night ? ['#202e63', '#131945', '#101632'][k] : ['#573679', '#342d62', '#23274f'][k];
      g.fillStyle = body;
      g.fillRect(x, y, w, h);
      g.fillStyle = '#14173f8c';
      g.fillRect(x + face, y, w - face, h);
      if (rand() < 0.65) {
        g.fillStyle = body;
        g.fillRect(x + w * 0.22, y - 8, w * 0.52, 10);
        g.fillRect(x + w * 0.4, y - 29, 2, 28);
        halo(g, x + w * 0.4, y - 30, 8, edge);
        disk(g, x + w * 0.4, y - 30, 1.6, '#fff9ee');
      }
      g.fillStyle = edge + '77';
      for (let wy = y + 5; wy < base; wy += 7)
        for (let wx = x + 4; wx < x + face - 3; wx += 6) if (rand() > 0.55) g.fillRect(wx, wy, 3, 3);
      if (h > 115) {
        g.fillStyle = edge;
        g.fillRect(x + face - 1, y, 2, Math.min(h * 0.7, 60));
        g.fillRect(x, y, face, 2);
        halo(g, x + face, y, 14, edge);
      }
      if (rand() < 0.2) {
        g.fillStyle = edge + 'c0';
        for (let a = 0; a < 6; a++) g.fillRect(x + 1, y + 12 + a * 5, w * 0.22, 3);
      }
      x += Math.floor(w * (0.95 + rand() * 0.7));
    }
    g.fillStyle = night
      ? vertical(g, base - 200, base + 10, '#5e8cf000', k === 2 ? '#172c53' : '#66bdd478')
      : vertical(g, base - 200, base + 10, '#ce99ff00', k === 2 ? '#39345f' : '#de8fa9af');
    g.fillRect(0, base - 200, 2560, 420);
  }
  g.fillStyle = vertical(g, 642, 842, '#312d5600', '#222145', '#111630');
  g.fillRect(0, 642, 2560, 400);
  g.fillStyle = vertical(g, 0, 80, '#090e2d', '#090e2d00');
  g.fillRect(0, 0, 2560, 80);
  return g.canvas;
}

// Streaks of silver moonlight and warm standing lanterns caught in the stone.
function reflectedLight(g) {
  const rand = seeded(72);
  g.save();
  g.globalCompositeOperation = 'screen';
  for (const x of [0, -212, 212, -565, 565]) {
    const moon = x === 0;
    g.save();
    g.translate(x, Math.abs(x) > 400 ? -488 : -686);
    g.scale(moon ? 1 : 0.35, 1);
    g.globalAlpha = moon ? 0.35 : 0.56;
    halo(g, 0, 42, moon ? 420 : 234, moon ? '#378cf3' : '#ff7423');
    for (let i = 0; i < 72; i++) {
      const t = rand();
      g.globalAlpha = (1 - t) * rand() * 0.33;
      g.fillStyle = moon ? '#bbf4ff' : '#ffd292';
      g.fillRect((rand() - 0.65) * 173, t * (moon ? 460 : 312), 12 + rand() * 68, 1 + rand() * 3);
    }
    g.restore();
  }
  g.restore();
}

export function platformArt(night = false, surface) {
  const g = canvas(1536, 1536, surface),
    rand = seeded(901);
  g.translate(768, 768);
  g.fillStyle = '#10182c';
  g.fillRect(-768, -768, 1536, 1536);
  // Bevels and subtle mineral streaks on the paved basalt floor.
  for (let row = -8; row <= 7; row++)
    for (let col = -6; col <= 5; col++) {
      const x = col * 154 + ((row + 8) % 2) * 77,
        y = row * 99;
      const grade = Math.round(rand() * 8);
      g.fillStyle = 'rgb(' + (33 + grade) + ',' + (40 + grade) + ',' + (62 + grade) + ')';
      g.fillRect(x + 1, y + 1, 152, 97);
      g.fillStyle = '#9ab6e83d';
      g.fillRect(x + 1, y + 1, 152, 1.8);
      g.fillRect(x + 1, y, 1.5, 98);
      g.fillStyle = '#080b1d6a';
      g.fillRect(x + 1, y + 96, 152, 2);
      for (let i = 0; i < 17; i++) {
        g.fillStyle = i % 4 ? '#bfdeff0a' : '#0b122915';
        g.fillRect(x + rand() * 121, y + rand() * 94, rand() * 33, rand() * 3);
      }
    }
  g.globalAlpha = 0.5;
  halo(g, 0, -380, 930, night ? '#437aca' : '#687cbd');
  if (night) reflectedLight(g);
  else {
    halo(g, -520, -410, 320, '#ee8f89');
    halo(g, 520, -410, 320, '#ee8f89');
  }
  g.globalAlpha = 1;
  function ring(r, col, w = 1, a = 0, b = tau) {
    g.beginPath();
    g.arc(0, 0, r, a, b);
    g.strokeStyle = col;
    g.lineWidth = w;
    g.stroke();
  }
  function lozenge(y, w, h, col) {
    g.beginPath();
    g.moveTo(0, y - h);
    g.lineTo(w, y);
    g.lineTo(0, y + h);
    g.lineTo(-w, y);
    g.closePath();
    g.fillStyle = col;
    g.fill();
  }
  ring(748, '#171d31', 39);
  ring(763, '#936443', 7);
  ring(760, '#e6a56c', 2);
  ring(730, '#92634a', 3);
  ring(717, '#ffb970', 5);
  ring(717, '#fff3be', 2);
  ring(700, '#ebac774d', 19);
  ring(685, '#d299685f', 2);
  ring(652, '#b3bfde49', 2);
  ring(395, '#e8b08b47', 2);
  ring(383, '#e8b08b47', 4);
  for (let i = 0; i < 72; i++) {
    g.rotate(tau / 72);
    lozenge(745, 5, 7, '#f4bc77');
    ring(701, '#fbd293a0', 3, 0.009, 0.076);
    if (i % 6 === 0) {
      lozenge(688, 24, 28, '#222539');
      lozenge(688, 16, 21, '#d09d66');
      lozenge(688, 10, 15, '#272b47');
      lozenge(688, 6, 9, '#f6d389');
      lozenge(389, 9, 13, '#e8b08b88');
    }
  }
  // Six-petal shrine crest and inlaid bell.
  g.save();
  g.globalAlpha = 0.52;
  for (let i = 0; i < 6; i++) {
    g.rotate(tau / 6);
    g.beginPath();
    g.moveTo(0, 112);
    g.bezierCurveTo(-112, 164, -113, 288, -25, 343);
    g.lineTo(0, 319);
    g.lineTo(25, 343);
    g.bezierCurveTo(113, 288, 112, 164, 0, 112);
    g.fillStyle = '#ac89a644';
    g.fill();
    g.strokeStyle = '#dcab83';
    g.lineWidth = 5;
    g.stroke();
    lozenge(234, 12, 65, '#e4bd94ad');
    g.rotate(tau / 12);
    lozenge(300, 7, 45, '#efc282');
    g.rotate(-tau / 12);
  }
  ring(110, '#d6b590', 5);
  disk(g, 0, 5, 77, '#eaba83');
  disk(g, 0, 33, 18, '#17213a');
  g.fillStyle = '#17213a';
  g.fillRect(-8, 33, 16, 57);
  g.fillRect(-85, -5, 170, 10);
  g.restore();
  for (let i = 0; i < 360; i++) {
    const a = rand() * tau,
      r = 320 + Math.sqrt(rand()) * 433,
      x = Math.cos(a) * r,
      y = Math.sin(a) * r;
    g.beginPath();
    g.ellipse(x, y, 2 + rand() * 3, 1 + rand(), a, 0, tau);
    g.fillStyle = i % 2 ? '#eb758e8a' : '#ffc09882';
    g.fill();
  }
  return g.canvas;
}

export function petals(night = false, surface) {
  const g = canvas(256, 256, surface),
    rand = seeded(779);
  const palette = night
    ? ['#191d4f', '#322967', '#534393', '#9262ae', '#e490d9', '#d6e6ff', '#8887d5']
    : ['#702454', '#8d2055', '#c13768', '#e95980', '#f98993', '#ffd1ae', '#ff91a5'];
  function flake(x, y, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, r * 1.45, r, rand() * 2, 0, tau);
    g.fill();
  }
  // Sakura crown texture is repeated on many individual branch tips in space.
  for (let k = 0; k < 80; k++) {
    const a = rand() * tau,
      d = Math.sqrt(rand()),
      x = 128 + Math.cos(a) * 96 * d,
      y = 132 + Math.sin(a) * 80 * d;
    const m = 5 + rand() * 16;
    flake(x, y, m, palette[0]);
  }
  for (let k = 0; k < 720; k++) {
    const a = rand() * tau,
      d = Math.sqrt(rand()),
      x = 128 + Math.cos(a) * 103 * d,
      y = 130 + Math.sin(a) * 91 * d;
    const shade = y + rand() * 91;
    const col = palette[shade > 236 ? 1 : shade > 164 ? 2 : shade > 123 ? 3 : 4];
    flake(x, y, 1 + rand() * 8, col);
    if (k % 3 === 0) flake(x, y - 4, 2 + rand() * 2.5, palette[shade < 180 ? 5 : 6]);
  }
  for (let i = 0; i < 130; i++) {
    const a = rand() * tau;
    flake(
      128 + Math.cos(a) * (85 + rand() * 41),
      128 + Math.sin(a) * (78 + rand() * 38),
      1 + rand() * 3,
      night ? '#9a91f8' : '#ff7b9d',
    );
  }
  return g.canvas;
}

export function flare() {
  const g = canvas(96);
  const o = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  o.addColorStop(0, '#ffe7aa');
  o.addColorStop(0.13, '#ffb461dc');
  o.addColorStop(0.36, '#f5704281');
  o.addColorStop(0.67, '#d2482d28');
  o.addColorStop(1, '#b32e1800');
  g.fillStyle = o;
  g.fillRect(0, 0, 96, 96);
  return g.canvas;
}
