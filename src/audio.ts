// All sound is synthesised with Web Audio: no audio files.
// Music: an original, gentle plucked-harp tune in F major with a soft pad.

let ctx: AudioContext | null = null;
let master: GainNode, sfxBus: GainNode, musicBus: GainNode, verb: ConvolverNode;
const KEY = 'inkspill';
const prefs = { music: localStorage.getItem(`${KEY}.music`) !== '0', sfx: localStorage.getItem(`${KEY}.sfx`) !== '0' };
const MUSIC_VOL = 0.32;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = 0.85; master.connect(ctx.destination);
  verb = ctx.createConvolver();
  const len = ctx.sampleRate * 2.5, buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.5); }
  verb.buffer = buf;
  const wet = ctx.createGain(); wet.gain.value = 0.4; verb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = prefs.sfx ? 0.8 : 0; sfxBus.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = prefs.music ? MUSIC_VOL : 0; musicBus.connect(master); musicBus.connect(verb);
  return ctx;
}
export function unlock() {
  const c = ensure();
  if (c && c.state === 'suspended') c.resume();
  if (c && !timer) startMusic();
}
export const getPrefs = () => ({ ...prefs });
export function setMusic(on: boolean) {
  prefs.music = on; localStorage.setItem(`${KEY}.music`, on ? '1' : '0');
  if (ctx) musicBus.gain.setTargetAtTime(on ? MUSIC_VOL : 0, ctx.currentTime, 0.1);
}
export function setSfx(on: boolean) {
  prefs.sfx = on; localStorage.setItem(`${KEY}.sfx`, on ? '1' : '0');
  if (ctx) sfxBus.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.05);
}

const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12);
function tone(bus: AudioNode, t: number, f: number, vol: number, dur: number, type: OscillatorType = 'sine', f2?: number) {
  const c = ctx!;
  const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t);
  if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus); o.start(t); o.stop(t + dur + 0.05);
}
// music-box tine: sine plus a bright, fast-decaying overtone
function tine(bus: AudioNode, t: number, f: number, vol: number) {
  tone(bus, t, f, vol, 1.4, 'sine');
  tone(bus, t, f * 4.02, vol * 0.25, 0.25, 'sine');
}
function noiseHit(t: number, vol: number, dur: number, freq: number) {
  const c = ctx!;
  const b = c.createBuffer(1, c.sampleRate * dur, c.sampleRate);
  const d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = b;
  const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = c.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  n.connect(f).connect(g).connect(sfxBus); n.start(t);
}

export type Sfx = 'spill' | 'same' | 'win' | 'lose' | 'undo' | 'click' | 'best';
// each ink colour has its own note so spills make little melodies
const NOTES = [65, 69, 72, 74, 77, 79, 81];
export function sfx(kind: Sfx, a = 0, gained = 0) {
  const c = ensure(); if (!c || !prefs.sfx) return;
  const t = c.currentTime + 0.005;
  switch (kind) {
    case 'spill': {
      // a drip, then a pluck per bit of ink soaked up
      tone(sfxBus, t, 1400, 0.05, 0.12, 'sine', 500);
      const m = NOTES[a % NOTES.length];
      const k = Math.min(4, 1 + Math.floor(gained / 6));
      for (let i = 0; i < k; i++) tine(sfxBus, t + 0.05 + i * 0.06, mtof(m + [0, 4, 7, 12][i]), 0.05);
      break;
    }
    case 'same': tone(sfxBus, t, 220, 0.05, 0.1, 'triangle', 180); break;
    case 'undo': tone(sfxBus, t, 600, 0.04, 0.12, 'sine', 1100); break;
    case 'win': [65, 69, 72, 77, 81, 84].forEach((m, i) => tine(sfxBus, t + i * 0.08, mtof(m), 0.07)); break;
    case 'lose': [72, 69, 65, 60].forEach((m, i) => tone(sfxBus, t + i * 0.15, mtof(m), 0.06, 0.35, 'triangle')); break;
    case 'best': [77, 81, 84, 89].forEach((m, i) => tine(sfxBus, t + 0.6 + i * 0.1, mtof(m), 0.07)); break;
    case 'click': tine(sfxBus, t, mtof(84), 0.04); break;
  }
}

// ---- music: 4/4 at 80 BPM, eighth notes, F major ----
let timer = 0, step = 0, next = 0;
const E8 = 60 / 80 / 2;
// F – Dm – Bb – C
const CH = [[53, 57, 60, 64], [50, 53, 57, 60], [46, 50, 53, 57], [48, 52, 55, 58]];
const UP = [0, 1, 2, 3, 2, 1, 2, 3];
const MEL = [[77, -1, 76, 74, 72, -1, -1, -1], [74, -1, 72, 69, 69, -1, -1, -1], [70, -1, 72, 74, 77, -1, 74, -1], [72, -1, -1, -1, -1, -1, -1, -1]];
function scheduleStep(t: number, s: number) {
  const bar = Math.floor(s / 8) % 4, pos = s % 8, cyc = Math.floor(s / 32);
  const ch = CH[bar];
  tine(musicBus, t, mtof(ch[UP[pos]] + 12), pos === 0 ? 0.03 : 0.018);
  if (pos === 0) { tone(musicBus, t, mtof(ch[0] - 12), 0.06, E8 * 7, 'sine'); tone(musicBus, t, mtof(ch[2]), 0.012, E8 * 8, 'triangle'); }
  const n = MEL[bar][pos];
  if (cyc % 2 === 1 && n > 0) tone(musicBus, t, mtof(n), 0.03, E8 * 2.5, 'sine');
}
function startMusic() {
  const c = ctx!;
  next = c.currentTime + 0.1;
  timer = window.setInterval(() => {
    if (c.state !== 'running') return;
    while (next < c.currentTime + 0.25) { scheduleStep(next, step++); next += E8; }
  }, 40);
}
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend(); else { ctx.resume(); next = ctx.currentTime + 0.1; }
});
