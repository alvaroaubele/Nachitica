// Soft synthesised sounds in one pentatonic key, so overlapping sounds stay pleasant.
let ctx;
let out;
const TUNES = {
  tap: [[392, 0, 0.09, 0.3]],
  sent: [[392, 0, 0.14, 0.5], [523, 0.09, 0.22, 0.5]],
  coin: [[784, 0, 0.12, 0.4], [1047, 0.07, 0.3, 0.4]],
  reward: [[392, 0, 0.2, 0.5], [523, 0.1, 0.2, 0.5], [659, 0.2, 0.25, 0.5], [784, 0.32, 0.5, 0.55]],
  level: [[523, 0, 0.25, 0.5], [659, 0.12, 0.25, 0.5], [784, 0.24, 0.25, 0.5], [1047, 0.36, 0.7, 0.55]],
  no: [[262, 0, 0.12, 0.4], [220, 0.1, 0.18, 0.4]],
};

function start() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return false;
  if (!ctx) {
    ctx = new Audio();
    const soft = ctx.createBiquadFilter();
    soft.type = 'lowpass';
    soft.frequency.value = 3200;
    const limit = ctx.createDynamicsCompressor();
    out = ctx.createGain();
    out.gain.value = 0.32;
    out.connect(soft).connect(limit).connect(ctx.destination);
  }
  ctx.resume?.();
  return true;
}

function note(freq, delay, length, level, type = 'sine') {
  const at = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(level, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + length + 0.02);
}

// A dull clay "thup", slightly different every time.
function thup(pitch) {
  const at = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const base = pitch * (0.94 + Math.random() * 0.12);
  osc.frequency.setValueAtTime(base * 1.7, at);
  osc.frequency.exponentialRampToValueAtTime(base, at + 0.07);
  gain.gain.setValueAtTime(0.9, at);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.13);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + 0.14);
}

export function play(name, enabled) {
  if (!enabled || !start()) return;
  if (name === 'place') { thup(150); return; }
  if (name === 'take') { thup(230); return; }
  for (const [freq, delay, length, level] of TUNES[name] || []) {
    note(freq, delay, length, level);
    note(freq * 2, delay, length * 0.6, level * 0.18, 'triangle');
  }
}

export function speak(text, lang) {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(text), { rate: 0.9, lang }));
}
