// Timed minigames. Each one calls onFinish({ score, total, misses }) when it ends.
import { h, fmt, mount, shuffle } from './ui.js';
import { sfx, confetti, floatText, shake, vibrate } from './fx.js';

let activeTimer = null;
export function stopMinigame() { if (activeTimer) { clearInterval(activeTimer); activeTimer = null; } }

function timerBar(seconds) {
  const fill = h('i');
  const label = h('span', { class: 'timer-label' }, `⏱️ ${seconds}s`);
  return { el: h('div', { class: 'timer' }, h('span', { class: 'timer-bar' }, fill), label), fill, label };
}

function startTimer(seconds, tb, onTick, onEnd) {
  stopMinigame();
  let left = seconds * 10; // tenths
  const total = left;
  activeTimer = setInterval(() => {
    left -= 1;
    tb.fill.style.width = `${(left / total) * 100}%`;
    tb.label.textContent = `⏱️ ${Math.ceil(left / 10)}s`;
    tb.el.classList.toggle('low', left <= 100);
    if (left % 10 === 0 && left <= 50 && left > 0) onTick?.();
    if (left <= 0) { stopMinigame(); onEnd(); }
  }, 100);
  return {
    penalty(sec) { left = Math.max(1, left - sec * 10); },
    left() { return Math.ceil(left / 10); },
  };
}

/** Sorting game: an item appears, tap the right category. */
export function runSort(game, settings, { onFinish, endless = false }) {
  let pool = shuffle(game.items);
  const rounds = endless ? Infinity : Math.min(game.rounds || pool.length, pool.length);
  let i = 0, score = 0, combo = 0, done = false;
  const misses = [];

  const tb = timerBar(game.seconds);
  const scoreEl = h('span', { class: 'mg-score' }, '0');
  const comboEl = h('span', { class: 'combo' });
  const card = h('div', { class: 'mg-card' });
  const flash = h('div', { class: 'mg-flash', 'aria-live': 'polite' });
  const buttons = h('div', { class: 'mg-buttons' + (game.categories.length > 2 ? ' three' : '') },
    game.categories.map((c) => h('button', { class: 'mg-btn', type: 'button', onclick: (e) => answer(c.id, e.currentTarget) },
      h('strong', {}, c.label), c.sub_es ? h('small', {}, fmt(c.sub_es)) : null)));

  mount(
    h('div', { class: 'mg-head' }, h('h2', {}, `${game.emoji} ${game.title_es}`)),
    tb.el,
    h('div', { class: 'mg-status' }, h('span', {}, '✓ ', scoreEl, endless ? '' : ` / ${rounds}`), comboEl),
    card, buttons, flash,
  );

  function next() {
    if (i >= rounds) return end();
    if (endless && i > 0 && i % pool.length === 0) pool = shuffle(game.items);
    const item = pool[i % pool.length];
    card.replaceChildren(h('div', { class: 'mg-item pop-in' }, fmt(item.text)));
  }

  function answer(cat, btn) {
    if (done) return;
    const item = pool[i % pool.length];
    if (cat === item.answer) {
      score++; combo++;
      scoreEl.textContent = String(score);
      sfx.right();
      floatText(btn, combo >= 3 ? `🔥×${combo}` : '+1', 'good');
      if (combo >= 5 && combo % 5 === 0) confetti(8);
      flash.replaceChildren();
    } else {
      combo = 0;
      misses.push(item);
      sfx.wrong(); vibrate(60); shake(card);
      tm.penalty(2);
      const right = game.categories.find((c) => c.id === item.answer);
      flash.replaceChildren(h('div', { class: 'card feedback bad pop-in' },
        h('strong', {}, '✗ '), fmt(item.text), ' → ', h('strong', {}, right.label), ' ',
        item.ipa ? h('span', { class: 'ipa' }, item.ipa) : null,
        item.why_es ? h('div', {}, fmt(item.why_es)) : null,
        settings.english && item.why_en ? h('div', { class: 'en' }, fmt(item.why_en)) : null,
        h('div', { class: 'muted' }, '−2 s'),
      ));
    }
    comboEl.textContent = combo >= 2 ? `🔥 combo ×${combo}` : '';
    i++;
    next();
  }

  function end() {
    if (done) return;
    done = true;
    stopMinigame();
    onFinish({ score, total: endless ? i : rounds, misses });
  }

  const tm = startTimer(game.seconds, tb, () => sfx.tick(), end);
  next();
}

/** Matching game: tap a word on the left, then its partner on the right. */
export function runMatch(game, settings, { onFinish }) {
  const pairs = shuffle(game.pairs).slice(0, game.pairsPerRound || 6);
  const left = shuffle(pairs.map((p, i) => ({ i, text: p.left })));
  const right = shuffle(pairs.map((p, i) => ({ i, text: p.right })));
  let selected = null, matched = 0, done = false, mistakes = 0;
  const misses = [];

  const tb = timerBar(game.seconds);
  const status = h('div', { class: 'mg-status' }, h('span', {}, `✓ 0 / ${pairs.length}`));
  const flash = h('div', { class: 'mg-flash', 'aria-live': 'polite' });

  const mk = (side) => (w) => {
    const b = h('button', { class: 'match-btn', type: 'button', 'data-i': w.i, 'data-side': side }, w.text);
    b.onclick = () => pick(b, side, w.i);
    return b;
  };
  const colL = h('div', { class: 'match-col' }, h('div', { class: 'match-label' }, game.left_label), left.map(mk('L')));
  const colR = h('div', { class: 'match-col' }, h('div', { class: 'match-label' }, game.right_label), right.map(mk('R')));

  mount(
    h('div', { class: 'mg-head' }, h('h2', {}, `${game.emoji} ${game.title_es}`)),
    tb.el, status,
    h('div', { class: 'match-grid' }, colL, colR),
    flash,
  );

  function pick(btn, side, i) {
    if (done || btn.classList.contains('matched')) return;
    sfx.tap();
    if (!selected || selected.side === side) {
      if (selected) selected.btn.classList.remove('selected');
      selected = { btn, side, i };
      btn.classList.add('selected');
      return;
    }
    const other = selected;
    selected = null;
    other.btn.classList.remove('selected');
    if (other.i === i) {
      matched++;
      [btn, other.btn].forEach((b) => { b.classList.add('matched'); b.disabled = true; });
      sfx.right();
      floatText(btn, '✓', 'good');
      status.firstChild.textContent = `✓ ${matched} / ${pairs.length}`;
      const p = pairs[i];
      flash.replaceChildren(h('div', { class: 'muted pop-in' }, `${p.left} = ${p.right}`, settings.english && p.en ? ` (${p.en})` : ''));
      if (matched === pairs.length) end();
    } else {
      mistakes++;
      if (!misses.includes(pairs[other.i])) misses.push(pairs[other.i]);
      sfx.wrong(); vibrate(60);
      [btn, other.btn].forEach((b) => { b.classList.add('nope'); shake(b); setTimeout(() => b.classList.remove('nope'), 500); });
      tm.penalty(3);
      floatText(btn, '−3 s', 'bad');
    }
  }

  function end() {
    if (done) return;
    done = true;
    const timeLeft = tm.left();
    stopMinigame();
    // Score: matched pairs, plus a time bonus when all are matched.
    onFinish({ score: matched, total: pairs.length, misses, timeLeft, mistakes, pairs });
  }

  const tm = startTimer(game.seconds, tb, () => sfx.tick(), end);
}
