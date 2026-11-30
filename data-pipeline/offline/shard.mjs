// Splits the offline bundle's big lookup tables into small pieces, so the site downloads only the piece that holds
// what it needs instead of the whole table (ev/<lang>.json was about 1 MB compressed before the first event's text
// could show; files.json 630 kB before the first picture):
//   public/offline/s/meta.json                   { n, v, sheets }: number of pieces, sheet version, the sheet list
//   public/offline/s/ev-<lang>/<hh>.json         event texts (ev/<lang>.json), by eventKey
//   public/offline/s/files/<hh>.json             Commons file → [picture, author, licence] (files.json)
//   public/offline/s/pages/<hh>.json             "wl:title" → Commons file (pages.json)
//   public/offline/s/sheets-at/<hh>.json         picture → its place in a sheet (sheets.json "at")
// A key's piece is shardOf(key) (FNV-1a, the same function in src/offline.js and public/sw.js). The whole tables
// stay too: the next build reads them, and a site without the pieces still works from them.
// Run by fetch.mjs and sheets.mjs at their end; by hand: node data-pipeline/offline/shard.mjs
import { readFileSync, writeFileSync, mkdirSync, rmSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const OUT = new URL('../../public/offline/', import.meta.url), N = 64;
export const shardOf = (s, n = N) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return (h % n).toString(16).padStart(2, '0'); };
const read = p => { try { return JSON.parse(readFileSync(new URL(p, OUT), 'utf8')); } catch { return null; } };

export function shard() {
  const S = new URL('s/', OUT), tmp = new URL('s.tmp/', OUT);
  rmSync(tmp, { recursive: true, force: true });
  const put = (set, table) => {
    if (!table) return 0;
    const parts = {};
    for (const [k, v] of Object.entries(table)) (parts[shardOf(k)] ||= {})[k] = v;
    mkdirSync(new URL(set + '/', tmp), { recursive: true });
    for (let i = 0; i < N; i++) { const h = i.toString(16).padStart(2, '0'); writeFileSync(new URL(`${set}/${h}.json`, tmp), JSON.stringify(parts[h] || {})); }
    return Object.keys(table).length;
  };
  const counts = {};
  for (const lang of ['zh-Hant', 'zh-Hans', 'en', 'ja']) counts['ev-' + lang] = put('ev-' + lang, read(`ev/${lang}.json`));
  counts.files = put('files', read('files.json'));
  counts.pages = put('pages', read('pages.json'));
  const sh = read('sheets.json');
  counts['sheets-at'] = put('sheets-at', sh?.at);
  writeFileSync(new URL('meta.json', tmp), JSON.stringify({ n: N, v: sh?.v ?? null, sheets: sh?.sheets || [] }));
  // the new pieces replace the old ones only when all are written
  rmSync(S, { recursive: true, force: true });
  renameSync(tmp, S);
  return counts;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const c = shard();
  console.log('離線檔切分：' + Object.entries(c).map(([k, v]) => `${k} ${v}`).join('、') + `（各 ${N} 份，public/offline/s）`);
}
