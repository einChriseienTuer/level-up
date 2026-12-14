'use strict';
/* =====================================================================
   Level Up – Gewohnheiten-RPG
   Alle Daten liegen nur lokal auf dem Gerät (localStorage).
   Neue Outfits/Belohnungen: in avatar.js beim passenden Objekt
   (OUTFITS, SHOE_CHOICES, HAIR, GLASSES, CHAINS, NAILS, BRACELETS)
   einen Eintrag mit reward: true ergänzen – er erscheint dann
   automatisch im Shop. Preis: Outfits 2 Sterne, alles andere 1 (eigener Preis mit price: 3).
   Danach in sw.js die VERSION hochzählen und neu hochladen.
   ===================================================================== */

const STORE_KEY = 'levelup';
const SCHEMA = 1;
const PIN = '31415';
// Gutschein-Texte der Überraschungen, verschlüsselt, damit sie nicht im Klartext im Code stehen.
// Erst nach Erreichen des Levels sichtbar (Mehr → Überraschungen → Einlösen).
const SURPRISE_TEXT = { 5: 'RWlubWFsJTIwQmx1bWVuJTIwZiVDMyVCQ3IlMjBkaWNo', 10: 'RWluZSUyME1hc3NhZ2UlMjBmJUMzJUJDciUyMGRpY2glMkMlMjBiZWklMjBkZWluZW0lMjBMaWVibGluZ3NtYXNzYWdlbGFkZW4=', 40: 'RWluJTIwUGFhciUyMGVjaHRlJTIwZ29sZGVuZSUyME9ocnN0ZWNrZXIlMjBmJUMzJUJDciUyMGRpY2g=' };
const surpriseText = l => SURPRISE_TEXT[l] ? decodeURIComponent(atob(SURPRISE_TEXT[l])) : 'Eine Überraschung von Chris';
const START_STARS = 3;            // Sterne zum Start, damit sie den Shop gleich ausprobieren kann
const XP_SMOKE = 25; // fest pro rauchfreiem Tag (Chris 2026-12-05)
const XP_BED = 20, XP_SWEET = 50, XP_SERUM = 10;
const DAY_START_HOUR = 4;           // vor 4 Uhr zählt noch zum Vortag
const CATCHUP_DAYS = 1;             // nur der Vortag, bis 4 Uhr nachts; ältere Tage verfallen (Chris 2026-12-05)

// Haarfarbe ist in avatar.js ein Modus, hier als Katalog
const TIPS = { natur: { name: 'Natur' }, blond: { name: 'Blonde Spitzen', reward: true }, schwarz: { name: 'Schwarz', reward: true } };

// Kategorien: Quelle, Anzeigename, Bildausschnitt (x, y, w, h im 80x150-Raster) für Vorschaubilder
const CATS = [
  { id: 'outfit', title: 'Outfits', src: () => OUTFITS, crop: [8, 0, 64, 150] },
  { id: 'shoe', title: 'Schuhe', src: () => SHOE_CHOICES, crop: [20, 131, 42, 14] },
  { id: 'hair', title: 'Frisuren', src: () => HAIR, crop: [16, 0, 48, 64] },
  { id: 'tips', title: 'Haarfarbe', src: () => TIPS, crop: [16, 0, 48, 64] },
  { id: 'glasses', title: 'Brillen', src: () => GLASSES, crop: [26, 10, 28, 20] },
  { id: 'chain', title: 'Ketten', src: () => CHAINS, crop: [28, 30, 24, 22] },
  { id: 'nail', title: 'Nagellack', src: () => NAILS, crop: [21, 63, 14, 14] },
  { id: 'bracelet', title: 'Armbänder', src: () => BRACELETS, crop: [18, 59, 16, 14], none: 'Keins', note: 'sichtbar bei kurzen Ärmeln' }
];
const DEFAULT_LOOK = { outfit: 'strick', shoe: '', hair: 'offen', tips: 'natur', glasses: 'gold', chain: 'fein', nail: 'natur', bracelet: '' };

/* ---------------- Zustand ---------------- */
function freshState() {
  return {
    schema: SCHEMA, setup: null, days: {}, log: [], tasks: [], bought: [],
    look: { ...DEFAULT_LOOK }, lvSeen: 1, surprises: [5, 10, 40], surpriseShown: [],
    lastBackup: null, hideInstall: false, bonusStars: 0, packPrice: 7.8, packSize: 20, redeemed: {}
  };
}
// Migration: ältere oder unvollständige Stände auf das aktuelle Format bringen.
// Bei künftigen Formatänderungen hier einen Schritt "if (s.schema < 2) {...}" ergänzen.
function migrate(s) {
  const base = freshState();
  if (!s || typeof s !== 'object') return base;
  const out = { ...base, ...s };
  out.look = { ...DEFAULT_LOOK, ...(s.look || {}) };
  ['days'].forEach(k => { if (!out[k] || typeof out[k] !== 'object') out[k] = {}; });
  ['log', 'tasks', 'bought', 'surprises', 'surpriseShown'].forEach(k => { if (!Array.isArray(out[k])) out[k] = base[k]; });
  delete out.backupMail; // Sicherung läuft nicht mehr per E-Mail
  if (JSON.stringify(out.surprises) === '[5,10]') out.surprises = [5, 10, 40];
  out.schema = SCHEMA;
  return out;
}
function load() { try { return migrate(JSON.parse(localStorage.getItem(STORE_KEY))); } catch (e) { return freshState(); } }
function save() { localStorage.setItem(STORE_KEY, JSON.stringify(state)); }
let state = load();

/* ---------------- Datum ---------------- */
const pad2 = n => String(n).padStart(2, '0');
const fmt = d => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
function today() { const d = new Date(); d.setHours(d.getHours() - DAY_START_HOUR); return fmt(d); }
function addDays(s, n) { const [y, m, d] = s.split('-').map(Number); const x = new Date(y, m - 1, d + n); return fmt(x); }
const WD = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
function dayWord(s) {
  const t = today(); if (s === t) return 'heute'; if (s === addDays(t, -1)) return 'gestern'; if (s === addDays(t, -2)) return 'vorgestern';
  const [y, m, d] = s.split('-').map(Number); return `am ${WD[new Date(y, m - 1, d).getDay()]}, ${d}.${m}.`;
}
function dayLabel(s) { const w = dayWord(s); return w.startsWith('am ') ? w.slice(3) : w.charAt(0).toUpperCase() + w.slice(1); }
const cap1 = s => s.charAt(0).toUpperCase() + s.slice(1);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/* ---------------- XP & Level ---------------- */
// Level-Kurve in "perfekten Tagen": so viele Tage mit allen Rückblick-Punkten braucht Level n -> n+1.
// Level 2 nach 1 Tag, in Woche 1–2 alle 2–3 Tage, Woche 3–4 alle 4–5 Tage, ab Woche 5 einmal pro Woche.
const LEVEL_DAYS = [1, 2, 2.25, 2.5, 2.75, 3, 4, 4.5, 5];
const LATER_DAYS = 7;
function dayXp() { return XP_SMOKE + XP_BED + XP_SWEET + XP_SERUM; } // perfekter Tag = 105 XP
// Ab Level 10 jede Stufe gut eine Woche, mit +10 XP je Level, damit jedes Level etwas mehr verlangt.
function need(n, st = state) { const d = LEVEL_DAYS[n - 1] ?? LATER_DAYS; const extra = n > LEVEL_DAYS.length ? 10 * (n - LEVEL_DAYS.length) : 0; return Math.max(10, Math.round(dayXp(st) * d / 5) * 5 + extra); }
function totalXp(st = state) { return st.log.reduce((a, e) => a + e.xp, 0); }
function levelInfo(xp, st = state) { if (xp == null) xp = totalXp(st); let lv = 1, rest = Math.max(0, xp); while (rest >= need(lv, st)) { rest -= need(lv, st); lv++; } return { lv, into: rest, need: need(lv, st), xp }; }
function addXp(key, label, xp, date = today()) {
  if (state.log.some(e => e.k === key)) return false;
  state.log.push({ k: key, d: date, t: Date.now(), label, xp }); return true;
}
function removeXp(key) { const i = state.log.findIndex(e => e.k === key); if (i >= 0) state.log.splice(i, 1); }

/* ---------------- Katalog / Shop ---------------- */
function catalog() {
  const items = [];
  CATS.forEach(c => { const src = c.src(); Object.keys(src).forEach(k => items.push({ cat: c.id, key: k, id: c.id + ':' + k, name: src[k].name, reward: !!src[k].reward, price: src[k].price || (c.id === 'outfit' ? 2 : 1), desc: src[k].desc || '' })); });
  return items;
}
const owns = it => !it.reward || state.bought.includes(it.id);
function stars() { const spent = state.bought.reduce((a, id) => { const it = catalog().find(i => i.id === id); return a + ((state.paid || {})[id] ?? (it ? it.price : 1)); }, 0); return Math.max(0, levelInfo().lv - 1 + (state.startStars || 0) + (state.bonusStars || 0) - spent); }
function validLook(look) {
  const L = { ...DEFAULT_LOOK, ...look };
  CATS.forEach(c => { const src = c.src(); const v = L[c.id]; if (v && !src[v]) L[c.id] = DEFAULT_LOOK[c.id]; if (c.id === 'shoe' && v && !src[v]) L.shoe = ''; });
  // Standard-Docs nur, wenn gekauft – sonst weiße Autreys
  if (!L.shoe && OUTFITS[L.outfit] && OUTFITS[L.outfit].shoe.startsWith('docs') && typeof state !== 'undefined' && state && !owns({ reward: true, id: 'shoe:docs' })) L.shoe = 'nbWeiss';
  return L;
}

/* ---------------- Avatar-Rendering ---------------- */
function colorRGBA(c) {
  if (c[0] === '#') return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), c.length > 7 ? parseInt(c.slice(7, 9), 16) : 255];
  const m = c.match(/[\d.]+/g).map(Number); return [m[0], m[1], m[2], Math.round((m[3] ?? 1) * 255)];
}
const layerCanvases = new WeakMap();
function layerCanvas(L) {
  let cv = layerCanvases.get(L); if (cv) return cv;
  cv = document.createElement('canvas'); cv.width = L.w; cv.height = L.h;
  const cx = cv.getContext('2d'); const img = cx.createImageData(L.w, L.h);
  for (let i = 0; i < L.d.length; i++) { const c = L.d[i]; if (!c) continue; const [r, g, b, a] = colorRGBA(c); img.data.set([r, g, b, a], i * 4); }
  cx.putImageData(img, 0, 0); layerCanvases.set(L, cv); return cv;
}
const lcache = {}; const lget = (k, f) => lcache[k] || (lcache[k] = f());
const BASE = {};
function baseLayers() { if (!BASE.body) { BASE.body = layerBody(); BASE.face = layerFace(false); BASE.faceC = layerFace(true); BASE.nr = layerNosering(); } return BASE; }
function stack(look, blink) {
  const s = validLook(look), B = baseLayers(), tips = s.tips || 'natur', o = OUTFITS[s.outfit];
  const a = [lget('hb' + s.hair + tips, () => layerHairBack(s.hair, tips)), B.body,
    lget('o' + s.outfit + s.shoe, () => layerOutfit(s.outfit, s.shoe)), lget('n' + s.nail, () => layerHands(s.nail))];
  if (s.bracelet && o.bare) a.push(lget('b' + s.bracelet, () => layerBracelets(s.bracelet)));
  if (s.chain) a.push(lget('c' + s.chain, () => layerNecklace(s.chain)));
  a.push(blink ? B.faceC : B.face); a.push(B.nr);
  a.push(lget('hf' + s.hair + tips, () => layerHairFront(s.hair, tips)));
  if (s.glasses) a.push(lget('g' + s.glasses, () => layerGlasses(s.glasses)));
  return a;
}
const composites = {};
function composite(look, blink) {
  const key = JSON.stringify(validLook(look)) + blink;
  if (composites[key]) return composites[key];
  const cv = document.createElement('canvas'); cv.width = AW; cv.height = AH; const cx = cv.getContext('2d');
  stack(look, blink).forEach(L => cx.drawImage(layerCanvas(L), 0, 0));
  return (composites[key] = cv);
}
// Bühne: Hintergrund je Level und Tageszeit, Aura, Avatar (atmet), Glitzer
let frame = 0;
const sceneCache = {}, auraCache = {};
const sceneCanvas = st => sceneCache[st.key] || (sceneCache[st.key] = layerCanvas(FAMS[st.fam].draw(st.phase)));
function auraFor(look, t) { const k = JSON.stringify(validLook(look)) + t; return auraCache[k] || (auraCache[k] = auraCanvas(composite(look, false), AURAS[t])); }
const BREATH_SEAM = 80; // ab hier (Hüfte abwärts) bleibt der Körper stehen, darüber hebt er sich beim Einatmen
const chrisCache = {};
const chrisCanvas = k => chrisCache[k] || (chrisCache[k] = layerCanvas(k === 'hand' ? chrisHandLayer() : chrisLayer(k === 'blink')));
function drawStage(canvas, look, lv, { blink = false, bob = 0, phase, chris = false } = {}) {
  const cx = canvas.getContext('2d'); cx.imageSmoothingEnabled = false; const s = canvas.width / SW;
  const aura = AURAS[tierOf(AURAS, lv)], st = stageFor(lv, phase);
  cx.drawImage(sceneCanvas(st), 0, 0, SW * s, SH * s);
  ambient(cx, s, st);
  if (chris) {
    // er steht hinten neben ihr, atmet im eigenen Takt
    const cb = calm.matches ? 0 : ((performance.now() + 1300) % 4600 < 2100 ? 1 : 0), cv = chrisCanvas(frame % 41 === 40 ? 'blink' : 'open'), Y = 88;
    const ox = -4 * s; // ein Stück hinter ihr
    cx.drawImage(cv, 0, Y - 1, SW, SH - Y + 1, ox, (Y - 1) * s, SW * s, (SH - Y + 1) * s);
    cx.drawImage(cv, 0, 0, SW, Y, ox, -cb * s, SW * s, Y * s);
  }
  if (aura.glow) {
    const ac = auraFor(look, tierOf(AURAS, lv));
    cx.globalAlpha = aura.a * (0.7 + 0.3 * Math.sin(frame / 4));
    cx.drawImage(ac, (AV_X - AURA_PAD) * s, (-bob - AURA_PAD) * s, ac.width * s, ac.height * s); cx.globalAlpha = 1;
  }
  const av = composite(look, blink), Y = BREATH_SEAM;
  if (!bob) cx.drawImage(av, AV_X * s, 0, AW * s, AH * s);
  else {
    // Atmen: Beine stehen, Oberkörper hebt sich um ein Pixel; die Nahtzeile wird gedoppelt
    cx.drawImage(av, 0, Y - 1, AW, AH - Y + 1, AV_X * s, (Y - 1) * s, AW * s, (AH - Y + 1) * s);
    cx.drawImage(av, 0, 0, AW, Y, AV_X * s, -bob * s, AW * s, Y * s);
  }
  if (chris) cx.drawImage(chrisCanvas('hand'), 0, -bob * s, SW * s, SH * s);
  drawSparkles(cx, s, frame, aura, AV_X);
}
// Kleine Bewegungen im Hintergrund: funkelnde Sterne nachts, glitzerndes Meer am Strand
function ambient(cx, s, st) {
  const tw = (n, seed, x0, x1, y0, y1, cols, cyc = 26) => {
    for (let i = 0; i < n; i++) {
      const ph = (frame + i * 9) % cyc, round = Math.floor((frame + i * 9) / cyc); if (ph > 6) continue;
      const r = rng(seed + i * 131 + round * 7919), x = Math.round(x0 + r() * (x1 - x0)), y = Math.round(y0 + r() * (y1 - y0));
      if (x > AV_X + 4 && x < AV_X + AW - 4 && y > 4) continue; // nicht über ihr
      cx.fillStyle = cols[i % cols.length]; cx.fillRect(x * s, y * s, s, s);
      if (ph >= 2 && ph <= 4) { cx.globalAlpha = 0.6; cx.fillRect((x - 1) * s, y * s, s, s); cx.fillRect((x + 1) * s, y * s, s, s); cx.fillRect(x * s, (y - 1) * s, s, s); cx.fillRect(x * s, (y + 1) * s, s, s); cx.globalAlpha = 1; }
    }
  };
  if (st.fam === 'terrasse' && st.phase === 'nacht') tw(5, 3, 2, SW - 2, 2, 44, ['#ffffff', '#fff4c9']);
  if (st.fam === 'strand') {
    if (st.phase === 'nacht') tw(6, 5, 2, SW - 2, 2, 62, ['#ffffff', '#fff4c9']);
    tw(5, 9, 0, SW - 1, 83, 102, st.phase === 'nacht' ? ['#fff4c9'] : st.phase === 'abend' ? ['#ffe3b8'] : ['#ffffff'], 18);
  }
  if (st.fam === 'zimmer' && st.phase === 'nacht') tw(2, 7, 16, 54, 31, 32, ['#ffffff'], 30);
}
function drawAvatar(canvas, look, { blink = false, bob = 0, crop = [0, 0, AW, AH] } = {}) {
  const cx = canvas.getContext('2d'); cx.imageSmoothingEnabled = false; cx.clearRect(0, 0, canvas.width, canvas.height);
  const [x, y, w, h] = crop; const s = canvas.width / w;
  cx.drawImage(composite(look, blink), x, y, w, h, 0, bob * s, w * s, h * s);
}

/* ---------------- DOM-Helfer ---------------- */
const $ = s => document.querySelector(s);
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const view = $('#view');
let tab = 'heute', preview = null;   // preview = {item, look} beim Anprobieren im Shop
let blink = false, bob = 0;
// Chris taucht in 1 von 5 Fällen auf: beim Öffnen und immer, wenn sich das Bild ändert (Look, Bühne, Tageszeit, Level)
let chrisOn = false, stageSig = '';
function rollChris() { chrisOn = globalThis.LU_CHRIS != null ? globalThis.LU_CHRIS : new URLSearchParams(location.search).has('chris') || Math.random() < CHRIS_CHANCE; }
function renderStage() {
  const look = preview ? preview.look : state.look, lv = levelInfo().lv;
  const sig = JSON.stringify(validLook(look)) + stageFor(lv).key + '|' + lv;
  if (sig !== stageSig) { if (stageSig) rollChris(); stageSig = sig; }
  const cv = $('#avatar');
  drawStage(cv, look, lv, { blink, bob, chris: chrisOn && !preview });
  if (!calm.matches) drawEggs(cv.getContext('2d'), cv.width / SW, stageFor(lv).phase);
}
// XP-Leiste: füllt sich animiert, zählt hoch und glitzert. Während XP noch fliegen, wartet sie (hudHold).
let hudShown = null, hudHold = 0;
function renderHud(force) {
  if (!force && Date.now() < hudHold) return;
  const li = levelInfo(), prev = hudShown; hudShown = li;
  const fill = $('#xpFill'), txt = $('#xpText');
  const finish = () => {
    $('#lvNum').textContent = li.lv; $('#starNum').textContent = stars();
    $('#nextHint').textContent = `noch ${li.need - li.into} XP bis Level ${li.lv + 1}`;
  };
  if (!prev || calm.matches || li.xp <= prev.xp) {
    fill.style.width = (li.into / li.need * 100) + '%'; txt.textContent = `${li.into} / ${li.need} XP`; finish(); return;
  }
  if (li.lv > prev.lv) {
    // bis zum Rand füllen, dann von vorn mit dem neuen Level
    fill.style.width = '100%'; countUp(txt, prev.into, prev.need, prev.need, 550); glitterBar();
    setTimeout(() => {
      fill.style.transition = 'none'; fill.style.width = '0%'; void fill.offsetWidth; fill.style.transition = '';
      fill.style.width = (li.into / li.need * 100) + '%'; countUp(txt, 0, li.into, li.need, 500);
      finish(); pop($('.badge.lv')); pop($('#starsBtn'));
    }, 650);
  } else {
    fill.style.width = (li.into / li.need * 100) + '%'; countUp(txt, prev.into, li.into, li.need, 600); glitterBar(); finish();
  }
}
function countUp(el, from, to, need, ms) {
  const t0 = performance.now(); clearInterval(el._cu);
  el._cu = setInterval(() => { const k = Math.min(1, (performance.now() - t0) / ms); el.textContent = `${Math.round(from + (to - from) * k)} / ${need} XP`; if (k >= 1) clearInterval(el._cu); }, 30);
}
function pop(el) { if (!el) return; el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); setTimeout(() => el.classList.remove('pop'), 500); }
function glitterBar() {
  const bar = $('.xpbar'), box = $('.xpbox'); if (!bar) return;
  bar.classList.remove('shine'); void bar.offsetWidth; bar.classList.add('shine');
  const fill = $('#xpFill'), br = box.getBoundingClientRect();
  setTimeout(() => {
    const fr = fill.getBoundingClientRect(), x = fr.right - br.left, y = fr.top + fr.height / 2 - br.top;
    const cols = ['#fff6c8', '#ffd1e3', '#ffffff', '#d4a443', '#c9a6ff'];
    for (let i = 0; i < 10; i++) {
      const sp = document.createElement('i'); sp.className = 'spk';
      const a = Math.random() * Math.PI * 2, d = 14 + Math.random() * 26;
      sp.style.left = x + 'px'; sp.style.top = y + 'px'; sp.style.background = cols[i % cols.length];
      sp.style.setProperty('--dx', Math.cos(a) * d + 'px'); sp.style.setProperty('--dy', Math.sin(a) * d * 0.7 + 'px');
      sp.style.animationDelay = (Math.random() * 0.15) + 's';
      box.appendChild(sp); setTimeout(() => sp.remove(), 900);
    }
  }, 450);
}
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2200); }
// XP fliegen als Pixelzahl vom Knopf in die XP-Leiste. Gibt zurück, wann sie ankommen (ms).
function flyXp(el, xp) {
  const r = el ? el.getBoundingClientRect() : { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 };
  const f = document.createElement('div'); f.className = 'float'; f.textContent = (xp > 0 ? '+' : '') + xp + ' XP';
  document.body.appendChild(f);
  const w = f.offsetWidth, h = f.offsetHeight;
  const x0 = r.left + r.width / 2 - w / 2, y0 = r.top - h / 2;
  if (calm.matches || !f.animate) { f.style.left = x0 + 'px'; f.style.top = y0 + 'px'; f.classList.add('rise'); setTimeout(() => f.remove(), 1200); return 0; }
  const fill = $('#xpFill').getBoundingClientRect(), bar = $('.xpbar').getBoundingClientRect();
  const x1 = Math.min(bar.right - w, Math.max(bar.left, fill.right - w / 2)), y1 = bar.top + bar.height / 2 - h / 2;
  f.style.left = '0px'; f.style.top = '0px';
  const T = 900, mx = x0 + (x1 - x0) * 0.3, my = Math.min(y0, y1) - 60;
  f.animate([
    { transform: `translate(${x0}px,${y0}px) scale(.6)`, opacity: 0 },
    { transform: `translate(${x0}px,${y0 - 26}px) scale(1.35)`, opacity: 1, offset: 0.22 },
    { transform: `translate(${mx}px,${my}px) scale(1.1)`, opacity: 1, offset: 0.55 },
    { transform: `translate(${x1}px,${y1}px) scale(.55)`, opacity: 0.85 }
  ], { duration: T, easing: 'cubic-bezier(.45,0,.55,1)', fill: 'forwards' });
  // kleine Glitzerspur
  for (let i = 1; i <= 4; i++) setTimeout(() => { const g = document.createElement('i'); g.className = 'trail'; const m = new DOMMatrix(getComputedStyle(f).transform); g.style.left = (m.e + w / 2) + 'px'; g.style.top = (m.f + h / 2) + 'px'; document.body.appendChild(g); setTimeout(() => g.remove(), 600); }, 200 + i * 130);
  setTimeout(() => f.remove(), T + 30);
  return T;
}
// Haptik: Android per vibrate; auf dem iPhone (Safari 17.4+) über einen unsichtbaren Schalter,
// der beim echten Antippen ein kurzes Ticken auslöst. Mehr erlaubt iOS Web-Apps nicht.
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
function buzz(pattern = 12) { if (!isIOS && navigator.vibrate) try { navigator.vibrate(pattern); } catch (e) {} }
function hapticize(root = document) {
  if (!isIOS) return;
  root.querySelectorAll('[data-hap]').forEach(el => {
    if (el.querySelector(':scope > .hap')) return;
    const l = document.createElement('label'); l.className = 'hap'; l.setAttribute('aria-hidden', 'true');
    const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
    i.addEventListener('click', e => e.stopPropagation());
    l.appendChild(i); el.appendChild(l);
  });
}
function confetti() {
  const cols = ['#e48aa8', '#d4a443', '#c7b8f2', '#a9d8e6', '#f7c6d9'];
  for (let i = 0; i < 40; i++) { const c = document.createElement('i'); c.className = 'confetti'; c.style.left = Math.random() * 100 + 'vw'; c.style.top = '-10px'; c.style.background = cols[i % cols.length]; c.style.animationDelay = Math.random() * .5 + 's'; document.body.appendChild(c); setTimeout(() => c.remove(), 2300); }
}

/* ---------------- Overlays: Sheet, PIN, Zahlenfeld ---------------- */
const ov = $('#overlay');
function sheet(html, { center = false, onClose } = {}) {
  ov.innerHTML = `<div class="sheet ${center ? 'center' : ''}" role="dialog" aria-modal="true">${html}</div>`; ov.hidden = false;
  const close = () => { ov.hidden = true; ov.innerHTML = ''; ov.onclick = null; onClose && onClose(); };
  ov.onclick = e => { if (e.target === ov) close(); };
  return { el: ov.firstChild, close };
}
function padHtml(extra = '') { return `<div class="pad">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button data-n="${n}">${n}</button>`).join('')}<button data-n="back" aria-label="Löschen">⌫</button><button data-n="0">0</button>${extra || '<span></span>'}</div>`; }
function askPin(title = 'PIN eingeben') {
  return new Promise(res => {
    let v = ''; let done = false;
    const s = sheet(`<h2>${esc(title)}</h2><p class="soft">Dieser Bereich ist für Chris.</p><div class="pinDots">${'<i></i>'.repeat(PIN.length)}</div>${padHtml()}<div class="row"><button class="btn ghost" data-x>Abbrechen</button></div>`, { center: true, onClose: () => { if (!done) res(false); } });
    const dots = s.el.querySelector('.pinDots');
    const show = () => dots.querySelectorAll('i').forEach((d, i) => d.classList.toggle('on', i < v.length));
    s.el.querySelector('[data-x]').onclick = () => s.close();
    s.el.querySelectorAll('.pad button').forEach(b => b.onclick = () => {
      const n = b.dataset.n; if (n === 'back') v = v.slice(0, -1); else if (v.length < PIN.length) v += n; show();
      if (v.length === PIN.length) {
        if (v === PIN) { done = true; s.close(); res(true); }
        else { dots.classList.add('shake'); setTimeout(() => { dots.classList.remove('shake'); v = ''; show(); }, 380); }
      }
    });
  });
}
function askNumber(title, initial = 0, { sub = '', max = 9999, unit = '' } = {}) {
  return new Promise(res => {
    let v = String(initial || ''); let done = false;
    const s = sheet(`<h2>${esc(title)}</h2>${sub ? `<p class="soft">${esc(sub)}</p>` : ''}<div class="numShow"></div>${padHtml()}<div class="row"><button class="btn ghost" data-x>Abbrechen</button><button class="btn" data-ok>Speichern</button></div>`, { center: true, onClose: () => { if (!done) res(null); } });
    const out = s.el.querySelector('.numShow'); const show = () => out.textContent = (v || '0') + (unit ? ' ' + unit : '');
    show();
    s.el.querySelectorAll('.pad button').forEach(b => b.onclick = () => { const n = b.dataset.n; if (n === 'back') v = v.slice(0, -1); else if (Number(v + n) <= max) v = (v === '0' ? '' : v) + n; show(); });
    s.el.querySelector('[data-x]').onclick = () => s.close();
    s.el.querySelector('[data-ok]').onclick = () => { done = true; s.close(); res(Number(v || 0)); };
  });
}
function confirmSheet(title, text, okLabel = 'Ja') {
  return new Promise(res => {
    let done = false;
    const s = sheet(`<h2>${esc(title)}</h2><p>${text}</p><div class="row"><button class="btn ghost" data-x>Abbrechen</button><button class="btn" data-ok>${esc(okLabel)}</button></div>`, { onClose: () => { if (!done) res(false); } });
    s.el.querySelector('[data-x]').onclick = () => s.close();
    s.el.querySelector('[data-ok]').onclick = () => { done = true; s.close(); res(true); };
  });
}

/* ---------------- Levelaufstieg & Überraschungen ---------------- */
const queue = [];
function checkLevel() {
  const lv = levelInfo().lv;
  if (lv > state.lvSeen) {
    const from = state.lvSeen; state.lvSeen = lv;
    queue.push({ type: 'level', lv, gained: lv - from });
    state.surprises.filter(l => l > from && l <= lv && !state.surpriseShown.includes(l)).sort((a, b) => a - b).forEach(l => { state.surpriseShown.push(l); queue.push({ type: 'surprise', lv: l }); });
    save();
  }
  showQueue();
}
function showQueue() {
  if (!ov.hidden || !queue.length) return;
  const q = queue.shift();
  if (q.type === 'level') {
    if (tab !== 'heute' && tab !== 'shop') go('heute');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    ov.hidden = false; ov.style.background = 'transparent'; // Klicks abfangen, solange XP noch fliegen
    const wait = Math.max(0, hudHold - Date.now()) + 700;
    setTimeout(() => {
      const st = $('#stage'); st.classList.remove('flash'); void st.offsetWidth; st.classList.add('flash');
      setTimeout(() => st.classList.remove('flash'), 2000);
      setTimeout(() => { ov.style.background = ''; levelChest(q); }, 900);
    }, wait);
  } else {
    confetti();
    const s = sheet(`<div class="big">🎁</div><h2>Eine Überraschung!</h2><p>Mit Level ${q.lv} hast du eine echte Überraschung freigeschaltet. Pack sie aus!</p><div class="row"><button class="btn ghost" data-x>Später</button><button class="btn" data-ok>Auspacken</button></div>`, { center: true, onClose: () => { if (!unpack) setTimeout(showQueue, 300); } });
    let unpack = false;
    s.el.querySelector('[data-x]').onclick = () => s.close();
    s.el.querySelector('[data-ok]').onclick = () => { unpack = true; s.close(); setTimeout(() => showVoucher(q.lv), 250); };
  }
}

// Pixel-Truhe (32x26): rosa Holz, goldene Beschläge; offen mit leuchtendem Inhalt
function chestLayer(open) {
  const L = new Layer(32, 26), W = ['#f6b3c9', '#e48aa8', '#c4577d'], G = ['#f6dc8c', '#d4a443', '#9a7128'], ol = '#5b2c45';
  const body = (y0, y1) => { L.rect(2, y0, 29, y1, W[1]); L.rect(2, y0, 29, y0, W[0]); L.rect(27, y0, 29, y1, W[2]); for (let x = 6; x < 27; x += 6) L.rect(x, y0 + 1, x, y1, W[2]); };
  if (!open) {
    L.rect(3, 5, 28, 6, W[1]); L.rect(2, 7, 29, 12, W[1]); L.rect(4, 4, 27, 4, W[0]); L.rect(3, 5, 28, 5, W[0]); L.rect(27, 6, 29, 12, W[2]);
    body(13, 24);
    [5, 24].forEach(x => { L.rect(x, 4, x + 2, 24, G[1]); L.rect(x, 4, x, 24, G[0]); L.rect(x + 2, 4, x + 2, 24, G[2]); });
    L.rect(2, 12, 29, 13, G[1]); L.rect(2, 12, 29, 12, G[0]);
    L.rect(14, 11, 17, 16, G[1]); L.rect(14, 11, 17, 11, G[0]); L.px(15, 14, ol); L.px(16, 14, ol); L.px(15, 15, ol);
  } else {
    // Deckel nach hinten aufgeklappt, innen Licht
    L.rect(4, 0, 27, 6, W[2]); L.rect(5, 1, 26, 5, '#d77196'); L.rect(4, 0, 27, 0, G[1]); [5, 24].forEach(x => L.rect(x, 1, x + 2, 6, G[2]));
    L.rect(3, 7, 28, 12, '#fff3c4'); L.rect(6, 8, 25, 10, '#fffbe6'); L.rect(3, 11, 28, 12, '#ffe08f');
    [[9, 9, G[0]], [15, 8, '#ffffff'], [21, 9, G[0]], [12, 10, '#ffd1e3'], [18, 10, '#c9a6ff']].forEach(([x, y, c]) => L.px(x, y, c));
    body(13, 24);
    [5, 24].forEach(x => { L.rect(x, 13, x + 2, 24, G[1]); L.rect(x, 13, x, 24, G[0]); L.rect(x + 2, 13, x + 2, 24, G[2]); });
    L.rect(2, 12, 29, 13, G[1]); L.rect(2, 12, 29, 12, G[0]);
    L.rect(14, 13, 17, 16, G[1]); L.rect(14, 13, 17, 13, G[0]);
  }
  L.outline(ol);
  return L;
}
function chestCanvas(open) { const c = document.createElement('canvas'); c.width = 34; c.height = 28; c.className = 'chestImg'; c.getContext('2d').drawImage(layerCanvas(chestLayer(open)), 1, 1); return c; }
// Was im Shop jetzt erreichbar ist: ein Outfit (oder sonst ein Teil), das sie noch nicht hat und sich leisten kann
function lootSuggestion() {
  const st = stars(), open = catalog().filter(i => i.reward && !owns(i) && i.price <= st);
  if (!open.length) return null;
  const outfits = open.filter(i => i.cat === 'outfit'), pool = outfits.length ? outfits : open;
  return pool[Math.floor(Math.random() * pool.length)];
}
function levelChest(q) {
  const from = q.lv - q.gained, news = [];
  SCENES.forEach(x => { if (x.from > from && x.from <= q.lv) news.push(['🌅', 'Neue Bühne', x.name]); });
  AURAS.forEach(x => { if (x.name && x.from > from && x.from <= q.lv) news.push(['✨', 'Neue Aura', x.name]); });
  const sug = null; // keine Outfit-Vorschläge: Teile gibt es nur im Shop gegen Sterne (Chris)
  ov.classList.add('full');
  ov.innerHTML = `<div class="lvup" role="dialog" aria-modal="true" aria-label="Level ${q.lv} erreicht">
    <div class="rays"></div>
    <div class="lvup-in">
      <div class="px lvup-t">Level up!</div>
      <div class="lvbig">${q.lv}</div>
      <button class="chest" data-hap aria-label="Truhe öffnen"><span class="chestGlow"></span></button>
      <div class="px hint">Tippen zum Öffnen</div>
      <div class="loot" hidden>
        <div class="lootItem"><span class="li">★</span><div><b>+${q.gained} ${q.gained === 1 ? 'Stern' : 'Sterne'}</b><br><span class="soft">Damit kannst du dir im Shop etwas Neues aussuchen.</span></div></div>
        ${news.map(([ic, k, n]) => `<div class="lootItem"><span class="li">${ic}</span><div><b>${esc(n)}</b><br><span class="soft">${k}</span></div></div>`).join('')}
        ${news.length ? '<canvas class="lootStage" width="360" height="300"></canvas>' : ''}
        ${sug ? `<div class="lootItem sug"><span class="lth"></span><div><span class="soft">Jetzt im Shop für dich</span><br><b>${esc(sug.name)}</b> · <span class="price">★ ${sug.price}</span></div></div>` : ''}
      </div>
      <div class="row lootBtns" hidden><button class="btn ghost" data-x>Weiter</button><button class="btn" data-ok data-hap>${sug ? 'Anprobieren' : 'Zum Shop'}</button></div>
    </div>
    <button class="lvX" data-x2 aria-label="Schließen">✕</button>
    </div>
  </div>`;
  ov.hidden = false; ov.onclick = null;
  const root = ov.firstChild, chest = root.querySelector('.chest');
  chest.prepend(chestCanvas(false));
  hapticize(root);
  const close = (then) => { ov.hidden = true; ov.innerHTML = ''; ov.classList.remove('full'); ov.onclick = null; then && then(); setTimeout(showQueue, 300); };
  let opened = false;
  const openChest = () => {
    if (opened) return; opened = true; buzz([40, 50, 90]);
    chest.classList.add('opening');
    setTimeout(() => {
      chest.querySelector('.chestImg').replaceWith(chestCanvas(true));
      chest.classList.remove('opening'); chest.classList.add('open'); root.classList.add('opened');
      root.querySelector('.hint').hidden = true; confetti();
      const loot = root.querySelector('.loot'); loot.hidden = false; root.querySelector('.lootBtns').hidden = false;
      const ls = loot.querySelector('.lootStage'); if (ls) drawStage(ls, state.look, q.lv);
      if (sug) { const c = CATS.find(c => c.id === sug.cat); loot.querySelector('.lth').replaceWith(thumb(lookWith(state.look, sug), c.crop)); }
    }, 520);
  };
  chest.onclick = openChest;
  root.querySelector('[data-x]').onclick = () => close();
  root.querySelector('[data-x2]').onclick = () => close();
  root.querySelector('[data-ok]').onclick = () => close(() => {
    go('shop');
    if (sug) { preview = { item: sug, look: lookWith(state.look, sug) }; updateTryon(); renderStage(); renderShop(); }
  });
  // Ohne Antippen öffnet sie sich nach ein paar Sekunden von selbst
  setTimeout(openChest, 6000);
}

/* ---------------- Tab: Heute ---------------- */
function pendingDays() {
  if (!state.setup) return [];
  const t = today(), out = [];
  for (let i = CATCHUP_DAYS; i >= 1; i--) {
    const d = addDays(t, -i); if (d < state.setup.start) continue;
    if (questionsFor(d).some(q => !answered(d, q.k))) out.push(d);
  }
  return out;
}
const QUESTIONS = [
  { k: 'smoke', q: d => `Warst du ${d} rauchfrei?`, xp: () => XP_SMOKE, label: 'Rauchfrei' },
  { k: 'bed', q: d => `Warst du ${d} vor 23 Uhr im Bett?`, xp: () => XP_BED, label: 'Vor 23 Uhr im Bett' },
  { k: 'sweet', q: d => `Hast du ${d} abends nichts genascht?`, xp: () => XP_SWEET, label: 'Abends nichts genascht' },
  { k: 'serum', q: d => `Hast du ${d} Haarserum aufgetragen?`, xp: () => XP_SERUM, label: 'Haarserum' }
];
// Alle Fragen für einen Tag: die vier festen + eigene Aufgaben (mit XP, am Tag schon angelegt).
// Tägliche Aufgaben werden für jeden Tag gefragt, einmalige so lange, bis sie mit Ja beantwortet sind.
function questionsFor(d) {
  const tq = state.tasks.filter(x => x.xp != null && (x.created || '') <= d && (x.daily || !x.doneOn || x.doneOn === d)).map(x => ({
    k: 'task:' + x.id, task: x,
    q: w => x.daily ? `Hast du ${w} „${esc(x.name)}“ geschafft?` : `Hast du „${esc(x.name)}“ ${w} erledigt?`,
    xp: () => x.xp, label: x.name
  }));
  return [...QUESTIONS, ...tq];
}
function answered(d, k) { const a = state.days[d] || {}; return a[k] != null || state.log.some(e => e.k === k + ':' + d); }
let qEnter = false;
function reviewCard() {
  const pend = pendingDays();
  if (!pend.length) {
    const y = addDays(today(), -1);
    if (state.setup.start > y) return `<div class="card done"><span class="ok">🌙</span><div><b>Ab morgen früh</b><br><span class="soft">fragt dich die App hier nach dem Vortag: rauchfrei, früh im Bett, nichts genascht, Haarserum und deine eigenen Aufgaben.</span></div></div>`;
    const xp = state.log.filter(e => e.d === y && ['smoke', 'bed', 'sweet', 'serum', 'task'].includes(e.k.split(':')[0])).reduce((a, e) => a + e.xp, 0);
    return `<div class="card done"><span class="ok">✅</span><div><b>Rückblick erledigt</b><br><span class="soft">Gestern hast du dir damit ${xp} XP geholt.</span></div></div>`;
  }
  const d = pend[0], qs = questionsFor(d), qi = qs.findIndex(q => !answered(d, q.k)), q = qs[qi];
  const more = pend.length > 1 ? ` · noch ${pend.length - 1} ${pend.length - 1 === 1 ? 'Tag' : 'Tage'} offen` : '';
  const enter = qEnter; qEnter = false;
  return `<div class="card hi q ${enter ? 'enter' : ''}" id="review">
    <div class="day">Rückblick: ${dayLabel(d)}${more}</div>
    <h3>${q.q(dayWord(d))}</h3>
    <div class="reward">Ja bringt +${q.xp()} XP</div>
    <div class="row"><button class="btn ghost" data-ans="0" data-hap>Nein</button><button class="btn" data-ans="1" data-hap>Ja!</button></div>
    <div class="dots">${qs.map((_, i) => `<i class="${i <= qi ? 'on' : ''}"></i>`).join('')}</div>
    <p class="soft" style="font-size:13px;margin:8px 0 0;text-align:center">Geht nur bis 4 Uhr nachts, danach verfällt der Tag.</p>
  </div>`;
}
function answer(yes, btn) {
  const d = pendingDays()[0]; if (!d) return;
  const a = state.days[d] || (state.days[d] = {}); const q = questionsFor(d).find(q => !answered(d, q.k));
  a[q.k] = yes;
  if (yes) {
    addXp(q.k + ':' + d, q.label, q.xp(), d); if (q.task && !q.task.daily) q.task.doneOn = d;
    const T = flyXp(btn, q.xp()); hudHold = Date.now() + T; buzz(levelInfo().lv > state.lvSeen ? [30, 60, 30, 60, 80] : 15);
    setTimeout(() => renderHud(true), T);
  } else toast(q.k === 'smoke' ? 'Schon okay. Jeder Tag ist eine neue Chance ♥' : 'Kein Problem, das nächste Mal!');
  qEnter = true; save(); render(); checkLevel();
}
function taskRows() {
  // Aufgaben werden nicht mehr hier abgehakt, sondern am nächsten Morgen im Rückblick abgefragt.
  const t = today();
  const visible = state.tasks.filter(x => x.daily || !x.doneOn || x.doneOn >= addDays(t, -1));
  return visible.map(x => {
    const state2 = x.xp == null ? 'wartet auf XP von Chris' : !x.daily && x.doneOn ? 'erledigt ✓' : x.daily ? 'täglich · morgens im Rückblick' : 'einmalig · morgens im Rückblick, bis erledigt';
    const right = x.xp == null ? `<button class="pill" data-setxp="${x.id}">XP festlegen</button>` : `<span class="xp">+${x.xp} XP</span>`;
    return `<div class="task"><button class="name link" style="text-align:left;color:inherit;font-weight:700;padding:0" data-edit="${x.id}">${esc(x.name)}<small>${state2}</small></button>${right}</div>`;
  }).join('');
}
function pathHtml() {
  const lv = levelInfo().lv; const from = Math.max(1, lv - 1), to = lv + 8; let h = '';
  for (let n = from; n <= to; n++) {
    const gift = state.surprises.includes(n);
    const magic = [...SCENES, ...AURAS].some(x => x.from === n && n > 1);
    h += `<div class="node ${n < lv ? 'past' : ''} ${n === lv ? 'now' : ''} ${gift ? 'gift' : ''}"><b>${n}</b>${gift ? `<span class="g">${n <= lv ? '🎁✓' : '🎁'}</span>` : n > lv ? `<span>${magic ? '✨ ' : ''}+1 ★</span>` : n === lv ? '<span>jetzt</span>' : '<span>✓</span>'}</div>`;
  }
  const next = state.surprises.filter(l => l > lv).sort((a, b) => a - b)[0];
  const glow = [...SCENES, ...AURAS].map(x => x.from).filter(l => l > lv).sort((a, b) => a - b)[0];
  return `<div class="path" id="path">${h}</div><p class="soft" style="margin:4px 2px 0;font-size:15px">Jedes Level bringt einen Stern für den Shop.${glow ? ` Bei Level ${glow} verwandelt sich etwas an dir ✨` : ''}${next ? ` Bei Level ${next} wartet eine Überraschung 🎁` : ''}</p>`;
}
function installHint() {
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone || state.hideInstall) return '';
  return `<div class="card install"><b>Tipp: als App installieren.</b> In Safari unten auf Teilen tippen, dann „Zum Home-Bildschirm“. So bleiben deine Daten sicher gespeichert und die App startet mit eigenem Icon. <button class="link" data-hideinstall>Ausblenden</button></div>`;
}
function renderHeute() {
  view.innerHTML = `${reviewCard()}${installHint()}
    ${backupDue() ? `<div class="card done"><span class="ok">💌</span><div style="flex:1"><b>Zeit für eine Sicherung</b><br><span class="soft">Code kopieren und in einer Notiz ablegen.</span></div><button class="btn" data-backup>Sichern</button></div>` : ''}
    <div class="sec"><h2>Neue Aufgaben hinzufügen</h2></div>
    <div class="card">${taskRows() || '<p class="soft" style="margin:0">Leg hier eine Aufgabe an, zum Beispiel tägliches Dehnen.</p>'}
      <form class="add" id="addForm"><input id="newTask" maxlength="60" placeholder="Eigene Aufgabe …" aria-label="Neue Aufgabe" autocomplete="off"><button class="btn">+</button></form>
      <div class="seg" role="radiogroup" aria-label="Wie oft"><label><input type="radio" name="rep" value="daily" checked><span>täglich</span></label><label><input type="radio" name="rep" value="once"><span>einmalig</span></label></div>
      <p class="soft" style="font-size:14px;margin:8px 0 0">Neue Aufgaben bekommen ihre XP von Chris (mit PIN). Abgefragt wird jeden Morgen im Rückblick.</p>
    </div>
    <div class="sec"><h2>Dein Weg</h2></div>
    <div class="card">${pathHtml()}</div>`;
  const p = $('#path'); if (p) { const now = p.querySelector('.now'); if (now) p.scrollLeft = now.offsetLeft - 70; }
  hapticize(view);
}
async function onHeuteClick(e) {
  const b = e.target.closest('button'); if (!b) return;
  if (b.dataset.ans) return answer(b.dataset.ans === '1', b);
  if ('backup' in b.dataset) return showBackup();
  if (b.dataset.setxp) return setTaskXp(b.dataset.setxp);
  if (b.dataset.edit) return editTask(b.dataset.edit);
  if ('hideinstall' in b.dataset) { state.hideInstall = true; save(); render(); }
}
async function setTaskXp(id) {
  const x = state.tasks.find(t => t.id === id); if (!x) return;
  if (!(await askPin('XP festlegen'))) return;
  const n = await askNumber(`XP für „${x.name}“`, x.xp || '', { sub: x.daily ? 'Gibt es bei jeder Erledigung, höchstens einmal pro Tag.' : 'Gibt es einmal, wenn die Aufgabe erledigt ist.', max: 2000, unit: 'XP' });
  if (n == null) return;
  x.xp = n; save(); render(); toast(`„${x.name}“ bringt jetzt ${n} XP`);
}
function editTask(id) {
  const x = state.tasks.find(t => t.id === id); if (!x) return;
  const s = sheet(`<h2>${esc(x.name)}</h2><p class="soft">${x.daily ? 'Tägliche' : 'Einmalige'} Aufgabe · ${x.xp == null ? 'noch keine XP' : x.xp + ' XP'}</p>
    <div class="menu"><button class="btn wide" data-a="xp">XP ändern (Chris, PIN)</button><button class="btn ghost wide" data-a="del">Aufgabe löschen</button><button class="btn ghost wide" data-a="x">Schließen</button></div>`);
  s.el.onclick = async e => {
    const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return; s.close();
    if (a === 'xp') setTaskXp(id);
    if (a === 'del' && await confirmSheet('Aufgabe löschen?', `„${esc(x.name)}“ verschwindet aus der Liste. Bereits verdiente XP bleiben erhalten.`, 'Löschen')) { state.tasks = state.tasks.filter(t => t.id !== id); save(); render(); }
  };
}
function onAddTask(e) {
  e.preventDefault(); const inp = $('#newTask'); const name = inp.value.trim(); if (!name) return inp.focus();
  const daily = document.querySelector('input[name=rep]:checked').value === 'daily';
  state.tasks.push({ id: uid(), name, daily, xp: null, created: today() }); save(); render();
  toast('Angelegt. Chris legt die XP fest, gefragt wird morgen früh.');
}

/* ---------------- Tab: Shop ---------------- */
function thumb(look, crop) {
  const [, , w, h] = crop; const c = document.createElement('canvas'); c.width = w * 3; c.height = h * 3;
  drawAvatar(c, look, { crop }); return c;
}
function swatch(i) { const c = i.cat === 'nail' && NAILS[i.key] && NAILS[i.key].c; return c ? `<i class="sw" style="background:${c}"></i>` : ''; }
function lookWith(base, it, wear = false) {
  const L = { ...base, [it.cat]: it.key };
  if (it.cat === 'outfit') L.shoe = base.shoe && OUTFITS[it.key] ? base.shoe : '';
  // Nur bei der Anprobe: ärmelloses Outfit zeigen, damit das Armband sichtbar ist. Beim Kaufen/Anziehen bleibt ihr Outfit.
  if (!wear && it.cat === 'bracelet' && !OUTFITS[L.outfit].bare) L.outfit = Object.keys(OUTFITS).find(k => OUTFITS[k].bare && owns({ reward: OUTFITS[k].reward, id: 'outfit:' + k })) || 'kleid';
  return L;
}
function renderShop() {
  const items = catalog().filter(i => i.reward), st = stars();
  let h = `<div class="card"><h2>★ ${st} ${st === 1 ? 'Stern' : 'Sterne'}</h2><p class="soft" style="margin:0">Jeder Levelaufstieg bringt einen Stern. Outfits kosten 2 Sterne, alles andere 1. Tipp ein Teil an, um es anzuprobieren.</p></div>`;
  CATS.forEach(c => {
    const list = items.filter(i => i.cat === c.id); if (!list.length) return;
    h += `<div class="cat"><h3>${c.title}${c.note ? `<small>${c.note}</small>` : ''}</h3><div class="grid">${list.map(i => `<button class="item ${owns(i) ? 'owned' : ''} ${preview && preview.item.id === i.id ? 'on' : ''}" data-id="${i.id}"><span class="th"></span><span class="nm">${swatch(i)}${esc(i.name)}</span>${owns(i) ? '<span class="st">Gehört dir</span>' : `<span class="price">★ ${i.price}</span>`}</button>`).join('')}</div></div>`;
  });
  view.innerHTML = h;
  view.querySelectorAll('.item').forEach(b => { const it = items.find(i => i.id === b.dataset.id); const c = CATS.find(c => c.id === it.cat); b.querySelector('.th').replaceWith(thumb(lookWith(state.look, it), c.crop)); });
}
function updateTryon() {
  const box = $('#tryon');
  if (!preview) { box.hidden = true; return; }
  const it = preview.item, st = stars(), own = owns(it);
  $('#tryonName').innerHTML = `<b>${esc(it.name)}</b>${it.desc ? '<br><small class="soft">' + esc(it.desc) + '</small>' : ''}`;
  const buy = $('#tryonBuy');
  buy.textContent = own ? 'Anziehen' : st >= it.price ? `Kaufen für ★ ${it.price}` : `Noch ${it.price - st} ★ nötig`;
  buy.disabled = !own && st < it.price; box.hidden = false;
}
function onShopClick(e) {
  const b = e.target.closest('.item'); if (!b) return;
  const it = catalog().find(i => i.id === b.dataset.id);
  preview = { item: it, look: lookWith(state.look, it) };
  updateTryon(); renderStage(); view.querySelectorAll('.item').forEach(x => x.classList.toggle('on', x === b));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
function buyPreview() {
  if (!preview) return; const it = preview.item;
  if (!owns(it)) { if (stars() < it.price) return; state.bought.push(it.id); state.paid = { ...(state.paid || {}), [it.id]: it.price }; confetti(); toast(`${it.name} gehört jetzt dir!`); }
  else toast('Angezogen');
  state.look = lookWith(state.look, it, true); preview = null; save(); render();
}

/* ---------------- Tab: Schrank ---------------- */
function renderSchrank() {
  const items = catalog();
  let h = `<div class="card"><h2>Kleiderschrank</h2><p class="soft" style="margin:0">Alles, was dir gehört. Tippen zum Anziehen.</p></div>`;
  CATS.forEach(c => {
    const list = items.filter(i => i.cat === c.id && owns(i)); const locked = items.filter(i => i.cat === c.id && !owns(i)).length;
    if (c.none) list.unshift({ cat: c.id, key: '', id: c.id + ':', name: c.none });
    const cur = state.look[c.id] || '';
    const curShoe = c.id === 'shoe' ? (validLook(state.look).shoe || OUTFITS[validLook(state.look).outfit].shoe.replace('docsHoch', 'docs')) : null;
    h += `<div class="cat"><h3>${c.title}<small>${locked ? `${locked} weitere im Shop` : c.note || ''}</small></h3><div class="grid">${list.map(i => {
      const on = c.id === 'shoe' ? i.key === curShoe : i.key === cur;
      return `<button class="item ${on ? 'on' : ''}" data-cat="${c.id}" data-key="${i.key}"><span class="th"></span><span class="nm">${swatch(i)}${esc(i.name)}</span>${on ? '<span class="st">trägst du</span>' : ''}</button>`;
    }).join('')}</div></div>`;
  });
  view.innerHTML = h;
  view.querySelectorAll('.item').forEach(b => { const c = CATS.find(c => c.id === b.dataset.cat); const L = { ...state.look, [c.id]: b.dataset.key }; if (c.id === 'bracelet' && b.dataset.key && !OUTFITS[L.outfit].bare) L.outfit = 'kleid'; b.querySelector('.th').replaceWith(thumb(L, c.crop)); });
}
function onSchrankClick(e) {
  const b = e.target.closest('.item'); if (!b) return;
  const cat = b.dataset.cat, key = b.dataset.key;
  state.look[cat] = key;
  if (cat === 'bracelet' && key && !OUTFITS[state.look.outfit].bare) toast('Armbänder sieht man bei kurzen Ärmeln');
  save(); render();
}

/* ---------------- Tab: Mehr ---------------- */
function daysBetween(a, b) { const p = x => { const [y, m, d] = x.split('-').map(Number); return Date.UTC(y, m - 1, d); }; return Math.round((p(b) - p(a)) / 864e5); }
// rauchfreie Tage vor dem App-Start (aus „Rauchfrei seit“)
function preFreeDays() { const s = state.setup; return s && s.smokeFreeSince && s.smokeFreeSince < s.start ? daysBetween(s.smokeFreeSince, s.start) : 0; }
function habitValue(d, k) { const a = state.days[d]; if (a && a[k] != null) return a[k]; return state.log.some(e => e.k === k + ':' + d) ? true : null; }
// Kette: Tage am Stück mit „Ja“, rückwärts ab gestern (ein noch offener gestriger Tag unterbricht nicht); pre = Tage vor App-Start
function chain(k, pre = 0, since = state.setup.start) {
  let d = addDays(today(), -1), n = 0;
  if (habitValue(d, k) == null) d = addDays(d, -1);
  while (d >= since && habitValue(d, k) === true) { n++; d = addDays(d, -1); }
  if (d < since) n += pre;
  // Rekord
  let best = 0, run = pre, day = since; const end = addDays(today(), -1);
  while (day <= end) { if (habitValue(day, k) === true) run++; else if (habitValue(day, k) === false || day < addDays(end, -1)) { best = Math.max(best, run); run = 0; } day = addDays(day, 1); }
  best = Math.max(best, run, n);
  return { n, best };
}
function smokeStats() {
  const pre = preFreeDays();
  let free = pre; Object.values(state.days).forEach(a => { if (a.smoke === true) free++; });
  const c = chain('smoke', pre);
  const saved = free * state.setup.cigs;
  return { free, streak: c.n, best: c.best, saved };
}
function chainsHtml() {
  const items = [['🌙', 'Vor 23 Uhr im Bett', 'bed'], ['🍫', 'Abends nichts genascht', 'sweet'], ['✨', 'Haarserum', 'serum'],
    ...state.tasks.filter(x => x.daily && x.xp != null).map(x => ['💪', x.name, 'task:' + x.id, x.created])];
  return items.map(([ic, name, k, since]) => {
    const c = chain(k, 0, since && since > state.setup.start ? since : state.setup.start);
    return `<div class="row2"><span>${ic} ${esc(name)}</span><span class="xp">${c.n} ${c.n === 1 ? 'Tag' : 'Tage'}${c.best > c.n ? `<small class="soft" style="font-family:Nunito;font-weight:400"> · Rekord ${c.best}</small>` : ''}</span></div>`;
  }).join('');
}
function renderIch() {
  const li = levelInfo(), s = smokeStats();
  const byDay = {}; state.log.slice().sort((a, b) => b.t - a.t).slice(0, 60).forEach(e => (byDay[e.d] = byDay[e.d] || []).push(e));
  const hist = Object.keys(byDay).sort().reverse().slice(0, 14).map(d => `<div class="row2"><b>${dayLabel(d)}</b><span class="xp">+${byDay[d].reduce((a, e) => a + e.xp, 0)} XP</span></div><div class="soft" style="font-size:14px;margin:-4px 0 6px">${byDay[d].map(e => esc(e.label)).join(' · ')}</div>`).join('') || '<p class="empty">Noch keine XP gesammelt.</p>';
  const reached = state.surprises.filter(l => l <= li.lv).sort((a, b) => a - b);
  const nextS = state.surprises.filter(l => l > li.lv).sort((a, b) => a - b);
  const bk = state.lastBackup ? `Letzte Sicherung: ${new Date(state.lastBackup).toLocaleDateString('de-DE')}` : 'Noch keine Sicherung gemacht.';
  const old = !state.lastBackup || Date.now() - state.lastBackup > 14 * 864e5;
  view.innerHTML = `
    <div class="card"><h2>Deine Erfolge</h2><div class="stats" style="margin-top:10px">
      <div class="stat"><b>${li.xp}</b><span>XP insgesamt</span></div>
      <div class="stat" data-secret><b>${s.free}</b><span>rauchfreie Tage</span></div>
      <div class="stat"><b>${s.streak}</b><span>Tage am Stück rauchfrei${s.best > s.streak ? ` · Rekord ${s.best}` : ''}</span></div>
      <div class="stat"><b>${s.saved}</b><span>Zigaretten nicht geraucht</span></div>
      <div class="stat money"><b>${(s.saved * (state.packPrice || 7.8) / (state.packSize || 20)).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })}</b><span>gespartes Geld, weil du nicht mehr rauchst 💶</span></div>
    </div>
    <h3 style="margin:16px 0 4px">Deine Ketten 🔗</h3><p class="soft" style="font-size:14px;margin:0 0 4px">Tage am Stück, solange die Kette nicht reißt.</p>
    <div class="list">${chainsHtml()}</div></div>
    <div class="card"><h2>Dein Look</h2><p style="margin:6px 0 0">Bühne: <b>${stageFor(li.lv).name}</b><br>Aura: <b>${AURAS[tierOf(AURAS, li.lv)].name || 'kommt ab Level ' + AURAS[1].from}</b></p><p class="soft" style="font-size:14px;margin:6px 0 0">Mit steigendem Level wird beides schöner. Die Bühne folgt der Tageszeit: Morgen, Tag, Abend und Nacht.</p></div>
    <div class="card"><h2>Überraschungen</h2><div class="gifts" style="margin-top:8px">
      ${reached.map(l => { const r = (state.redeemed || {})[l]; return `<div class="giftrow"><span class="g">${r ? '💝' : '🎁'}</span><div style="flex:1"><b>Level ${l}</b><br><span class="soft">${r ? `eingelöst am ${new Date(r).toLocaleDateString('de-DE')}` : 'freigeschaltet'}</span></div><button class="btn ${r ? 'ghost' : ''}" data-a="voucher" data-l="${l}">${r ? 'Ansehen' : 'Einlösen'}</button></div>`; }).join('')}
      ${nextS.map(l => `<div class="giftrow"><span class="g">❔</span><div><b>Level ${l}</b><br><span class="soft">Was wohl hier wartet?</span></div></div>`).join('')}
      ${!reached.length && !nextS.length ? '<p class="empty">Gerade keine Überraschungen geplant.</p>' : ''}
    </div></div>
    <div class="card"><h2>Verlauf</h2><div class="list" style="margin-top:6px">${hist}</div></div>
    <div class="card ${old ? 'hi' : ''}"><h2>Sicherung</h2><p class="soft">Alles ist nur auf diesem iPhone gespeichert. Mit „Sichern“ bekommst du einen Code mit deinem ganzen Spielstand. Kopier ihn und leg ihn z. B. in einer Notiz in iCloud ab. ${bk}</p>
      <div class="menu"><button class="btn wide" data-a="backup">Sichern</button></div></div>
    <div class="card"><h2>Erinnerung am Morgen</h2><p class="soft">Eine Web-App darf sich auf dem iPhone nicht selbst melden. So klappt es trotzdem:</p>
      <ol class="steps"><li>App <b>Erinnerungen</b> öffnen, neue Erinnerung „Level Up: Rückblick“.</li><li>Datum und Uhrzeit 8:00 setzen, Wiederholen: täglich.</li><li>Wenn sie morgens kommt, Level Up vom Home-Bildschirm öffnen.</li></ol></div>
    <div class="card"><h2>Für Chris</h2><p class="soft">Alles hier braucht die PIN.</p>
      <div class="menu"><button class="btn ghost wide" data-a="cigs">Zigaretten pro Tag ändern (jetzt ${state.setup.cigs})</button>
      <button class="btn ghost wide" data-a="surprise">Überraschungs-Level ändern (${state.surprises.join(', ') || 'keine'})</button>
      <button class="btn ghost wide" data-a="since">Rauchfrei seit ändern (${state.setup.smokeFreeSince ? new Date(state.setup.smokeFreeSince + 'T12:00').toLocaleDateString('de-DE') : 'nicht gesetzt'})</button>
      <button class="btn ghost wide" data-a="price">Preis pro Packung ändern (${(state.packPrice || 7.8).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })} für ${state.packSize || 20} Stück)</button>
      <button class="btn ghost wide" data-a="gift">Sterne schenken${state.bonusStars ? ` (bisher ${state.bonusStars})` : ''}</button>
      <button class="btn ghost wide" data-a="restore">Sicherung aus Code laden</button>
      <button class="btn ghost wide" data-a="reset">Alles zurücksetzen</button></div></div>
    <p class="soft" style="text-align:center;font-size:13px;margin-top:18px">Level Up · Datenformat ${SCHEMA}</p>`;
}
async function onIchClick(e) {
  const sec = e.target.closest('[data-secret]'); if (sec) return secretTap(sec);
  const a = e.target.closest('[data-a]')?.dataset.a; if (!a) return;
  if (a === 'since') {
    if (!(await askPin('Rauchfrei seit'))) return;
    const s = sheet(`<h2>Rauchfrei seit</h2><p class="soft">Tage vor dem ersten App-Start zählen für die Statistik, nicht für XP.</p><input type="date" id="sinceIn" max="${today()}" value="${state.setup.smokeFreeSince || state.setup.start}" style="width:100%;font:inherit;font-size:20px;min-height:52px;border-radius:14px;border:2px solid var(--line);background:var(--bg);color:var(--ink);padding:0 14px"><div class="row"><button class="btn ghost" data-x>Abbrechen</button><button class="btn" data-ok>Speichern</button></div>`);
    s.el.querySelector('[data-x]').onclick = () => s.close();
    s.el.querySelector('[data-ok]').onclick = () => { const v = s.el.querySelector('#sinceIn').value; if (v && v <= today()) { state.setup.smokeFreeSince = v; save(); } s.close(); render(); toast('Gespeichert'); };
  }
  if (a === 'price') {
    if (!(await askPin('Packungspreis'))) return;
    const c = await askNumber('Preis pro Packung in Cent', Math.round((state.packPrice || 7.8) * 100), { sub: 'Zum Beispiel 780 für 7,80 €.', max: 5000, unit: 'Cent' });
    if (c == null || !c) return;
    const n = await askNumber('Zigaretten pro Packung', state.packSize || 20, { max: 100 });
    if (n == null || !n) return;
    state.packPrice = c / 100; state.packSize = n; save(); render(); toast('Gespeichert'); return;
  }
  if (a === 'voucher') return showVoucher(Number(e.target.closest('[data-l]').dataset.l));
  if (a === 'backup') return showBackup();
  if (a === 'restore') return restoreFromCode();
  if (a === 'gift') {
    if (!(await askPin('Sterne schenken'))) return;
    const n = await askNumber('Wie viele Sterne schenken?', '', { sub: 'Kommen zusätzlich zu den Sternen aus Levelaufstiegen.', max: 50, unit: '★' });
    if (n) { state.bonusStars = (state.bonusStars || 0) + n; save(); render(); confetti(); toast(`${n} ${n === 1 ? 'Stern' : 'Sterne'} geschenkt ♥`); }
  }
  if (a === 'cigs') {
    if (!(await askPin('Zigaretten ändern'))) return;
    const n = await askNumber('Zigaretten pro Tag früher', state.setup.cigs, { sub: 'Zählt für die nicht gerauchten Zigaretten und das gesparte Geld.', max: 80 });
    if (n != null) { state.setup.cigs = n; save(); render(); toast('Gespeichert'); }
  }
  if (a === 'surprise') {
    if (!(await askPin('Überraschungen'))) return;
    const s = sheet(`<h2>Überraschungs-Level</h2><p class="soft">Bei diesen Leveln erscheint „Eine Überraschung!“. Den Inhalt sieht sie erst nach Erreichen des Levels beim Einlösen. Für Level ohne eigenen Text steht dort „Eine Überraschung von Chris“. Zahlen mit Komma trennen.</p><input id="sv" inputmode="numeric" value="${state.surprises.join(', ')}" style="width:100%;font:inherit;font-size:22px;min-height:52px;border-radius:14px;border:2px solid var(--line);background:var(--bg);color:var(--ink);padding:0 14px"><div class="row"><button class="btn ghost" data-x>Abbrechen</button><button class="btn" data-ok>Speichern</button></div>`);
    s.el.querySelector('[data-x]').onclick = () => s.close();
    s.el.querySelector('[data-ok]').onclick = () => { state.surprises = [...new Set(s.el.querySelector('#sv').value.split(/[^0-9]+/).map(Number).filter(n => n > 1))].sort((a, b) => a - b); save(); s.close(); render(); toast('Gespeichert'); };
  }
  if (a === 'reset') {
    if (!(await askPin('Zurücksetzen'))) return;
    if (await confirmSheet('Wirklich alles löschen?', 'XP, Level, Aufgaben und gekaufte Items werden auf diesem iPhone gelöscht. Mach vorher besser eine Sicherung.', 'Alles löschen')) { localStorage.removeItem(STORE_KEY); location.reload(); }
  }
}
/* ---------------- Sicherung als Code zum Kopieren ----------------
   Format: "LVUP1" + ("z" = deflate-raw | "n" = unkomprimiert) + "." + Base64url
   Inhalt: JSON {app, schema, exported, state} -> (deflate) -> XOR mit Schlüsselstrom (Seed = PIN).
   Das ist eine Verschleierung gegen Mitlesen/Verändern, keine Bank-Verschlüsselung. */
const BACKUP_PREFIX = 'LVUP1';
function keystream(n) { let a = Number(PIN) | 0; const out = new Uint8Array(n); for (let i = 0; i < n; i++) { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; out[i] = ((t ^ t >>> 14) >>> 0) & 255; } return out; }
const xor = b => { const k = keystream(b.length); return b.map((v, i) => v ^ k[i]); };
const b64u = b => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64u = s => { s = s.replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; const r = atob(s); return Uint8Array.from(r, c => c.charCodeAt(0)); };
async function pipe(bytes, stream) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer()); }
// Für die Sicherung: XP älter als 14 Tage je Art zusammenfassen, damit der Code kurz bleibt
function compactState() {
  const cut = addDays(today(), -14), keep = [], arch = {};
  state.log.forEach(e => { if (e.d >= cut || e.k.startsWith('archiv:')) keep.push(e); else { const t = e.k.split(':')[0]; arch[t] = (arch[t] || 0) + e.xp; } });
  const names = { smoke: 'Rauchfrei (früher)', bed: 'Früh im Bett (früher)', sweet: 'Nichts genascht (früher)', serum: 'Haarserum (früher)', task: 'Aufgaben (früher)' };
  const merged = keep.slice();
  Object.keys(arch).forEach(t => { const ex = merged.find(e => e.k === 'archiv:' + t); if (ex) ex.xp += arch[t]; else merged.push({ k: 'archiv:' + t, d: cut, t: 0, label: names[t] || 'Frühere XP', xp: arch[t] }); });
  return { ...state, log: merged };
}
async function makeCode() {
  const json = JSON.stringify({ app: 'levelup', schema: SCHEMA, exported: new Date().toISOString(), state: compactState() });
  let bytes = new TextEncoder().encode(json), flag = 'n';
  if (window.CompressionStream) { try { bytes = await pipe(bytes, new CompressionStream('deflate-raw')); flag = 'z'; } catch (e) { flag = 'n'; } }
  return BACKUP_PREFIX + flag + '.' + b64u(xor(bytes));
}
async function readCode(text) {
  const m = String(text).replace(/\s+/g, '').match(/LVUP1([zn])\.([A-Za-z0-9_-]+)/);
  if (!m) throw new Error('kein Code');
  let bytes = xor(unb64u(m[2]));
  if (m[1] === 'z') bytes = await pipe(bytes, new DecompressionStream('deflate-raw'));
  const j = JSON.parse(new TextDecoder().decode(bytes));
  if (j.app !== 'levelup' || !j.state) throw new Error('fremd');
  return j;
}
async function showBackup() {
  const code = await makeCode(), li = levelInfo(), date = new Date().toLocaleDateString('de-DE');
  const s = sheet(`<h2>Deine Sicherung</h2><p class="soft">Stand vom ${date}, Level ${li.lv} mit ${li.xp} XP. Kopier den Code und füg ihn in eine Notiz ein, zum Beispiel in der Notizen-App mit iCloud. Damit lässt sich dein Spielstand jederzeit wiederherstellen.</p><textarea id="codeOut" rows="6" readonly style="width:100%;font:13px/1.4 ui-monospace,monospace;border-radius:14px;border:2px solid var(--line);background:var(--bg);color:var(--ink);padding:10px;overflow-wrap:anywhere">${code}</textarea><div class="row"><button class="btn ghost" data-x>Schließen</button><button class="btn" data-ok>Kopieren</button></div>`);
  s.el.querySelector('[data-x]').onclick = () => s.close();
  s.el.querySelector('[data-ok]').onclick = async () => {
    const ta = s.el.querySelector('#codeOut');
    try { await navigator.clipboard.writeText(code); }
    catch (e) { ta.focus(); ta.setSelectionRange(0, code.length); try { document.execCommand('copy'); } catch (e2) { toast('Bitte Code markieren und kopieren'); return; } }
    state.lastBackup = Date.now(); save(); render(); toast('Kopiert! Jetzt in deine Notiz einfügen');
  };
}
async function restoreFromCode() {
  if (!(await askPin('Sicherung laden'))) return;
  const s = sheet(`<h2>Sicherungscode einfügen</h2><p class="soft">Den ganzen Sicherungscode (z. B. aus der Notiz) hier einfügen. Leerzeichen und Zeilenumbrüche sind egal.</p><textarea id="codeIn" rows="6" style="width:100%;font:14px/1.4 ui-monospace,monospace;border-radius:14px;border:2px solid var(--line);background:var(--bg);color:var(--ink);padding:10px" placeholder="LVUP1z.…"></textarea><div class="row"><button class="btn ghost" data-x>Abbrechen</button><button class="btn" data-ok>Prüfen</button></div>`);
  s.el.querySelector('[data-x]').onclick = () => s.close();
  s.el.querySelector('[data-ok]').onclick = async () => {
    let j; try { j = await readCode(s.el.querySelector('#codeIn').value); } catch (e) { toast('Der Code ist nicht lesbar'); return; }
    s.close();
    const st = migrate(j.state); const li = levelInfo(null, st);
    if (await confirmSheet('Sicherung laden?', `Die Sicherung vom ${new Date(j.exported).toLocaleDateString('de-DE')} hat Level ${li.lv} mit ${li.xp} XP. Sie ersetzt den Stand auf diesem iPhone.`, 'Laden')) {
      st.lvSeen = Math.max(st.lvSeen, li.lv); st.surpriseShown = [...new Set([...st.surpriseShown, ...st.surprises.filter(l => l <= li.lv)])];
      state = st; save(); toast('Sicherung geladen'); render();
    }
  };
}
function showVoucher(l) {
  const r = (state.redeemed || {})[l]; confetti();
  const s = sheet(`<div class="voucher"><div class="px soft">Gutschein · Level ${l}</div><div class="big">${({ 5: '💐', 10: '💆‍♀️', 40: '✨' })[l] || '🎁'}</div><h2>${esc(surpriseText(l))}</h2><p class="soft">Zeig diesen Gutschein Chris ♥</p>${r ? `<p><b>Eingelöst am ${new Date(r).toLocaleDateString('de-DE')}</b></p>` : ''}</div>
    <div class="row">${r ? '<button class="btn" data-x>Schließen</button>' : '<button class="btn ghost" data-x>Später</button><button class="btn" data-ok>Eingelöst ✓</button>'}</div>`, { center: true, onClose: () => setTimeout(showQueue, 300) });
  s.el.querySelector('[data-x]').onclick = () => s.close();
  const ok = s.el.querySelector('[data-ok]');
  if (ok) ok.onclick = () => { state.redeemed = { ...(state.redeemed || {}), [l]: Date.now() }; save(); s.close(); render(); toast('Viel Freude damit ♥'); };
}
function backupDue() { return state.setup && state.setup.start <= addDays(today(), -7) && (!state.lastBackup || Date.now() - state.lastBackup > 14 * 864e5); }

/* ---------------- Ersteinrichtung ---------------- */
function renderSetup() {
  const el = $('#setup'); let n = 10; el.hidden = false; $('#app').hidden = true;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  el.innerHTML = `<canvas width="720" height="600" id="setupAv"></canvas>
    <h1>Hallo! ♥</h1>
    <p>Hier sammelst du XP für gute Gewohnheiten, steigst Level auf und schaltest neue Outfits frei. Zum Start bekommst du 3 Sterne ★ für den Shop.</p>
    <div class="card" style="margin:0"><h3>Wie viele Zigaretten hast du früher pro Tag geraucht?</h3>
      <div class="stepper"><button class="btn ghost" data-d="-1" aria-label="weniger">−</button><b id="cn">${n}</b><button class="btn ghost" data-d="1" aria-label="mehr">+</button></div>
      <p class="soft" style="font-size:15px;margin:0">Für jeden rauchfreien Tag bekommst du so viele XP. Später kann nur Chris die Zahl mit der PIN ändern.</p></div>
    <div class="card" style="margin:0"><h3>Seit wann bist du rauchfrei?</h3>
      <input type="date" id="since" max="${today()}" value="${today()}" style="font:inherit;font-size:20px;min-height:52px;border-radius:14px;border:2px solid var(--line);background:var(--bg);color:var(--ink);padding:0 14px;width:100%">
      <p class="soft" style="font-size:15px;margin:8px 0 0">Zählt für deine rauchfreien Tage und die nicht gerauchten Zigaretten. Rauchst du noch, lass einfach heute stehen.</p></div>
    ${standalone ? '' : '<div class="install"><b>Tipp:</b> Öffne die Seite in Safari, tippe auf Teilen und dann „Zum Home-Bildschirm“. Danach startest du Level Up wie eine App.</div>'}
    <button class="btn wide" id="go" style="min-height:56px;font-size:19px">Los geht's</button>`;
  drawStage($('#setupAv'), state.look, 1);
  el.querySelectorAll('[data-d]').forEach(b => b.onclick = () => { n = Math.max(0, Math.min(80, n + Number(b.dataset.d))); $('#cn').textContent = n; });
  $('#go').onclick = () => { const sv = $('#since').value; state.startStars = START_STARS; state.setup = { cigs: n, start: today(), smokeFreeSince: sv && sv <= today() ? sv : today() }; save(); el.hidden = true; start(); };
}

/* ---------------- Navigation & Start ---------------- */
function render() {
  renderHud(); renderStage(); updateTryon();
  ({ heute: renderHeute, shop: renderShop, schrank: renderSchrank, ich: renderIch })[tab]();
}
function go(t) {
  tab = t; preview = null;
  document.querySelectorAll('#tabs button').forEach(b => { if (b.dataset.tab === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  render(); window.scrollTo(0, 0);
}
function start() {
  $('#app').hidden = false; render(); checkLevel();
}
document.addEventListener('touchstart', () => {}, { passive: true }); // damit iOS :active (Eindrücken) zeigt
$('#tabs').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.tab); };
$('#starsBtn').onclick = () => go('shop');
$('#avatar').addEventListener('click', e => {
  const r = e.currentTarget.getBoundingClientRect();
  if (eggTap((e.clientX - r.left) / r.width * SW, (e.clientY - r.top) / r.height * SH)) { buzz(10); toast('Miau ♥'); }
});
$('#tryonBack').onclick = () => { preview = null; updateTryon(); renderStage(); view.querySelectorAll('.item.on').forEach(x => x.classList.remove('on')); };
$('#tryonBuy').onclick = buyPreview;
view.addEventListener('click', e => ({ heute: onHeuteClick, shop: onShopClick, schrank: onSchrankClick, ich: onIchClick })[tab](e));
view.addEventListener('submit', e => { if (e.target.id === 'addForm') onAddTask(e); });

// Atmen (ruhig, ca. 4 s pro Atemzug) und Blinzeln (ab und zu doppelt)
let tick = 0;
setInterval(() => {
  if (document.hidden || $('#app').hidden) return;
  tick++; if (!egg && tick % 2) return; // flüssiger, solange eine Überraschung läuft
  if (tick % 2 === 0) frame++;
  bob = calm.matches ? 0 : ((performance.now() % 4200) < 1900 ? 1 : 0);
  renderStage();
}, 70);
(function blinkLoop() {
  const once = (then) => { blink = true; renderStage(); setTimeout(() => { blink = false; renderStage(); then(); }, 130); };
  setTimeout(() => once(() => Math.random() < 0.25 ? setTimeout(() => once(blinkLoop), 160) : blinkLoop()), 2600 + Math.random() * 3400);
})();

// Neuer Tag, wenn die App aus dem Hintergrund zurückkommt
let lastDay = today();
document.addEventListener('visibilitychange', () => {
  if (document.hidden || !state.setup) return;
  rollChris(); // App wieder geöffnet
  if (today() !== lastDay) { lastDay = today(); render(); } else renderStage();
});
rollChris();

if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
if ('serviceWorker' in navigator && location.protocol !== 'file:') navigator.serviceWorker.register('sw.js').catch(() => {});

if (state.setup) start(); else renderSetup();
