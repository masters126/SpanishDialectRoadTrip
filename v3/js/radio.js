// Radio call-in segment: callers phone in, you tune to where they're from.
import { h, fmt, bi } from './ui.js';
import { sfx, confetti, floatText, shake, vibrate, wait } from './fx.js';

/**
 * opts: { callers, stations, settings, startIndex, streakBonusAt,
 *         onAnswer(caller, right, bonus) -> void, onDone() }
 */
export function runRadio(root, opts) {
  const { callers, stations, settings } = opts;
  let i = opts.startIndex || 0;
  let streak = opts.streak || 0;

  const freq = h('div', { class: 'radio-display' }, '📻 98.7 FM · ', h('strong', {}, 'Radio Medianoche'));
  const pips = h('div', { class: 'pips' });
  const callBox = h('div', { class: 'call' });
  const dial = h('div', { class: 'dial' });
  const out = h('div', { 'aria-live': 'polite' });
  root.append(h('div', { class: 'radio' }, freq, pips), callBox, dial, out);

  function drawPips() {
    pips.replaceChildren(...callers.map((_, k) => h('i', { class: k < i ? 'done' : k === i ? 'now' : '' })));
  }

  async function next() {
    drawPips();
    out.replaceChildren();
    if (i >= callers.length) return opts.onDone();
    const c = callers[i];
    callBox.replaceChildren(h('div', { class: 'line' },
      h('div', { class: 'avatar ringing', 'aria-hidden': 'true' }, '📞'),
      h('div', { class: 'bubble typing' }, h('i'), h('i'), h('i'))));
    sfx.static(0.35);
    await wait(700);
    callBox.replaceChildren(h('div', { class: 'line' },
      h('div', { class: 'avatar', 'aria-hidden': 'true' }, '📞'),
      h('div', { class: 'bubble pop-in' },
        h('span', { class: 'who' }, `Oyente ${i + 1}`),
        h('span', { class: 'say' }, fmt(c.text)),
        c.hint ? h('div', { class: 'hint' }, '👂 ', fmt(c.hint)) : null)));
    dial.replaceChildren(
      h('div', { class: 'q-type' }, '🎛️ ¿Desde dónde llama?'),
      h('div', { class: 'stations' }, stations.map((s) => {
        const b = h('button', { class: 'station', type: 'button' }, h('span', { class: 'flag' }, s.flag), h('small', {}, s.label));
        b.onclick = () => answer(s.id, b);
        return b;
      })));
  }

  function answer(id, b) {
    const c = callers[i];
    const right = id === c.answer;
    dial.querySelectorAll('.station').forEach((x) => { x.disabled = true; });
    let bonus = 0;
    if (right) {
      streak++;
      if (streak > 0 && streak % opts.streakBonusAt === 0) bonus = 1;
      b.classList.add('hit');
      sfx.right(); sfx.coin(); vibrate(25);
      floatText(b, bonus ? '+2 ⛽ 🔥' : '+1 ⛽', 'good');
      if (bonus) confetti(14, ['⛽', '🔥', '✨']);
    } else {
      streak = 0;
      b.classList.add('miss');
      shake(b); sfx.wrong(); vibrate(60);
      dial.querySelectorAll('.station').forEach((x, k) => { if (opts.stations[k].id === c.answer) x.classList.add('hit'); });
    }
    opts.onAnswer(c, right, bonus, streak);
    i++;
    out.replaceChildren(h('div', { class: 'card feedback pop-in ' + (right ? 'good' : 'bad') },
      h('strong', {}, right ? '✓ ¡Bien sintonizado! ' : '✗ Era otra emisora. '),
      bi('span', c.why_es, c.why_en, settings),
      h('button', { class: 'btn', type: 'button', onclick: () => { sfx.tap(); next(); } },
        i >= callers.length ? 'Llegar a destino →' : 'Siguiente llamada →')));
  }

  next();
}
