// Checks for the v3+ content format (game.json, conversations.json, radio.json, lavoz.json).
export function validateV3(read, errors, warnings) {
  const G = read('game.json');
  const convs = read('conversations.json')?.conversations || [];
  const radio = read('radio.json');
  const voz = read('lavoz.json');
  const features = read('features.json')?.features || [];
  if (!G || !radio || !voz) return { count: 0, unreviewed: 0 };
  const featureIds = new Set(features.map((f) => f.id));
  const norm = (w) => w.toLowerCase().replace(/^[¿¡«"(]+|[?!.,;:»")]+$/g, '');
  const tokens = (t) => t.split(/\s+/).map(norm);
  const chars = G.characters || {};
  const speaker = (where, name) => { if (!chars[name]) warnings.push(`${where}: speaker "${name}" has no avatar in game.json characters`); };
  let unreviewed = [G, radio, voz].filter((x) => x.reviewed === false).length;

  // Towns -> conversations
  const convIds = new Set(convs.map((c) => c.id));
  for (const t of G.towns) for (const id of t.conversations) if (!convIds.has(id)) errors.push(`game.json town "${t.id}": unknown conversation "${id}"`);

  // Conversation graphs
  for (const c of convs) {
    if (c.reviewed === false) unreviewed++;
    const where = `conversations.json "${c.id}"`;
    if (!c.nodes[c.start]) { errors.push(`${where}: start node "${c.start}" missing`); continue; }
    speaker(where, c.partner);
    const reach = new Set();
    const visit = (id, path) => {
      const n = c.nodes[id];
      if (!n) { errors.push(`${where}: link to missing node "${id}"`); return; }
      if (path.includes(id)) { errors.push(`${where}: loop through "${id}"`); return; }
      reach.add(id);
      const nexts = n.type === 'talk' ? n.choices.map((ch) => ch.next) : n.type === 'end' ? [] : [n.next];
      if (n.type !== 'end' && !nexts.length) errors.push(`${where}: node "${id}" leads nowhere`);
      for (const nx of nexts) visit(nx, [...path, id]);
    };
    visit(c.start, []);
    for (const id of Object.keys(c.nodes)) if (!reach.has(id)) warnings.push(`${where}: node "${id}" is unreachable`);
    for (const [id, n] of Object.entries(c.nodes)) {
      for (const l of [...(n.lines || []), ...(n.line ? [n.line] : []), ...((n.choices || []).flatMap((ch) => ch.reply || []))]) speaker(where, l.speaker);
      if (n.type === 'listen') {
        const toks = tokens(n.line.text);
        for (const t of n.targets) if (!toks.includes(norm(t))) errors.push(`${where} node "${id}": target "${t}" is not a word of the line`);
        if (n.feature && !featureIds.has(n.feature)) errors.push(`${where} node "${id}": unknown feature "${n.feature}"`);
      }
      if (n.type === 'talk') {
        if (!n.choices?.length) errors.push(`${where} node "${id}": talk without choices`);
        if (!n.choices.some((ch) => ch.trust > 0)) warnings.push(`${where} node "${id}": no choice raises trust`);
      }
    }
  }

  // Radio
  const stations = new Set(G.stations.map((s) => s.id));
  const rIds = new Set();
  for (const r of radio.callers) {
    if (rIds.has(r.id)) errors.push(`radio.json: duplicate id "${r.id}"`);
    rIds.add(r.id);
    if (!stations.has(r.answer)) errors.push(`radio.json "${r.id}": unknown station "${r.answer}"`);
    if (!r.why_es) errors.push(`radio.json "${r.id}": missing why_es`);
  }
  if (radio.callers.length < G.radioCallers * G.towns.length) warnings.push('radio.json: fewer callers than one full playthrough needs (callers will repeat)');

  // La Voz
  const ev = new Map(voz.evidence.map((e) => [e.id, e]));
  const homes = G.towns.map((t) => t.home);
  for (const home of homes) {
    const calls = voz.calls[home];
    if (!calls || calls.length !== G.towns.length) { errors.push(`lavoz.json: hometown "${home}" needs ${G.towns.length} calls`); continue; }
    const diag = new Set();
    calls.forEach((call, k) => {
      const where = `lavoz.json ${home} night ${k + 1}`;
      const toks = tokens(call.text);
      for (const [tok, id] of Object.entries(call.clues)) {
        if (!toks.includes(norm(tok))) errors.push(`${where}: clue word "${tok}" is not in the text`);
        if (!ev.has(id)) { errors.push(`${where}: unknown evidence "${id}"`); continue; }
        const e = ev.get(id);
        if (!e.points.includes(home)) errors.push(`${where}: evidence "${id}" does not point to ${home}`);
        if (e.points.length === 1) diag.add(id);
      }
      for (const tok of Object.keys(call.decoys || {})) if (!toks.includes(norm(tok))) errors.push(`${where}: decoy word "${tok}" is not in the text`);
    });
    if (diag.size < 2) errors.push(`lavoz.json: hometown "${home}" has fewer than 2 diagnostic clues (${[...diag].join(', ')})`);
    if (!voz.reveal[home]) errors.push(`lavoz.json: missing reveal for "${home}"`);
    else voz.reveal[home].forEach((l) => speaker('lavoz.json reveal', l.speaker));
  }
  for (const e of voz.evidence) for (const p of e.points) if (!homes.includes(p)) errors.push(`lavoz.json evidence "${e.id}": unknown place "${p}"`);

  return { count: convs.length, unreviewed, features: features.length };
}
