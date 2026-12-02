// The landing stations of the internet mode's cables, for its diagram view (src/schematic.js):
//   cables from TeleGeography (cables.tsv "tg:<id>") — the cable's landing points as TeleGeography lists them, with
//     their names (https://www.submarinecablemap.com, CC BY-NC-SA 3.0);
//   cables drawn from their stations (cables.tsv "route") — the stations listed there, named after a TeleGeography
//     landing point only when one is within 8 km (the same site); historical stations further from any are left
//     unnamed rather than given a modern neighbour's name.
// Downloads are cached in data-pipeline/sources/cables/landing/ (one request a second; --refresh to fetch again).
// Writes public/data/internet_landings.json.
// Station names in Chinese and Japanese come from Wikidata (CC0), see below.
//   node data-pipeline/cables/fetch-landings.mjs [--refresh]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(DP, 'sources', 'cables', 'landing'), cdir = path.join(dir, 'cable');
fs.mkdirSync(cdir, { recursive: true });
const API = 'https://www.submarinecablemap.com/api/v3/';
const UA = { 'User-Agent': 'WorldHistoryAtlas/1.0 (https://github.com/ppundsh/world-history-atlas)' };
const refresh = process.argv.includes('--refresh');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function cached(file, url) {
  if (fs.existsSync(file) && !refresh) return JSON.parse(fs.readFileSync(file, 'utf8'));
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(60000) });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json(); fs.writeFileSync(file, JSON.stringify(j)); await sleep(1000); return j;
    } catch (e) { console.log(`  ${url}：${e.message}，稍後重試`); await sleep(5000 * (i + 1)); }
  }
  return null;
}

const rows = fs.readFileSync(path.join(DP, 'cables', 'cables.tsv'), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.split('\t'));
const geo = await cached(path.join(dir, 'landing-point-geo.json'), API + 'landing-point/landing-point-geo.json');
if (!geo?.features?.length) { console.log('無法取得 TeleGeography 登陸點，停止。'); process.exit(1); }
const LP = new Map(geo.features.map(f => [f.properties.id, [+f.geometry.coordinates[0].toFixed(3), +f.geometry.coordinates[1].toFixed(3), f.properties.name]]));
const km = (a, b) => { const r = Math.PI / 180, x = (b[0] - a[0]) * r * Math.cos((a[1] + b[1]) / 2 * r), y = (b[1] - a[1]) * r; return Math.hypot(x, y) * 6371; };
const nearName = p => { let bd = 8, bn = null; for (const q of LP.values()) { const d = km(p, q); if (d <= bd) { bd = d; bn = q[2]; } } return bn; };

const out = {};
let tg = 0, rt = 0, named = 0;
for (const [target, src, stations] of rows) {
  if (!target?.startsWith('internet/')) continue;
  const id = target.slice('internet/'.length);
  if (src?.startsWith('tg:')) {
    const c = await cached(path.join(cdir, src.slice(3) + '.json'), API + 'cable/' + src.slice(3) + '.json');
    const list = (c?.landing_points || []).map(l => LP.get(l.id)).filter(Boolean).map(a => a.slice(0, 3));   // (copies: names are added to each)
    if (list.length) { out[id] = list; tg++; } else console.log(`  ${id}：TeleGeography 沒有登陸點`);
  } else if (src === 'route' && stations) {
    const seen = new Set(), list = [];
    for (const tok of stations.split(/[\s;~]+/)) {
      const m = tok.match(/^(-?[\d.]+),(-?[\d.]+)$/); if (!m || seen.has(tok)) continue;
      seen.add(tok); const p = [+m[1], +m[2]], n = nearName(p); if (n) named++;
      list.push([p[0], p[1], n]);
    }
    if (list.length) { out[id] = list; rt++; }
  }
}
// names in Chinese and Japanese: the Wikidata item of the same English name (label or alias) within 25 km of the
// landing (or, failing that, within 60 km), the nearest one (one query a station, 1.2 s apart, cached in names.json);
// a station without one keeps its English name. [lon, lat, English, 繁中, 简中, 日本語]
const nf = path.join(dir, 'names.json'), names = fs.existsSync(nf) && !refresh ? JSON.parse(fs.readFileSync(nf, 'utf8')) : {};
const Q = (name, lon, lat, km = 25) => `SELECT ?item ?zhtw ?zhhant ?zhhk ?zh ?zhcn ?zhhans ?ja ?dist WHERE {
 SERVICE wikibase:around { ?item wdt:P625 ?loc . bd:serviceParam wikibase:center "Point(${lon} ${lat})"^^geo:wktLiteral . bd:serviceParam wikibase:radius "${km}" . bd:serviceParam wikibase:distance ?dist. }
 { ?item rdfs:label ?en } UNION { ?item skos:altLabel ?en } FILTER(LANG(?en)="en" && LCASE(STR(?en)) = LCASE("${name.replace(/"/g, '')}"))
 OPTIONAL {?item rdfs:label ?zhtw FILTER(LANG(?zhtw)="zh-tw")} OPTIONAL {?item rdfs:label ?zhhant FILTER(LANG(?zhhant)="zh-hant")} OPTIONAL {?item rdfs:label ?zhhk FILTER(LANG(?zhhk)="zh-hk")}
 OPTIONAL {?item rdfs:label ?zh FILTER(LANG(?zh)="zh")} OPTIONAL {?item rdfs:label ?zhcn FILTER(LANG(?zhcn)="zh-cn")} OPTIONAL {?item rdfs:label ?zhhans FILTER(LANG(?zhhans)="zh-hans")} OPTIONAL {?item rdfs:label ?ja FILTER(LANG(?ja)="ja")}
} ORDER BY ?dist LIMIT 1`;
let asked = 0;
for (const list of Object.values(out)) for (const st of list) {
  if (!st[2]) continue;
  const city = st[2].split(',')[0].trim(), k = `${city}|${st[0]}|${st[1]}`;
  // nothing within 25 km (a city named after the landing's district, as Fuzhou): asked once more within 60 km
  const wide = names[k] && !names[k].q && !names[k].wide;
  if (!(k in names) || wide) {
    let got = null;
    for (let i = 0; i < 3 && got === null; i++) {
      try {
        const r = await fetch('https://query.wikidata.org/sparql?format=json&query=' + encodeURIComponent(Q(city, st[0], st[1], wide ? 60 : 25)), { headers: { ...UA, Accept: 'application/sparql-results+json' }, signal: AbortSignal.timeout(60000) });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        const b = (await r.json()).results.bindings[0], v = x => b?.[x]?.value || null;
        got = b ? { q: b.item.value.split('/').pop(), t: v('zhtw') || v('zhhant') || v('zhhk') || v('zh'), s: v('zhcn') || v('zhhans') || v('zh'), j: v('ja') } : {};
      } catch (e) { console.log(`  Wikidata ${city}：${e.message}，稍後重試`); await sleep(10000 * (i + 1)); }
    }
    names[k] = { ...(got || {}), ...(wide ? { wide: 1 } : {}) }; asked++;
    if (asked % 20 === 0) { fs.writeFileSync(nf, JSON.stringify(names)); console.log(`  中文名稱：已查 ${asked} 站`); }
    await sleep(1200);
  }
  const n = names[k] || {};
  st.push(n.t || null, n.s || null, n.j || null);
}
fs.writeFileSync(nf, JSON.stringify(names));
const zh = Object.values(out).flat().filter(s => s[3]).length;
const file = path.join(DP, '..', 'public', 'data', 'internet_landings.json');
fs.writeFileSync(file, JSON.stringify({ note: 'Landing stations of the internet mode\'s cables: TeleGeography Submarine Cable Map (CC BY-NC-SA 3.0) and data-pipeline/cables/cables.tsv. Made by data-pipeline/cables/fetch-landings.mjs.', cables: out }));
console.log(`登陸站：TeleGeography ${tg} 條、cables.tsv 站點 ${rt} 條（其中 ${named} 站取得名稱；${zh} 站有中文名稱）→ ${path.relative(path.join(DP, '..'), file)}`);
