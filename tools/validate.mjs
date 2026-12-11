#!/usr/bin/env node
// Checks a version's content files. Usage: node tools/validate.mjs [v1]
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const version = process.argv[2] || 'v1';
const dir = join(root, version, 'content');
const errors = [];
const warnings = [];

function read(file, optional = false) {
  if (optional && !existsSync(join(dir, file))) return null;
  try {
    return JSON.parse(readFileSync(join(dir, file), 'utf8'));
  } catch (e) {
    errors.push(`${file}: invalid JSON – ${e.message}`);
    return null;
  }
}

// v3+ uses a different content format.
if (existsSync(join(dir, 'game.json'))) {
  const { validateV3 } = await import('./validate-v3.mjs');
  const r = validateV3(read, errors, warnings);
  for (const w of warnings) console.log(`warning: ${w}`);
  for (const e of errors) console.log(`ERROR:   ${e}`);
  console.log(`\n${version}: ${r.features} features, ${r.count} conversations, ${r.unreviewed} content items with reviewed:false.`);
  console.log(errors.length ? `${errors.length} error(s).` : 'OK – no errors.');
  process.exit(errors.length ? 1 : 0);
}

const route = read('route.json');
const featuresFile = read('features.json');
if (!route || !featuresFile) finish();

const features = featuresFile.features;
const featureIds = new Set();
for (const f of features) {
  if (featureIds.has(f.id)) errors.push(`features.json: duplicate id "${f.id}"`);
  featureIds.add(f.id);
  for (const k of ['name_es', 'name_en', 'description_es', 'description_en']) {
    if (!f[k]) errors.push(`features.json "${f.id}": missing ${k}`);
  }
  for (const r of f.regions || []) {
    if (!route.regions.some((x) => x.id === r)) errors.push(`features.json "${f.id}": unknown region "${r}"`);
  }
}

const unlockedSomewhere = new Set();
const encounterIds = new Set();
let encounterCount = 0;
let unreviewed = features.filter((f) => f.reviewed === false).length;

for (const region of route.regions) {
  for (const id of region.features) {
    if (!featureIds.has(id)) errors.push(`route.json "${region.id}": unknown feature "${id}"`);
  }
  const data = read(region.file);
  if (!data) continue;
  for (const enc of data.encounters) {
    encounterCount++;
    if (enc.reviewed === false) unreviewed++;
    const where = `${region.file} "${enc.id}"`;
    if (encounterIds.has(enc.id)) errors.push(`${where}: duplicate encounter id`);
    encounterIds.add(enc.id);
    for (const k of ['title', 'setting_es', 'lines', 'question']) {
      if (!enc[k]) errors.push(`${where}: missing ${k}`);
    }
    for (const id of enc.features || []) {
      if (!featureIds.has(id)) errors.push(`${where}: unknown feature "${id}"`);
      unlockedSomewhere.add(id);
    }
    for (const [i, line] of (enc.lines || []).entries()) {
      if (!line.speaker || !line.text) errors.push(`${where}: line ${i + 1} needs speaker and text`);
      if (line.ipa && !/^\[.*\]$/.test(line.ipa)) warnings.push(`${where}: line ${i + 1} IPA should be in [brackets]`);
    }
    const q = enc.question;
    if (q) {
      if (!['respond', 'interpret', 'identify'].includes(q.type)) errors.push(`${where}: unknown question type "${q.type}"`);
      if (!q.prompt_es) errors.push(`${where}: question missing prompt_es`);
      const opts = q.options || [];
      if (opts.length < 2) errors.push(`${where}: needs at least 2 options`);
      const correct = opts.filter((o) => o.correct === true).length;
      if (correct !== 1) errors.push(`${where}: has ${correct} correct options (must be exactly 1)`);
      for (const [i, o] of opts.entries()) {
        if (!o.text) errors.push(`${where}: option ${i + 1} missing text`);
        if (!o.feedback_es) errors.push(`${where}: option ${i + 1} missing feedback_es`);
        if (!o.feedback_en) warnings.push(`${where}: option ${i + 1} missing feedback_en`);
      }
    }
    // Spanish fields: flag stray English-only gaps.
    if (enc.setting_es && !enc.setting_en) warnings.push(`${where}: missing setting_en`);
    if (enc.explanation_es && !enc.explanation_en) warnings.push(`${where}: missing explanation_en`);
  }
}

// v2+: minigames and shop.
const mg = read('minigames.json', true);
if (mg) {
  const ids = new Set();
  for (const g of mg.games) {
    if (g.reviewed === false) unreviewed++;
    ids.add(g.id);
    const where = `minigames.json "${g.id}"`;
    if (!['sort', 'match'].includes(g.type)) errors.push(`${where}: unknown type "${g.type}"`);
    if (!(g.seconds > 0)) errors.push(`${where}: needs seconds > 0`);
    if (g.type === 'sort') {
      const cats = new Set((g.categories || []).map((c) => c.id));
      if (cats.size < 2) errors.push(`${where}: needs at least 2 categories`);
      for (const it of g.items || []) {
        if (!it.text) errors.push(`${where}: item without text`);
        if (!cats.has(it.answer)) errors.push(`${where}: item "${it.text}" has unknown answer "${it.answer}"`);
      }
      if ((g.items || []).length < (g.rounds || 0)) errors.push(`${where}: fewer items than rounds`);
    }
    if (g.type === 'match') {
      for (const p of g.pairs || []) if (!p.left || !p.right) errors.push(`${where}: pair needs left and right`);
      const lefts = new Set((g.pairs || []).map((p) => p.left));
      const rights = new Set((g.pairs || []).map((p) => p.right));
      if (lefts.size !== g.pairs.length || rights.size !== g.pairs.length) errors.push(`${where}: duplicate words in pairs`);
      if (g.pairs.length < (g.pairsPerRound || 6)) errors.push(`${where}: fewer pairs than pairsPerRound`);
    }
  }
  for (const r of route.regions) {
    if (r.minigame && !ids.has(r.minigame)) errors.push(`route.json "${r.id}": unknown minigame "${r.minigame}"`);
  }
}
const shop = read('shop.json', true);
if (shop) {
  const ids = new Set();
  for (const it of [...shop.powerups, ...shop.souvenirs]) {
    if (ids.has(it.id)) errors.push(`shop.json: duplicate id "${it.id}"`);
    ids.add(it.id);
    if (!(it.price > 0)) errors.push(`shop.json "${it.id}": needs a price`);
    if (it.region && !route.regions.some((r) => r.id === it.region)) errors.push(`shop.json "${it.id}": unknown region "${it.region}"`);
  }
}
if (route.characters) {
  for (const region of route.regions) {
    const data = read(region.file);
    for (const enc of data?.encounters || []) for (const l of enc.lines) {
      if (!route.characters[l.speaker]) warnings.push(`${region.file} "${enc.id}": speaker "${l.speaker}" has no avatar in route.json characters`);
    }
  }
}

for (const id of featureIds) {
  if (!unlockedSomewhere.has(id)) warnings.push(`feature "${id}" is never unlocked by an encounter`);
}

finish();

function finish() {
  for (const w of warnings) console.log(`warning: ${w}`);
  for (const e of errors) console.log(`ERROR:   ${e}`);
  console.log(`\n${version}: ${features?.length ?? 0} features, ${encounterCount} encounters, ${unreviewed} items with reviewed:false.`);
  console.log(errors.length ? `${errors.length} error(s).` : 'OK – no errors.');
  process.exit(errors.length ? 1 : 0);
}
