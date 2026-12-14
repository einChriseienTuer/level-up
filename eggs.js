'use strict';
/* Kleine Überraschungen auf der Bühne: ab und zu läuft eine Katze durchs Bild (antippen → Herz),
   tagsüber und abends flattern Schmetterlinge vorbei. Braucht Layer, rng, SW, SH. */
const CAT_SCALE = 1; // Katze ist schon in voller Größe gezeichnet (44x30)
const CAT_W = 44, CAT_H = 30;
const EGG_FIRST = [8, 25], EGG_EVERY = [45, 120]; // Sekunden bis zum ersten bzw. nächsten Auftritt
// Katze in voller Auflösung (44x30), läuft nach rechts; step = Laufbild 0..3
function catLayer(step, blink) {
  const L = new Layer(44, 30), G = '#a39aa3', g = '#c9c1c9', w = '#ece6ec', d = '#7a707a', dd = '#5e555e', K = '#3a3238', P = '#f2a3b5', E = '#8fcf7a';
  const sh = (dx, dy) => dy > 0.45 ? d : dy < -0.5 && dx < 0.3 ? g : G;
  // Schwanz: geschwungen, wedelt
  const sw = [0, 1, 2, 1][step % 4];
  for (let i = 0; i <= 14; i++) { const t = i / 14, x = 9 - t * 7, y = 15 - t * 12 + Math.sin(t * 3) * 2 + sw * t * t; L.ell(x, y, 1.8, 1.8, i > 11 ? dd : (i % 4 < 2 ? G : d)); }
  // Beine (hinten/vorne, Wechselschritt), Pfoten hell
  const lg = [[0, 0, 0, 0], [2, -2, -2, 2], [0, 0, 0, 0], [-2, 2, 2, -2]][step % 4];
  [[11, lg[0], d], [15, lg[1], G], [27, lg[2], d], [31, lg[3], G]].forEach(([x, o, c]) => { L.rect(x + o, 20, x + o + 2, 26, c); L.rect(x + o, 27, x + o + 3, 27, w); });
  // Körper mit Streifen und hellem Bauch
  L.ell(21, 16.5, 13, 6.5, sh);
  for (let x = 12; x <= 30; x++) for (let y = 19; y <= 22; y++) if (L.get(x, y) && y >= 20 + Math.abs(x - 21) / 9) L.px(x, y, w);
  [13, 17, 21, 25].forEach((x, i) => { for (let y = 10; y <= 14 + (i % 2); y++) L.px(x + Math.round((y - 10) * 0.3), y, dd); L.px(x + 1, 10, dd); });
  // Kopf
  L.ell(35, 11, 7, 6, (dx, dy) => dy < -0.45 && dx < 0.2 ? g : dy > 0.5 ? d : G);
  L.ell(37.5, 14, 3.6, 2.4, w);                      // Schnauze
  L.poly([[29, 7], [31, 0], [34, 6]], G); L.poly([[35, 6], [39, 0], [41, 7]], G); // Ohren
  L.px(31, 3, P); L.px(31, 4, P); L.px(32, 5, P); L.px(38, 3, P); L.px(38, 4, P); L.px(38, 5, P);
  [[32, 7], [34, 6], [36, 6]].forEach(([x, y]) => L.px(x, y, dd));   // Stirnstreifen
  L.outline(K);
  // Gesicht
  if (blink) { L.px(33, 11, K); L.px(34, 11, K); L.px(38, 11, K); L.px(39, 11, K); }
  else { L.rect(33, 10, 34, 11, E); L.px(34, 10, K); L.px(34, 11, K); L.px(33, 10, '#ffffff'); L.rect(38, 10, 39, 11, E); L.px(39, 10, K); L.px(39, 11, K); L.px(38, 10, '#ffffff'); }
  L.px(37, 13, P); L.px(38, 13, P); L.px(37, 14, K); L.px(36, 15, K); L.px(38, 15, K);
  [[42, 13], [43, 12], [42, 15], [43, 16]].forEach(([x, y]) => L.px(x, y, '#ffffff'));
  return L;
}
function butterflyLayer(open, col) {
  const L = new Layer(13, 10), [a, b] = col, K = '#4a3548', W = '#ffffff';
  if (open) {
    L.ell(3, 3, 3, 2.6, a); L.ell(9, 3, 3, 2.6, a); L.ell(3.5, 7, 2.2, 1.8, b); L.ell(8.5, 7, 2.2, 1.8, b);
    L.px(2, 2, W); L.px(10, 2, W); L.px(3, 7, W); L.px(9, 7, W);
  } else {
    L.ell(4.5, 3, 1.6, 2.6, a); L.ell(7.5, 3, 1.6, 2.6, a); L.ell(5, 7, 1.2, 1.6, b); L.ell(7, 7, 1.2, 1.6, b);
  }
  L.outline(K);
  L.rect(6, 2, 6, 8, K); L.px(5, 0, K); L.px(7, 0, K); L.px(5, 1, K); L.px(7, 1, K);
  return L;
}
const eggCache = {};
const eggCanvas = (k, f) => eggCache[k] || (eggCache[k] = layerCanvas(f()));
let egg = null, eggNext = 0, eggHeart = 0;
function eggSchedule(range) { eggNext = performance.now() + (range[0] + Math.random() * (range[1] - range[0])) * 1000; }
eggSchedule(EGG_FIRST);
function eggStart(type, phase) {
  const now = performance.now(), dir = Math.random() < 0.5 ? 1 : -1;
  if (!type) {
    const pool = phase === 'nacht' ? ['cat'] : ['cat', 'butterflies'];
    type = pool[Math.floor(Math.random() * pool.length)];
  }
  if (type === 'cat') egg = { type, t0: now, dir, dur: 16000, pauseAt: 0.3 + Math.random() * 0.35 };
  if (type === 'butterflies') {
    const cols = [['#ffb3cf', '#f08ab0'], ['#d8c4ff', '#b49be8'], ['#fff0a0', '#ffd25e'], ['#a9e4f5', '#7cc6e6']];
    egg = { type, t0: now, dur: 11000, list: [0, 1].slice(0, 1 + (Math.random() < 0.6 ? 1 : 0)).map(i => ({ dir: i ? -dir : dir, y: 25 + Math.random() * 55, ph: Math.random() * 6, col: cols[Math.floor(Math.random() * cols.length)], delay: i * 1500 })) };
  }
}
// Position der Katze in Bühnenpixeln (für Antippen)
function catPos(now) {
  const e = egg; let t = (now - e.t0) / e.dur;
  const pause = 0.14; // Anteil der Zeit, in der sie stehen bleibt und schaut
  let walkT = t < e.pauseAt ? t : t < e.pauseAt + pause ? e.pauseAt : t - pause;
  walkT = walkT / (1 - pause);
  const W = CAT_W, x = e.dir > 0 ? -W - 2 + walkT * (SW + W + 4) : SW + 2 - walkT * (SW + W + 4);
  return { x, y: 148 - CAT_H, walking: !(t >= e.pauseAt && t < e.pauseAt + pause) };
}
function drawEggs(cx, s, phase) {
  const now = performance.now();
  if (!egg && now > eggNext) eggStart(null, phase);
  if (!egg) return;
  const e = egg, t = (now - e.t0) / e.dur;
  if (t >= 1) { egg = null; eggSchedule(EGG_EVERY); return; }
  if (e.type === 'cat') {
    const p = catPos(now), step = p.walking ? Math.floor(now / 140) % 4 : 0, blink = !p.walking && Math.floor(now / 300) % 5 === 0;
    const c = eggCanvas('cat' + step + blink, () => catLayer(step, blink));
    cx.save();
    const k = s * CAT_SCALE;
    if (e.dir < 0) { cx.translate(Math.round(p.x) * s + c.width * k, 0); cx.scale(-1, 1); cx.drawImage(c, 0, p.y * s, c.width * k, c.height * k); }
    else cx.drawImage(c, Math.round(p.x) * s, p.y * s, c.width * k, c.height * k);
    cx.restore();
    if (now - eggHeart < 1400) {
      const hy = p.y - 8 - (now - eggHeart) / 140, hx = Math.round(p.x) + (e.dir > 0 ? 33 : 6);
      cx.fillStyle = '#ff7fa8';
      ['.X.X.', 'XXXXX', 'XXXXX', '.XXX.', '..X..'].forEach((r, yy) => [...r].forEach((ch, xx) => { if (ch === 'X') cx.fillRect((hx + xx) * s, Math.round(hy + yy) * s, s, s); }));
    }
  }
  if (e.type === 'butterflies') e.list.forEach(b => {
    const bt = (now - e.t0 - b.delay) / (e.dur - 1500); if (bt < 0 || bt > 1) return;
    const x = b.dir > 0 ? -10 + bt * (SW + 20) : SW + 10 - bt * (SW + 20);
    const y = b.y + Math.sin(bt * 9 + b.ph) * 10 + Math.sin(now / 90) * 1.2;
    const open = Math.floor(now / 110) % 2 === 0;
    const c = eggCanvas('bf' + open + b.col[0], () => butterflyLayer(open, b.col));
    cx.drawImage(c, Math.round(x) * s, Math.round(y) * s, c.width * s, c.height * s);
  });
}
// Antippen der Bühne: Katze getroffen → Herz
function eggTap(sx, sy) {
  if (!egg || egg.type !== 'cat') return false;
  const p = catPos(performance.now());
  if (sx >= p.x - 3 && sx <= p.x + CAT_W + 3 && sy >= p.y - 4 && sy <= p.y + CAT_H + 2) { eggHeart = performance.now(); return true; }
  return false;
}
