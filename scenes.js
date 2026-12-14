'use strict';
/* Pixel-Bühnen hinter dem Avatar (180x150-Raster, Avatar steht bei x = AV_X)
   und die Aura, die mit dem Level stärker wird. Braucht Layer und rng aus avatar.js. */
const SW = 180, SH = 150, AV_X = 50;

// Bühnen: ab welchem Level, Name (wird in der App angezeigt)
// fam = Ort; die Bühne wechselt nach Tageszeit. Ein Eintrag mit time: 'nacht' schaltet die Nachtansicht
// dieses Orts erst frei – vorher zeigt er nachts die Abendstimmung.
const SCENES = [
  { from: 1, name: 'Dein Zimmer', fam: 'zimmer', draw: sceneRoom },
  { from: 4, name: 'Dachterrasse im Sonnenuntergang', fam: 'terrasse', draw: sceneSunset },
  { from: 7, name: 'Stadt bei Nacht', fam: 'terrasse', time: 'nacht', draw: sceneNight },
  { from: 10, name: 'Sandstrand', fam: 'strand', draw: () => sceneBeach('tag') },
  { from: 15, name: 'Sandstrand bei Nacht', fam: 'strand', time: 'nacht', draw: () => sceneBeach('nacht') }
];
const FAMS = {
  zimmer: { name: 'Dein Zimmer', draw: p => sceneRoom(p) },
  terrasse: { name: 'Dachterrasse', draw: p => p === 'nacht' ? sceneNight() : p === 'abend' ? sceneSunset() : sceneTerrace(p) },
  strand: { name: 'Sandstrand', draw: p => sceneBeach(p) }
};
const PHASE_NAMES = { morgen: 'Morgen', tag: 'Tag', abend: 'Abend', nacht: 'Nacht' };
// Tageszeit: Morgen 5–10 Uhr, Tag 10–17, Abend 17–21, Nacht 21–5. Zum Ausprobieren: ?zeit=nacht an die Adresse hängen.
function phaseNow(d = new Date()) {
  const f = globalThis.LU_ZEIT || (typeof location !== 'undefined' && new URLSearchParams(location.search).get('zeit'));
  if (f && PHASE_NAMES[f]) return f;
  const h = d.getHours();
  return h >= 5 && h < 10 ? 'morgen' : h >= 10 && h < 17 ? 'tag' : h >= 17 && h < 21 ? 'abend' : 'nacht';
}
function stageFor(lv, phase = phaseNow()) {
  const un = SCENES.filter(x => lv >= x.from), fam = un[un.length - 1].fam;
  let p = phase;
  if (p === 'nacht' && SCENES.some(x => x.fam === fam && x.time === 'nacht') && !un.some(x => x.fam === fam && x.time === 'nacht')) p = 'abend';
  return { fam, phase: p, key: fam + ':' + p, name: FAMS[fam].name + ' · ' + PHASE_NAMES[p] };
}
// Auren: ab welchem Level, Farbe innen/außen, Glitzer-Anzahl
const AURAS = [
  { from: 1, name: '', glow: null, sparkles: 0 },
  { from: 3, name: 'Rosé-Schimmer', glow: ['#ffd6e5', '#ff8fbb'], r: 4, a: 0.85, sparkles: 3, spark: ['#ffffff', '#ffd1e3'] },
  { from: 6, name: 'Goldenes Leuchten', glow: ['#fff4b8', '#ffc53d'], r: 5, a: 0.9, sparkles: 6, spark: ['#ffffff', '#ffe58a', '#ffd1e3'] },
  { from: 10, name: 'Sternen-Aura', glow: ['#ffffff', '#c9a6ff'], r: 6, a: 0.95, sparkles: 10, spark: ['#ffffff', '#c9a6ff', '#9fe3ff', '#ffd1e3', '#ffe58a'] }
];
const tierOf = (list, lv) => { let t = 0; list.forEach((x, i) => { if (lv >= x.from) t = i; }); return t; };

/* ---------- Zeichen-Helfer ---------- */
const BAYER = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
function dgrad(L, y0, y1, cols, x0 = 0, x1 = SW - 1) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const t = (y - y0) / Math.max(1, y1 - y0) * (cols.length - 1), i = Math.floor(t), f = t - i;
    L.px(x, y, cols[Math.min(cols.length - 1, i + (f > BAYER[y % 4][x % 4] / 16 ? 1 : 0))]);
  }
}
// Licht und Schatten: Farben umrechnen bzw. weich aufhellen (für Tageszeiten)
const hexRgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
const rgbHex = a => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
function shade(L, mul, x0 = 0, y0 = 0, x1 = L.w - 1, y1 = L.h - 1) {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const c = L.get(x, y); if (c && c[0] === '#' && c.length === 7) L.px(x, y, rgbHex(hexRgb(c).map((v, i) => v * mul[i]))); }
}
function glow(L, cx, cy, r, col, a) {
  const g = hexRgb(col);
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++) for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) {
    const d = Math.hypot(x - cx, y - cy) / r; if (d > 1) continue;
    const c = L.get(x, y); if (!c || c[0] !== '#' || c.length !== 7) continue;
    const k = a * (d < 0.4 ? 1 : d < 0.7 ? 0.6 : 0.3);   // gestuft, passend zum Pixel-Look
    L.px(x, y, rgbHex(hexRgb(c).map((v, i) => v + (g[i] - v) * k)));
  }
}
function starField(L, n, seed, yMax, cols) {
  const r = rng(seed);
  for (let i = 0; i < n; i++) {
    const x = Math.floor(r() * SW), y = Math.floor(r() * yMax), c = cols[i % cols.length];
    L.px(x, y, c);
    if (r() < 0.12) { L.px(x - 1, y, c); L.px(x + 1, y, c); L.px(x, y - 1, c); L.px(x, y + 1, c); }
  }
}
function skyline(L, seed, base, hmin, hmax, col, win, p = 0.3) {
  const r = rng(seed); let x = -3;
  while (x < SW) {
    const w = 9 + Math.floor(r() * 14), h = hmin + Math.floor(r() * (hmax - hmin));
    L.rect(x, base - h, x + w - 1, base, col);
    if (r() < 0.25) L.rect(x + (w >> 1), base - h - 5, x + (w >> 1), base - h - 1, col);
    if (r() < 0.2) L.rect(x + 1, base - h - 2, x + w - 2, base - h - 1, col);
    if (win) for (let yy = base - h + 3; yy < base - 2; yy += 4) for (let xx = x + 2; xx < x + w - 2; xx += 3) if (r() < p) L.rect(xx, yy, xx, yy + 1, Array.isArray(win) ? win[Math.floor(r() * win.length)] : win);
    x += w + (r() < 0.3 ? 2 : 0);
  }
}
function fairyLights(L, x0, y0, x1, y1, sag, wire, bulbs) {
  let k = 0; const pos = [];
  for (let x = x0; x <= x1; x++) {
    const t = (x - x0) / (x1 - x0), y = Math.round(y0 + (y1 - y0) * t + sag * 4 * t * (1 - t));
    L.px(x, y, wire);
    if ((x - x0) % 7 === 3) { const c = bulbs[k++ % bulbs.length]; L.px(x, y + 1, c); L.px(x, y + 2, c); L.px(x - 1, y + 2, c + '88'); L.px(x + 1, y + 2, c + '88'); pos.push([x, y + 2]); }
  }
  return pos;
}
function tiles(L, y0, a, b, line) {
  for (let y = y0; y < SH; y++) for (let x = 0; x < SW; x++) {
    const s = 6 + Math.floor((y - y0) / 4); // nach vorne größer
    L.px(x, y, ((Math.floor(x / s) + Math.floor((y - y0) / 5)) % 2) ? a : b);
  }
  L.rect(0, y0, SW - 1, y0, line);
}
function plant(L, cx, base, pot, leaves) {
  L.poly([[cx - 8, base - 15], [cx + 8, base - 15], [cx + 6, base], [cx - 6, base]], (x) => x > cx + 3 ? pot[1] : pot[0]);
  L.rect(cx - 9, base - 17, cx + 9, base - 15, pot[1]);
  [[0, -26, 6, 9], [-7, -22, 5, 6], [7, -23, 5, 7], [-4, -32, 4, 6], [4, -33, 4, 6]].forEach(([dx, dy, rx, ry], i) =>
    L.ell(cx + dx, base + dy, rx, ry, (ex, ey) => ex > 0.3 || ey > 0.4 ? leaves[1] : leaves[i % 2 ? 0 : 2] || leaves[0]));
}
function cloud(L, cx, cy, w, c1, c2) {
  for (let i = -w; i <= w; i += 4) L.ell(cx + i, cy - Math.abs(Math.sin(i)) * 2, 5 + (i % 3 === 0 ? 1 : 0), 3.6, (dx, dy) => dy > 0.3 ? c2 : c1);
}
function railing(L, y0, y1, col, hi) {
  L.rect(0, y0, SW - 1, y0 + 1, col); L.rect(0, y0, SW - 1, y0, hi);
  for (let x = 4; x < SW; x += 11) L.rect(x, y0 + 2, x + 1, y1, col);
  L.rect(0, y1 - 2, SW - 1, y1 - 1, col);
}

/* ---------- Bühne 1: Zimmer ---------- */
function monstera(L, cx, base) {
  // Topf
  L.poly([[cx - 9, base - 16], [cx + 9, base - 16], [cx + 7, base], [cx - 7, base]], (x) => x > cx + 3 ? '#2e2f34' : x < cx - 5 ? '#5a5c63' : '#45474d');
  L.rect(cx - 10, base - 18, cx + 10, base - 16, '#3a3c42'); L.rect(cx - 10, base - 18, cx + 10, base - 18, '#62646b');
  // Stiele
  const G = ['#3f7a4f', '#2f6440', '#5c9a68', '#1f4a2e'];
  [[-6, -6], [4, -6], [0, -7]].forEach(([dx, dy]) => { for (let t = 0; t <= 1; t += 0.1) L.px(Math.round(cx + dx * t), Math.round(base - 16 + dy * t), G[3]); });
  // herzförmige Blätter mit typischen Schlitzen vom Rand her
  const leaf = (bx, by, len, wid, ang) => {
    const ca = Math.cos(ang), sa = Math.sin(ang), R = len + wid;
    for (let y = Math.floor(by - R); y <= by + R; y++) for (let x = Math.floor(bx - R); x <= bx + R; x++) {
      const px = x - bx, py = y - by, u = (px * ca + py * sa) / len, v = -px * sa + py * ca;
      if (u < -0.08 || u > 1) continue;
      const w = wid * Math.pow(Math.max(0, Math.sin(Math.PI * Math.min(1, (u + 0.08) / 1.08))), 0.7) * (u < 0.12 ? 0.75 + u * 2 : 1);
      if (Math.abs(v) > w) continue;
      const e = Math.abs(v) / Math.max(w, 0.1), k = (u * 4.2 + e * 0.9) % 1;
      if (e > 0.42 && u > 0.12 && u < 0.92 && k < 0.16) continue;            // Schlitz
      if (e > 0.25 && e < 0.4 && Math.abs((u * 4.2) % 1 - 0.55) < 0.07) continue;  // kleines Loch
      L.px(x, y, Math.abs(v) < 0.6 ? G[3] : e > 0.82 ? G[1] : v * Math.sign(ca || 1) < 0 ? G[2] : G[0]);
    }
  };
  leaf(cx - 3, base - 20, 19, 8, -2.75); leaf(cx + 2, base - 20, 18, 7.5, -0.4);
  leaf(cx - 1, base - 24, 21, 8.5, -1.7); leaf(cx + 1, base - 21, 15, 6.5, -1.05); leaf(cx - 2, base - 21, 15, 6.5, -2.25);
}
function fountainPoster(L, x0, y0) {
  // vereinfachte Hommage: dunkler Kosmos, goldene Lichtkugel mit Baum darin
  L.rect(x0, y0, x0 + 25, y0 + 33, '#1e1a16');             // Rahmen
  L.rect(x0 + 2, y0 + 2, x0 + 23, y0 + 31, '#0b0a12');
  const r = rng(9); for (let i = 0; i < 14; i++) L.px(x0 + 3 + Math.floor(r() * 20), y0 + 3 + Math.floor(r() * 27), i % 3 ? '#8a7650' : '#f4dc9a');
  const cx = x0 + 13, cy = y0 + 14;
  L.ell(cx, cy, 8.5, 8.5, (dx, dy) => { const d = Math.hypot(dx, dy); return d > 0.85 ? '#6b4b1c' : d > 0.6 ? '#b57f2a' : d > 0.3 ? '#e8b24a' : '#ffe9a6'; });
  // Baum-Silhouette in der Kugel
  L.rect(cx, cy, cx, cy + 6, '#2a1a0c');
  [[-4, -1], [-3, -3], [-1, -4], [1, -4], [3, -3], [4, -1], [-2, -2], [2, -2], [0, -3], [-5, 0], [5, 0]].forEach(([dx, dy]) => L.px(cx + dx, cy + dy, '#2a1a0c'));
  L.rect(cx - 3, cy + 6, cx + 3, cy + 6, '#2a1a0c');
  // kleine Figur darunter
  L.px(x0 + 13, y0 + 25, '#f4dc9a'); L.px(x0 + 13, y0 + 26, '#c9a35c');
  L.rect(x0 + 6, y0 + 29, x0 + 19, y0 + 29, '#5a4a30');
}
function pottedPalm(L, cx, base, pot) {
  L.poly([[cx - 8, base - 15], [cx + 8, base - 15], [cx + 6, base], [cx - 6, base]], (x) => x > cx + 3 ? pot[1] : pot[0]);
  L.rect(cx - 9, base - 17, cx + 9, base - 15, pot[2]);
  const F = ['#5fae5a', '#3d8743', '#8fd07c'];
  for (let y = base - 17; y > base - 34; y--) L.px(cx + Math.round((base - 17 - y) * 0.08), y, (y % 3) ? '#a07a52' : '#7e5c3a');
  const tx = cx + 1, ty = base - 34;
  [[-1, 0.5, 14], [1, 0.5, 14], [-1, -0.2, 12], [1, -0.15, 12], [-0.4, -0.8, 9], [0.4, -0.8, 9]].forEach(([dir, lift, len]) => {
    for (let t = 0; t < len; t++) {
      const fx = tx + dir * t, fy = ty - lift * t * 0.6 + t * t * 0.06 * (Math.abs(dir) > 0.5 ? 1 : 0.3);
      L.px(Math.round(fx), Math.round(fy), F[1]);
      if (t > 1) { L.px(Math.round(fx), Math.round(fy) + 1, F[0]); if (t % 2 === 0) L.px(Math.round(fx - dir * 0.5), Math.round(fy) + 2, F[0]); L.px(Math.round(fx), Math.round(fy) - 1, F[2]); }
    }
  });
}
function sceneRoom(phase = 'tag') {
  const L = new Layer(SW, SH);
  // weiße Wand mit ganz feiner Struktur
  for (let y = 0; y <= 118; y++) for (let x = 0; x < SW; x++) L.px(x, y, (x * 7 + y * 13) % 41 === 0 ? '#f1eeea' : y > 100 && BAYER[y % 4][x % 4] < (y - 100) / 2 ? '#f6f3ef' : '#fcfbf9');
  const W = new Layer(SW, SH);
  // Fenster: Blick wie aus dem Wohnzimmer – vorne Straße, Wiese, dahinter Allee, ganz hinten ein Altbau
  W.rect(10, 20, 56, 82, '#ffffff'); W.rect(10, 20, 56, 20, '#e9e5df'); W.rect(10, 82, 56, 82, '#e1dcd5');
  dgrad(W, 23, 34, ['#9fd2f0', '#bfe2f6'], 13, 53);
  // Altbau gegenüber: helle Fassade, Gesimse, hohe Fenster mit weißen Rahmen
  W.rect(13, 27, 53, 52, '#efe0c4');
  W.rect(13, 26, 53, 27, '#d9c6a3'); W.rect(13, 25, 53, 25, '#c9b38d');           // Dachgesims
  [36, 44].forEach(y => { W.rect(13, y, 53, y, '#dccaa8'); W.rect(13, y + 1, 53, y + 1, '#f7ecd8'); }); // Stockwerksgesimse
  for (const [y0, h] of [[29, 6], [38, 5]]) for (let x = 15; x <= 51; x += 5) {
    W.rect(x, y0, x + 2, y0 + h, '#fbf6ec'); W.rect(x + 1, y0 + 1, x + 1, y0 + h - 1, '#6f8299');
    W.px(x + 1, y0 + 1, '#a9bccf'); W.rect(x - 1, y0 - 1, x + 3, y0 - 1, '#e2d0ae');   // Fensterverdachung
  }
  W.rect(13, 46, 53, 52, '#e6d4b4');                                               // Sockel/Erdgeschoss
  for (let x = 16; x <= 50; x += 8) W.rect(x, 47, x + 3, 52, '#8a7458');            // Türen/Läden
  // Allee: Straße mit Baumreihe davor und dahinter
  W.rect(13, 53, 53, 53, '#cfc9c0'); W.rect(13, 54, 53, 57, '#7f8189'); W.rect(13, 58, 53, 58, '#cfc9c0');
  for (let x = 15; x <= 51; x += 5) W.rect(x, 56, x + 1, 56, '#e9e6dd');
  for (let x = 15; x <= 53; x += 9) {                                               // Bäume der Allee
    W.rect(x, 49, x, 53, '#5c4330');
    W.ell(x, 45, 4.2, 4.4, (dx, dy) => dy < -0.35 && dx < 0.2 ? '#8dc777' : dx > 0.45 || dy > 0.5 ? '#4f8f45' : '#6aab58');
  }
  // Wiese
  for (let y = 59; y <= 67; y++) for (let x = 13; x <= 53; x++) W.px(x, y, y === 59 ? '#a8d68a' : (x * 3 + y * 5) % 11 === 0 ? '#6fae5a' : '#8cc571');
  // Straße direkt vor dem Haus
  W.rect(13, 68, 53, 68, '#d9d4cc'); W.rect(13, 69, 53, 75, '#8d8f96'); W.rect(13, 76, 53, 79, '#d9d4cc');
  for (let x = 14; x <= 52; x += 6) W.rect(x, 72, x + 2, 72, '#f4f1e8');
  // Fensterkreuz und Fensterbank
  W.rect(32, 23, 34, 79, '#ffffff'); W.rect(13, 37, 53, 38, '#ffffff');
  W.rect(8, 83, 58, 85, '#efebe5'); W.rect(8, 86, 58, 86, '#d9d3cb');
  for (let y = SH - 1; y >= 0; y--) for (let x = 0; x < SW; x++) { const c = W.get(x, y); if (c) L.px(x + 2, y + 8, c); }
  // Bild: vereinfachte Hommage an „The Fountain“
  fountainPoster(L, 130, 24);
  // Lichterkette, nur warmweiß
  const bulbs = fairyLights(L, 66, 6, 178, 4, 9, '#cfc8bf', ['#fffbe6', '#ffffff', '#fff3c8']);
  // Fußleiste (heller als die Dielen) und Holzboden
  L.rect(0, 116, SW - 1, 121, '#e3c7a2'); L.rect(0, 116, SW - 1, 116, '#efdcc2'); L.rect(0, 121, SW - 1, 121, '#caa77f');
  for (let y = 122; y < SH; y++) for (let x = 0; x < SW; x++) {
    const row = Math.floor((y - 122) / 5), joint = (x + row * 23) % 46 === 0;
    L.px(x, y, (y - 122) % 5 === 0 || joint ? '#a7774c' : (x + y) % 9 === 0 ? '#c99a6c' : '#bb8a5c');
  }
  // beiger Teppich unter ihr
  L.ell(AV_X + 41, 143, 38, 6.5, (dx, dy) => Math.hypot(dx, dy) > 0.86 ? '#d8c6a6' : (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.45) ? '#f3e8d4' : '#ebdcc2');
  monstera(L, 157, 128);
  roomLight(L, phase, bulbs);
  return L;
}
// Tageszeit im Zimmer: Fenster (Glas x 15–55, y 31–87; Himmel oben y 31–32) und Raumlicht
function roomLight(L, phase, bulbs) {
  if (phase === 'tag') return;
  const sky = { morgen: ['#f7cfe0', '#ffe2cf'], abend: ['#b27fcf', '#f59ab0'], nacht: ['#120f33', '#241d55'] }[phase];
  if (phase === 'morgen') {
    shade(L, [1.0, 0.975, 0.95]);
    shade(L, [1.02, 0.96, 0.95], 15, 33, 55, 87);
    // Morgensonne fällt schräg durchs Fenster auf Wand und Boden
    L.poly([[58, 40], [64, 34], [118, 132], [96, 146]], (x, y) => { const c = L.get(x, y); return c && c.length === 7 ? rgbHex(hexRgb(c).map((v, i) => v + ([255, 236, 200][i] - v) * 0.28)) : c; });
  } else if (phase === 'abend') {
    shade(L, [0.93, 0.84, 0.88]);
    shade(L, [1.0, 0.86, 0.9], 15, 33, 55, 87);
  } else {
    shade(L, [0.5, 0.47, 0.64]);
    shade(L, [0.62, 0.62, 0.85], 15, 33, 55, 87);
    // Licht in den Altbaufenstern gegenüber
    const r = rng(77);
    for (const [y0, h] of [[29, 6], [38, 5]]) for (let x = 15; x <= 51; x += 5) if (r() < 0.45) L.rect(x + 3, y0 + 9, x + 3, y0 + 7 + h, r() < 0.5 ? '#ffd96b' : '#ffc98a');
  }
  for (let y = 31; y <= 32; y++) for (let x = 15; x <= 55; x++) { if (x >= 34 && x <= 36) continue; L.px(x, y, sky[y - 31]); }
  if (phase === 'nacht') [[18, 31], [27, 32], [44, 31], [52, 32]].forEach(([x, y]) => L.px(x, y, '#fff4c9'));
  // Lichterkette leuchtet abends und nachts
  if (phase === 'abend' || phase === 'nacht') bulbs.forEach(([x, y]) => { glow(L, x, y, phase === 'nacht' ? 5 : 4, '#ffe9b0', phase === 'nacht' ? 0.45 : 0.3); L.px(x, y, '#fffbe6'); L.px(x, y - 1, '#fff3c8'); });
}

/* ---------- Aussicht von der Dachterrasse: Altbauten gegenüber, davor die Allee ---------- */
function altbauRow(L, seed, top, base, P) {
  const r = rng(seed); let x = -6, k = 0;
  while (x < SW) {
    const w = 30 + Math.floor(r() * 9), t = top + Math.floor(r() * 9) - 4, fac = P.fac[k++ % P.fac.length];
    // Mansarddach mit Gauben und Schornstein
    L.poly([[x + 2, t - 8], [x + w - 3, t - 8], [x + w, t], [x - 1, t]], P.roof);
    L.rect(x + 2, t - 9, x + w - 3, t - 9, P.roofHi);
    for (let gx = x + 6; gx < x + w - 6; gx += 9) { L.rect(gx, t - 7, gx + 3, t - 2, P.trim); L.rect(gx + 1, t - 6, gx + 2, t - 3, P.win); }
    if (r() < 0.7) { const cx = x + 4 + Math.floor(r() * (w - 10)); L.rect(cx, t - 13, cx + 2, t - 8, P.roof); L.rect(cx - 1, t - 13, cx + 3, t - 13, P.roofHi); }
    // Fassade, Gesimse, Fenster
    L.rect(x, t, x + w - 1, base, fac);
    L.rect(x, t, x + w - 1, t + 1, P.trim);
    for (let fy = t + 4; fy < base - 4; fy += 11) {
      L.rect(x, fy + 8, x + w - 1, fy + 8, P.trim);
      for (let fx = x + 3; fx < x + w - 4; fx += 6) {
        L.rect(fx - 1, fy - 1, fx + 3, fy - 1, P.trim);                       // Verdachung
        L.rect(fx, fy, fx + 2, fy + 6, P.frame);
        const lit = P.lit && r() < P.litP;
        L.rect(fx + 1, fy + 1, fx + 1, fy + 5, lit ? P.lit : P.win);
        if (!lit && P.glint && r() < 0.35) L.px(fx + 1, fy + 1, P.glint);
      }
    }
    L.rect(x + w - 1, t, x + w - 1, base, P.edge);
    x += w;
  }
}
function avenueTrees(L, y, cols, trunk) {
  for (let x = -4; x < SW + 8; x += 13) {
    L.rect(x, y + 6, x + 1, y + 14, trunk);
    L.ell(x, y, 8, 7, (dx, dy) => dy < -0.4 && dx < 0.2 ? cols[0] : dx > 0.5 || dy > 0.5 ? cols[2] : cols[1]);
  }
}

/* ---------- Bühne 2: Dachterrasse im Sonnenuntergang ---------- */
function sceneSunset() {
  const L = new Layer(SW, SH);
  dgrad(L, 0, 116, ['#7f6fd2', '#b27fcf', '#f08fb2', '#ffae9a', '#ffd59e']);
  L.ell(118, 52, 16, 16, (dx, dy) => dy < -0.5 ? '#fff3c4' : '#ffe08f');
  [[30, 24, 14], [150, 18, 10], [84, 34, 12]].forEach(([x, y, w]) => { L.rect(x - w, y, x + w, y + 1, '#ffc1c9'); L.rect(x - w + 4, y - 1, x + w - 6, y - 1, '#ffd8dc'); });
  altbauRow(L, 3, 62, 116, { fac: ['#f3d2b8', '#efc3b2', '#ead7c1', '#f3c8a6'], trim: '#fbe8d6', roof: '#86638a', roofHi: '#a7809f', win: '#7d6a96', frame: '#fff3e6', glint: '#ffd59e', edge: '#d9b39d' });
  avenueTrees(L, 102, ['#9fd18a', '#77b06a', '#5a9156'], '#6b4b36');
  railing(L, 112, 128, '#5b4377', '#8c6aa8');
  fairyLights(L, 0, 4, SW - 1, 10, 12, '#5b4377', ['#ffe08f', '#ffb3cf', '#ffffff']);
  tiles(L, 128, '#e2bfae', '#d6ad99', '#b98f80');
  monstera(L, 16, 140);
  pottedPalm(L, 164, 138, ['#c97a5c', '#a95f45', '#d58a6a']);
  L.ell(AV_X + 41, 143, 30, 4, '#c79b88');
  return L;
}

/* ---------- Dachterrasse am Morgen und am Tag (gleiche Aussicht) ---------- */
function sceneTerrace(phase) {
  const L = new Layer(SW, SH), morn = phase === 'morgen';
  if (morn) {
    dgrad(L, 0, 116, ['#a9c4ef', '#cfc8ee', '#f4cbe0', '#ffe0cf', '#fff0d8']);
    L.ell(40, 66, 13, 13, (dx, dy) => Math.hypot(dx, dy) > 0.8 ? '#ffe6b0' : '#fff6da');
    [[120, 22, 14], [160, 36, 9], [70, 30, 10]].forEach(([x, y, w]) => { L.rect(x - w, y, x + w, y + 1, '#ffe1ea'); L.rect(x - w + 4, y - 1, x + w - 6, y - 1, '#fff1f4'); });
  } else {
    dgrad(L, 0, 116, ['#7fc0ef', '#9dd0f3', '#bfe1f6', '#e2f2f9']);
    L.ell(140, 22, 10, 10, (dx, dy) => Math.hypot(dx, dy) > 0.8 ? '#fff0a8' : '#fffbe0');
    cloud(L, 36, 24, 9, '#ffffff', '#e2f1fa'); cloud(L, 96, 40, 6, '#ffffff', '#e2f1fa');
  }
  altbauRow(L, 3, 62, 116, morn
    ? { fac: ['#f6dcc6', '#f2d0c2', '#efe0cc', '#f6d4b6'], trim: '#fdf0e2', roof: '#8a7790', roofHi: '#ab97aa', win: '#8c88a8', frame: '#fff8ee', glint: '#ffe6cc', edge: '#dcbfaa' }
    : { fac: ['#f4e6cf', '#efdccb', '#ece3d3', '#f3dcc0'], trim: '#fcf6ec', roof: '#6f7c8e', roofHi: '#8d99aa', win: '#6f8299', frame: '#ffffff', glint: '#d6ecf8', edge: '#d6c4aa' });
  avenueTrees(L, 102, morn ? ['#a6d48e', '#80b56f', '#62965a'] : ['#8dc777', '#6aab58', '#4f8f45'], '#6b4b36');
  railing(L, 112, 128, '#6c5d82', '#9a88b3');
  fairyLights(L, 0, 4, SW - 1, 10, 12, '#6c5d82', ['#f3ece0', '#f6e1ea', '#ffffff']);
  tiles(L, 128, morn ? '#ead0c2' : '#e8d6c8', morn ? '#dfc0b0' : '#dcc7b6', morn ? '#c3a091' : '#bea596');
  monstera(L, 16, 140);
  pottedPalm(L, 164, 138, ['#c97a5c', '#a95f45', '#d58a6a']);
  L.ell(AV_X + 41, 143, 30, 4, morn ? '#cfab9b' : '#c9b3a4');
  return L;
}

/* ---------- Bühne 3: Stadt bei Nacht (gleiche Aussicht) ---------- */
function sceneNight() {
  const L = new Layer(SW, SH);
  dgrad(L, 0, 116, ['#120f33', '#1f1a4d', '#33296e', '#4d3a8a']);
  starField(L, 60, 21, 60, ['#ffffff', '#fff4c9', '#c9d6ff']);
  L.ell(136, 30, 10, 10, (dx, dy) => dx > 0.45 ? '#e8ddb0' : '#fff6d2');
  L.ell(139, 28, 3, 3, '#eadfb6'); L.px(131, 33, '#eadfb6');
  altbauRow(L, 3, 62, 116, { fac: ['#3d3669', '#463c73', '#3a3262', '#483e77'], trim: '#5a4f8c', roof: '#221d45', roofHi: '#332b5e', win: '#28224d', frame: '#5f5590', lit: '#ffd96b', litP: 0.42, edge: '#2e2856' });
  avenueTrees(L, 102, ['#3f6b5e', '#2f5449', '#223f38'], '#2a2030');
  // Laternen der Allee
  for (let x = 8; x < SW; x += 26) { L.px(x, 104, '#fff1b0'); L.px(x - 1, 104, '#ffe08a'); L.px(x + 1, 104, '#ffe08a'); L.px(x, 103, '#ffe08a'); }
  railing(L, 112, 128, '#2a2250', '#4a3f80');
  fairyLights(L, 0, 6, SW - 1, 3, 13, '#2a2250', ['#ffe08f', '#ff9fd0', '#9fe3ff']);
  tiles(L, 128, '#4a3f6e', '#40365f', '#2e2650');
  monstera(L, 16, 140);
  pottedPalm(L, 164, 138, ['#8a5a4a', '#6a4436', '#9a6a58']);
  L.ell(AV_X + 41, 143, 30, 4, '#3a3059');
  return L;
}

/* ---------- Bühne 4/5: Sandstrand (Tag) und Sandstrand bei Nacht ---------- */
function palm(L, x0, base, night) {
  const T = night ? ['#2e2846', '#201b33'] : ['#b0825a', '#8a5f3a'], F = night ? ['#22403e', '#173130', '#2f5250'] : ['#5fae5a', '#3d8743', '#8fd07c'];
  let x = x0, y = base;
  for (let i = 0; i < 62; i++) { const w = 4 - Math.floor(i / 22); x += 0.18 + Math.sin(i / 20) * 0.25; y -= 1; for (let k = 0; k <= w; k++) L.px(Math.round(x) + k, y, i % 5 === 0 || k === w ? T[1] : T[0]); }
  const tx = Math.round(x) + 2, ty = y;
  // Wedel: dicke Bögen mit herabhängenden Fiedern
  [[-1, 0.9, 26], [1, 0.9, 26], [-1, 0.2, 24], [1, 0.25, 24], [-0.45, -0.5, 16], [0.5, -0.45, 16], [0, -0.8, 12]].forEach(([dir, lift, len]) => {
    for (let t = 0; t < len; t++) {
      const fx = tx + dir * t, fy = ty - lift * t * 0.55 + t * t * 0.045 * (Math.abs(dir) > 0.4 ? 1 : 0.4);
      L.ell(fx, fy, 1.4, 1.1, F[1]);
      if (t > 1 && t % 2 === 0) for (let k = 1; k <= Math.max(1, 4 - t / 7); k++) { L.px(Math.round(fx - dir * k * 0.4), Math.round(fy) + k + 1, F[0]); L.px(Math.round(fx + dir * 0.5), Math.round(fy) - 1, F[2]); }
    }
  });
  L.ell(tx - 1, ty + 2, 2.4, 2.2, night ? '#2a2420' : '#6b4a2a'); L.ell(tx + 3, ty + 3, 2.2, 2, night ? '#231e1c' : '#5a3d22');
}
function sceneBeach(phase) {
  if (phase === true || phase === false) phase = phase ? 'nacht' : 'tag';
  const L = new Layer(SW, SH), night = phase === 'nacht', eve = phase === 'abend', morn = phase === 'morgen';
  // Himmel
  dgrad(L, 0, 80, night ? ['#0d1336', '#18215a', '#283574', '#3c4a8c'] : eve ? ['#7f6fd2', '#b27fcf', '#f08fb2', '#ffae9a', '#ffd59e'] : morn ? ['#a9c8ef', '#d4d0f0', '#f7d6e4', '#ffe6d2'] : ['#6fbdf0', '#98d3f5', '#c4e8f8', '#eef8fb']);
  if (night) {
    starField(L, 70, 13, 70, ['#ffffff', '#fff4c9', '#c9d6ff']);
    L.ell(150, 46, 9, 9, (dx, dy) => dx > 0.45 ? '#e8ddb0' : '#fff6d2'); L.ell(153, 44, 2.5, 2.5, '#eadfb6');
  } else if (eve) {
    L.ell(148, 76, 14, 14, (dx, dy) => dy < -0.5 ? '#fff3c4' : '#ffd27a');
    [[40, 24, 14], [96, 36, 10]].forEach(([x, y, w]) => { L.rect(x - w, y, x + w, y + 1, '#ffc1c9'); L.rect(x - w + 4, y - 1, x + w - 6, y - 1, '#ffd8dc'); });
  } else if (morn) {
    L.ell(36, 74, 11, 11, (dx, dy) => Math.hypot(dx, dy) > 0.8 ? '#ffe6b0' : '#fff6da');
    [[110, 24, 12], [160, 38, 8]].forEach(([x, y, w]) => { L.rect(x - w, y, x + w, y + 1, '#ffe1ea'); L.rect(x - w + 4, y - 1, x + w - 6, y - 1, '#fff1f4'); });
    [[80, 22], [86, 20]].forEach(([x, y]) => { L.px(x, y, '#6b6a86'); L.px(x + 1, y - 1, '#6b6a86'); L.px(x + 2, y, '#6b6a86'); });
  } else {
    L.ell(150, 48, 11, 11, (dx, dy) => Math.hypot(dx, dy) > 0.8 ? '#ffe9a0' : '#fff6c8');
    cloud(L, 40, 22, 9, '#ffffff', '#e2f1fa'); cloud(L, 100, 36, 6, '#ffffff', '#e2f1fa');
    [[70, 18], [76, 16], [82, 18]].forEach(([x, y]) => { L.px(x, y, '#5b6b80'); L.px(x + 1, y - 1, '#5b6b80'); L.px(x + 2, y, '#5b6b80'); }); // Möwen
  }
  // Meer
  dgrad(L, 81, 104, night ? ['#1a2758', '#203169', '#283c78'] : eve ? ['#8a6fb2', '#b47eaa', '#d995a2'] : morn ? ['#5fa6cc', '#86bfd8', '#b2d6e0'] : ['#2f9cc4', '#4fb6d4', '#7fd0df']);
  L.rect(0, 80, SW - 1, 80, night ? '#4b5a98' : eve ? '#ffc7a8' : morn ? '#ffe6d2' : '#bfe9f4');
  const r = rng(31);
  for (let i = 0; i < 40; i++) { const x = Math.floor(r() * SW), y = 83 + Math.floor(r() * 20), w = 2 + Math.floor(r() * 4); L.rect(x, y, x + w, y, night ? '#3e5290' : eve ? '#e9aab2' : morn ? '#d6eef2' : '#bdeaf2'); }
  if (night) for (let y = 82; y < 104; y += 2) { const w = 2 + (y - 82) * 0.35, o = Math.round(Math.sin(y * 1.7) * 2); L.rect(Math.round(150 - w) + o, y, Math.round(150 + w) + o, y, y % 4 ? '#fff4c9' : '#d9d0a8'); } // Mondspur
  if (eve) for (let y = 82; y < 104; y += 2) { const w = 4 + (y - 82) * 0.45, o = Math.round(Math.sin(y * 1.7) * 2); L.rect(Math.round(148 - w) + o, y, Math.round(148 + w) + o, y, y % 4 ? '#ffd59e' : '#ffb98a'); } // Sonnenspur
  // Brandung und Sand
  for (let x = 0; x < SW; x++) {
    const fy = 104 + Math.round(Math.sin(x * 0.18) * 1.5 + Math.sin(x * 0.05) * 1.5);
    for (let y = 100; y < SH; y++) {
      if (y < fy - 1) continue;
      let c;
      if (y <= fy) c = night ? '#c9d0ea' : '#ffffff';
      else if (y <= fy + 4) c = night ? '#615c80' : eve ? '#d9b08e' : '#d9bf8e';
      else c = night ? (BAYER[y % 4][x % 4] < 3 ? '#6e6890' : '#7d779c') : eve ? (BAYER[y % 4][x % 4] < 3 ? '#e8bf98' : '#f2d0ac') : (BAYER[y % 4][x % 4] < 3 ? '#e6c993' : '#f1dba9');
      if (!night && (x * 7 + y * 13) % 53 === 0) c = '#fff1cf';
      L.px(x, y, c);
    }
  }
  // Muscheln und Seestern
  [[24, 128], [150, 140], [110, 146]].forEach(([x, y], i) => L.map(x, y, i === 1 ? ['.S.', 'SSS', 'S.S'] : ['MM', 'Mm'], { S: night ? '#a07a8a' : '#f08a6a', M: night ? '#b9b3cc' : '#fff3e6', m: night ? '#8d87a6' : '#f0c9b0' }));
  palm(L, 6, 142, night);
  // Strandtuch unter ihr
  L.poly([[AV_X + 14, 136], [AV_X + 68, 136], [AV_X + 74, 148], [AV_X + 8, 148]], (x, y) => {
    const band = Math.floor((x - AV_X - 8 + (148 - y) * 0.4) / 6) % 2;
    return night ? (band ? '#8a6f9a' : '#b8a4c4') : (band ? '#f2a7c0' : '#fff7f2');
  });
  if (night) {
    // Windlicht mit warmem Schein
    L.ell(160, 136, 10, 4, (dx, dy) => '#9a8a8a');
    L.rect(157, 126, 162, 134, '#3a3040'); L.rect(158, 127, 161, 133, '#ffd27a'); L.px(159, 129, '#fff6d0'); L.px(160, 129, '#fff6d0');
    L.rect(156, 125, 163, 125, '#2a2230');
  } else {
    // Sonnenschirm
    for (let y = 98; y < 140; y++) L.px(162, y, '#efe6d6');
    L.poly([[146, 102], [162, 92], [178, 102]], (x) => Math.floor((x - 146) / 4) % 2 ? '#f2a7c0' : '#fff7f2');
  }
  return L;
}

/* ---------- Aura ---------- */
const AURA_PAD = 6;
function auraCanvas(avatarCanvas, aura) {
  const w = avatarCanvas.width, h = avatarCanvas.height, W = w + AURA_PAD * 2, H = h + AURA_PAD * 2;
  const src = avatarCanvas.getContext('2d').getImageData(0, 0, w, h).data;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] > 0;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const cx = cv.getContext('2d'), img = cx.createImageData(W, H);
  const [c1, c2] = aura.glow.map(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))), R = aura.r;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ax = x - AURA_PAD, ay = y - AURA_PAD; if (solid(ax, ay)) continue;
    let best = 99;
    for (let dy = -R; dy <= R; dy++) for (let dx = -R; dx <= R; dx++) if (solid(ax + dx, ay + dy)) { const d = Math.hypot(dx, dy); if (d < best) best = d; }
    if (best > R) continue;
    const t = best / R, col = t < 0.45 ? c1 : c2;
    // Stufen statt weicher Verlauf, passend zum Pixel-Look
    const alpha = t < 0.35 ? 0.9 : t < 0.7 ? 0.55 : 0.28;
    img.data.set([col[0], col[1], col[2], Math.round(alpha * 255)], (y * W + x) * 4);
  }
  cx.putImageData(img, 0, 0); return cv;
}
function drawSparkles(ctx, s, frame, aura, ox) {
  if (!aura.sparkles) return;
  for (let i = 0; i < aura.sparkles; i++) {
    const cyc = 20, ph = (frame + i * 7) % cyc, round = Math.floor((frame + i * 7) / cyc);
    if (ph > 9) continue;
    const r = rng(i * 131 + round * 7919);
    const x = Math.round(ox + 10 + r() * 60), y = Math.round(6 + r() * 126), c = aura.spark[i % aura.spark.length];
    const len = ph < 3 || ph > 7 ? 0 : ph < 5 || ph > 6 ? 1 : 2;
    ctx.fillStyle = c; ctx.fillRect(x * s, y * s, s, s);
    for (let k = 1; k <= len; k++) { ctx.fillRect((x - k) * s, y * s, s, s); ctx.fillRect((x + k) * s, y * s, s, s); ctx.fillRect(x * s, (y - k) * s, s, s); ctx.fillRect(x * s, (y + k) * s, s, s); }
  }
}
