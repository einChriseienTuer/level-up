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
  head: [128, 19], shL: [111, 42], shR: [145, 42],
  elR: [151, 64], wrR: [152, 84],
  hipL: [121, 86], knL: [120, 114], anL: [119, 140],
  hipR: [135, 86], knR: [138, 114], anR: [140, 140]
};
function chrisLayer(blink) {
  const L = new Layer(SW, SH), T = c => tone(...c);
  // Beine in Chino
  L.cap(...CK.hipL, ...CK.knL, 7.0, 5.6, T(PC().chino)); L.cap(...CK.knL, ...CK.anL, 5.2, 4.4, T(PC().chino));
  L.cap(...CK.hipR, ...CK.knR, 7.0, 5.6, T(PC().chino)); L.cap(...CK.knR, ...CK.anR, 5.2, 4.4, T(PC().chino));
  for (let y = 88; y <= 98; y++) L.px(128, y, CP.chino[2]);
  // Sneaker
  [[CK.anL[0] - 6, 1], [CK.anR[0] - 4, -1]].forEach(([x0, d]) => {
    L.rect(x0, 141, x0 + 10, 144, CP.shoe); L.rect(x0 + (d > 0 ? 0 : 1), 140, x0 + 9, 140, CP.shoe); L.rect(x0, 145, x0 + 10, 145, CP.sole);
    L.px(x0 + 4, 142, '#d8d3cb'); L.px(x0 + 6, 142, '#d8d3cb');
  });
  // Pullover: Rumpf, Bund, hängender Arm rechts, Oberarm links geht hinter ihr entlang
  L.poly([[117, 36], [139, 36], [147, 40], [149, 52], [146, 66], [146, 88], [110, 88], [110, 66], [107, 52], [109, 40]], (x, y, l, r) => x > r - 5 ? CP.sw[2] : x < l + 2 ? CP.sw[0] : CP.sw[1]);
  L.rect(110, 86, 146, 89, CP.rib);
  L.cap(...CK.shR, ...CK.elR, 5.2, 4.4, T(CP.sw)); L.cap(...CK.elR, ...CK.wrR, 4.4, 3.6, T(CP.sw));
  L.rect(CK.wrR[0] - 3, CK.wrR[1] - 1, CK.wrR[0] + 3, CK.wrR[1], CP.rib);
  L.cap(112, 43, 96, 44, 4.8, 4.0, T(CP.sw)); // Arm geht hinter ihr herum
  // Hand rechts
  L.ell(CK.wrR[0], CK.wrR[1] + 4, 3.0, 3.8, (dx) => dx > 0.4 ? CP.skinSh : CP.skin);
  // kurzer, kräftiger Hals und Rundkragen
  L.rect(122, 29, 134, 37, CP.skin); L.rect(130, 29, 134, 37, CP.skinSh);
  L.ell(128, 38, 8.2, 2.4, CP.rib); L.ell(128, 37.6, 6.2, 1.4, CP.skinSh);
  // Ohren und Kopf (Glatze mit Glanzlicht)
  L.ell(116.9, 20, 1.9, 3, CP.skin); L.ell(139.1, 20, 1.9, 3, CP.skinSh);
  L.ell(128, 19.4, 11.2, 11.6, (dx, dy) => dx > 0.68 || (dy > 0.72 && dx > 0.15) ? CP.skinSh : (dx < -0.1 && dx > -0.6 && dy < -0.45 && dy > -0.88) ? CP.skinHi : CP.skin);
  // Vollbart: Koteletten, Wangen, Kinn (etwas unter das Kinn), mit grauen Strähnen vor allem am Kinn
  const r = rng(4242), inBeard = (x, y) => {
    const dx = (x - 128) / 10.6, dy = (y - 19) / 12.2;
    const head = dx * dx + dy * dy <= 1.0, chin = ((x - 128) / 8.6) ** 2 + ((y - 27) / 5.6) ** 2 <= 1;
    if (!(head || chin)) return false;
    const ax = Math.abs(x - 128);
    if (y < 22) return false;                // erst ab Unterkante der Ohren
    if (y < 25) return ax >= 7;              // Wangenlinie
    if (y < 26) return ax >= 6 || ax <= 4;
    return true;
  };
  for (let y = 18; y <= 33; y++) for (let x = 116; x <= 140; x++) if (inBeard(x, y)) {
    const g = r() < (y >= 28 ? 0.18 : 0.08);
    L.px(x, y, g ? CP.grey : (x * 3 + y) % 5 === 0 ? CP.beardMid : CP.beard);
  }
  L.outline(CP.ol);
  // Schnurrbart (kurz) und deutliches, geschlossenes Lächeln mit hochgezogenen Mundwinkeln
  L.rect(125, 24, 131, 24, CP.beard); L.px(127, 24, CP.beardMid); L.px(130, 24, CP.grey);
  L.rect(125, 26, 131, 26, CP.lipDk); L.px(124, 25, CP.lipDk); L.px(132, 25, CP.lipDk); L.px(123, 24, CP.lipDk); L.px(133, 24, CP.lipDk);
  L.rect(126, 27, 130, 27, CP.lip); L.px(125, 25, CP.skin); L.px(131, 25, CP.skin); L.rect(126, 25, 130, 25, CP.skinHi);
  L.px(122, 22, CP.skinHi); L.px(134, 22, CP.skinHi); // Lachbäckchen
  // Nase: breiter Nasenrücken, Nasenflügel
  L.px(129, 19, CP.skinSh); L.px(129, 20, CP.skinSh); L.px(129, 21, CP.skinSh);
  L.px(126, 22, CP.skinSh); L.px(127, 23, CP.skinSh); L.px(128, 23, CP.skinSh); L.px(129, 23, CP.skinSh); L.px(130, 22, CP.skinSh); L.px(131, 22, CP.skinSh);
  L.px(127, 21, CP.skinHi); L.px(128, 21, CP.skinHi);
  // Augen (dunkelbraun, mit Weiß und Glanzpunkt) und kräftige, gerade Brauen
  const pal = { L: CP.eye, D: CP.eye, I: '#4a2a1c', W: CP.white, S: CP.skinSh, B: CP.brow, H: '#ffffff' };
  if (!blink) { L.map(120, 16, ['.LLLL', 'LWIHD', '.DIID', '..SS.'], pal); L.map(131, 16, ['LLLL.', 'DIHWL', 'DIID.', '.SS..'], pal); }
  else { L.map(120, 17, ['.....', 'LLLLL', '.SSS.'], pal); L.map(131, 17, ['.....', 'LLLLL', '.SSS.'], pal); }
  L.map(119, 13, ['.BBBBB', 'BBBB...'], pal); L.map(130, 13, ['BBBBB.', '...BBBB'], pal);
  return L;
}
function PC() { return CP; }
// Seine Hand auf ihrer anderen Schulter (links im Bild, liegt über ihren Haaren): der Arm geht hinter ihr herum
function chrisHandLayer() {
  const L = new Layer(SW, SH);
  // Handgelenk kommt hinter ihren Haaren hervor, die Finger liegen vorn auf dem Pulli
  L.ell(82, 45.5, 3.2, 2.8, (dx, dy) => dx > 0.45 ? CP.skinSh : dy < -0.3 && dx < 0 ? CP.skinHi : CP.skin);
  L.rect(80, 47, 84, 49, CP.skin); L.px(80, 49, CP.skinSh); L.px(82, 49, CP.skinSh); L.px(84, 49, CP.skinSh); L.px(81, 50, CP.skin); L.px(83, 50, CP.skin);
  L.px(84, 46, CP.skinSh); L.px(84, 47, CP.skinSh);
  L.outline(CP.ol);
  return L;
}
