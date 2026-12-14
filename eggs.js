'use strict';
/* Kleine Überraschung auf der Bühne: tagsüber und abends flattern ab und zu Schmetterlinge vorbei. Braucht Layer, rng, SW, SH. */
const EGG_FIRST = [8, 25], EGG_EVERY = [45, 120]; // Sekunden bis zum ersten bzw. nächsten Auftritt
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
let egg = null, eggNext = 0;
function eggSchedule(range) { eggNext = performance.now() + (range[0] + Math.random() * (range[1] - range[0])) * 1000; }
eggSchedule(EGG_FIRST);
function eggStart(type, phase) {
  if (phase === 'nacht') { eggSchedule(EGG_EVERY); return; } // nachts keine Schmetterlinge
  const now = performance.now(), dir = Math.random() < 0.5 ? 1 : -1;
  const cols = [['#ffb3cf', '#f08ab0'], ['#d8c4ff', '#b49be8'], ['#fff0a0', '#ffd25e'], ['#a9e4f5', '#7cc6e6']];
  egg = { type: 'butterflies', t0: now, dur: 11000, list: [0, 1].slice(0, 1 + (Math.random() < 0.6 ? 1 : 0)).map(i => ({ dir: i ? -dir : dir, y: 25 + Math.random() * 55, ph: Math.random() * 6, col: cols[Math.floor(Math.random() * cols.length)], delay: i * 1500 })) };
}
function drawEggs(cx, s, phase) {
  const now = performance.now();
  if (!egg && now > eggNext) eggStart(null, phase);
  if (!egg) return;
  const e = egg, t = (now - e.t0) / e.dur;
  if (t >= 1) { egg = null; eggSchedule(EGG_EVERY); return; }
  e.list.forEach(b => {
    const bt = (now - e.t0 - b.delay) / (e.dur - 1500); if (bt < 0 || bt > 1) return;
    const x = b.dir > 0 ? -10 + bt * (SW + 20) : SW + 10 - bt * (SW + 20);
    const y = b.y + Math.sin(bt * 9 + b.ph) * 10 + Math.sin(now / 90) * 1.2;
    const open = Math.floor(now / 110) % 2 === 0;
    const c = eggCanvas('bf' + open + b.col[0], () => butterflyLayer(open, b.col));
    cx.drawImage(c, Math.round(x) * s, Math.round(y) * s, c.width * s, c.height * s);
  });
}
