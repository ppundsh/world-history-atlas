// Builds the 水利與電網 layers of every country mode from what fetch-grid.mjs fetched:
//   public/data/grid/<region>.json        dams (Wikidata) and high-voltage substations (OpenStreetMap)
//   public/data/grid/<region>.lines.json  high-voltage transmission lines (OpenStreetMap), simplified
// Each country counts as "high voltage" from its own transmission level (KV below), so a country whose grid runs at
// 154 kV (Japan, Korea, Turkey) or 161 kV (Taiwan) is not cut down to its 345 / 500 kV backbone, nor does a country
// with 220 kV distribution show every 132 kV line.
//   node data-pipeline/grid/build-grid.mjs [region …]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';
import { LANG_OF_REGION } from '../wiki/languages.mjs';

const here = path.dirname(fileURLToPath(import.meta.url)), DP = path.resolve(here, '..'), OUT = path.resolve(DP, '..', 'public', 'data', 'grid');
const toHant = OpenCC.Converter({ from: 'cn', to: 'tw' }), toHans = OpenCC.Converter({ from: 'tw', to: 'cn' });
// the countries of each mode (as the power plants: build-econ.mjs)
export const COUNTRIES = { taiwan: ['TW'], china: ['CN'], prc: ['CN'], japan: ['JP'], korea: ['KR', 'KP'], vietnam: ['VN'], thailand: ['TH'], indonesia: ['ID'],
  philippines: ['PH'], india: ['IN'], iran: ['IR'], turkey: ['TR'], egypt: ['EG'], morocco: ['MA'], russia: ['RU'], poland: ['PL'], germany: ['DE'], france: ['FR'],
  uk: ['GB'], spain: ['ES'], italy: ['IT'], usa: ['US'], mexico: ['MX'], brazil: ['BR'], argentina: ['AR'] };
// the lowest transmission voltage of each country's grid, kV (its sub-transmission and distribution levels are left out)
export const KV = { TW: 161, JP: 154, KR: 154, KP: 220, CN: 220, VN: 220, TH: 230, ID: 150, PH: 230, IN: 220, IR: 230, TR: 154, EG: 220, MA: 225,
  RU: 220, PL: 220, DE: 220, FR: 225, GB: 275, ES: 220, IT: 220, US: 230, MX: 230, BR: 230, AR: 220 };
const args = process.argv.slice(2);
const regions = args.length ? args : Object.keys(COUNTRIES);
const read = f => (fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null);
// corrections to Wikidata's statements on a dam, checked against its article in the local language (dam_fixes.tsv
// beside this script): item, field (zh: the Chinese name, a: the year of completion), value, reason
function damFixes() {
  const f = path.join(here, 'dam_fixes.tsv'), out = {};
  if (!fs.existsSync(f)) return out;
  for (const l of fs.readFileSync(f, 'utf8').split(/\r?\n/)) {
    const [q, k, v] = l.split('\t'); if (!q || q.startsWith('#') || !v) continue;
    (out[q] ||= {})[k] = k === 'a' ? +v : v;
  }
  return out;
}
// a cable under the sea or under the ground (u 2 or 1): OpenStreetMap's location / submarine tags where they say so,
// otherwise (and where "underground" is given to a cable that runs mostly at sea) by how much of its length lies
// off the land (Natural Earth 1:50m, cables/geo.mjs)
const { onLand } = await import('../cables/geo.mjs');
function seaShare(p) {
  let n = 0, sea = 0;
  for (let i = 1; i < p.length; i++) {
    const [x0, y0] = p[i - 1], [x1, y1] = p[i], k = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.01));
    for (let j = 0; j < k; j++) { const t = j / k; n++; if (!onLand(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) sea++; }
  }
  return n ? sea / n : 0;
}
function cableKind(t, p) {
  if (t.location === 'underwater' || t.location === 'submarine' || t.submarine === 'yes') return 2;
  const s = seaShare(p);
  return s >= (t.location === 'underground' ? 0.8 : 0.5) ? 2 : 1;
}
const kvOf = v => Math.max(0, ...String(v || '').split(/[;,]/).map(s => parseFloat(s) / 1000).filter(isFinite));
const yearOf = v => { const m = /^(\d{4})/.exec(v || ''); return m ? +m[1] : null; };
const CJK = /[㐀-鿿]/;

// names [en, 繁中, 简中, 日本語] (the columns the site reads by language), from OpenStreetMap tags
function osmNames(t, iso) {
  const zh = t['name:zh-Hant'] || t['name:zh_TW'] || t['name:zh'] || ((iso === 'TW' || iso === 'CN') && CJK.test(t.name || '') ? t.name : '');
  const hans = t['name:zh-Hans'] || t['name:zh_CN'] || (zh ? toHans(zh) : '');
  const ja = t['name:ja'] || (iso === 'JP' ? t.name || '' : '');
  return [t['name:en'] || t.name || '', zh ? (iso === 'CN' ? toHant(zh) : zh) : '', hans, ja];
}
// Douglas–Peucker on lon/lat (tolerance in degrees)
function simplify(pts, tol) {
  if (pts.length < 3) return pts;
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
const round = p => [+p[0].toFixed(3), +p[1].toFixed(3)];
const LINES_MAX = 1.6e6;                                   // bytes of a lines file; above it, simplified harder

fs.mkdirSync(OUT, { recursive: true });
const report = [];
for (const region of regions) {
  const isos = COUNTRIES[region]; if (!isos) { console.log(`不認得的模式：${region}`); continue; }
  const subs = [], ways = [], dams = [];
  for (const iso of isos) {
    const g = read(path.join(DP, 'sources', 'osm-grid', iso + '.json'));
    // the underground and undersea cables of the same voltages (fetch-grid.mjs: <ISO>.cable.json): without them the
    // overhead lines broke off where they go underground (around cities)
    const cab = read(path.join(DP, 'sources', 'osm-grid', iso + '.cable.json'));
    for (const e of [...(g?.elements || []), ...(cab?.elements || [])]) {
      const t = e.tags || {}, kv = kvOf(t.voltage); if (kv < KV[iso]) continue;
      if (t.power === 'substation') {
        // substations of power plants (generation) are the plants' own; distribution ones are below the threshold anyway
        if (t.substation === 'generation' || t.substation === 'minor_distribution') continue;
        const lat = e.lat ?? e.center?.lat, lon = e.lon ?? e.center?.lon; if (lat == null) continue;
        const kind = { n: 'node', w: 'way', r: 'relation' }[e.type[0]];
        subs.push({ n: osmNames(t, iso), v: Math.round(kv), x: +lon.toFixed(4), y: +lat.toFixed(4), ...(t.substation === 'converter' ? { dc: 1 } : {}),
          ...(yearOf(t.start_date) ? { a: yearOf(t.start_date) } : {}), ...(t.operator ? { o: t.operator } : {}), u: `${kind}/${e.id}` });
      } else if ((t.power === 'line' || t.power === 'cable') && e.geometry?.length > 1) {
        const n = osmNames(t, iso);
        ways.push({ v: Math.round(kv), p: e.geometry.map(g => [g.lon, g.lat]), ...(t.line === 'busbar' ? { bus: 1 } : {}), ...(t.power === 'cable' ? { u: cableKind(t, e.geometry.map(g => [g.lon, g.lat])) } : {}), ...(n.some(Boolean) ? { n } : {}) });
      }
    }
    const D = read(path.join(DP, 'sources', 'dams', iso + '.json'));
    const fixes = damFixes();
    const nat = (LANG_OF_REGION[region] || []).find(l => !['zh', 'en', 'ja'].includes(l));
    for (const d of D?.dams || []) {
      const l = d.l || {}, s = d.s || {};
      const zh = l['zh-hant'] || l['zh-tw'] || l['zh-hk'] || (l.zh ? toHant(l.zh) : '') || (l['zh-hans'] || l['zh-cn'] ? toHant(l['zh-hans'] || l['zh-cn']) : '');
      const hans = l['zh-hans'] || l['zh-cn'] || (l.zh ? toHans(l.zh) : '') || (zh ? toHans(zh) : '');
      const n = [l.en || (nat && l[nat]) || '', zh, hans, l.ja || ''];
      if (!n.some(Boolean)) continue;                      // no name in any language the site shows
      const natW = nat && s[nat] ? `${nat}:${s[nat]}` : '';
      const w = [s.zh || '', s.en || '', s.ja || '', natW];
      const fx = fixes[d.q] || {};
      if (fx.zh) { n[1] = fx.zh; n[2] = toHans(fx.zh); }
      const a = fx.a ?? d.a;
      dams.push({ n, x: d.x, y: d.y, ...(a != null ? { a } : {}), ...(d.h ? { h: d.h } : {}), q: d.q, ...(w.some(Boolean) ? { w } : {}) });
    }
  }
  // the dams by height (unknown: as 20 m), the tallest first; the substations by voltage
  dams.sort((a, b) => (b.h || 20) - (a.h || 20));
  subs.sort((a, b) => b.v - a.v);
  // lines: busbars inside substations dropped; simplified until the file is small enough
  const lines0 = ways.filter(w => !w.bus);
  let tol = 0.002, lines = [], txt = '';
  for (;;) {
    lines = [];
    // names (for the hover and the card) where the lines are few enough to afford them
    const named = lines0.length <= 15000;
    for (const w of lines0) { const p = simplify(w.p, tol).map(round); const q = p.filter((c, i) => !i || c[0] !== p[i - 1][0] || c[1] !== p[i - 1][1]); if (q.length > 1) lines.push({ v: w.v, p: q, ...(w.u ? { u: w.u } : {}), ...(named && w.n ? { n: w.n } : {}) }); }
    lines.sort((a, b) => a.v - b.v);                        // higher voltages drawn last, on top
    txt = JSON.stringify({ lines });
    if (txt.length <= LINES_MAX || tol > 0.05) break;
    tol *= 1.6;
  }
  const kvs = isos.map(i => KV[i]);
  fs.writeFileSync(path.join(OUT, region + '.json'), JSON.stringify({ kv: Math.min(...kvs), dams, subs, lines: lines.length }));
  fs.writeFileSync(path.join(OUT, region + '.lines.json'), txt);
  report.push(`${region} ${dams.length} 座水壩、${subs.length} 座變電所、${lines.length} 段線路（${(txt.length / 1e6).toFixed(1)} MB）`);
}
// index.json: what each country mode has (the site leaves out a switch that would show nothing)
{
  const idx = {};
  for (const f of fs.readdirSync(OUT).filter(f => /^[a-z]+\.json$/.test(f) && f !== 'index.json')) {
    const d = JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8'));
    idx[f.slice(0, -5)] = { d: d.dams?.length || 0, s: d.subs?.length || 0, l: d.lines || 0 };
  }
  fs.writeFileSync(path.join(OUT, 'index.json'), JSON.stringify(idx));
}
console.log('水利與電網：\n  ' + report.join('\n  '));
