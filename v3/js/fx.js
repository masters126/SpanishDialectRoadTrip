// "Juice": synthesized sound effects, confetti, floating numbers, toasts.
// No asset files: sounds are generated with the Web Audio API.

let audioCtx = null;
let soundOn = true;
export function setSound(on) { soundOn = on; }

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function ctx() {
  if (!audioCtx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    audioCtx = new AC();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function tone(freq, start, dur, { type = 'sine', vol = 0.15, slideTo = null } = {}) {
  const ac = ctx();
  if (!ac) return;
  const t = ac.currentTime + start;
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(ac.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export const sfx = {
  right() { if (!soundOn) return; tone(660, 0, 0.12, { type: 'triangle' }); tone(880, 0.09, 0.18, { type: 'triangle' }); },
  wrong() { if (!soundOn) return; tone(220, 0, 0.22, { type: 'sawtooth', vol: 0.07, slideTo: 150 }); },
  coin() { if (!soundOn) return; tone(988, 0, 0.07, { type: 'square', vol: 0.05 }); tone(1319, 0.06, 0.16, { type: 'square', vol: 0.05 }); },
  tap() { if (!soundOn) return; tone(520, 0, 0.05, { type: 'triangle', vol: 0.06 }); },
  pop() { if (!soundOn) return; tone(380, 0, 0.06, { type: 'sine', vol: 0.06, slideTo: 620 }); },
  stamp() { if (!soundOn) return; tone(110, 0, 0.18, { type: 'square', vol: 0.12, slideTo: 60 }); },
  fanfare() {
    if (!soundOn) return;
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.25, { type: 'triangle', vol: 0.12 }));
  },
  vroom() { if (!soundOn) return; tone(90, 0, 0.9, { type: 'sawtooth', vol: 0.05, slideTo: 240 }); },
  tick() { if (!soundOn) return; tone(1200, 0, 0.03, { type: 'square', vol: 0.03 }); },
};

export function vibrate(ms) { try { navigator.vibrate?.(ms); } catch { /* ignore */ } }

const CONFETTI = ['🎉', '✨', '⭐', '💛', '🧡', '💚', '💙'];
export function confetti(count = 24, emojis = CONFETTI) {
  if (reducedMotion()) return;
  const layer = document.createElement('div');
  layer.className = 'confetti';
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < count; i++) {
    const s = document.createElement('span');
    s.textContent = emojis[i % emojis.length];
    s.style.left = Math.random() * 100 + 'vw';
    s.style.setProperty('--dx', (Math.random() * 120 - 60) + 'px');
    s.style.setProperty('--rot', (Math.random() * 720 - 360) + 'deg');
    s.style.animationDelay = Math.random() * 0.25 + 's';
    s.style.fontSize = 14 + Math.random() * 16 + 'px';
    layer.append(s);
  }
  document.body.append(layer);
  setTimeout(() => layer.remove(), 2200);
}

// Floating "+15 💰" text that rises from an element.
export function floatText(anchor, text, cls = '') {
  if (!anchor) return;
  const r = anchor.getBoundingClientRect();
  const el = document.createElement('div');
  el.className = 'float-text ' + cls;
  el.textContent = text;
  el.style.left = r.left + r.width / 2 + 'px';
  el.style.top = r.top + window.scrollY + 'px';
  el.setAttribute('aria-hidden', 'true');
  document.body.append(el);
  setTimeout(() => el.remove(), 1300);
}

export function shake(el) {
  if (!el || reducedMotion()) return;
  el.classList.remove('shake');
  void el.offsetWidth; // restart animation
  el.classList.add('shake');
}

let toastTimer = null;
export function toast(html) {
  let box = document.getElementById('toast');
  if (!box) {
    box = document.createElement('div');
    box.id = 'toast';
    box.setAttribute('role', 'status');
    document.body.append(box);
  }
  box.replaceChildren(...(Array.isArray(html) ? html : [html]));
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => box.classList.remove('show'), 3200);
}

// Animate a number from a to b inside el.
export function countUp(el, from, to, fmt = (n) => String(n)) {
  if (!el) return;
  if (reducedMotion() || from === to) { el.textContent = fmt(to); return; }
  const start = performance.now();
  const dur = 500;
  function step(now) {
    const p = Math.min(1, (now - start) / dur);
    el.textContent = fmt(Math.round(from + (to - from) * p));
    if (p < 1) requestAnimationFrame(step);
  }
  requestAnimationFrame(step);
}

export const wait = (ms) => new Promise((r) => setTimeout(r, reducedMotion() ? Math.min(ms, 60) : ms));

// Radio static: a short burst of filtered noise.
sfx.static = function staticNoise(dur = 0.6) {
  if (!soundOn) return;
  const ac = ctx();
  if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1800;
  const gain = ac.createGain();
  gain.gain.value = 0.06;
  src.connect(filter).connect(gain).connect(ac.destination);
  src.start();
};
