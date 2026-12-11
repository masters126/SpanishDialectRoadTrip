// Small DOM helpers. All content text goes through textContent (never innerHTML),
// so the JSON files can't inject markup. The only formatting allowed in content
// is *asterisks* for italics.

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  append(el, children);
  return el;
}

function append(el, children) {
  for (const c of children.flat(Infinity)) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
}

// "Se dice *vosotros* aquí" -> text nodes + <em>.
export function fmt(text) {
  const frag = document.createDocumentFragment();
  if (!text) return frag;
  String(text).split(/(\*[^*]+\*)/g).forEach((part) => {
    if (/^\*[^*]+\*$/.test(part)) frag.append(h('em', {}, part.slice(1, -1)));
    else if (part) frag.append(document.createTextNode(part));
  });
  return frag;
}

// Spanish text, plus the English version underneath when English help is on.
export function bi(tag, es, en, settings, attrs = {}) {
  const wrap = h(tag, attrs, fmt(es));
  if (settings.english && en) {
    return [wrap, h(tag === 'span' ? 'span' : 'p', { class: 'en' }, fmt(en))];
  }
  return wrap;
}

export function mount(...nodes) {
  const app = document.getElementById('app');
  app.replaceChildren(...nodes.flat(Infinity).filter(Boolean));
  window.scrollTo(0, 0);
  app.focus({ preventScroll: true });
}

export function shuffle(arr) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
