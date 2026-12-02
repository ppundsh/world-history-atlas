// Builds public/data/geo.json, the key-terrain layer (地理要地) of the country modes, from places.tsv.
// Checks every related event against the named modes' event tables (a name that is in none of them stops the build).
//   node data-pipeline/geo/build-geo.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const HERE = path.dirname(fileURLToPath(import.meta.url)), DP = path.resolve(HERE, '..'), OUT = path.resolve(DP, '..', 'public', 'data', 'geo.json');
const toHans = OpenCC.Converter({ from: 'tw', to: 'cn' });
const KINDS = ['pass', 'range', 'basin', 'plain', 'corridor', 'plateau', 'strait', 'river', 'valley', 'island'];
const events = {};
const eventsOf = mode => (events[mode] ||= new Set(fs.readFileSync(path.join(DP, mode, 'events.tsv'), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.split('\t')[1])));
const places = [], errors = [];
for (const line of fs.readFileSync(path.join(HERE, 'places.tsv'), 'utf8').split('\n')) {
  if (!line.trim() || line.startsWith('#')) continue;
  const [modes, id, kind, lon, lat, zh, en, ja, dzh, den, dja, wzh, wen, wja, evs = ''] = line.split('\t').map(s => (s ?? '').trim());
  if (!KINDS.includes(kind)) errors.push(`${id}: kind ${kind}`);
  if (!isFinite(+lon) || !isFinite(+lat)) errors.push(`${id}: place`);
  const ms = modes.split(',').map(s => s.trim()).filter(Boolean);
  const ev = evs.split('｜').map(s => s.trim()).filter(Boolean);
  for (const e of ev) if (!ms.some(m => eventsOf(m).has(e))) errors.push(`${id}: no event 「${e}」 in ${ms.join(', ')}`);
  places.push({ id, m: ms, k: kind, lon: +lon, lat: +lat, n: [en, zh, toHans(zh), ja], d: [den, dzh, toHans(dzh), dja], w: [wzh, wen, wja], ev });
}
if (errors.length) { console.error(errors.join('\n')); process.exit(1); }
fs.writeFileSync(OUT, JSON.stringify({ places }));
const by = {}; for (const p of places) for (const m of p.m) by[m] = (by[m] || 0) + 1;
console.log(`地理要地：${places.length} 處（${Object.entries(by).map(([m, n]) => `${m} ${n}`).join('、')}）`);
