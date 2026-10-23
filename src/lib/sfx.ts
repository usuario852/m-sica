"use client";
/**
 * Sonidos cortos hechos en el momento (sin archivos) y vibración. Se pueden apagar en Ajustes.
 * El navegador solo deja sonar después de que la persona tocó algo; antes de eso no hace nada.
 */
const KEY = "musica-sound";
let ctx: AudioContext | null = null;

export function soundOn(): boolean {
  try { return localStorage.getItem(KEY) !== "off"; } catch { return true; }
}
export function setSound(on: boolean) {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch {}
}
function ac(): AudioContext | null {
  if (typeof window === "undefined" || !soundOn()) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  } catch { return null; }
}
function env(g: GainNode, peak: number, at: number, dur: number) {
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(peak, at + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
}
export const sfx = {
  click() { const c = ac(); if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = "square"; o.frequency.setValueAtTime(2200, t); o.frequency.exponentialRampToValueAtTime(900, t + 0.02); env(g, 0.04, t, 0.03); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.04); },
  kick() { const c = ac(); if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = "sine"; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.22); env(g, 0.6, t, 0.32); o.connect(g).connect(c.destination); o.start(t); o.stop(t + 0.34); },
  whoosh(d = 0.5) { const c = ac(); if (!c) return; const t = c.currentTime, len = Math.floor(c.sampleRate * d), b = c.createBuffer(1, len, c.sampleRate), x = b.getChannelData(0); for (let i = 0; i < len; i++) x[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; const f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 0.9; f.frequency.setValueAtTime(300, t); f.frequency.exponentialRampToValueAtTime(3200, t + d); const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.18, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f).connect(g).connect(c.destination); s.start(t); },
};
/** Tic afinado (regla, listas) y acorde de entrega. */
export function tick(freq = 1900, dur = 0.02, vol = 0.05) { const c = ac(); if (!c) return; const t = c.currentTime, o = c.createOscillator(), g = c.createGain(); o.type = "triangle"; o.frequency.value = freq; g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g).connect(c.destination); o.start(t); o.stop(t + dur + 0.01); }
export function chord() { [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tick(f, 0.35, 0.05), i * 70)); }
export function buzz(ms: number | number[] = 6) { if (!soundOn()) return; try { navigator.vibrate?.(ms); } catch {} }
