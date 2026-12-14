'use strict';
/* Pixel-Chris (nach Foto): Glatze, dunkler Vollbart mit grauen Strähnen, warmer Hautton,
   dunkelblauer Pullover, beige Chino. Steht hinten neben ihr (rechts im Bild), ein Stück größer,
   und legt den Arm um sie: die Hand liegt auf ihrer Schulter. Koordinaten im Bühnenraster (180x150).
   Erscheint in 1 von 5 Fällen (CHRIS_CHANCE) beim Öffnen und wenn sich das Bild ändert. */
const CHRIS_CHANCE = 0.2;
const CP = {
  skin: '#a8714c', skinSh: '#8a5a3a', skinHi: '#c08960', ol: '#3e2516',
  beard: '#2a221f', beardMid: '#3a302b', grey: '#8a837e', brow: '#231a16', eye: '#1c1210', white: '#f6efe8', lip: '#9a5a4c', lipDk: '#6e3a30',
  sw: ['#46557a', '#2f3a58', '#222b44'], rib: '#26304b',
  chino: ['#e6d3ad', '#d2bb8f', '#b09670'], shoe: '#f7f5f0', sole: '#c9c4bc'
};
const CK = {
  head: [128, 16], shL: [114, 42], shR: [142, 42],
  elR: [147, 64], wrR: [148, 84],
  hipL: [122, 86], knL: [121, 114], anL: [120, 140],
  hipR: [134, 86], knR: [137, 114], anR: [139, 140]
};
function chrisLayer(blink) {
  const L = new Layer(SW, SH), T = c => tone(...c);
  // Beine in Chino
  L.cap(...CK.hipL, ...CK.knL, 6.4, 5.2, T(PC().chino)); L.cap(...CK.knL, ...CK.anL, 5.2, 4.4, T(PC().chino));
  L.cap(...CK.hipR, ...CK.knR, 6.4, 5.2, T(PC().chino)); L.cap(...CK.knR, ...CK.anR, 5.2, 4.4, T(PC().chino));
  for (let y = 88; y <= 98; y++) L.px(128, y, CP.chino[2]);
  // Sneaker
  [[CK.anL[0] - 6, 1], [CK.anR[0] - 4, -1]].forEach(([x0, d]) => {
    L.rect(x0, 141, x0 + 10, 144, CP.shoe); L.rect(x0 + (d > 0 ? 0 : 1), 140, x0 + 9, 140, CP.shoe); L.rect(x0, 145, x0 + 10, 145, CP.sole);
    L.px(x0 + 4, 142, '#d8d3cb'); L.px(x0 + 6, 142, '#d8d3cb');
  });
  // Pullover: Rumpf, Bund, hängender Arm rechts, Oberarm links geht hinter ihr entlang
  L.poly([[118, 37], [138, 37], [144, 41], [145, 52], [142, 66], [143, 88], [113, 88], [114, 66], [111, 52], [112, 41]], (x, y, l, r) => x > r - 5 ? CP.sw[2] : x < l + 2 ? CP.sw[0] : CP.sw[1]);
  L.rect(113, 86, 143, 89, CP.rib);
  L.cap(...CK.shR, ...CK.elR, 4.6, 4.0, T(CP.sw)); L.cap(...CK.elR, ...CK.wrR, 4.0, 3.4, T(CP.sw));
  L.rect(CK.wrR[0] - 3, CK.wrR[1] - 1, CK.wrR[0] + 3, CK.wrR[1], CP.rib);
  L.cap(115, 43, 98, 50, 4.4, 3.8, T(CP.sw));
  // Hand rechts
  L.ell(CK.wrR[0], CK.wrR[1] + 4, 2.8, 3.6, (dx) => dx > 0.4 ? CP.skinSh : CP.skin);
  // Hals und Rundkragen
  L.rect(124, 26, 132, 37, CP.skin); L.rect(129, 30, 132, 37, CP.skinSh);
  L.ell(128, 38, 7.5, 2.4, CP.rib); L.ell(128, 37.6, 5.6, 1.4, CP.skinSh);
  // Ohren und Kopf (Glatze mit Glanzlicht)
  L.ell(117.5, 17, 1.8, 3, CP.skin); L.ell(138.5, 17, 1.8, 3, CP.skinSh);
  L.ell(128, 15, 10.6, 12.6, (dx, dy) => dx > 0.66 || (dy > 0.72 && dx > 0.15) ? CP.skinSh : (dx < -0.15 && dx > -0.6 && dy < -0.45 && dy > -0.85) ? CP.skinHi : CP.skin);
  L.outline(CP.ol);
  // Bart: kurz, voll, um Kiefer und Kinn, mit grauen Strähnen (vor allem am Kinn)
  const r = rng(4242);
  for (let y = 18; y <= 29; y++) for (let x = 116; x <= 140; x++) {
    const dx = (x - 128) / 10.6, dy = (y - 15) / 12.6, inHead = dx * dx + dy * dy <= 1.02;
    if (!inHead) continue;
    const jaw = y >= 21 || Math.abs(x - 128) >= 8, mouthHole = y >= 23 && y <= 24 && Math.abs(x - 128) <= 2;
    if (!jaw || mouthHole) continue;
    if (y < 21 && Math.abs(x - 128) < 9) continue;
    const g = r() < (y >= 26 ? 0.22 : 0.1);
    L.px(x, y, g ? CP.grey : (x + y) % 3 === 0 ? CP.beardMid : CP.beard);
  }
  // Schnurrbart
  L.rect(124, 21, 132, 22, CP.beard); L.px(125, 21, CP.beardMid); L.px(131, 22, CP.grey);
  // Mund: ruhiges, geschlossenes Lächeln
  L.rect(126, 23, 130, 23, CP.lip); L.px(125, 23, CP.lipDk); L.px(131, 23, CP.lipDk); L.rect(127, 24, 129, 24, CP.lipDk);
  // Nase
  L.px(129, 16, CP.skinSh); L.px(129, 17, CP.skinSh); L.px(127, 19, CP.skinSh); L.px(128, 19, CP.skinSh); L.px(130, 19, CP.skinSh);
  // Augen und kräftige Brauen
  const pal = { E: CP.eye, W: CP.white, S: CP.skinSh, B: CP.brow };
  if (!blink) { L.map(121, 13, ['SEEE', 'WEE.'], pal); L.map(130, 13, ['EEES', '.EEW'], pal); }
  else { L.map(121, 14, ['EEEE'], pal); L.map(130, 14, ['EEEE'], pal); }
  L.map(120, 10, ['.BBBB', 'BB...'], pal); L.map(130, 10, ['BBBB.', '...BB'], pal);
  return L;
}
function PC() { return CP; }
// Seine Hand auf ihrer Schulter (liegt über ihr), mit Pulloverbündchen
function chrisHandLayer() {
  const L = new Layer(SW, SH);
  L.rect(101, 41, 105, 45, CP.sw[1]); L.rect(100, 42, 100, 45, CP.rib);
  L.ell(97, 44, 3.4, 2.4, (dx, dy) => dy > 0.3 ? CP.skinSh : CP.skin);
  L.rect(93, 45, 96, 46, CP.skin); L.px(94, 46, CP.skinSh); L.px(96, 46, CP.skinSh);
  L.outline(CP.ol);
  return L;
}
