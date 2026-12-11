// Runs one encounter: setting → dialogue (revealed line by line) → question → feedback.
import { h, fmt, bi, mount, shuffle } from './ui.js';
import { sfx, confetti, floatText, shake, vibrate, wait } from './fx.js';

// UI state for the encounter on screen, so re-rendering it (e.g. after the
// EN toggle) keeps answers already tried, option order and the reveal.
let session = null;
let renderToken = 0;

function sessionFor(enc) {
  if (!session || session.id !== enc.id) {
    session = {
      id: enc.id,
      order: shuffle(enc.question.options.map((_, i) => i)),
      wrong: new Set(),
      struck: new Set(),
      solved: false,
      revealed: false,
      result: null,
    };
  }
  return session;
}

export function clearSession() { session = null; }

function avatarFor(name, characters) {
  return characters?.[name] || '🙂';
}

function renderLine(line, settings, characters) {
  const me = line.speaker === 'Tú';
  return h('div', { class: 'line' + (me ? ' me' : '') },
    h('div', { class: 'avatar', 'aria-hidden': 'true' }, avatarFor(line.speaker, characters)),
    h('div', { class: 'bubble' },
      h('span', { class: 'who' }, line.speaker),
      h('span', { class: 'say' }, fmt(line.text)),
      line.hint ? h('div', { class: 'hint' }, '👂 ', fmt(line.hint)) : null,
      settings.ipa && line.ipa ? h('div', { class: 'ipa' }, line.ipa) : null,
      settings.english && line.en ? h('div', { class: 'en' }, fmt(line.en)) : null,
    ),
  );
}

const typing = (avatar) => h('div', { class: 'line typing-line' },
  h('div', { class: 'avatar', 'aria-hidden': 'true' }, avatar),
  h('div', { class: 'bubble typing', 'aria-label': 'escribiendo' }, h('i'), h('i'), h('i')));

function starsText(n) { return '★'.repeat(n) + '☆'.repeat(3 - n); }

/**
 * ctx: { state, features, settings, characters }
 * opts: {
 *   region, encounter, number, total, preview,
 *   pistas(): number of pocket guides left
 *   usePista(): consume one, returns true if it worked
 *   onWrong(misses): { cost, out, insured }
 *   onRight(misses): { reward, streak, stars, bonus }
 *   onContinue(), onCallHome()
 * }
 */
export function renderEncounter(ctx, opts) {
  const token = ++renderToken;
  const { encounter: enc, region } = opts;
  const s = ctx.settings;
  const ses = sessionFor(enc);
  const q = enc.question;

  const feedbackBox = h('div', { 'aria-live': 'polite' });
  const optionButtons = [];

  const header = [
    h('div', { class: 'enc-head' },
      h('span', { class: 'muted' }, `${region.emoji} ${enc.place || region.place_es}`),
      h('span', { class: 'pips', 'aria-label': `Encuentro ${opts.number} de ${opts.total}` },
        Array.from({ length: opts.total }, (_, i) =>
          h('i', { class: i < opts.number - 1 ? 'done' : i === opts.number - 1 ? 'now' : '' }))),
    ),
    opts.preview ? h('p', { class: 'muted' }, '🔍 vista previa', enc.reviewed === false ? ' · ⚠️ sin revisar' : '') : null,
    h('h2', {}, fmt(enc.title)),
    bi('p', enc.setting_es, enc.setting_en, s, { class: 'scene-setting' }),
  ];

  const chat = h('div', { class: 'chat' });
  const skipBtn = h('button', { class: 'skip', type: 'button' }, 'Saltar ⏩');

  const optionsEl = h('div', { class: 'options' });
  for (const idx of ses.order) {
    const opt = q.options[idx];
    const btn = h('button', { class: 'option', type: 'button', onclick: () => choose(idx) }, fmt(opt.text));
    if (s.english && opt.en) btn.append(h('div', { class: 'en' }, fmt(opt.en)));
    optionButtons[idx] = btn;
    optionsEl.append(btn);
  }

  const pistaBtn = h('button', { class: 'powerup', type: 'button', onclick: usePista });
  function updatePista() {
    const n = opts.preview ? 0 : opts.pistas();
    const remainingWrong = q.options.filter((o, i) => !o.correct && !ses.wrong.has(i) && !ses.struck.has(i)).length;
    pistaBtn.hidden = ses.solved || n <= 0 || remainingWrong <= 1;
    pistaBtn.replaceChildren(`🧭 Usar guía de bolsillo (${n})`);
  }

  const questionCard = h('section', { class: 'card question' },
    h('div', { class: 'q-type' }, { respond: '💬 Responde', interpret: '🤔 ¿Qué quiere decir?', identify: '🔎 Identifica el rasgo' }[q.type] || ''),
    bi('h3', q.prompt_es, q.prompt_en, s),
    optionsEl,
    pistaBtn,
  );

  function lockAll() { optionButtons.forEach((b) => { if (b) b.disabled = true; }); }

  function react(emoji) {
    const bubbles = chat.querySelectorAll('.line:not(.me) .bubble');
    const last = bubbles[bubbles.length - 1];
    if (!last) return;
    last.querySelector('.reaction')?.remove();
    last.append(h('span', { class: 'reaction', 'aria-hidden': 'true' }, emoji));
  }

  function usePista() {
    if (ses.solved || !opts.usePista()) return;
    const candidates = q.options.map((o, i) => i).filter((i) => !q.options[i].correct && !ses.wrong.has(i) && !ses.struck.has(i));
    const idx = candidates[Math.floor(Math.random() * candidates.length)];
    ses.struck.add(idx);
    optionButtons[idx].classList.add('struck');
    optionButtons[idx].disabled = true;
    sfx.pop();
    updatePista();
  }

  function showWrong(idx, res, animate) {
    const opt = q.options[idx];
    const btn = optionButtons[idx];
    btn.classList.add('wrong');
    btn.disabled = true;
    if (animate) {
      shake(btn); sfx.wrong(); vibrate(80);
      react('🤨');
      if (!opts.preview) {
        floatText(btn, res.insured ? '🛟 ¡Seguro!' : `−${res.cost} 💰`, res.insured ? 'good' : 'bad');
      }
    }
    const box = h('div', { class: 'card feedback bad pop-in' },
      h('strong', {}, '✗ No del todo. '),
      bi('span', opt.feedback_es, opt.feedback_en, s),
      !opts.preview ? h('p', { class: 'muted' }, res.insured
        ? '🛟 Tu seguro de viaje cubre este error: no pierdes dinero ni racha.'
        : `−${res.cost} 💰 · la racha vuelve a 0`) : null,
    );
    if (res.out) {
      lockAll();
      box.append(
        h('p', {}, h('strong', {}, '¡Te has quedado sin dinero!')),
        h('button', { class: 'btn', type: 'button', onclick: opts.onCallHome }, '📞 Llamar a casa'),
      );
    }
    feedbackBox.replaceChildren(box);
    updatePista();
  }

  function showRight(idx, res, animate) {
    const opt = q.options[idx];
    optionButtons[idx].classList.add('right');
    lockAll();
    if (animate) {
      sfx.right(); vibrate(30);
      confetti(res && res.stars === 3 ? 28 : 12);
      react(res && res.stars === 3 ? '🤩' : '😄');
      if (res && !opts.preview) setTimeout(() => { floatText(optionButtons[idx], `+${res.reward} 💰`, 'good'); sfx.coin(); }, 250);
    } else {
      react('😄');
    }
    const names = (enc.features || [])
      .map((id) => ctx.features.find((f) => f.id === id))
      .filter(Boolean);
    feedbackBox.replaceChildren(h('div', { class: 'card feedback good pop-in' },
      res && !opts.preview ? h('div', { class: 'reward-row' },
        h('span', { class: 'stars', 'aria-label': `${res.stars} de 3 estrellas` }, starsText(res.stars)),
        h('span', {}, `+${res.reward} 💰`),
        res.streak >= 2 ? h('span', { class: 'streak-chip' }, `🔥 racha ×${res.streak}`) : null,
      ) : null,
      h('strong', {}, '✓ ¡Eso es! '),
      bi('span', opt.feedback_es, opt.feedback_en, s),
      enc.explanation_es ? h('hr') : null,
      enc.explanation_es ? bi('p', enc.explanation_es, enc.explanation_en, s) : null,
      names.length ? h('div', { class: 'unlock' }, '📓 Nuevo en tu cuaderno: ',
        names.map((f, i) => [i ? ', ' : '', h('strong', {}, f.name_es)])) : null,
      h('button', { class: 'btn', type: 'button', onclick: () => { sfx.tap(); opts.onContinue(); } }, 'Continuar →'),
    ));
    updatePista();
  }

  function choose(idx) {
    if (ses.solved) return;
    const opt = q.options[idx];
    if (opt.correct) {
      ses.solved = true;
      ses.result = opts.onRight(ses.wrong.size);
      showRight(idx, ses.result, true);
    } else {
      ses.wrong.add(idx);
      const res = opts.onWrong(ses.wrong.size);
      ses.lastWrong = { idx, res };
      showWrong(idx, res, true);
    }
    setTimeout(() => feedbackBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
  }

  mount(header, chat, skipBtn, questionCard, feedbackBox);

  // Restore state after a re-render.
  for (const idx of ses.wrong) { optionButtons[idx].classList.add('wrong'); optionButtons[idx].disabled = true; }
  for (const idx of ses.struck) { optionButtons[idx].classList.add('struck'); optionButtons[idx].disabled = true; }
  updatePista();

  const showAll = () => {
    chat.replaceChildren(...enc.lines.map((l) => renderLine(l, s, ctx.characters)));
    questionCard.hidden = false;
    skipBtn.hidden = true;
    ses.revealed = true;
    if (ses.solved) {
      showRight(q.options.findIndex((o) => o.correct), ses.result, false);
    } else if (ses.lastWrong) {
      showWrong(ses.lastWrong.idx, ses.lastWrong.res, false);
    }
  };

  if (ses.revealed) { showAll(); return; }

  // Reveal the dialogue line by line, like a chat.
  questionCard.hidden = true;
  let skipped = false;
  skipBtn.onclick = () => { skipped = true; showAll(); };
  (async () => {
    await wait(250);
    for (const line of enc.lines) {
      if (skipped || token !== renderToken) return;
      const t = typing(avatarFor(line.speaker, ctx.characters));
      chat.append(t);
      await wait(Math.min(1400, 450 + line.text.length * 12));
      if (skipped || token !== renderToken) return;
      t.replaceWith(renderLine(line, s, ctx.characters));
      sfx.pop();
      await wait(300);
    }
    if (skipped || token !== renderToken) return;
    ses.revealed = true;
    skipBtn.hidden = true;
    questionCard.hidden = false;
    questionCard.classList.add('pop-in');
  })();
}
