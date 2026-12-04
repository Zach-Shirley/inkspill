import './style.css';
import { PAGES, Spill, WALL, bestColor } from './engine';
import { getPrefs, setMusic, setSfx, sfx, unlock } from './audio';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const INKS = [
  { name: 'Berry', c: '#e0457b', sym: '●' }, { name: 'Sunflower', c: '#f2b02a', sym: '▲' },
  { name: 'Leaf', c: '#45a862', sym: '■' }, { name: 'Sky', c: '#3f8fe0', sym: '◆' },
  { name: 'Plum', c: '#8e5cd6', sym: '★' }, { name: 'Tangerine', c: '#f0743a', sym: '✚' },
  { name: 'Ink', c: '#2f3a5a', sym: '♥' },
];
interface Rec { stars: number; moves: number }
const store = {
  get recs(): Record<number, Rec> { try { return JSON.parse(localStorage.getItem('inkspill.recs') || '{}'); } catch { return {}; } },
  set recs(v: Record<number, Rec>) { localStorage.setItem('inkspill.recs', JSON.stringify(v)); },
  get symbols() { return localStorage.getItem('inkspill.symbols') === '1'; },
  set symbols(v: boolean) { localStorage.setItem('inkspill.symbols', v ? '1' : '0'); },
};

let idx = 0;
let spill = new Spill(PAGES[0]);
let cells: HTMLDivElement[] = [];
let pots: HTMLButtonElement[] = [];
let busyUntil = 0;
let finishTimer = 0;

function fit() {
  const landscape = innerWidth > innerHeight && innerHeight < 600;
  const P = Math.max(40, Math.min(60, Math.floor(Math.min(innerWidth, innerHeight) / 8)));
  const potsW = landscape ? Math.ceil(spill.colors / 2) * (P + 10) + 20 : 0;
  const W = Math.floor(Math.min(innerWidth - 24 - potsW, innerHeight - (landscape ? 70 : 64 + P + 2 * 10 + 50 + 30), 620));
  const n = spill.n;
  const gap = n > 14 ? 1 : 2;
  const S = (W - 12 - gap * (n - 1)) / n;
  const b = $('board');
  b.style.setProperty('--W', `${W}px`);
  b.style.setProperty('--S', `${S}px`);
  b.style.gridTemplateColumns = `repeat(${n}, minmax(0, 1fr))`;
  b.style.gridTemplateRows = `repeat(${n}, minmax(0, 1fr))`;
  b.style.gap = `${gap}px`;
  $('pots').style.setProperty('--P', `${P}px`);
  $('pots').style.setProperty('--pc', String(Math.ceil(spill.colors / 2)));
}
addEventListener('resize', () => { if (!$('game').hidden) fit(); });

function build() {
  const b = $('board'); b.innerHTML = '';
  b.classList.toggle('symbols', store.symbols);
  cells = spill.cells.map((c, i) => {
    const d = document.createElement('div');
    d.className = 'cell' + (c === WALL ? ' wall' : '') + (i === 0 ? ' corner' : '');
    if (c !== WALL) { d.style.setProperty('--c', INKS[c].c); d.innerHTML = i === 0 ? '' : `<span class="sym">${INKS[c].sym}</span>`; }
    b.appendChild(d);
    return d;
  });
  const P = $('pots'); P.innerHTML = '';
  pots = Array.from({ length: spill.colors }, (_, c) => {
    const p = document.createElement('button');
    p.type = 'button'; p.className = 'pot';
    p.style.setProperty('--c', INKS[c].c);
    p.innerHTML = `<span class="sym">${INKS[c].sym}</span><span class="k">${c + 1}</span>`;
    p.setAttribute('aria-label', `${INKS[c].name} ink (key ${c + 1})`);
    p.addEventListener('click', () => { unlock(); pick(c); });
    P.appendChild(p);
    return p;
  });
  fit();
  paint();
}

/** Repaint; gained cells colour in a ripple outward from the old puddle. */
function paint(gained: number[] = [], oldOwned: number[] = []) {
  const n = spill.n;
  const delay = new Map<number, number>();
  if (gained.length) {
    const g = new Set(gained), seen = new Set(oldOwned), q = [...oldOwned];
    const dist = new Map<number, number>(oldOwned.map(i => [i, 0]));
    for (let k = 0; k < q.length; k++) {
      const i = q[k], r = Math.floor(i / n), c = i % n;
      for (const j of [r > 0 ? i - n : -1, r < n - 1 ? i + n : -1, c > 0 ? i - 1 : -1, c < n - 1 ? i + 1 : -1]) {
        if (j < 0 || seen.has(j) || !g.has(j)) continue;
        seen.add(j); dist.set(j, dist.get(i)! + 1); q.push(j);
      }
    }
    for (const i of gained) delay.set(i, Math.min(14, dist.get(i) ?? 1) * 35);
  }
  const owned = new Set(spill.owned);
  const col = spill.cells[0];
  spill.cells.forEach((c, i) => {
    if (c === WALL) return;
    const el = cells[i];
    const d = delay.get(i) ?? 0;
    el.style.transitionDelay = `${d}ms`;
    el.style.setProperty('--c', INKS[c].c);
    el.classList.toggle('mine', owned.has(i));
    const sym = el.querySelector('.sym'); if (sym) sym.textContent = INKS[c].sym;
    if (d) setTimeout(() => { el.classList.remove('splash'); void el.offsetWidth; el.classList.add('splash'); }, d);
  });
  pots.forEach((p, c) => { p.classList.toggle('current', c === col); p.disabled = spill.over; });
  $('left').textContent = String(spill.left);
  $('drops-pill').classList.toggle('low', !spill.over && spill.left <= 2);
  ($('undo-btn') as HTMLButtonElement).disabled = spill.over || !spill.history.length;
}

function pick(c: number) {
  if ($('game').hidden || spill.over) return;
  const old = spill.owned;
  spill.pick(c);
  for (const e of spill.drain()) {
    if (e.type === 'same') sfx('same');
    else if (e.type === 'spill') { sfx('spill', e.color, e.gained.length); paint(e.gained, old); busyUntil = performance.now() + 300; }
    else if (e.type === 'win' || e.type === 'lose') { const done = spill; finishTimer = window.setTimeout(() => { if (spill === done) finish(); }, 900); }
  }
}
function undo() {
  if (spill.undo()) { sfx('undo'); paint(); }
}

function start(i: number) {
  clearTimeout(finishTimer);
  idx = i;
  spill = new Spill(PAGES[i]);
  hideAll();
  $('game').hidden = false;
  $('page-name').textContent = `${i + 1}. ${PAGES[i].name}`;
  $('par').textContent = `★★★ ≤ ${spill.par}`;
  banner(PAGES[i].walls ? 'Grey stones never take ink' : `${spill.limit} drops to fill the page`);
  build();
}
function banner(text: string) { const b = $('banner'); b.textContent = text; b.classList.remove('show'); void b.offsetWidth; b.classList.add('show'); }

function finish() {
  const recs = store.recs; const prev = recs[idx];
  if (spill.won) {
    const s = spill.stars();
    const isBest = !prev || spill.moves < prev.moves;
    recs[idx] = { stars: Math.max(prev?.stars || 0, s), moves: Math.min(prev?.moves ?? Infinity, spill.moves) };
    store.recs = recs;
    sfx('win'); if (isBest && prev) sfx('best');
    $('end-title').textContent = s === 3 ? 'Masterpiece!' : 'Page filled!';
    $('end-stars').innerHTML = '★'.repeat(s) + '<i>' + '★'.repeat(3 - s) + '</i>';
    $('end-text').innerHTML = `Filled in ${spill.moves} drops. ★★★ at ${spill.par} or fewer.<br>` +
      (isBest ? (prev ? `New best! (was ${prev.moves})` : 'First fill!') : `Your best is ${prev!.moves} drops.`);
    $('end-primary').textContent = idx + 1 < PAGES.length ? 'Next page' : 'All pages';
    $('end-primary').hidden = false;
    $('end-again').classList.remove('primary');
  } else {
    sfx('lose');
    const left = spill.cells.filter(c => c !== WALL && c !== spill.cells[0]).length;
    $('end-title').textContent = 'Out of ink!';
    $('end-stars').innerHTML = '<i>★★★</i>';
    $('end-text').innerHTML = `${left} square${left === 1 ? '' : 's'} still unpainted. Tip: the biggest splash isn't always best. Look for the colour that opens a path into new parts of the page.`;
    $('end-primary').hidden = true;
    $('end-again').classList.add('primary');
  }
  show('end');
}

// ---------- overlays ----------
const OVERLAYS = ['menu', 'pages', 'how', 'end'];
const anyOpen = () => OVERLAYS.some(o => !$(o).hidden);
function show(id: string) {
  for (const o of OVERLAYS) $(o).hidden = o !== id;
  if (id === 'end') (document.activeElement as HTMLElement | null)?.blur();
  else ($(id).querySelector('button') as HTMLElement | null)?.focus({ preventScroll: true });
  ($(id).querySelector('.panel') as HTMLElement).scrollTop = 0;
}
function hideAll() { for (const o of OVERLAYS) $(o).hidden = true; }
function syncToggles() {
  const p = getPrefs();
  $('music-btn').setAttribute('aria-pressed', String(p.music)); $('music-btn').textContent = `♪ Music: ${p.music ? 'On' : 'Off'}`;
  $('sfx-btn').setAttribute('aria-pressed', String(p.sfx)); $('sfx-btn').textContent = `🔊 Sound: ${p.sfx ? 'On' : 'Off'}`;
  $('sym-btn').setAttribute('aria-pressed', String(store.symbols)); $('sym-btn').textContent = `◆ Symbols: ${store.symbols ? 'On' : 'Off'}`;
}
const totalStars = () => Object.values(store.recs).reduce((a, r) => a + (r.stars || 0), 0);
function openMenu() {
  $('game').hidden = true;
  const cleared = Object.keys(store.recs).length;
  $('records').textContent = cleared ? `★ ${totalStars()}/${PAGES.length * 3} · ${cleared} of ${PAGES.length} pages filled` : '';
  syncToggles();
  show('menu');
}
function openPages() {
  $('game').hidden = true;
  $('stars-total').textContent = `★ ${totalStars()}/${PAGES.length * 3}`;
  const grid = $('page-grid'); grid.innerHTML = '';
  const recs = store.recs;
  PAGES.forEach((P, i) => {
    const b = document.createElement('button');
    b.className = 'level'; b.type = 'button';
    b.disabled = i > 0 && !recs[i - 1] && !recs[i];
    const r = recs[i]; const s = r?.stars || 0;
    const info = b.disabled ? `<span class="lock">🔒 Fill page ${i}</span>` : `<span class="st">${'★'.repeat(s)}<i>${'★'.repeat(3 - s)}</i></span>`;
    b.innerHTML = `<b>${i + 1}</b><span>${P.name}</span><em>${P.n}×${P.n} · ${P.colors} colours${P.walls ? ' · stones' : ''}</em>${info}${r && !b.disabled ? `<em>best ${r.moves} drops</em>` : ''}`;
    if (b.disabled) b.setAttribute('aria-label', `${P.name}, locked`);
    b.addEventListener('click', () => { unlock(); sfx('click'); start(i); });
    grid.appendChild(b);
  });
  show('pages');
}

const click = (id: string, fn: () => void) => $(id).addEventListener('click', () => { unlock(); sfx('click'); fn(); });
click('play', openPages);
click('pages-back', openMenu);
click('how-btn', () => show('how'));
click('how-close', () => { localStorage.setItem('inkspill.seenHow', '1'); openMenu(); });
click('menu-btn', openPages);
click('restart-btn', () => start(idx));
$('undo-btn').addEventListener('click', () => { unlock(); undo(); });
click('end-primary', () => (idx + 1 < PAGES.length ? start(idx + 1) : openPages()));
click('end-again', () => start(idx));
click('end-secondary', openPages);
$('music-btn').addEventListener('click', () => { unlock(); setMusic(!getPrefs().music); syncToggles(); });
$('sfx-btn').addEventListener('click', () => { unlock(); setSfx(!getPrefs().sfx); syncToggles(); sfx('click'); });
$('sym-btn').addEventListener('click', () => { unlock(); store.symbols = !store.symbols; syncToggles(); sfx('click'); });

addEventListener('keydown', e => {
  unlock();
  const k = e.key.toLowerCase();
  if (k === 'escape') {
    if (!$('how').hidden) { localStorage.setItem('inkspill.seenHow', '1'); return openMenu(); }
    if (!$('pages').hidden) return openMenu();
    if (!$('game').hidden || !$('end').hidden) return openPages();
    return;
  }
  if (!$('end').hidden) {
    if (k === 'enter' && document.activeElement === document.body) { e.preventDefault(); (spill.won ? $('end-primary') : $('end-again')).click(); }
    return;
  }
  if (anyOpen() || $('game').hidden || e.repeat) return;
  if (/^[1-7]$/.test(k)) { e.preventDefault(); pick(Number(k) - 1); }
  else if (k === 'u' || k === 'backspace' || (k === 'z' && (e.ctrlKey || e.metaKey))) { e.preventDefault(); undo(); }
  else if (k === 'r') start(idx);
});

if (!localStorage.getItem('inkspill.seenHow')) show('how'); else openMenu();

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  addEventListener('load', () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}

(window as unknown as Record<string, unknown>).__ink = {
  get spill() { return spill; },
  start, pick,
  best: () => bestColor(spill.cells, spill.n, spill.colors),
  get busy() { return performance.now() < busyUntil; },
};
