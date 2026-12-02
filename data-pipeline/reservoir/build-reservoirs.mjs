// The shapes of Taiwan's reservoirs for the reservoir mode (水庫水情), from the Water Resources Agency:
//   水庫蓄水範圍 (data.gov.tw 13795): the storage area of each reservoir, KML from the agency's GIS platform;
//   水庫每日營運狀況 (data.gov.tw 41568): each reservoir's code, name and effective capacity (萬立方公尺).
// Both under 政府資料開放授權條款－第1版. Writes public/data/reservoirs.json: for each reservoir its code (to join
// the live readings the site fetches), name, effective capacity, centre and simplified outline. The live levels
// themselves are not stored: the page reads them from the agency's open API (it allows browsers to, CORS *).
// The KML is fetched once and kept in data-pipeline/sources/reservoir/ressub.kml (--refresh fetches it again).
//   node data-pipeline/reservoir/build-reservoirs.mjs [--refresh]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const SRC = path.join(ROOT, 'data-pipeline', 'sources', 'reservoir'), OUT = path.join(ROOT, 'public', 'data', 'reservoirs.json');
const UA = 'WorldHistoryAtlas/1.0 (https://github.com/ppundsh/world-history-atlas; reservoir mode)';
const REFRESH = process.argv.includes('--refresh');
const KML_URL = 'https://gic.wra.gov.tw/gis/gic/API/Google/DownLoad.aspx?fname=ressub&filetype=KML';
const DAILY_URL = 'https://opendata.wra.gov.tw/api/v2/51023e88-4c76-4dbc-bbb9-470da690d539?sort=_importdate%20asc&format=JSON';
fs.mkdirSync(SRC, { recursive: true });

async function cachedText(file, url) {
  const f = path.join(SRC, file);
  if (!REFRESH && fs.existsSync(f)) return fs.readFileSync(f);
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(300000) });
  if (!r.ok) throw new Error(`${url}：HTTP ${r.status}`);
  const b = Buffer.from(await r.arrayBuffer()); fs.writeFileSync(f, b); return b;
}
// the KML may come zipped (KMZ): unzip its first .kml with the built-in zlib
import zlib from 'node:zlib';
function kmlText(buf) {
  if (buf[0] === 0x50 && buf[1] === 0x4b) {                     // PK: a zip
    let p = 0;
    while (p < buf.length - 30 && buf.readUInt32LE(p) === 0x04034b50) {
      const method = buf.readUInt16LE(p + 8), csize = buf.readUInt32LE(p + 18), nlen = buf.readUInt16LE(p + 26), xlen = buf.readUInt16LE(p + 28);
      const name = buf.toString('utf8', p + 30, p + 30 + nlen), start = p + 30 + nlen + xlen, data = buf.subarray(start, start + csize);
      if (/\.kml$/i.test(name)) return (method === 8 ? zlib.inflateRawSync(data) : data).toString('utf8');
      p = start + csize;
    }
    throw new Error('KMZ 裡沒有 .kml');
  }
  return buf.toString('utf8');
}
const dec = s => s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').trim();
function simplify(pts, tol) {
  if (pts.length < 4) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop(); let far = -1, fd = tol;
    const [x1, y1] = pts[a], [x2, y2] = pts[b], dx = x2 - x1, dy = y2 - y1, L = Math.hypot(dx, dy) || 1e-12;
    for (let i = a + 1; i < b; i++) { const d = Math.abs(dy * pts[i][0] - dx * pts[i][1] + x2 * y1 - y2 * x1) / L; if (d > fd) { fd = d; far = i; } }
    if (far > 0) { keep[far] = 1; stack.push([a, far], [far, b]); }
  }
  return pts.filter((_, i) => keep[i]);
}
const area = ring => { let s = 0; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) s += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]); return s / 2; };
// names as the two sources write them differ in suffixes (水庫 / 壩 / 攔河堰, 臺 / 台): compare the core
// the same reservoir spelt differently in the two sources (坂 / 板, 埔 / 浦)
const ALIAS = { 板里: '坂里', 田浦: '田埔' };
const core = s => { const c = strip(core0(s)); return ALIAS[c] || c; };
const core0 = s => String(s || '').replace(/臺/g, '台').replace(/\s/g, '');
const strip = c => { for (let k = 0; k < 3; k++) c = c.replace(/(水庫|水壩|攔河堰|蓄水塘|壩|堰|埤|池)$/, ''); return c; };

const kml = kmlText(await cachedText('ressub.kml', KML_URL));
const daily = JSON.parse((await cachedText('daily.json', DAILY_URL)).toString('utf8'));
const byCore = new Map();
for (const r of daily) if (r.reservoirname) byCore.set(core(r.reservoirname), { id: r.reservoiridentifier, n: r.reservoirname, cap: parseFloat(r.capacity) || null });

const marks = [...kml.matchAll(/<Placemark[\s\S]*?<\/Placemark>/g)].map(m => m[0]);
const fieldsSeen = new Set(), out = new Map(), unmatched = [];
for (const pm of marks) {
  const fields = {};
  const nm = /<name>([\s\S]*?)<\/name>/.exec(pm); if (nm) fields.name = dec(nm[1]);
  for (const m of pm.matchAll(/<SimpleData name="([^"]+)">([\s\S]*?)<\/SimpleData>/g)) { fields[m[1]] = dec(m[2]); fieldsSeen.add(m[1]); }
  for (const m of pm.matchAll(/<Data name="([^"]+)">\s*<value>([\s\S]*?)<\/value>/g)) { fields[m[1]] = dec(m[2]); fieldsSeen.add(m[1]); }
  // the reservoir's name: the field that matches a reservoir of the daily list, else the first that looks like one
  const cand = Object.values(fields).filter(v => typeof v === 'string' && v.length < 30);
  const hit = cand.map(v => byCore.get(core(v))).find(Boolean);
  const label = hit?.n || cand.find(v => /水庫|壩|堰|潭|湖|埤/.test(v)) || fields.name || '';
  const rings = [...pm.matchAll(/<outerBoundaryIs>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/g)].map(m => m[1].trim().split(/\s+/).map(t => t.split(',').map(Number)).filter(p => isFinite(p[0]) && isFinite(p[1])).map(p => [p[0], p[1]]));
  if (!rings.length) continue;
  if (!hit) {
    unmatched.push(label || JSON.stringify(fields).slice(0, 80));
    // a named reservoir that reports no readings: its outline is kept, drawn without a level (no name: left out)
    if (label) { const k = 'x:' + label, r = out.get(k) || { id: '', n: label, cap: null, rings: [] }; r.rings.push(...rings); out.set(k, r); }
    continue;
  }
  const r = out.get(hit.id) || { id: hit.id, n: hit.n, cap: hit.cap, rings: [] };
  r.rings.push(...rings); out.set(hit.id, r);
}
const list = [];
for (const r of out.values()) {
  // a closed ring is simplified open (its two ends are the same point), then closed again
  const closeRing = g => (g.length && (g[0][0] !== g[g.length - 1][0] || g[0][1] !== g[g.length - 1][1]) ? [...g, g[0]] : g);
  const simp = g => { const open = g.length > 1 && g[0][0] === g[g.length - 1][0] && g[0][1] === g[g.length - 1][1] ? g.slice(0, -1) : g; const mid = Math.floor(open.length / 2);
    return closeRing([...simplify(open.slice(0, mid + 1), 0.0002).slice(0, -1), ...simplify(open.slice(mid), 0.0002)]); };
  const rings = r.rings.map(g => simp(g).map(p => [+p[0].toFixed(5), +p[1].toFixed(5)])).filter(g => g.length >= 4);
  if (!rings.length) continue;
  // the centre: the area-weighted centre of the largest ring (where the label and the small-size dot go)
  const big = rings.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a));
  let cx = 0, cy = 0; for (const p of big) { cx += p[0]; cy += p[1]; } cx /= big.length; cy /= big.length;
  const ys = rings.flat().map(p => p[1]);
  list.push({ ...(r.id ? { id: r.id } : {}), n: r.n, cap: r.cap, x: +cx.toFixed(5), y: +cy.toFixed(5), y0: Math.min(...ys), y1: Math.max(...ys), poly: rings });
}
// storage the agency's outlines and readings leave out but that feeds treatment plants (extra.tsv: shapes from
// OpenStreetMap, capacity from official sources): drawn like a reservoir that reports no readings
const EXTRA = path.join(path.dirname(fileURLToPath(import.meta.url)), 'extra.tsv');
if (fs.existsSync(EXTRA)) for (const l of fs.readFileSync(EXTRA, 'utf8').split('\n')) {
  if (!l.trim() || l.startsWith('#')) continue;
  const [n, cap, osm, , shapes] = l.split('\t');
  const rings = shapes.split('|').map(s => s.slice(s.indexOf(':') + 1).trim().split(/\s+/).map(t => t.split(',').map(Number))).filter(g => g.length >= 4);
  const all = rings.flat(), ys = all.map(p => p[1]);
  const cx = all.reduce((s, p) => s + p[0], 0) / all.length, cy = all.reduce((s, p) => s + p[1], 0) / all.length;
  list.push({ n, cap: +cap || null, x: +cx.toFixed(5), y: +cy.toFixed(5), y0: Math.min(...ys), y1: Math.max(...ys), poly: rings, osm });
}
// each one's Wikipedia articles (wiki.tsv): [zh, en, ja]
const WIKI = path.join(path.dirname(fileURLToPath(import.meta.url)), 'wiki.tsv');
if (fs.existsSync(WIKI)) {
  const w = new Map(fs.readFileSync(WIKI, 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => { const [n, zh, en, ja, q] = l.split('\t').map(x => (x || '').trim()); return [n, { w: [zh, en, ja], q }]; }));
  for (const r of list) { const x = w.get(r.n); if (x) { r.w = x.w; if (x.q) r.q = x.q; } }
}
list.sort((a, b) => (b.cap || 0) - (a.cap || 0));
const txt = JSON.stringify({ made: new Date().toISOString().slice(0, 10), src: 'WRA', list });
// written beside it and moved over it: on Windows the old file can refuse a direct write (EPERM) while a rename works
fs.writeFileSync(OUT + '.tmp', txt); fs.renameSync(OUT + '.tmp', OUT);
const noShape = daily.filter(r => r.reservoirname && !out.has(r.reservoiridentifier)).map(r => r.reservoirname);
console.log(`水庫：KML ${marks.length} 個範圍，對上 ${list.length} 座（${(txt.length / 1e3).toFixed(0)} kB）。KML 欄位：${[...fieldsSeen].join('、') || '（只有 name）'}`);
if (unmatched.length) console.log(`  KML 裡對不上每日營運名單的：${unmatched.slice(0, 60).join('、')}${unmatched.length > 60 ? ` …共 ${unmatched.length} 個` : ''}`);
if (noShape.length) console.log(`  每日營運名單裡沒有範圍的：${noShape.join('、')}`);
fs.writeFileSync(path.join(SRC, 'build-report.txt'), `KML ${marks.length}；對上 ${list.length}\n欄位：${[...fieldsSeen].join('、')}\n對不上：${unmatched.join('、')}\n沒有範圍：${noShape.join('、')}\n`);
