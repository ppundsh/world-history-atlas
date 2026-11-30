// Wikipedia articles of the power plants: a plant that OpenStreetMap ties to a Wikidata item (its "wikidata" tag,
// kept by build-econ.mjs as "q") gets that item's articles, w = [zh, en, ja, "xx:Title" in the country's own
// language], so its card links to them and shows the article's picture (bundled by the offline step).
// Requests: the Wikidata Query Service, 100 items at a time, one at a time with a pause (it keeps answering while
// the Wikidata API is refusing readers for lag); the answers are kept
// in data-pipeline/sources/econ/plant_wiki.json, so later runs ask only for new items. --refresh starts over.
//   node data-pipeline/econ/plant-wiki.mjs [region …]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANG_OF_REGION } from '../wiki/languages.mjs';
import { splitEcon } from './split-econ.mjs';
import { sitelinks } from '../lib/wdqs.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(here, '..', '..');
const OUT = path.join(ROOT, 'public', 'data', 'econ'), CACHE = path.join(ROOT, 'data-pipeline', 'sources', 'econ', 'plant_wiki.json');
const UA = 'WorldHistoryAtlas/1.0 (https://github.com/ppundsh/world-history-atlas; power plant articles)';
const args = process.argv.slice(2), REFRESH = args.includes('--refresh');
const sleep = ms => new Promise(r => setTimeout(r, ms));
let regions = args.filter(a => !a.startsWith('--'));
if (!regions.length) regions = fs.readdirSync(OUT).filter(f => /^[a-z]+\.json$/.test(f)).map(f => f.slice(0, -5));

const cache = !REFRESH && fs.existsSync(CACHE) ? JSON.parse(fs.readFileSync(CACHE, 'utf8')) : {};   // Q → { zh, en, ja, xx… }
const files = regions.map(r => ({ r, d: JSON.parse(fs.readFileSync(path.join(OUT, r + '.json'), 'utf8')) }));
const todo = [...new Set(files.flatMap(({ d }) => (d.plants || []).map(p => p.q).filter(q => /^Q\d+$/.test(q || ''))))].filter(q => !(q in cache));
console.log(`發電廠的維基條目：${files.reduce((a, { d }) => a + (d.plants || []).filter(p => p.q).length, 0)} 座有 Wikidata 項目，其中 ${todo.length} 個要查詢`);
const t0 = Date.now(), mmss = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
try {
  await sitelinks(todo, { ua: UA, onBatch: (got, done) => {
    Object.assign(cache, got);
    fs.mkdirSync(path.dirname(CACHE), { recursive: true }); fs.writeFileSync(CACHE, JSON.stringify(cache));
    const el = (Date.now() - t0) / 1000, bar = '#'.repeat(Math.round(done / todo.length * 10)).padEnd(10, '-');
    process.stdout.write(`\r  查詢 ${bar} ${Math.round(done / todo.length * 100)}%  ${done}/${todo.length}  已用 ${mmss(el)}，約剩 ${mmss(el / done * (todo.length - done))}   `);
  } });
} catch (e) { console.log(`\n${e.message}`); }
if (todo.length) process.stdout.write('\n');
let linked = 0;
for (const { r, d } of files) {
  const own = LANG_OF_REGION[r] || [];
  for (const p of d.plants || []) {
    const c = p.q && cache[p.q]; if (!c) { delete p.w; continue; }
    const nat = own.map(l => c[l] && `${l}:${c[l]}`).find(Boolean) || '';
    const w = [c.zh || '', c.en || '', c.ja || '', nat];
    if (w.some(Boolean)) { p.w = w; linked++; } else delete p.w;
  }
  fs.writeFileSync(path.join(OUT, r + '.json'), JSON.stringify(d));
  splitEcon(r);
}
console.log(`完成：${linked} 座發電廠連到維基條目`);
