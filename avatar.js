// Pixel-Avatar v2: 80x150-Raster, realistischere Proportionen, lässige Pose.
const AW = 80, AH = 150;
function rng(seed) { return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

class Layer {
  constructor(w = AW, h = AH) { this.w = w; this.h = h; this.d = new Array(w * h).fill(null); }
  px(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < this.w && y < this.h) this.d[y * this.w + x] = c; }
  get(x, y) { if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null; return this.d[y * this.w + x]; }
  rect(x0, y0, x1, y1, c) { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.px(x, y, c); }
  ell(cx, cy, rx, ry, c) { for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) { const dx = (x - cx) / rx, dy = (y - cy) / ry; if (dx * dx + dy * dy <= 1) this.px(x, y, typeof c === 'function' ? c(dx, dy, x, y) : c); } }
  // Kapsel (Glied) mit Schattierung: side -1 (links, Licht) .. 1 (rechts, Schatten)
  cap(ax, ay, bx, by, ra, rb, c) {
    const x0 = Math.floor(Math.min(ax, bx) - Math.max(ra, rb) - 1), x1 = Math.ceil(Math.max(ax, bx) + Math.max(ra, rb) + 1);
    const y0 = Math.floor(Math.min(ay, by) - Math.max(ra, rb) - 1), y1 = Math.ceil(Math.max(ay, by) + Math.max(ra, rb) + 1);
    const vx = bx - ax, vy = by - ay, l2 = vx * vx + vy * vy || 1, len = Math.sqrt(l2);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      let t = ((x - ax) * vx + (y - ay) * vy) / l2; t = Math.max(0, Math.min(1, t));
      const px = ax + vx * t, py = ay + vy * t, r = ra + (rb - ra) * t;
      const dx = x - px, dy = y - py; const d = Math.hypot(dx, dy);
      if (d <= r) { const nx = -vy / len, ny = vx / len; let side = (dx * nx + dy * ny) / r; if (vy < 0) side = -side; this.px(x, y, typeof c === 'function' ? c(-side, t, x, y) : c); }
    }
  }
  poly(pts, c) {
    const ys = pts.map(p => p[1]); const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
    for (let y = y0; y <= y1; y++) {
      const xs = []; const yy = y + 0.5;
      for (let i = 0; i < pts.length; i++) { const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length]; if ((ay <= yy && by > yy) || (by <= yy && ay > yy)) xs.push(ax + (yy - ay) * (bx - ax) / (by - ay)); }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) { const l = Math.round(xs[k]), r = Math.round(xs[k + 1]) - 1; for (let x = l; x <= r; x++) this.px(x, y, typeof c === 'function' ? c(x, y, l, r) : c); }
    }
  }
  map(x0, y0, rows, pal, flip = false) { rows.forEach((r, j) => { [...r].forEach((ch, i) => { if (pal[ch]) this.px(flip ? x0 + r.length - 1 - i : x0 + i, y0 + j, pal[ch]); }); }); }
  outline(c, skip = () => false) {
    const add = [];
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { if (this.get(x, y)) continue; if (this.get(x + 1, y) || this.get(x - 1, y) || this.get(x, y + 1) || this.get(x, y - 1)) if (!skip(x, y)) add.push([x, y]); }
    add.forEach(([x, y]) => this.px(x, y, c));
  }
  merge(o) { for (let i = 0; i < o.d.length; i++) if (o.d[i]) this.d[i] = o.d[i]; return this; }
  draw(ctx, s = 1, ox = 0, oy = 0) { for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) { const c = this.d[y * this.w + x]; if (c) { ctx.fillStyle = c; ctx.fillRect(ox + x * s, oy + y * s, s, s); } } }
}
const tone = (hi, base, sh) => (side) => side > 0.35 ? sh : side < -0.55 ? hi : base;

// ---------- Farben ----------
const P = {
  skin: '#e9b48c', skinSh: '#cf916a', skinHi: '#f5cba7', skinOl: '#7d4a35',
  hair: '#5e3b2b', hairDk: '#3e261d', hairOl: '#261712', car: '#a87448', carHi: '#d3a06a', hairMid: '#7a4d36',
  eye: '#2f1c17', iris: '#6b3d25', white: '#ffffff', lip: '#c9586a', lipDk: '#8a3242', teeth: '#fff8f0',
  gold: '#d4a443', goldHi: '#f6dc8c', goldDk: '#9a7128'
};

// ---------- Skelett (lässige Standbein-Spielbein-Pose) ----------
const SK = {
  head: [40, 23], neck: [40, 36],
  shL: [29, 44], shR: [51, 44],
  elL: [20, 58], wrL: [26, 69],        // Hand an der Hüfte abgestützt
  elR: [55, 64], wrR: [56, 82],        // Arm locker hängend
  hipL: [34, 80], knL: [33, 109], anL: [34, 138],   // Standbein
  hipR: [45, 80], knR: [49, 108], anR: [54, 136]    // Spielbein, leicht ausgestellt
};
const TORSO = [[34, 41], [46, 41], [52, 44], [52, 52], [49, 64], [51, 74], [52, 82], [28, 82], [29, 74], [31, 64], [28, 52], [28, 44]];

// ---------- Ebene: Körper ----------
function layerBody() {
  const L = new Layer(); const T = tone(P.skinHi, P.skin, P.skinSh);
  // Beine
  L.cap(...SK.hipL, ...SK.knL, 6.2, 4.2, T); L.cap(...SK.knL, ...SK.anL, 4.2, 2.6, T);
  L.cap(...SK.hipR, ...SK.knR, 6.0, 4.0, T); L.cap(...SK.knR, ...SK.anR, 4.0, 2.5, T);
  L.ell(SK.anL[0] - 1, SK.anL[1] + 3, 4, 2.2, P.skin); L.ell(SK.anR[0] + 1, SK.anR[1] + 3, 4, 2.2, P.skin);
  // Rumpf
  L.poly(TORSO, (x, y, l, r) => x > r - 4 ? P.skinSh : P.skin);
  // Arme
  L.cap(...SK.shL, ...SK.elL, 3.6, 3.0, T); L.cap(...SK.elL, ...SK.wrL, 3.0, 2.4, T);
  L.cap(...SK.shR, ...SK.elR, 3.6, 3.0, T); L.cap(...SK.elR, ...SK.wrR, 3.0, 2.4, T);
  // Hals
  L.rect(37, 32, 43, 42, P.skin); L.rect(41, 35, 43, 42, P.skinSh); L.rect(37, 34, 43, 35, P.skinSh);
  // Ohren
  L.ell(30.5, 24, 1.6, 2.8, P.skin); L.ell(49.5, 24, 1.6, 2.8, P.skinSh);
  // Kopf: etwas schmaleres Kinn
  L.ell(40, 22, 9.6, 11.5, (dx, dy) => (dx > 0.68 || (dy > 0.7 && dx > 0.2)) ? P.skinSh : (dx < -0.3 && dx > -0.75 && dy < -0.1 && dy > -0.6) ? P.skinHi : P.skin);
  for (let y = 29; y <= 34; y++) { const w = Math.round(9.6 - (y - 28) * 1.35); for (let x = 40 - 12; x <= 40 + 12; x++) if (Math.abs(x - 40) > w && L.get(x, y) && y > 30 && Math.abs(x - 40) < 10) L.px(x, y, null); }
  L.outline(P.skinOl);
  return L;
}

// ---------- Ebene: Hände (liegt über dem Outfit) ----------
const NAILS = {
  natur: { name: 'Natur', c: null },
  schwarz: { name: 'Schwarz', c: '#141418', reward: true },
  bordeaux: { name: 'Bordeaux', c: '#7a1f34', reward: true },
  nude: { name: 'Nude', c: '#e9c2b0', reward: true },
  gold: { name: 'Gold-Glitzer', c: '#e2b24c', reward: true }
};
function layerHands(nail = 'natur') {
  const L = new Layer();
  L.ell(SK.wrR[0], SK.wrR[1] + 3, 2.6, 3.6, (dx) => dx > 0.4 ? P.skinSh : P.skin);
  // Hand an der Hüfte: Handrücken nach vorn, Finger zeigen schräg nach hinten unten
  L.ell(27.5, 70.5, 2.3, 2.8, (dx, dy) => dy > 0.4 ? P.skinSh : dx < -0.3 && dy < 0 ? P.skinHi : P.skin);
  L.px(29, 73, P.skinSh);
  L.outline(P.skinOl);
  const c = NAILS[nail] && NAILS[nail].c;
  if (c) { [[55, 88], [57, 88], [56, 89]].forEach(([x, y]) => L.px(x, y, c)); [[29, 72], [29, 74]].forEach(([x, y]) => L.px(x, y, c)); }
  return L;
}
const BRACELETS = {
  reif: { name: 'Goldarmreif', reward: true },
  glieder: { name: 'Gliederarmband', reward: true },
  stapel: { name: 'Armreifen-Stapel', reward: true }
};
function layerBracelets(kind) {
  const L = new Layer(); if (!kind) return L;
  const G = [P.goldHi, P.gold, P.goldDk];
  // Handgelenk rechts im Bild (hängender Arm) und links (Arm an der Hüfte)
  const band = (x0, y, w, pat) => { for (let i = 0; i < w; i++) L.px(x0 + i, y, G[pat(i)]); };
  const rows = kind === 'stapel' ? [0, 1, 2] : [0];
  rows.forEach(k => {
    band(53, 80 - k, 6, i => kind === 'glieder' ? (i % 2 ? 0 : 2) : i < 2 ? 0 : i < 4 ? 1 : 2);
    [[24, 66 - k], [25, 67 - k], [26, 68 - k], [27, 68 - k]].forEach(([x, y], i) => L.px(x + k, y + k, G[kind === 'glieder' ? (i % 2 ? 0 : 2) : Math.min(2, i)]));
  });
  return L;
}

// ---------- Ebene: Gesicht ----------
function layerFace(blink = false) {
  const L = new Layer();
  const pal = { L: P.eye, D: P.eye, I: P.iris, W: P.white, S: P.skinSh, B: P.hairDk };
  if (!blink) {
    L.map(33, 20, ['.LLLL', 'LDWID', '.DIID', '..SS.'], pal);
    L.map(42, 20, ['LLLL.', 'DWIDL', 'DIID.', '.SS..'], pal);
  } else {
    L.map(33, 21, ['.....', 'LLLLL', '.SSS.'], pal); L.map(42, 21, ['.....', 'LLLLL', '.SSS.'], pal);
  }
  // Brauen
  L.map(32, 16, ['..BBBB', 'BBB...'], pal); L.map(42, 16, ['BBBB..', '...BBB'], pal);
  // Nase
  L.px(41, 23, P.skinSh); L.px(41, 24, P.skinSh); L.px(41, 25, P.skinSh); L.px(39, 26, P.skinSh); L.px(40, 26, P.skinSh); L.px(42, 26, P.skinSh);
  // Wangen (dezent)
  [[33, 26], [34, 26], [46, 26], [47, 26]].forEach(([x, y]) => L.px(x, y, '#e7a08c'));
  // ruhiges, geschlossenes Lächeln (rechter Mundwinkel etwas höher)
  L.map(36, 28, [
    'D.ULLLU..D',
    '.DDDDDDDD.',
    '..LLLLLL..',
    '...SSSS...'], { D: P.lipDk, U: '#b3505f', L: P.lip, S: P.skinSh });
  return L;
}

// ---------- Haare ----------
const BLOND = { [P.hair]: '#b98a52', [P.hairDk]: '#8c6236', [P.hairMid]: '#c99c62', [P.car]: '#e3bd7c', [P.carHi]: '#f5e0a8' };
function hairTex(L, mask, seed, blond = false, tipFn = (x, y) => (y - 18) / 30, freq = 1.15) {
  const r = rng(seed); const ph = r() * 6;
  for (let y = 0; y < AH; y++) for (let x = 0; x < AW; x++) {
    if (!mask(x, y)) continue;
    const tip = Math.min(1, Math.max(0, tipFn(x, y)));
    if (blond && tip > 0.62 + Math.sin(x * 0.9) * 0.06) {
      const v2 = Math.sin(x * freq + ph + Math.sin(y * 0.72 + x * 0.35) * 2.4);
      L.px(x, y, v2 < -0.6 ? BLOND[P.hairDk] : v2 > 0.6 ? BLOND[P.carHi] : v2 > 0.1 ? BLOND[P.car] : BLOND[P.hair]); continue;
    }
    const v = Math.sin(x * freq + ph + Math.sin(y * 0.72 + x * 0.35) * 2.4);
    let c = P.hair;
    if (v < -0.6) c = P.hairDk;
    else if (v > 0.8) c = tip > 0.4 ? P.carHi : tip > 0.12 ? P.car : P.hairMid;
    else if (v > 0.42) c = tip > 0.2 ? P.car : P.hairMid;
    L.px(x, y, c);
  }
}
function bumpy(cx, cy, rx, ry, seed, n = 40, skipBottom = true) {
  const r = rng(seed); const pts = [];
  for (let i = 0; i < n; i++) { const a = Math.PI * 2 * i / n; if (skipBottom && Math.sin(a) > 0.5) continue; pts.push([cx + Math.cos(a) * rx, cy + Math.sin(a) * ry, 1.8 + r() * 1.6]); }
  return (x, y) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1 || pts.some(([bx, by, rr]) => (x - bx) ** 2 + (y - by) ** 2 <= rr * rr);
}
const HAIR = {
  offen: {
    name: 'Offene Locken', back() {
      const dome = bumpy(40, 20, 16, 14.5, 3);
      return (x, y) => {
        const w = 17.5 - Math.max(0, y - 36) * 0.1 + Math.sin(y * 0.8) * 1.0;
        const bottom = 53 + Math.round(Math.sin(x * 1.2) * 2);
        return dome(x, y) || (y >= 20 && y <= bottom && Math.abs(x - 40) <= w);
      };
    },
    front() {
      return (x, y) => {
        const dx = x - 40;
        let hl = 11 + Math.abs(dx) * 0.32 + Math.sin(x * 1.3) * 1.1; if (dx > -3 && dx < -1) hl = 9;
        const top = ((x - 40) / 12) ** 2 + ((y - 17) / 11) ** 2 <= 1 && y <= hl;
        const lw = (y < 30 ? 2.6 : 4.6) + Math.sin(y * 0.7) * 0.9;
        const left = y >= 12 && y <= 54 + Math.round(Math.sin(x) * 1.5) && x >= 23 + Math.sin(y * 0.55) * 1.4 && x <= 25 + lw + (y < 30 ? 2.2 : 0.6);
        const right = y >= 12 && y <= 55 + Math.round(Math.cos(x) * 1.5) && x <= 57 + Math.sin(y * 0.5 + 1) * 1.4 && x >= 55 - lw - (y < 30 ? 2.2 : 0.6);
        return top || left || right;
      };
    }
  },
  dutt: {
    name: 'Lockiger Dutt', reward: true, tip: (x, y) => y < 13 ? 0.15 + (13 - y) / 9 : (y - 16) / 14, back() {
      const dome = bumpy(40, 19, 12, 11.5, 5);
      const bun = bumpy(40, 6.5, 7.5, 5.2, 9, 26, false);
      return (x, y) => dome(x, y) || bun(x, y);
    },
    front() {
      return (x, y) => {
        const dx = x - 40;
        let hl = 11 + Math.abs(dx) * 0.3 + Math.sin(x * 1.3) * 1.1;
        const top = ((x - 40) / 11.5) ** 2 + ((y - 17) / 10.5) ** 2 <= 1 && y <= hl;
        // zwei lose Locken an den Schläfen
        const tl = y >= 12 && y <= 31 && Math.abs(x - (29.5 + Math.sin(y * 0.9) * 1.2)) <= 1.3;
        const tr = y >= 12 && y <= 29 && Math.abs(x - (50.5 + Math.sin(y * 0.9 + 2) * 1.2)) <= 1.3;
        return top || tl || tr;
      };
    }
  },
  zopf: {
    name: 'Lockiger Zopf', reward: true, tip: (x, y) => x > 45 ? (y - 28) / 30 : (y - 18) / 14, back() {
      const dome = bumpy(40, 19, 12, 11.5, 6);
      return (x, y) => {
        if (dome(x, y)) return true;
        // Zopf fällt über die rechte Schulter nach vorn
        if (y >= 22 && y <= 66) { const cx = 50 + Math.sin((y - 22) / 44 * Math.PI) * 4 + Math.sin(y * 0.9) * 0.8; const w = 4.4 - (y - 22) * 0.04; return Math.abs(x - cx) <= w; }
        return false;
      };
    },
    front() {
      return (x, y) => {
        const dx = x - 40;
        let hl = 11 + Math.abs(dx) * 0.3 + Math.sin(x * 1.3) * 1.1; if (dx > -3 && dx < -1) hl = 9;
        const top = ((x - 40) / 11.5) ** 2 + ((y - 17) / 10.5) ** 2 <= 1 && y <= hl;
        const tl = y >= 12 && y <= 30 && Math.abs(x - (29.5 + Math.sin(y * 0.9) * 1.2)) <= 1.3;
        // Zopf vor dem Körper
        let tail = false;
        if (y >= 38 && y <= 66) { const cx = 50 + Math.sin((y - 22) / 44 * Math.PI) * 4 + Math.sin(y * 0.9) * 0.8; const w = 4.2 - (y - 22) * 0.04; tail = Math.abs(x - cx) <= w; }
        return top || tl || tail;
      };
    },
    extra(L) { L.rect(52, 37, 56, 38, '#1d1d1f'); } // Haargummi
  }
};
const BLACK = { [P.hair]: '#2b2427', [P.hairDk]: '#161214', [P.hairMid]: '#3a3135', [P.car]: '#4b4146', [P.carHi]: '#685d62', [P.hairOl]: '#0b090a' };
function recolor(L, m) { for (let i = 0; i < L.d.length; i++) if (L.d[i] && m[L.d[i]]) L.d[i] = m[L.d[i]]; return L; }
function layerHairBack(style = 'offen', mode = 'natur') {
  const blond = mode === 'blond' || mode === true;
  const L = new Layer(); hairTex(L, HAIR[style].back(), 11, blond, HAIR[style].tip);
  for (let y = 26; y < 58; y++) for (let x = 30; x < 51; x++) if (L.get(x, y) && !(style === 'zopf' && x > 45)) L.px(x, y, (x + y) % 3 ? P.hairDk : P.hair);
  L.outline(P.hairOl); return mode === 'schwarz' ? recolor(L, BLACK) : L;
}
function layerHairFront(style = 'offen', mode = 'natur') {
  const blond = mode === 'blond' || mode === true;
  const L = new Layer(); hairTex(L, HAIR[style].front(), 23, blond, HAIR[style].tip);
  [[33, 7], [34, 7], [35, 6], [32, 8], [36, 6]].forEach(([x, y]) => { if (L.get(x, y)) L.px(x, y, P.carHi); });
  if (HAIR[style].extra) HAIR[style].extra(L);
  L.outline(P.hairOl, (x, y) => y < 3); return mode === 'schwarz' ? recolor(L, BLACK) : L;
}

// ---------- Accessoires ----------
const GLASSES = {
  gold: { name: 'Goldbrille rund', c: [P.goldHi, P.gold, P.goldDk] },
  silber: { name: 'Silberbrille rund', c: ['#f4f5f7', '#b9bdc6', '#7d828c'], reward: true },
  schwarz: { name: 'Schwarze Rundbrille', c: ['#5a5a60', '#1f1f23', '#0d0d10'], thick: true, reward: true },
  eckig: { name: 'Schwarzer Rahmen eckig', c: ['#5a5a60', '#1f1f23', '#0d0d10'], thick: true, square: true, reward: true }
};
function layerGlasses(kind = 'gold') {
  const g = GLASSES[kind]; const L = new Layer(); const pal = { H: g.c[0], G: g.c[1], D: g.c[2] };
  let ring = ['.HHGG.', 'H....G', 'H....G', 'G....D', 'G....D', '.GGDD.'];
  if (g.square) ring = ['HHHGGG', 'H....G', 'G....G', 'G....D', 'GGGDDD'];
  const gy = g.square ? 19 : 18;
  L.map(32, gy, ring, pal); L.map(42, gy, ring, pal);
  if (g.thick) { L.map(32, gy + 1, g.square ? ['GGGGGG'] : ['G....G'], pal); L.map(42, gy + 1, g.square ? ['GGGGGG'] : ['G....G'], pal); }
  L.rect(38, 20, 41, 20, pal.G);
  L.rect(30, 20, 31, 20, pal.D); L.rect(48, 20, 49, 20, pal.D);
  L.px(36, 22, 'rgba(255,255,255,0.55)'); L.px(46, 22, 'rgba(255,255,255,0.55)');
  return L;
}
const CHAINS = {
  fein: { name: 'Feine Goldkette' },
  doppelt: { name: 'Doppelte Goldkette', reward: true },
  muenze: { name: 'Kette mit Goldmünze', reward: true },
  panzer: { name: 'Panzerkette', reward: true }
};
function chainArc(L, y0, depth, half, a, b) { for (let x = 40 - half; x <= 40 + half; x++) { const t = (x - 40) / half; L.px(x, y0 + Math.round(depth * (1 - t * t)), x % 2 ? a : b); } }
function layerNecklace(kind = 'fein') {
  const L = new Layer();
  if (kind === 'fein') chainArc(L, 39, 3, 4, P.gold, P.goldHi);
  if (kind === 'doppelt') { chainArc(L, 39, 2, 4, P.gold, P.goldHi); chainArc(L, 39, 6, 6, P.goldHi, P.gold); }
  if (kind === 'muenze') { chainArc(L, 39, 5, 5, P.gold, P.goldHi); L.map(39, 45, ['.D.', 'HGD', '.D.'], { H: P.goldHi, G: P.gold, D: P.goldDk }); L.px(40, 45, P.goldHi); }
  if (kind === 'panzer') { for (let x = 35; x <= 45; x++) { const t = (x - 40) / 5; const y = 39 + Math.round(3 * (1 - t * t)); L.px(x, y, P.gold); L.px(x, y + 1, x % 2 ? P.goldDk : P.goldHi); } }
  return L;
}
function layerNosering() { const L = new Layer(); L.px(42, 26, P.goldHi); return L; }

// ---------- Schuhe ----------
const SHOES_NB_ROWS = ['....OOOOO....', '...OWWWWWOO..', '..OWWLLNWWWO.', '.OWWWLNNWWWWO', 'OWWWWWWWWWWWO', 'OSSSSSSSSSSSO'];
const SHOES = {
  nbWeiss: { rows: ['....OOOOO....', '...OWWWWWOO..', '..OWWLLNWWWO.', '.OWWWLNNWWWWO', 'OWWWWWWWWWWWO', 'OSSSSSSSSSSSO'], pal: { O: '#6d6f76', W: '#f6f6f4', L: '#cfd1d6', N: '#9a9ca3', S: '#e3e1dc' } },
  nbGrau: { rows: ['....OOOOO....', '...OWWWWWOO..', '..OWWLLNWWWO.', '.OWWWLNNWWWWO', 'OWWWWWWWWWWWO', 'OSSSSSSSSSSSO'], pal: { O: '#3f4148', W: '#9a9da5', L: '#c8cad0', N: '#f4f4f4', S: '#ecebe6' } },
  nbSchwarz: { rows: SHOES_NB_ROWS, pal: { O: '#0a0a0c', W: '#26262b', L: '#3e3e45', N: '#f2f2f2', S: '#f2f1ec' } },
  docs: { rows: ['...OOOOOO....', '...OBBBBO....', '...OBhBBO....', '..OBBBBBBOO..', '.OBhBBBBBBBO.', 'OBBBBBBBBBBBO', 'OYYYYYYYYYYYO', 'OSSSSSSSSSSSO'], pal: { O: '#09090b', B: '#1e1e22', h: '#4a4a52', Y: '#e8c64a', S: '#2b2b2f' } },
  docsHoch: { rows: ['...OOOOOO....', '...OBhBBO....', '...OBhBBO....', '...OBBBBO....', '...OBBBBO....', '...OBhBBO....', '..OBBBBBBOO..', '.OBhBBBBBBBO.', 'OBBBBBBBBBBBO', 'OYYYYYYYYYYYO', 'OSSSSSSSSSSSO'], pal: { O: '#09090b', B: '#1e1e22', h: '#4a4a52', Y: '#e8c64a', S: '#2b2b2f' } }
};
function shoes(L, kind) {
  const s = SHOES[kind]; const h = s.rows.length, w = s.rows[0].length;
  L.map(SK.anL[0] - w + 7, SK.anL[1] + 6 - h, s.rows, s.pal, true);
  L.map(SK.anR[0] - 6, SK.anR[1] + 6 - h, s.rows, s.pal);
}

// ---------- Kleidungs-Bausteine ----------
function topPart(L, c, bottom = 86, wide = 2) {
  const pts = TORSO.map(([x, y]) => [x + (x < 40 ? -wide : wide), y - 1]);
  pts[6][1] = pts[7][1] = bottom; pts[5][0] += 1; pts[8][0] -= 1;
  L.poly(pts, (x, y, l, r) => x > r - 4 ? c[2] : x < l + 2 ? c[0] : c[1]);
}
function sleeves(L, c, long = true, r = 1.6) {
  const T = tone(...c);
  L.cap(...SK.shL, ...SK.elL, 3.6 + r, 3.0 + r, T); L.cap(...SK.shR, ...SK.elR, 3.6 + r, 3.0 + r, T);
  if (long) { L.cap(...SK.elL, ...SK.wrL, 3.0 + r, 2.4 + r, T); L.cap(...SK.elR, ...SK.wrR, 3.0 + r * 0.8, 2.4 + r * 0.8, T); }
}
function pants(L, c, wide = false, hem = 2) {
  const T = tone(...c);
  L.poly([[28, 76], [52, 76], [52, 86], [28, 86]], (x, y, l, r) => x > r - 4 ? c[2] : c[1]);
  L.cap(...SK.hipL, ...SK.knL, 7.4, 5.6, T); L.cap(...SK.hipR, ...SK.knR, 7.2, 5.4, T);
  const ra = wide ? 7.0 : 4.4, rb = wide ? 5.4 : 3.6;
  const eL = [SK.anL[0], SK.anL[1] + hem], eR = [SK.anR[0], SK.anR[1] + hem];
  L.cap(...SK.knL, ...eL, 5.6, wide ? 6.2 : rb, T); L.cap(...SK.knR, ...eR, 5.4, wide ? 6.0 : rb, T);
  // Schritt-Linie
  for (let y = 88; y <= 96; y++) L.px(40 + Math.round((y - 88) * 0.2), y, c[2]);
}

// Midikleid in beliebiger Farbe, optional mit langem offenem Hemd darüber
function dressLayer(D, ol) {
  const L = new Layer();
  topPart(L, D, 84, 1.5); sleeves(L, D, false, 1.8);
  L.ell(40, 39.5, 4.5, 1.8, null);
  L.poly([[28, 80], [52, 80], [57, 122], [23, 122]], (x, y, l, r) => x > r - 5 ? D[2] : x < l + 2 ? D[0] : D[1]);
  for (let y = 92; y < 122; y++) { L.px(36 - Math.round((y - 92) * 0.12), y, D[2]); L.px(46 + Math.round((y - 92) * 0.14), y, D[2]); }
  L.outline(ol);
  return L;
}
const SHIRT_BEIGE = ['#f3e9d6', '#e3d3b8', '#c4ae8c'];
function openShirt(L) {
  const S = new Layer(), C = SHIRT_BEIGE;
  // zwei lange Vorderteile, vorne offen, bis zur Mitte der Oberschenkel
  S.poly([[27, 43], [36, 41], [35, 56], [33, 97], [23, 97], [25, 64]], (x, y, l, r) => x < l + 2 ? C[0] : x > r - 2 ? C[2] : C[1]);
  S.poly([[44, 41], [53, 43], [55, 64], [57, 97], [47, 97], [45, 56]], (x, y, l, r) => x > r - 3 ? C[2] : C[1]);
  // Kragen
  S.poly([[35, 40], [38, 40], [36, 48], [33, 45]], C[0]); S.poly([[42, 40], [45, 40], [47, 45], [44, 48]], C[0]);
  // lange, locker hochgekrempelte Ärmel
  sleeves(S, C, true, 2.1);
  [[SK.wrL, -1], [SK.wrR, 1]].forEach(([w]) => { S.rect(w[0] - 3, w[1] - 3, w[0] + 3, w[1] - 2, C[2]); });
  // Knopfleiste und Saum
  for (let y = 50; y < 95; y += 6) S.px(34 - Math.round((y - 50) * 0.02), y, '#b39b78');
  S.rect(23, 96, 33, 97, C[2]); S.rect(47, 96, 57, 97, C[2]);
  S.outline('#7a684c');
  return L.merge(S);
}
// Langes Oversize-T-Shirt mit beliebiger Hose (wide = weite Stoffhose, sonst gerade Jeans-Form)
function teeLayer(T, ol, P, wide, jeansSeam) {
  const L = new Layer();
  pants(L, P, wide, wide ? 2 : -1);
  if (jeansSeam) for (let y = 92; y < 134; y++) L.px(31, y, jeansSeam);
  topPart(L, T, 90, 3); sleeves(L, T, false, 1.7);
  L.ell(40, 39.6, 4.4, 1.8, null);
  for (let x = 35; x <= 45; x++) { const dx = (x - 40) / 5.2; L.px(x, 40 + Math.round(1.6 * (1 - dx * dx)), T[2]); }
  [[33, 56], [34, 57], [46, 62], [46, 63], [36, 76], [37, 77]].forEach(([x, y]) => L.px(x, y, T[2]));
  L.rect(24, 90, 56, 90, T[2]);
  L.outline(ol);
  return L;
}
const DRESS_COLORS = {
  Gruen: { name: 'Hellgrün', c: ['#d6ecc0', '#b5d89c', '#8fbb78'], ol: '#5a7a48' },
  Orange: { name: 'Orange', c: ['#ffbd8a', '#f39455', '#d2733a'], ol: '#86431f' },
  Blau: { name: 'Hellblau', c: ['#d7e8f9', '#b2d0f0', '#8bb2dd'], ol: '#4c6c93' }
};

const OUTFITS = {
  strick: {
    name: 'Beige Strick', shoe: 'nbWeiss', desc: 'Oversize-Strickpulli in Beige, weite schwarze Stoffhose, weiße New Balance.',
    draw() {
      const L = new Layer(); const sw = ['#efe2cb', '#ddc9a8', '#b8a07c'];
      pants(L, ['#3a3a40', '#26262b', '#15151a'], true, 2);
      topPart(L, sw, 88, 3); sleeves(L, sw, true, 2.2);
      // Rippbündchen am Saum und Kragen
      for (let x = 25; x <= 55; x++) for (let y = 85; y <= 88; y++) if (L.get(x, y) && L.get(x, y) !== '#26262b' && L.get(x, y) !== '#3a3a40' && L.get(x, y) !== '#15151a') L.px(x, y, x % 2 ? sw[1] : sw[2]);
      for (let x = 35; x <= 45; x++) { L.px(x, 40, x % 2 ? sw[1] : sw[2]); L.px(x, 41, sw[1]); }
      L.ell(40, 39, 4.2, 1.4, null);
      // Strickmuster (Zopfmuster angedeutet)
      for (let y = 46; y < 84; y += 3) [34, 40, 46].forEach(x => { L.px(x, y, sw[2]); L.px(x + 1, y + 1, sw[2]); });
      L.outline('#5e4c38');
      return L;
    }
  },
  schwarz: {
    name: 'All Black', shoe: 'docs', reward: true, desc: 'Schwarze Lederjacke offen über grauem Shirt, schwarze Jeans, Doc Martens.',
    draw() {
      const L = new Layer();
      pants(L, ['#34343a', '#1f1f24', '#121216'], false, -1);
      topPart(L, ['#8d8f96', '#74767d', '#5c5e65'], 84, 1.5);
      // Lederjacke: zwei Vorderteile + Ärmel
      const J = ['#3d3d44', '#202024', '#0f0f12'];
      L.poly([[26, 43], [36, 41], [36, 50], [34, 86], [25, 86], [26, 60]], (x, y, l, r) => x < l + 2 ? J[0] : J[1]);
      L.poly([[44, 41], [54, 43], [55, 60], [55, 86], [46, 86], [44, 50]], (x, y, l, r) => x > r - 3 ? J[2] : J[1]);
      // Revers
      L.poly([[36, 41], [38, 41], [34, 52], [32, 49]], J[0]); L.poly([[42, 41], [44, 41], [48, 49], [46, 52]], J[0]);
      sleeves(L, J, true, 2.0);
      // Reißverschluss-Glanz
      for (let y = 52; y < 84; y += 2) { L.px(35, y, '#9a9aa2'); L.px(45, y, '#9a9aa2'); }
      L.outline('#050507');
      return L;
    }
  },
  jeans: {
    name: 'Hoodie & Jeans', reward: true, shoe: 'nbGrau', desc: 'Grauer Oversize-Hoodie, gerade Jeans in Mittelblau, graue New Balance.',
    draw() {
      const L = new Layer(); const H = ['#8a8c92', '#6e7076', '#53555b'];
      pants(L, ['#7c9cc4', '#5b7aa6', '#405b82'], false, -1);
      // Nähte der Jeans
      for (let y = 92; y < 134; y += 1) { L.px(31 + Math.round((y - 92) * -0.02), y, '#4a6890'); }
      topPart(L, H, 88, 3); sleeves(L, H, true, 2.2);
      // Kapuze hinten als Kragen + Kordeln
      L.ell(40, 42.5, 7.5, 2.6, H[2]); L.ell(40, 41.6, 4.8, 1.8, null); L.rect(37, 38, 43, 41, null);
      L.rect(37, 45, 37, 53, '#e9e9ea'); L.rect(43, 45, 43, 52, '#e9e9ea');
      // Bauchtasche
      L.poly([[32, 70], [48, 70], [50, 82], [30, 82]], H[2]); L.rect(33, 70, 47, 70, '#46484d');
      for (let x = 25; x <= 55; x++) for (let y = 86; y <= 88; y++) if (L.get(x, y) && [H[0], H[1], H[2]].includes(L.get(x, y))) L.px(x, y, H[2]);
      L.outline('#2c2d31');
      return L;
    }
  },
  kleid: {
    name: 'Schwarzes Midikleid', shoe: 'docsHoch', reward: true, bare: true, desc: 'Schlichtes schwarzes T-Shirt-Kleid in Midilänge mit Doc Martens.',
    draw() {
      const L = new Layer(); const D = ['#3a3a40', '#232328', '#131317'];
      topPart(L, D, 84, 1.5); sleeves(L, D, false, 1.8);
      L.ell(40, 39.5, 4.5, 1.8, null);
      L.poly([[28, 80], [52, 80], [57, 122], [23, 122]], (x, y, l, r) => x > r - 5 ? D[2] : x < l + 2 ? D[0] : D[1]);
      for (let y = 92; y < 122; y++) { L.px(36 - Math.round((y - 92) * 0.12), y, D[2]); L.px(46 + Math.round((y - 92) * 0.14), y, D[2]); }
      L.outline('#050507');
      return L;
    }
  },
  kleidGruen: {
    name: 'Midikleid Hellgrün', shoe: 'nbWeiss', reward: true, bare: true, desc: 'Schlichtes T-Shirt-Kleid in Midilänge in Hellgrün, dazu weiße Autreys.',
    draw() { const d = DRESS_COLORS.Gruen; return dressLayer(d.c, d.ol); }
  },
  kleidGruenHemd: {
    name: 'Midikleid Hellgrün + Hemd', shoe: 'nbWeiss', reward: true, desc: 'Midikleid in Hellgrün mit langem, offenem Hemd in Beige darüber.',
    draw() { const d = DRESS_COLORS.Gruen; return openShirt(dressLayer(d.c, d.ol)); }
  },
  kleidOrange: {
    name: 'Midikleid Orange', shoe: 'nbWeiss', reward: true, bare: true, desc: 'Schlichtes T-Shirt-Kleid in Midilänge in Orange, dazu weiße Autreys.',
    draw() { const d = DRESS_COLORS.Orange; return dressLayer(d.c, d.ol); }
  },
  kleidOrangeHemd: {
    name: 'Midikleid Orange + Hemd', shoe: 'nbWeiss', reward: true, desc: 'Midikleid in Orange mit langem, offenem Hemd in Beige darüber.',
    draw() { const d = DRESS_COLORS.Orange; return openShirt(dressLayer(d.c, d.ol)); }
  },
  kleidBlau: {
    name: 'Midikleid Hellblau', shoe: 'nbWeiss', reward: true, bare: true, desc: 'Schlichtes T-Shirt-Kleid in Midilänge in Hellblau, dazu weiße Autreys.',
    draw() { const d = DRESS_COLORS.Blau; return dressLayer(d.c, d.ol); }
  },
  kleidBlauHemd: {
    name: 'Midikleid Hellblau + Hemd', shoe: 'nbWeiss', reward: true, desc: 'Midikleid in Hellblau mit langem, offenem Hemd in Beige darüber.',
    draw() { const d = DRESS_COLORS.Blau; return openShirt(dressLayer(d.c, d.ol)); }
  },
  shirtWeiss: {
    name: 'T-Shirt weiß', shoe: 'docs', reward: true, bare: true, desc: 'Langes weißes Oversize-T-Shirt, weite schwarze Stoffhose, Doc Martens.',
    draw() {
      const L = new Layer(); const T = ['#ffffff', '#ecebe8', '#cfcdc8'];
      pants(L, ['#3a3a40', '#26262b', '#15151a'], true, 2);
      topPart(L, T, 90, 3); sleeves(L, T, false, 1.7);
      L.ell(40, 39.6, 4.4, 1.8, null);
      for (let x = 35; x <= 45; x++) { const dx = (x - 40) / 5.2; L.px(x, 40 + Math.round(1.6 * (1 - dx * dx)), T[2]); }
      [[33, 56], [34, 57], [46, 62], [46, 63], [36, 76], [37, 77]].forEach(([x, y]) => L.px(x, y, T[2]));
      L.rect(24, 90, 56, 90, T[2]);
      L.outline('#8a8780');
      return L;
    }
  },
  shirtSchwarz: {
    name: 'T-Shirt schwarz', shoe: 'nbWeiss', reward: true, bare: true, desc: 'Langes schwarzes Oversize-T-Shirt, graue Stoffhose, weiße Autreys.',
    draw() {
      const L = new Layer(); const T = ['#3a3a40', '#232328', '#131317'];
      pants(L, ['#7a7c83', '#606268', '#45474c'], true, 2);
      topPart(L, T, 90, 3); sleeves(L, T, false, 1.7);
      L.ell(40, 39.6, 4.4, 1.8, null);
      for (let x = 35; x <= 45; x++) { const dx = (x - 40) / 5.2; L.px(x, 40 + Math.round(1.6 * (1 - dx * dx)), T[2]); }
      [[33, 56], [34, 57], [46, 62], [46, 63], [36, 76], [37, 77]].forEach(([x, y]) => L.px(x, y, T[2]));
      L.rect(24, 90, 56, 90, T[2]);
      L.outline('#050507');
      return L;
    }
  },
  shirtWeissJeans: {
    name: 'T-Shirt weiß + Jeans', shoe: 'nbWeiss', reward: true, bare: true, desc: 'Langes weißes Oversize-T-Shirt, gerade Jeans in Mittelblau, weiße Autreys.',
    draw() { return teeLayer(['#ffffff', '#ecebe8', '#cfcdc8'], '#8a8780', ['#7c9cc4', '#5b7aa6', '#405b82'], false, '#4a6890'); }
  },
  shirtSchwarzJeans: {
    name: 'T-Shirt schwarz + Jeans', shoe: 'docs', reward: true, bare: true, desc: 'Langes schwarzes Oversize-T-Shirt, schwarze Jeans, Doc Martens.',
    draw() { return teeLayer(['#3a3a40', '#232328', '#131317'], '#050507', ['#4a4a52', '#33333a', '#202025'], false, '#2a2a30'); }
  },
  rock: {
    name: 'Rock & Top', shoe: 'nbWeiss', reward: true, bare: true, desc: 'Schwarzes Top in einem dunkelgrauen Faltenrock, weiße New Balance.',
    draw() {
      const L = new Layer(); const T = ['#3a3a40', '#232328', '#131317'], R = ['#6b6d74', '#55575e', '#3f4146'];
      topPart(L, T, 78, 1); sleeves(L, T, false, 1.4);
      L.ell(40, 39.5, 5, 2.2, null);
      L.poly([[29, 76], [51, 76], [58, 120], [22, 120]], (x, y, l, r) => x > r - 5 ? R[2] : x < l + 2 ? R[0] : R[1]);
      for (let k = 0; k < 6; k++) for (let y = 80; y < 120; y++) { const x0 = 29 + k * 4.4, x1 = 22 + k * 7.2; L.px(Math.round(x0 + (x1 - x0) * (y - 76) / 44), y, R[2]); }
      L.rect(29, 76, 51, 77, R[2]);
      L.outline('#1a1a1d');
      return L;
    }
  }
};

const SHOE_CHOICES = {
  docs: { name: 'Doc Martens schwarz', reward: true },
  nbWeiss: { name: 'Autreys weiß' },
  nbSchwarz: { name: 'Autreys schwarz', reward: true },
  nbGrau: { name: 'Autreys grau', reward: true }
};
function layerOutfit(k, shoe) {
  const o = OUTFITS[k]; let sh = shoe || o.shoe;
  if (sh === 'docs' && o.shoe === 'docsHoch') sh = 'docsHoch';
  const L = o.draw(); const S = new Layer(); shoes(S, sh); return L.merge(S);
}

// ---------- App-Icon (32x32, 16-Bit: Gesicht, darunter Herz + XP) ----------
function iconLayer() {
  const L = new Layer(32, 32);
  const bands = ['#2a1f5c', '#3b2a7a', '#5a3592', '#874aa3', '#b5609e'];
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    const t = y / 31 * (bands.length - 1); const i = Math.floor(t); const f = t - i;
    const bayer = [[0, 2], [3, 1]][y % 2][x % 2] / 4;
    L.px(x, y, bands[Math.min(bands.length - 1, i + (f > bayer + 0.125 ? 1 : 0))]);
  }
  [[2, 3], [29, 3], [2, 13], [29, 15]].forEach(([x, y]) => L.px(x, y, '#d9d2ff'));
  const C = { ol: '#1a0d0a', hair: '#5a3524', hairDk: '#36201a', car: '#c48a4e', carHi: '#f0c07a', skin: '#f0b487', skinSh: '#cc8a62', gold: '#f2c14a', goldDk: '#b07c1e', eye: '#24120c', lip: '#c4475e' };
  const F = new Layer(32, 32);
  const cx = 16, cy = 11;
  const r = rng(4); const bumps = [];
  for (let i = 0; i < 22; i++) { const a = Math.PI * 2 * i / 22; if (Math.sin(a) > 0.55) continue; bumps.push([cx + Math.cos(a) * 9.5, cy + Math.sin(a) * 8, 1.5 + r() * 1.1]); }
  for (let y = 0; y < 23; y++) for (let x = 0; x < 32; x++) {
    const inH = ((x - cx) / 10) ** 2 + ((y - cy) / 8.6) ** 2 <= 1 || (y >= cy && y <= 20 + (x % 3 === 0 ? 1 : 0) && Math.abs(x - cx) <= 10.4) || bumps.some(([bx, by, rr]) => (x - bx) ** 2 + (y - by) ** 2 <= rr * rr);
    if (inH) { const v = Math.sin(x * 1.3 + Math.sin(y * 0.9) * 2); F.px(x, y, v < -0.5 ? C.hairDk : v > 0.65 ? (y > 12 ? C.carHi : C.car) : C.hair); }
  }
  // Gesicht
  F.ell(cx, cy + 1.5, 6.2, 7, (dx, dy) => dx > 0.7 || (dy > 0.8 && dx > 0.1) ? C.skinSh : C.skin);
  for (let x = 9; x <= 23; x++) { const hl = cy - 5 + Math.abs(x - 15.5) * 0.25 + (x % 2); for (let y = 1; y <= hl; y++) if (((x - cx) / 8) ** 2 + ((y - cy + 3) / 7.5) ** 2 <= 1) F.px(x, y, (x + y) % 4 === 0 ? C.car : C.hair); }
  for (let y = cy - 4; y <= 20; y++) { F.px(9 + (y % 3 === 0 ? 1 : 0), y, y > 12 ? C.car : C.hair); F.px(10, y, C.hairDk); F.px(22, y, C.hairDk); F.px(23 - (y % 3 === 0 ? 1 : 0), y, y > 12 ? C.carHi : C.hair); }
  const ey = cy;
  F.map(12, ey, ['EE', 'WE'], { E: C.eye, W: '#ffffff' }); F.map(18, ey, ['EE', 'WE'], { E: C.eye, W: '#ffffff' });
  F.rect(11, ey - 2, 13, ey - 2, C.hairDk); F.rect(18, ey - 2, 20, ey - 2, C.hairDk);
  const ring = ['.GG.', 'G..G', 'G..G', '.GG.'];
  F.map(11, ey - 1, ring, { G: C.gold }); F.map(17, ey - 1, ring, { G: C.gold }); F.px(15, ey, C.gold); F.px(16, ey, C.gold);
  F.px(10, ey, C.goldDk); F.px(21, ey, C.goldDk);
  F.px(16, ey + 3, C.skinSh); F.px(15, ey + 4, C.skinSh); F.px(17, ey + 4, C.gold);
  F.map(13, ey + 5, ['L....L', '.LLLL.'], { L: C.lip }); F.px(19, ey + 5, C.lip);
  F.outline(C.ol);
  L.merge(F);
  // Herz + XP unten
  const H = new Layer(32, 32);
  H.map(6, 24, ['.RR.RR.', 'RWRRRRR', 'RRRRRRD', '.RRRRD.', '..RRD..', '...D...'], { R: '#ec3d58', W: '#ffd0d6', D: '#a81f42' });
  H.outline('#1a0d0a');
  const xp = ['YY...YY.YYYYY.', '.YY.YY..YY..YY', '..YYY...YY..YY', '..YYY...YYYYY.', '.YY.YY..YY....', 'YY...YY.YY....'];
  H.map(16, 25, xp, { Y: '#1a0d0a' });
  xp.forEach((row, j) => H.map(15, 24 + j, [row], { Y: j < 2 ? '#ffe46a' : j < 4 ? '#ffc93c' : '#f09a2a' }));
  return L.merge(H);
}
