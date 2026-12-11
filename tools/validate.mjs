#!/usr/bin/env node
// Checks a version's content files. Usage: node tools/validate.mjs [v1]
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const version = process.argv[2] || 'v1';
const dir = join(root, version, 'content');
const errors = [];
const warnings = [];

function read(file) {
  try {
    return JSON.parse(readFileSync(join(dir, file), 'utf8'));
  } catch (e) {
    errors.push(`${file}: invalid JSON – ${e.message}`);
    return null;
  }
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
