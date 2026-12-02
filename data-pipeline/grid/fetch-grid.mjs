// Dams and the high-voltage grid of the countries of the country modes, for the 水利與電網 layers.
//   grid (substations and transmission lines): OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0), from the
//     Overpass API, one request per country: every power=substation and power=line of 150 kV or more (build-grid.mjs
//     keeps those at or above the country's own transmission voltage, see KV there);
//   dams: Wikidata (CC0), from its Query Service: every item that is a dam (or a kind of dam) in the country, with
//     its coordinates, year of completion (inception) and height; then the names (zh, en, ja and the local
//     language) and the Wikipedia articles of those with an article or 30 m high or more.
// One request at a time with pauses; answers cached in data-pipeline/sources/osm-grid/<ISO>.json and
// data-pipeline/sources/dams/<ISO>.json (not committed), so a later run asks only for countries not yet fetched.
//   node data-pipeline/grid/fetch-grid.mjs [--refresh] [--only grid|dams] [ISO …]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { line } from '../lib/progress.mjs';
import { sparql, sitelinks, waitNote } from '../lib/wdqs.mjs';
import { LANG_OF_COUNTRY } from '../wiki/languages.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), DP = path.resolve(here, '..');
const args = process.argv.slice(2), REFRESH = args.includes('--refresh');
const ONLY = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;
export const COUNTRY_Q = { TW: 'Q865', CN: 'Q148', JP: 'Q17', KR: 'Q884', KP: 'Q423', VN: 'Q881', TH: 'Q869', ID: 'Q252', PH: 'Q928', IN: 'Q668',
  IR: 'Q794', TR: 'Q43', EG: 'Q79', MA: 'Q1028', RU: 'Q159', PL: 'Q36', DE: 'Q183', FR: 'Q142', GB: 'Q145', ES: 'Q29', IT: 'Q38', US: 'Q30',
  MX: 'Q96', BR: 'Q155', AR: 'Q414' };
const named = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--only');
const want = named.length ? named : Object.keys(COUNTRY_Q);
const UA = 'WorldHistoryAtlas/1.0 (https://github.com/ppundsh/world-history-atlas; dams and grid layer)';
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const GRID = path.join(DP, 'sources', 'osm-grid'), DAMS = path.join(DP, 'sources', 'dams');
fs.mkdirSync(GRID, { recursive: true }); fs.mkdirSync(DAMS, { recursive: true });

// ---- the grid from OpenStreetMap: 150 kV and up (the lowest of the countries' thresholds: Indonesia's 150 kV)
const KV150 = '(^|;)(1[5-9][0-9]|[2-9][0-9][0-9]|1[0-9][0-9][0-9])000($|;)';
// the United States in one request runs past the servers' limits: it is asked in boxes (south–north, west–east;
// Alaska and Hawaii on their own), each kept as US.<n>.part.json, and joined into US.json once all are in
const TILES = { US: [[24, -125, 37, -110], [37, -125, 50, -110], [24, -110, 37, -97], [37, -110, 50, -97], [24, -97, 37, -85], [37, -97, 50, -85],
  [24, -85, 37, -66], [37, -85, 50, -66], [51, -180, 72, -129], [18, -161, 23, -154]] };
async function grid(iso) {
  const f = path.join(GRID, iso + '.json');
  if (!REFRESH && fs.existsSync(f)) return 'cached';
  if (TILES[iso]) {
    const parts = [];
    for (const [i, bb] of TILES[iso].entries()) {
      const pf = path.join(GRID, `${iso}.${i}.part.json`);
      if (REFRESH || !fs.existsSync(pf)) { line(`電網（OpenStreetMap）：${iso} 第 ${i + 1}/${TILES[iso].length} 區`); const r = await gridQuery(iso, pf, `(${bb.join(',')})`, true); if (!r) return null; await sleep(5000); }
      parts.push(JSON.parse(fs.readFileSync(pf, 'utf8')));
    }
    const seen = new Set(), elements = [];
    for (const p of parts) for (const e of p.elements) { const k = e.type + e.id; if (!seen.has(k)) { seen.add(k); elements.push(e); } }
    const txt = JSON.stringify({ ...parts[0], elements });
    fs.writeFileSync(f, txt);
    return `${(txt.length / 1e6).toFixed(1)} MB（${TILES[iso].length} 區合併）`;
  }
  return gridQuery(iso, f, '');
}
// one request: the country's substations and lines (within a box, when given); an empty answer is not kept, except
// for a box from the main server (whose country areas are built): a box may hold nothing (Hawaii's grid is under 150 kV)
async function gridQuery(iso, f, box, emptyOk = false, cables = false) {
  const q = cables ? `[out:json][timeout:900];area["ISO3166-1"="${iso}"][admin_level=2]->.a;
(way["power"="cable"]["voltage"~"${KV150}"](area.a);); out geom tags;`
    : `[out:json][timeout:900];area["ISO3166-1"="${iso}"][admin_level=2]->.a;
(nwr["power"="substation"]["voltage"~"${KV150}"](area.a)${box};);out center tags;
(way["power"="line"]["voltage"~"${KV150}"](area.a)${box};);out geom tags;`;
  for (let i = 0; i < 6; i++) {
    const url = OVERPASS[i % OVERPASS.length];
    try {
      const r = await fetch(url, { method: 'POST', body: 'data=' + encodeURIComponent(q), headers: { 'User-Agent': UA, 'Content-Type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(1000 * 1000) });
      if (r.ok) {
        const txt = await r.text();
        // an answer with nothing in it comes from a server whose country areas are not built (seen with a mirror):
        // not kept, and asked of the next server
        if (!/"type":\s*"(node|way|relation)"/.test(txt.slice(0, 200000)) && !(emptyOk && url === OVERPASS[0] && /"elements"/.test(txt) && !/"remark"\s*:\s*"[^"]*(error|timed out)/i.test(txt))) { await waitNote(`${new URL(url).host} 回傳空的結果`, 10000, i + 1); continue; }
        fs.writeFileSync(f, txt); return `${(txt.length / 1e6).toFixed(1)} MB`;
      }
      await waitNote(`${new URL(url).host} 回應 ${r.status}`, 20000 * (i + 1), i + 1);
    } catch (e) { await waitNote(`${new URL(url).host} ${e.name === 'TimeoutError' ? '逾時' : '連線失敗'}`, 20000 * (i + 1), i + 1); }
  }
  return null;
}

// ---- dams from Wikidata
const year = v => { const m = /^(-?\d{1,4})-/.exec(v || ''); return m ? +m[1] : null; };
async function dams(iso) {
  const f = path.join(DAMS, iso + '.json');
  if (!REFRESH && fs.existsSync(f)) return 'cached';
  const rows = await sparql(`SELECT ?d ?coord ?inc ?h ?n WHERE { ?d wdt:P31/wdt:P279* wd:Q12323 ; wdt:P17 wd:${COUNTRY_Q[iso]} ; wdt:P625 ?coord ; wikibase:sitelinks ?n .
    OPTIONAL { ?d wdt:P571 ?inc } OPTIONAL { ?d wdt:P2048 ?h } }`, UA);
  const by = {};
  for (const b of rows) {
    const q = b.d.value.split('/').pop(), m = /Point\(([-\d.eE]+) ([-\d.eE]+)\)/.exec(b.coord.value); if (!m) continue;
    const d = (by[q] ||= { q, x: +(+m[1]).toFixed(4), y: +(+m[2]).toFixed(4), n: +b.n.value });
    const y = year(b.inc?.value); if (y != null && (d.a == null || y < d.a)) d.a = y;
    const h = parseFloat(b.h?.value); if (isFinite(h) && h > 0 && h < 400 && (d.h == null || h > d.h)) d.h = Math.round(h);
  }
  // the dams worth a symbol: with a Wikipedia article (any language), or 30 m high or more
  const list = Object.values(by).filter(d => d.n > 0 || d.h >= 30);
  const nat = (LANG_OF_COUNTRY[iso] || []).filter(l => !['zh', 'en', 'ja'].includes(l));
  const LANGS = ['en', 'zh', 'zh-hant', 'zh-tw', 'zh-hk', 'zh-hans', 'zh-cn', 'ja', ...nat];
  for (let i = 0; i < list.length; i += 200) {
    const batch = list.slice(i, i + 200), of = Object.fromEntries(batch.map(d => [d.q, d]));
    const lab = await sparql(`SELECT ?d ?l WHERE { VALUES ?d { ${batch.map(d => 'wd:' + d.q).join(' ')} } ?d rdfs:label ?l .
      FILTER(LANG(?l) IN (${LANGS.map(l => `"${l}"`).join(',')})) }`, UA);
    for (const b of lab) { const d = of[b.d.value.split('/').pop()]; (d.l ||= {})[b.l['xml:lang']] = b.l.value; }
    line(`  水壩（Wikidata）${iso}：名稱 ${Math.min(i + 200, list.length)}/${list.length}`);
    await sleep(1500);
  }
  const withArt = list.filter(d => d.n > 0).map(d => d.q);
  if (withArt.length) {
    const of = Object.fromEntries(list.map(d => [d.q, d]));
    await sitelinks(withArt, { ua: UA, onBatch: (got, n) => { for (const [q, s] of Object.entries(got)) of[q].s = s; line(`  水壩（Wikidata）${iso}：條目 ${n}/${withArt.length}`); } });
  }
  fs.writeFileSync(f, JSON.stringify({ made: new Date().toISOString().slice(0, 10), dams: list }));
  return `${list.length} 座`;
}

const failed = [];
for (const iso of want) {
  if (!COUNTRY_Q[iso]) { console.log(`不認得的國家代碼：${iso}`); continue; }
  if (ONLY !== 'dams') {
    line(`電網（OpenStreetMap）：${iso}`);
    const r = await grid(iso); if (!r) failed.push(iso + ' 電網'); else if (r !== 'cached') { process.stdout.write(`\n  ${iso} 電網 ${r}\n`); await sleep(5000); }
    // the underground and undersea cables (a country may have none: an empty answer from the main server is kept)
    const cf = path.join(GRID, iso + '.cable.json');
    if (REFRESH || !fs.existsSync(cf)) {
      line(`地下電纜（OpenStreetMap）：${iso}`);
      const c = await gridQuery(iso, cf, '', true, true);
      if (!c) failed.push(iso + ' 地下電纜'); else { process.stdout.write(`\n  ${iso} 地下電纜 ${c}\n`); await sleep(5000); }
    }
  }
  if (ONLY !== 'grid') {
    line(`水壩（Wikidata）：${iso}`);
    try { const r = await dams(iso); if (r !== 'cached') process.stdout.write(`\n  ${iso} 水壩 ${r}\n`); }
    catch (e) { failed.push(iso + ' 水壩'); process.stdout.write(`\n  ${iso} 水壩：${e.message}\n`); }
  }
}
console.log(`\n完成${failed.length ? `；未取得：${failed.join('、')}（再執行一次會補抓）` : ''}`);
if (failed.length) process.exitCode = 1;
