// Conversation runner (branching nodes) and the "Escuchar" tap-the-word widget.
import { h, fmt, bi } from './ui.js';
import { sfx, confetti, floatText, shake, vibrate, wait } from './fx.js';

export const norm = (w) => w.toLowerCase().replace(/^[¿¡«"(]+|[?!.,;:»")]+$/g, '');

export function bubble(line, settings, characters) {
  const me = line.speaker === 'Tú';
  return h('div', { class: 'line' + (me ? ' me' : '') },
    h('div', { class: 'avatar', 'aria-hidden': 'true' }, characters[line.speaker] || '🙂'),
    h('div', { class: 'bubble' },
      h('span', { class: 'who' }, line.speaker),
      h('span', { class: 'say' }, fmt(line.text)),
      line.hint ? h('div', { class: 'hint' }, '👂 ', fmt(line.hint)) : null,
      settings.ipa && line.ipa ? h('div', { class: 'ipa' }, line.ipa) : null,
      settings.english && line.en ? h('div', { class: 'en' }, fmt(line.en)) : null,
    ));
}

const typingRow = (avatar) => h('div', { class: 'line' },
  h('div', { class: 'avatar', 'aria-hidden': 'true' }, avatar),
  h('div', { class: 'bubble typing', 'aria-label': 'escribiendo' }, h('i'), h('i'), h('i')));

// Reveal chat lines one by one (skippable via the returned controller).
export async function reveal(log, lines, settings, characters, fast) {
  for (const line of lines) {
    if (!fast()) {
      const t = typingRow(characters[line.speaker] || '🙂');
      log.append(t);
      t.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      await wait(Math.min(1200, 380 + line.text.length * 11));
      t.replaceWith(bubble(line, settings, characters));
      sfx.pop();
      await wait(220);
    } else {
      log.append(bubble(line, settings, characters));
    }
  }
}

/** "¿Por qué?" expander. */
export function whyBox(es, en, settings) {
  if (!es) return null;
  const body = h('div', { class: 'why-body', hidden: true }, bi('p', es, en, settings));
  const btn = h('button', { class: 'why-btn', type: 'button', 'aria-expanded': 'false', onclick: () => {
    body.hidden = !body.hidden;
    btn.setAttribute('aria-expanded', String(!body.hidden));
    sfx.tap();
  } }, '📓 ¿Por qué?');
  return h('div', { class: 'why' }, btn, body);
}

/**
 * Tap-the-word widget.
 * mode 'target': opts.targets = tokens; resolves when a target is tapped.
 * mode 'clues':  opts.clues = {token: id}, opts.decoys = {token: text}; opts.maxTaps taps.
 */
export function listenCard(opts) {
  const { line, settings } = opts;
  const tokens = line.text.split(/\s+/);
  let taps = 0, misses = 0, done = false;
  const tapped = new Set();
  const out = h('div', { class: 'listen-feedback', 'aria-live': 'polite' });
  const counter = opts.mode === 'clues' ? h('div', { class: 'tap-count' }) : null;
  const updateCounter = () => { if (counter) counter.textContent = `👆 ${opts.maxTaps - taps} toques`; };
  updateCounter();

  const words = h('div', { class: 'words' }, tokens.map((tok) => {
    const b = h('button', { class: 'word', type: 'button' }, tok);
    b.onclick = () => tap(tok, b);
    return b;
  }));

  function tap(tok, b) {
    if (done) return;
    const n = norm(tok);
    if (opts.mode === 'target') {
      if (opts.targets.map(norm).includes(n)) {
        done = true;
        b.classList.add('hit');
        words.querySelectorAll('.word').forEach((w) => { w.disabled = true; });
        sfx.right(); vibrate(25); confetti(10, ['✨', '👂', '⭐']);
        opts.onRight(misses, b);
      } else {
        misses++;
        b.classList.add('miss');
        b.disabled = true;
        shake(b); sfx.wrong(); vibrate(60);
        out.replaceChildren(h('div', { class: 'muted pop-in' }, misses >= 2 && opts.hint_es ? fmt(opts.hint_es) : '¡Casi! Escucha otra vez…'));
      }
      return;
    }
    // clues mode
    if (tapped.has(n)) return;
    tapped.add(n);
    taps++;
    updateCounter();
    b.disabled = true;
    const ev = opts.clues[n];
    if (ev) {
      b.classList.add('hit');
      sfx.right();
      floatText(b, '📌', 'good');
      opts.onClue(ev, b);
    } else {
      b.classList.add('miss');
      sfx.tap();
      out.replaceChildren(h('div', { class: 'muted pop-in' }, fmt(opts.decoys?.[n] || `*${tok}*: nada especial aquí.`)));
    }
    if (taps >= opts.maxTaps) {
      done = true;
      words.querySelectorAll('.word').forEach((w) => { w.disabled = true; });
      opts.onDone();
    }
  }

  return h('div', { class: 'card listen' },
    h('div', { class: 'q-type' }, '👂 Escuchar'),
    bi('h3', opts.prompt_es, opts.prompt_en, settings),
    h('div', { class: 'listen-speaker' }, h('span', { class: 'avatar' }, opts.avatar || '🙂'), words),
    line.hint ? h('div', { class: 'hint' }, '👂 ', fmt(line.hint)) : null,
    settings.english && line.en ? h('div', { class: 'en' }, fmt(line.en)) : null,
    counter, out);
}

/**
 * Runs a conversation from a node. Calls back to the game for state changes.
 * cb: { saveNode(id), trust(delta, anchor), unlock(featureId), favor(): favour|null, end() }
 */
export function runConversation(root, conv, startNode, ctx, cb) {
  const { settings, characters } = ctx;
  const log = h('div', { class: 'chat' });
  const stage = h('div', { class: 'stage' });
  let skip = false;
  const skipBtn = h('button', { class: 'skip', type: 'button', onclick: () => { skip = true; } }, 'Saltar ⏩');
  root.append(log, skipBtn, stage);
  const fast = () => skip;

  async function go(id) {
    const node = conv.nodes[id];
    cb.saveNode(id);
    stage.replaceChildren();
    if (node.type === 'say') {
      await reveal(log, node.lines, settings, characters, fast);
      return go(node.next);
    }
    if (node.type === 'listen') {
      const card = listenCard({
        mode: 'target', line: node.line, settings, avatar: characters[node.line.speaker],
        prompt_es: node.prompt_es, prompt_en: node.prompt_en, targets: node.targets, hint_es: node.hint_es,
        onRight(misses, b) {
          if (misses === 0) cb.trust(1, b);
          if (node.feature) cb.unlock(node.feature);
          card.append(h('div', { class: 'card feedback good pop-in' },
            h('strong', {}, '✓ '), bi('span', node.right_es, node.right_en, settings),
            whyBox(node.why_es, node.why_en, settings),
            node.feature ? h('div', { class: 'unlock' }, '📓 Nuevo en tu cuaderno') : null,
            h('button', { class: 'btn', type: 'button', onclick: () => { sfx.tap(); go(node.next); } }, 'Continuar →')));
          card.lastChild.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        },
      });
      stage.append(card);
      card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    if (node.type === 'talk') {
      if (node.lines) await reveal(log, node.lines, settings, characters, fast);
      const card = h('div', { class: 'card talk pop-in' },
        h('div', { class: 'q-type' }, '💬 Hablar'),
        bi('h3', node.prompt_es, node.prompt_en, settings),
        h('div', { class: 'options' }, node.choices.map((c) => {
          const b = h('button', { class: 'option', type: 'button' }, fmt(c.text),
            settings.english && c.en ? h('div', { class: 'en' }, fmt(c.en)) : null);
          b.onclick = async () => {
            sfx.tap();
            stage.replaceChildren();
            log.append(bubble({ speaker: 'Tú', text: c.text, en: c.en }, settings, characters));
            await wait(250);
            await reveal(log, c.reply, settings, characters, fast);
            const delta = c.trust || 0;
            if (delta) cb.trust(delta, log.lastChild);
            if (delta > 0) sfx.right(); else if (delta < 0) sfx.wrong();
            const note = h('div', { class: 'card note pop-in ' + (delta > 0 ? 'good' : delta < 0 ? 'bad' : '') },
              h('span', { class: 'note-trust' }, delta > 0 ? `💛 +${delta}` : delta < 0 ? `💔 ${delta}` : '🤷'),
              ' ', bi('span', c.note_es, c.note_en, settings),
              h('button', { class: 'btn', type: 'button', onclick: () => { sfx.tap(); go(c.next); } }, 'Continuar →'));
            stage.append(note);
            note.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          };
          return b;
        })));
      stage.append(card);
      card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    if (node.type === 'end') {
      await reveal(log, node.lines || [], settings, characters, fast);
      skipBtn.hidden = true;
      const favor = cb.favor();
      const box = h('div', { class: 'card pop-in end-card' });
      if (favor) {
        sfx.fanfare(); confetti(20, ['💛', '⛽', '✨']);
        box.append(h('div', { class: 'favor' },
          h('strong', {}, `💛 ¡${conv.partner} te hace un favor!`),
          bi('p', favor.text_es, favor.text_en, settings),
          favor.type === 'fuel' ? h('p', { class: 'reward-big' }, `+${favor.amount} ⛽`) : h('p', { class: 'muted' }, '📌 Guardado en tu pizarra.')));
      }
      box.append(h('button', { class: 'btn big', type: 'button', onclick: () => { sfx.tap(); cb.end(); } }, 'Seguir →'));
      stage.append(box);
      box.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
  go(startNode || conv.start);
}
