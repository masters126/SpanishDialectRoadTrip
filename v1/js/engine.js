// Runs one encounter: setting → dialogue → question → feedback.
import { h, fmt, bi, mount, shuffle } from './ui.js';

// UI state for the encounter on screen, so re-rendering it (e.g. after the
// EN toggle) keeps the answers already tried and the option order.
let session = null;

function sessionFor(enc) {
  if (!session || session.id !== enc.id) {
    session = {
      id: enc.id,
      order: shuffle(enc.question.options.map((_, i) => i)),
      wrong: new Set(),
      solved: false,
    };
  }
  return session;
}

export function clearSession() { session = null; }

function renderLine(line, settings) {
  const me = line.speaker === 'Tú';
  return h('div', { class: 'bubble' + (me ? ' me' : '') },
    h('span', { class: 'who' }, line.speaker),
    h('span', { class: 'say' }, fmt(line.text)),
    line.hint ? h('div', { class: 'hint' }, '👂 ', fmt(line.hint)) : null,
    settings.ipa && line.ipa ? h('div', { class: 'ipa' }, line.ipa) : null,
    settings.english && line.en ? h('div', { class: 'en' }, fmt(line.en)) : null,
  );
}

/**
 * ctx: { state, features, settings }
 * opts: {
 *   region, encounter, number, total,
 *   preview: boolean   – review mode: no budget, no saving
 *   onWrong(): returns true if the budget ran out
 *   onRight(): called once when solved (unlock + save)
 *   onContinue(): go on after a solved encounter
 *   onCallHome(): budget ran out
 * }
 */
export function renderEncounter(ctx, opts) {
  const { encounter: enc, region } = opts;
  const s = ctx.settings;
  const ses = sessionFor(enc);
  const q = enc.question;

  const feedbackBox = h('div', { 'aria-live': 'polite' });
  const optionButtons = [];

  const header = [
    h('p', { class: 'muted' }, `${region.emoji} ${enc.place || region.place_es} · ${opts.number}/${opts.total}`,
      opts.preview ? ' · 🔍 vista previa' : null,
      enc.reviewed === false && opts.preview ? ' · ⚠️ sin revisar' : null),
    h('h2', {}, fmt(enc.title)),
    bi('p', enc.setting_es, enc.setting_en, s, { class: 'scene-setting' }),
  ];

  const chat = h('div', { class: 'chat' }, enc.lines.map((l) => renderLine(l, s)));

  const optionsEl = h('div', { class: 'options' });
  for (const idx of ses.order) {
    const opt = q.options[idx];
    const btn = h('button', { class: 'option', type: 'button', onclick: () => choose(idx) }, fmt(opt.text));
    if (s.english && opt.en) btn.append(h('div', { class: 'en' }, fmt(opt.en)));
    optionButtons[idx] = btn;
    optionsEl.append(btn);
  }

  const questionCard = h('section', { class: 'card question' },
    bi('h3', q.prompt_es, q.prompt_en, s),
    optionsEl,
  );

  function lockAll() { optionButtons.forEach((b) => { if (b) b.disabled = true; }); }

  function showWrong(idx, outOfBudget) {
    const opt = q.options[idx];
    const btn = optionButtons[idx];
    btn.classList.add('wrong');
    btn.disabled = true;
    const box = h('div', { class: 'card feedback bad' },
      h('strong', {}, '✗ No del todo. '),
      bi('span', opt.feedback_es, opt.feedback_en, s),
      !opts.preview ? h('p', { class: 'muted' }, `−${ctx.cost} ${region.currency}`) : null,
    );
    if (outOfBudget) {
      lockAll();
      box.append(
        h('p', {}, h('strong', {}, '¡Te has quedado sin presupuesto!')),
        h('button', { class: 'btn', type: 'button', onclick: opts.onCallHome }, '📞 Llamar a casa'),
      );
    }
    feedbackBox.replaceChildren(box);
  }

  function showRight(idx) {
    const opt = q.options[idx];
    optionButtons[idx].classList.add('right');
    lockAll();
    const names = (enc.features || [])
      .map((id) => ctx.features.find((f) => f.id === id))
      .filter(Boolean);
    feedbackBox.replaceChildren(h('div', { class: 'card feedback good' },
      h('strong', {}, '✓ ¡Eso es! '),
      bi('span', opt.feedback_es, opt.feedback_en, s),
      enc.explanation_es ? h('hr') : null,
      enc.explanation_es ? bi('p', enc.explanation_es, enc.explanation_en, s) : null,
      names.length ? h('div', { class: 'unlock' }, '📓 En tu cuaderno: ',
        names.map((f, i) => [i ? ', ' : '', h('strong', {}, f.name_es)])) : null,
      h('button', { class: 'btn', type: 'button', onclick: opts.onContinue }, 'Continuar →'),
    ));
  }

  function choose(idx) {
    if (ses.solved) return;
    const opt = q.options[idx];
    if (opt.correct) {
      ses.solved = true;
      opts.onRight();
      showRight(idx);
    } else {
      ses.wrong.add(idx);
      const out = opts.onWrong();
      showWrong(idx, out);
    }
    feedbackBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }

  mount(header, chat, questionCard, feedbackBox);

  // Restore after a re-render.
  for (const idx of ses.wrong) {
    optionButtons[idx].classList.add('wrong');
    optionButtons[idx].disabled = true;
  }
  if (ses.solved) {
    const idx = q.options.findIndex((o) => o.correct);
    showRight(idx);
  } else if (!opts.preview && ctx.state.budget <= 0) {
    const last = [...ses.wrong].pop();
    if (last != null) showWrong(last, true);
  }
}
