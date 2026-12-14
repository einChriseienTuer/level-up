'use strict';
/* Kleine Überraschungen auf der Bühne: ab und zu läuft eine Katze durchs Bild (antippen → Herz),
   tagsüber und abends flattern Schmetterlinge vorbei. Braucht Layer, rng, SW, SH. */
const CAT_SCALE = 2; // Katze doppelt so groß (Chris)
const EGG_FIRST = [8, 25], EGG_EVERY = [45, 120]; // Sekunden bis zum ersten bzw. nächsten Auftritt
function catLayer(step, blink) {
  const L = new Layer(22, 15), G = '#a39aa3', g = '#d2cbd2', d = '#756b74', K = '#3a3238', P = '#f2a3b5';
  // Schwanz (wedelt leicht)
  const tail = step % 2 ? [[4, 8], [3, 7], [2, 6], [2, 5], [1, 4], [1, 3], [2, 2]] : [[4, 8], [3, 7], [2, 6], [1, 5], [1, 4], [0, 3], [0, 2]];
  tail.forEach(([x, y]) => { L.px(x, y, G); L.px(x + 1, y, G); });
  // Beine im Wechselschritt
  const legs = step % 2 ? [6, 8, 13, 15] : [7, 9, 12, 14];
  legs.forEach((x, i) => L.rect(x, 11, x, 13, i % 2 ? d : G));
  // Körper mit Streifen, heller Bauch
  L.ell(10.5, 8.5, 6.5, 3.2, G);
  L.rect(7, 11, 14, 11, g);
  [8, 10, 12].forEach(x => { L.px(x, 6, d); L.px(x, 7, d); });
  // Kopf, Ohren, Gesicht
  L.ell(17, 5.5, 3.6, 3.2, G);
  L.px(15, 2, G); L.px(15, 1, G); L.px(16, 2, G); L.px(19, 2, G); L.px(19, 1, G); L.px(18, 2, G);
  L.px(15, 2, P); L.px(19, 2, P);
  L.outline(K);
  L.px(18, 5, blink ? d : K); L.px(16, 5, blink ? d : K); L.px(20, 6, P); L.px(18, 7, g); L.px(17, 7, g);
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
  const W = 22 * CAT_SCALE, x = e.dir > 0 ? -W - 2 + walkT * (SW + W + 4) : SW + 2 - walkT * (SW + W + 4);
  return { x, y: 147 - 15 * CAT_SCALE, walking: !(t >= e.pauseAt && t < e.pauseAt + pause) };
}
function drawEggs(cx, s, phase) {
  const now = performance.now();
  if (!egg && now > eggNext) eggStart(null, phase);
  if (!egg) return;
  const e = egg, t = (now - e.t0) / e.dur;
  if (t >= 1) { egg = null; eggSchedule(EGG_EVERY); return; }
  if (e.type === 'cat') {
    const p = catPos(now), step = p.walking ? Math.floor(now / 180) % 2 : 0, blink = !p.walking && Math.floor(now / 300) % 5 === 0;
    const c = eggCanvas('cat' + step + blink, () => catLayer(step, blink));
    cx.save();
    const k = s * CAT_SCALE;
    if (e.dir < 0) { cx.translate(Math.round(p.x) * s + c.width * k, 0); cx.scale(-1, 1); cx.drawImage(c, 0, p.y * s, c.width * k, c.height * k); }
    else cx.drawImage(c, Math.round(p.x) * s, p.y * s, c.width * k, c.height * k);
    cx.restore();
    if (now - eggHeart < 1400) {
      const hy = p.y - 8 - (now - eggHeart) / 140, hx = Math.round(p.x) + (e.dir > 0 ? 15 : 3) * CAT_SCALE;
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
  if (sx >= p.x - 3 && sx <= p.x + 22 * CAT_SCALE + 3 && sy >= p.y - 4 && sy <= p.y + 15 * CAT_SCALE + 2) { eggHeart = performance.now(); return true; }
  return false;
}
