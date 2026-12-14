'use strict';
/* Geheimes Mini-Spiel „Rauchwolken pusten“: 5-mal schnell auf „rauchfreie Tage“ tippen.
   Graue Rauchwolken steigen auf – wegtippen, bevor sie oben ankommen. Herzen fangen bringt Extrapunkte und ein verlorenes Leben zurück.
   3 Leben, 45 Sekunden. Rekord wird in state.gameBest gespeichert (sonst nichts am Spielstand). */
if (typeof buzz === 'undefined') var buzz = p => { try { navigator.vibrate && navigator.vibrate(p); } catch (e) {} };
const GAME_SECS = 45; // Wolken doppelt, Herzen vierfach so schnell wie zuerst (Chris)
let GAME_W = 120;
function smokeLayer(v) {
  const L = new Layer(18, 14), r = rng(17 + v * 31), c = ['#f1edf3', '#dcd6e0', '#c2bac8'];
  [[6, 8, 5, 4.5], [11, 7, 5.5, 5], [9, 4, 4.5, 3.8], [4 + v, 5, 3, 3]].forEach(([x, y, rx, ry]) => L.ell(x, y, rx, ry, (dx, dy) => dy < -0.35 && dx < 0.3 ? c[0] : dy > 0.45 || dx > 0.6 ? c[2] : c[1]));
  for (let i = 0; i < 6; i++) L.px(3 + Math.floor(r() * 12), 4 + Math.floor(r() * 7), c[0]);
  L.outline('#968c9e');
  return L;
}
function heartLayer() {
  const L = new Layer(9, 8), P = '#ff7fa8', H = '#ffc2d6', D = '#d9507e';
  L.map(0, 0, ['.PP...PP.', 'PHPP.PPPP', 'PHPPPPPPP', 'PPPPPPPPD', '.PPPPPPD.', '..PPPPD..', '...PPD...', '....D....'], { P, H, D });
  L.outline('#7a2a4a');
  return L;
}
function openSmokeGame() {
  if (document.querySelector('.game')) return;
  const box = document.createElement('div'); box.className = 'game';
  box.innerHTML = `<canvas></canvas>
    <div class="gHud px"><span class="gLives"></span><span class="gScore">0</span><span class="gTime"></span></div>
    <button class="gClose" aria-label="Spiel schließen">✕</button>
    <div class="gPanel"><div class="px gTitle">Rauchwolken pusten</div>
      <p>Tipp die Rauchwolken weg, bevor sie oben ankommen. Fang die Herzen: Sie bringen Extrapunkte und ein verlorenes Leben zurück. Du hast 3 Leben.</p>
      <p class="soft gBest"></p><button class="btn wide gGo">Los geht's</button></div>`;
  document.body.appendChild(box);
  const cv = box.querySelector('canvas'), cx = cv.getContext('2d');
  const sprites = [0, 1, 2].map(v => layerCanvas(smokeLayer(v))), heart = layerCanvas(heartLayer());
  let H = 200, k = 1, run = false, objs = [], fx = [], score = 0, lives = 3, t0 = 0, last = 0, spawnT = 0, raf = 0;
  const size = () => { k = Math.max(2, Math.floor(innerWidth / 110)); GAME_W = Math.ceil(innerWidth / k); cv.width = GAME_W; H = Math.ceil(innerHeight / k); cv.height = H; cv.style.width = GAME_W * k + 'px'; cv.style.height = H * k + 'px'; };
  size(); addEventListener('resize', size);
  const best = () => (state.gameBest || 0);
  const hud = () => {
    box.querySelector('.gScore').textContent = score;
    box.querySelector('.gLives').textContent = '♥'.repeat(lives) + '♡'.repeat(3 - lives);
    box.querySelector('.gTime').textContent = run ? Math.max(0, Math.ceil(GAME_SECS - (last - t0) / 1000)) + 's' : '';
  };
  box.querySelector('.gBest').textContent = best() ? `Dein Rekord: ${best()} Punkte` : '';
  const bg = () => {
    const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#ffe6ef'); g.addColorStop(0.55, '#f8eafb'); g.addColorStop(1, '#e3d8fb');
    cx.fillStyle = g; cx.fillRect(0, 0, GAME_W, H);
    cx.fillStyle = 'rgba(228,138,168,.35)'; cx.fillRect(0, 6, GAME_W, 1); // Ziellinie oben
  };
  // Tempo: Wolken doppelt, Herzen vierfach so schnell wie im Erstentwurf; jede 5. Wolke so schnell wie ein Herz,
  // zwei „Turbo-Wolken“ pro Spiel mit 1,5-fachem Herztempo (Chris)
  let turbo = [];
  const heartSpeed = el => (22 + Math.random() * 8 + el * 0.55) * 4;
  const spawn = (el, forceTurbo) => {
    const isHeart = !forceTurbo && Math.random() < 0.16, w = isHeart ? 9 : 18;
    const sp = isHeart ? heartSpeed(el) : forceTurbo ? heartSpeed(el) * 1.5 : Math.random() < 0.2 ? heartSpeed(el) : (14 + Math.random() * 8 + el * 0.55) * 2;
    objs.push({ heart: isHeart, v: Math.floor(Math.random() * 3), x: 2 + Math.random() * (GAME_W - w - 4), y: H + 4, w, h: isHeart ? 8 : 14,
      sp, ph: Math.random() * 6 });
  };
  const poof = (x, y, col, n = 10) => { for (let i = 0; i < n; i++) { const a = Math.PI * 2 * i / n; fx.push({ x, y, vx: Math.cos(a) * 26, vy: Math.sin(a) * 26, t: 0, col }); } };
  const pop = (x, y, txt, col) => fx.push({ x, y, txt, col, t: 0, vy: -16, vx: 0 });
  function loop(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0); last = now;
    const el = (now - t0) / 1000;
    if (el >= GAME_SECS || lives <= 0) return end();
    if (turbo.length && el >= turbo[0]) { turbo.shift(); spawn(el, true); }
    spawnT -= dt; if (spawnT <= 0) { spawn(el); spawnT = Math.max(0.38, 1.15 - el * 0.018) * (0.7 + Math.random() * 0.6); }
    objs.forEach(o => { o.y -= o.sp * dt; o.x += Math.sin(now / 500 + o.ph) * dt * 6; });
    objs = objs.filter(o => {
      if (o.y + o.h > 6) return true;
      if (!o.heart) { lives--; buzz(60); poof(o.x + o.w / 2, 8, '#a39ba9', 8); box.classList.remove('hurt'); void box.offsetWidth; box.classList.add('hurt'); }
      return false;
    });
    bg();
    objs.forEach(o => { const y = Math.round(o.y), x = Math.round(o.x); cx.drawImage(o.heart ? heart : sprites[o.v], x, y); });
    fx = fx.filter(f => (f.t += dt) < (f.txt ? 0.8 : 0.45));
    fx.forEach(f => {
      f.x += f.vx * dt; f.y += f.vy * dt; cx.globalAlpha = 1 - f.t / (f.txt ? 0.8 : 0.45); cx.fillStyle = f.col;
      if (f.txt) { cx.font = '10px "Jersey 15"'; cx.textAlign = 'center'; cx.fillText(f.txt, Math.round(f.x), Math.round(f.y)); }
      else cx.fillRect(Math.round(f.x), Math.round(f.y), 2, 2);
      cx.globalAlpha = 1;
    });
    hud(); raf = requestAnimationFrame(loop);
  }
  function start() {
    turbo = [6 + Math.random() * 15, 22 + Math.random() * 18].sort((a, b) => a - b);
    objs = []; fx = []; score = 0; lives = 3; spawnT = 0.3; run = true;
    box.querySelector('.gPanel').hidden = true; t0 = last = performance.now(); hud(); raf = requestAnimationFrame(loop);
  }
  function end() {
    run = false; cancelAnimationFrame(raf);
    const rec = score > best(); if (rec) { state.gameBest = score; save(); confetti(); }
    const p = box.querySelector('.gPanel'); p.hidden = false;
    p.querySelector('.gTitle').textContent = lives <= 0 ? 'Puh, zu viel Rauch!' : 'Geschafft!';
    p.querySelector('p').innerHTML = `Du hast <b>${score} Punkte</b> gepustet.${rec ? ' Neuer Rekord! ✨' : ''}`;
    p.querySelector('.gBest').textContent = `Dein Rekord: ${best()} Punkte`;
    p.querySelector('.gGo').textContent = 'Nochmal';
    hud();
  }
  cv.addEventListener('pointerdown', e => {
    if (!run) return;
    const r = cv.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * GAME_W, y = (e.clientY - r.top) / r.height * H;
    // Herzen zuerst, großzügige Trefferfläche für Finger
    const hit = objs.filter(o => x > o.x - 6 && x < o.x + o.w + 6 && y > o.y - 6 && y < o.y + o.h + 6).sort((a, b) => b.heart - a.heart)[0];
    if (!hit) return;
    objs.splice(objs.indexOf(hit), 1);
    if (hit.heart) { score += 3; const gain = lives < 3; if (gain) lives++; poof(hit.x + 4, hit.y + 4, '#ff7fa8', 12); pop(hit.x + 4, hit.y, gain ? '+3 ♥' : '+3', '#d9507e'); buzz([10, 30, 10]); }
    else { score += 1; poof(hit.x + 9, hit.y + 7, '#ffffff', 10); pop(hit.x + 9, hit.y, '+1', '#7d6880'); buzz(8); }
  });
  const close = () => { run = false; cancelAnimationFrame(raf); removeEventListener('resize', size); box.remove(); };
  box.querySelector('.gGo').onclick = start;
  box.querySelector('.gClose').onclick = close;
  bg(); hud();
}
// 5-mal schnell hintereinander antippen öffnet das Spiel
let secretTaps = 0, secretT = 0;
function secretTap(el) {
  const now = Date.now(); secretTaps = now - secretT < 700 ? secretTaps + 1 : 1; secretT = now;
  if (el) { el.classList.remove('wig'); void el.offsetWidth; el.classList.add('wig'); }
  if (secretTaps >= 5) { secretTaps = 0; openSmokeGame(); }
}
