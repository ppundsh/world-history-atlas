// World-mode growth counts: how many airports, ports and submarine cables there were in each year.
//   airports, ports — Wikidata (CC0): items that are an airport (Q1248784) or a port (Q44782), or a subclass of
//                     one, with a date of official opening (P1619) or inception (P571), and a closing date
//                     (P3999 date of official closure, or P576 dissolved) when there is one. Two SPARQL requests.
//   cables          — TeleGeography Submarine Cable Map as archived on 2022-11-11 (CC BY-NC-SA 3.0; see
//                     data-pipeline/cables/archive.mjs): the ready-for-service year of each cable on that map,
//                     read from the archive on disk (downloaded once, no request per cable).
// Writes data-pipeline/growth/airports.tsv, ports.tsv and cables.tsv, then runs build-growth.mjs.
//   node data-pipeline/growth/fetch-growth.mjs [--refresh] [--no-cables]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import { archiveDir, ARCHIVE } from '../cables/archive.mjs';
const DP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(DP, 'growth'), CACHE = path.join(DP, 'sources', 'growth');
const args = process.argv.slice(2), REFRESH = args.includes('--refresh');
const UA = 'WorldHistoryAtlas/1.0 (https://github.com/ppundsh/world-history-atlas; growth counts build)';
fs.mkdirSync(CACHE, { recursive: true });
const sleep = ms => new Promise(s => setTimeout(s, ms));

const query = cls => `SELECT ?a (MIN(YEAR(?open)) AS ?o) (MIN(YEAR(?close)) AS ?c) WHERE {
  ?a wdt:P31/wdt:P279* wd:${cls} .
  { ?a wdt:P1619 ?open } UNION { ?a wdt:P571 ?open }
  OPTIONAL { { ?a wdt:P3999 ?close } UNION { ?a wdt:P576 ?close } }
} GROUP BY ?a`;

async function sparql(name, cls) {
  const f = path.join(CACHE, name + '.json');
  if (fs.existsSync(f) && !REFRESH) return JSON.parse(fs.readFileSync(f, 'utf8'));
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', signal: AbortSignal.timeout(180000),
        headers: { 'User-Agent': UA, Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ query: query(cls) }) });
      if (r.status === 429 || r.status >= 500) { console.log(`  Wikidata ${r.status}，稍後重試`); await sleep(30000 * (i + 1)); continue; }
      if (!r.ok) { console.log(`  Wikidata ${r.status}`); return null; }
      const j = await r.json();
      fs.writeFileSync(f, JSON.stringify(j));
      return j;
    } catch (e) { console.log(`  ${e.name === 'TimeoutError' ? '沒有回應' : '連線失敗'}，重試`); await sleep(15000); }
  }
  return null;
}

const NOW = new Date().getFullYear();
for (const [name, cls, label, src] of [['airports', 'Q1248784', '機場', 'airport (Q1248784)'], ['ports', 'Q44782', '港口', 'port (Q44782)']]) {
  process.stdout.write(`${label}（Wikidata）… `);
  const j = await sparql(name, cls);
  if (!j) { console.log('失敗，沿用原有資料。'); continue; }
  const rows = [];
  for (const b of j.results.bindings) {
    const o = +b.o?.value, c = b.c ? +b.c.value : null;
    if (!(o >= 1800 && o <= NOW)) continue;           // undated, or a date that is clearly not an opening
    rows.push([b.a.value.split('/').pop(), o, c && c >= o && c <= NOW ? c : '']);
  }
  rows.sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
  fs.writeFileSync(path.join(OUT, name + '.tsv'), `# Wikidata (CC0), read ${new Date().toISOString().slice(0, 10)}: items that are an ${src} or a subclass of one, with a date of official opening (P1619) or inception (P571), from 1800 on; closing year from P3999 or P576.\n# qid\topened\tclosed\n` + rows.map(r => r.join('\t')).join('\n') + '\n');
  console.log(`${rows.length} 處有年份`);
  await sleep(5000);
}

if (!args.includes('--no-cables')) {
  // the cables of the archived map and the file of each (no request once the archive is on disk)
  let ARC = null;
  try { ARC = await archiveDir(); } catch (e) { console.log(`無法取得 TeleGeography 存檔（${e.message}），海纜數沿用原有的 cables.tsv。`); }
  if (ARC) {
    const ids = [...new Set(JSON.parse(fs.readFileSync(path.join(ARC, 'cable', 'cable-geo.json'), 'utf8')).features.map(f => f.properties.id))].sort();
    const rows = [];
    for (const id of ids) {
      const f = path.join(ARC, 'cable', id + '.json'); if (!fs.existsSync(f)) continue;
      const j = JSON.parse(fs.readFileSync(f, 'utf8'));
      const y = +j.rfs_year || +(String(j.rfs || '').match(/(1[89]\d\d|20\d\d)/) || [])[1];
      if (y) rows.push([id, y, j.is_planned ? 'P' : '']);
    }
    fs.writeFileSync(path.join(OUT, 'cables.tsv'), `# TeleGeography Submarine Cable Map as archived on ${ARCHIVE.date} (CC BY-NC-SA 3.0; ${ARCHIVE.url}): ready-for-service year of each cable on that map (cables in service or planned then; retired cables are not on the map, nor are cables announced later). P = planned on ${ARCHIVE.date}.\n# id\trfs\tplanned\n` + rows.map(r => r.join('\t')).join('\n') + '\n');
    console.log(`海纜：${rows.length} 條有啟用年（${ARCHIVE.date} 存檔）`);
  }
}

execFileSync(process.execPath, [path.join(OUT, 'build-growth.mjs')], { stdio: 'inherit' });
