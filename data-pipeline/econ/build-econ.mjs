// Two map layers for every country mode, each with its own switch (標記 menu):
//   power plants — the WRI Global Power Plant Database 1.3.0 (CC BY 4.0), reduced in gppd.tsv to the countries of
//                  the country modes: name, fuel, capacity, owner, year of commissioning, source;
//   special zones — industrial parks, export-processing zones, special economic zones, free-trade zones and
//                  financial or business districts that a government set up and that worked, from
//                  data-pipeline/<region>/zones.tsv (hand-made from Wikipedia and official sources).
// Writes public/data/econ/<region>.json, loaded only when one of the two switches is on.
//   node data-pipeline/econ/build-econ.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as OpenCC from 'opencc-js';

const here = path.dirname(fileURLToPath(import.meta.url)), DP = path.resolve(here, '..'), OUT = path.resolve(DP, '..', 'public', 'data', 'econ');
const toHans = OpenCC.Converter({ from: 'tw', to: 'cn' });
// which countries' plants each mode shows (the Republic of China mode shows those of China it lived to see)
const COUNTRIES = { taiwan: ['TWN'], china: ['CHN'], prc: ['CHN'], japan: ['JPN'], korea: ['KOR', 'PRK'], vietnam: ['VNM'], thailand: ['THA'], indonesia: ['IDN'],
  philippines: ['PHL'], india: ['IND'], iran: ['IRN'], turkey: ['TUR'], egypt: ['EGY'], morocco: ['MAR'], russia: ['RUS'], poland: ['POL'], germany: ['DEU'], france: ['FRA'],
  uk: ['GBR'], spain: ['ESP'], italy: ['ITA'], usa: ['USA'], mexico: ['MEX'], brazil: ['BRA'], argentina: ['ARG'] };
export const FUELS = ['Coal', 'Gas', 'Oil', 'Nuclear', 'Hydro', 'Wind', 'Solar', 'Biomass', 'Geothermal', 'Waste', 'Storage', 'Cogeneration', 'Petcoke', 'Wave and Tidal', 'Other'];
const ZONE_KINDS = ['epz', 'sez', 'ftz', 'park', 'sci', 'fin', 'biz'];

const rows = f => fs.readFileSync(f, 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => l.split('\t'));
const byCountry = {}, srcUrl = {};
// rows of the WRI list found wrong by hand (wri_drop.tsv: misplaced duplicates of plants mapped from another source)
const DROP = new Set(fs.existsSync(path.join(here, 'wri_drop.tsv')) ? rows(path.join(here, 'wri_drop.tsv')).map(r => r[0]) : []);
for (const [c, name, id, mw, lat, lon, fuel, other, year, owner, source, url, ydata] of rows(path.join(here, 'gppd.tsv'))) {
  if (c === 'country' || DROP.has(id)) continue;
  const f = FUELS.indexOf(fuel); if (f < 0) throw new Error(`gppd.tsv ${id}: fuel ${fuel}`);
  const y = parseFloat(year);
  if (+mw < 1) continue;                               // under 1 MW: rooftop-size, left out
  (byCountry[c] ||= []).push({ n: name, ...(c === 'USA' ? { eia: +id.slice(3) } : {}), f, mw: +(+mw).toFixed(1), x: +(+lon).toFixed(4), y: +(+lat).toFixed(4),
    // commissioning year when the database has it, else the year of its capacity data (shown from then on)
    a: isFinite(y) ? Math.floor(y) : +(ydata || 2019), k: isFinite(y) ? 1 : 0,
    ...(other ? { of: other.split('/').map(o => FUELS.indexOf(o)).filter(i => i >= 0) } : {}),
    ...(owner ? { o: owner } : {}), s: source, ...(url ? { u: url } : {}) });
  srcUrl[source] ||= url;
}
fs.mkdirSync(OUT, { recursive: true });
const ym = s => { const m = String(s).match(/^(-?\d+)(?:-(\d+))?$/); if (!m) throw new Error('bad date ' + s); return +m[1] + ((+m[2] || 1) - 1) / 12; };
// plants closed after the WRI snapshot (retired.tsv): their last month, so they leave the map
const retired = new Map(fs.readFileSync(path.join(DP, 'econ', 'retired.tsv'), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#'))
  .map(l => { const [iso, name, b, , mw, a, , fuel] = l.split('\t'); return [iso + '|' + name, { b, mw, a, fuel }]; }));
// (its optional columns: the operator's own capacity in MW and first commercial month, where the WRI list's differ,
// the source, and the fuel the remaining units burn where the old ones were replaced by units of another)
// the United States: EIA-860M (us_eia860m.tsv: plants that retired 50 MW or more since 2019) by EIA plant code, the
// WRI list's id: a plant with nothing left in operation closes at its last unit's retirement; the others take their
// capacity and main fuel now
{
  const f = path.join(here, 'us_eia860m.tsv');
  const E = fs.existsSync(f) ? new Map(rows(f).map(([id, now, fuel, , ym]) => [+id, { now: +now, fuel, ym }])) : new Map();
  for (const p of byCountry.USA || []) {
    const e = p.eia != null && E.get(p.eia); if (!e) continue;
    if (!(e.now > 0)) { p.b = ym(e.ym); continue; }
    p.mw = e.now; const g = FUELS.indexOf(e.fuel); if (g >= 0) { p.f = g; p.fx = 1; }
  }
}
const biggest = new Map();
for (const [iso, list] of Object.entries(byCountry)) for (const p of list) { const k = iso + '|' + p.n, q = biggest.get(k); if (!q || p.mw > q.mw) biggest.set(k, p); }
for (const [iso, list] of Object.entries(byCountry)) for (const p of list) {
  // "name@Fuel" where the WRI list has two plants of one name (Ohi: the nuclear plant and the oil-fired one)
  // (a plain name is the largest plant of that name: a small solar farm called "Taean" is not the Taean power station)
  const r = retired.get(iso + '|' + p.n + '@' + FUELS[p.f]) || (p === biggest.get(iso + '|' + p.n) && retired.get(iso + '|' + p.n)); if (!r) continue;
  if (r.fuel) { const f = FUELS.indexOf(r.fuel); if (f < 0) throw new Error(`retired.tsv ${p.n}: fuel ${r.fuel}`); p.f = f; p.fx = 1; }   // units rebuilt for another fuel (kept over OpenStreetMap's below)
  if (r.b) p.b = ym(r.b);
  if (r.mw) p.mw = +r.mw;
  if (r.a) { p.a = +r.a.slice(0, 4); p.k = 1; }
}
// (after the corrections above, so a plant rebuilt for another fuel meets its OpenStreetMap entry under the new one)
// OpenStreetMap plants (fetch-osm-plants.mjs): a plant within 3 km of one of the WRI list with the same fuel is that
// one (its commissioning year fills a missing one); the others are added
const ISO3 = { TW: 'TWN', CN: 'CHN', JP: 'JPN', KR: 'KOR', KP: 'PRK', VN: 'VNM', TH: 'THA', ID: 'IDN', PH: 'PHL', IN: 'IND', IR: 'IRN', TR: 'TUR', EG: 'EGY', MA: 'MAR', RU: 'RUS', PL: 'POL', DE: 'DEU', FR: 'FRA', GB: 'GBR', ES: 'ESP', IT: 'ITA', US: 'USA', MX: 'MEX', BR: 'BRA', AR: 'ARG' };
const osmFile = path.join(here, 'osm_plants.tsv');
let osmAdded = 0, moved = 0;
if (fs.existsSync(osmFile)) {
  const near = (p, x, y) => Math.abs(p.y - y) < 0.03 && Math.abs(p.x - x) < 0.03 / Math.max(0.2, Math.cos(y * Math.PI / 180));
  for (const [iso, name, oid, mwv, lat, lon, fuel, year, op, wd, local] of rows(osmFile)) {
    const c = ISO3[iso]; if (!c) continue;
    const list = (byCountry[c] ||= []), f = FUELS.indexOf(fuel) < 0 ? FUELS.indexOf('Other') : FUELS.indexOf(fuel), x = +(+lon).toFixed(4), y = +(+lat).toFixed(4);
    let same = list.find(p => p.f === f && near(p, x, y));
    // the WRI list's place can be several km off: one of the same fuel and name (spaces, case and "power plant" aside)
    // within 15 km is the same plant too (capacity alone is not enough: neighbouring plants are often built alike), and takes OpenStreetMap's place (drawn from the plant's own outline)
    if (!same) {
      const key = s => String(s).toLowerCase().replace(/power (plant|station)|plant|station|[^a-z0-9]/g, '');
      const sameName = (a, b) => a.length > 4 && b.length > 4 && a === b;
      const km = p => Math.hypot((p.x - x) * 111 * Math.cos(y * Math.PI / 180), (p.y - y) * 111);
      same = list.find(p => p.f === f && p.s !== 'OpenStreetMap' && !p.om && km(p) < 15 && sameName(key(p.n), key(name)));
      // the same name close by under another fuel: a plant converted or rebuilt (Anegasaki: oil units replaced by
      // gas ones), the lists disagreeing on its fuel; OpenStreetMap's is the newer
      if (!same) { same = list.find(p => p.s !== 'OpenStreetMap' && !p.om && km(p) < 5 && sameName(key(p.n), key(name))); if (same && f !== FUELS.indexOf('Other') && !same.fx) same.f = f; }
      // a different name for the same capacity a few km away (扇島パワーステーション = Ohgishima, 1,221 MW): the WRI
      // list's place was off and its name is the romanised one
      if (!same && +mwv >= 50) same = list.find(p => p.s !== 'OpenStreetMap' && !p.om && km(p) < 6 && Math.abs(p.mw - +mwv) <= Math.max(2, p.mw * 0.01));
      // two thermal plants on the same spot with about the same capacity are one plant the lists file under
      // different fuels (oil or gas, coal or cogeneration: Ulsan, Ishikawa)
      const THERMAL = ['Coal', 'Gas', 'Oil', 'Cogeneration', 'Petcoke', 'Other'].map(t => FUELS.indexOf(t));
      if (!same && +mwv >= 20 && THERMAL.includes(f)) same = list.find(p => p.s !== 'OpenStreetMap' && !p.om && THERMAL.includes(p.f) && km(p) < 1 && Math.abs(p.mw - +mwv) <= p.mw * 0.15);
      if (same) { same.om = 1; console.log(`  ${c} ${same.n} = OSM ${name}（${km(same).toFixed(1)} km）`); same.x = x; same.y = y; moved++; }
    }
    if (same) { if (!same.k && year) { same.a = +year; same.k = 1; } if (wd && !same.q) same.q = wd; if (op && !same.o) same.o = op; continue; }   // OSM's Wikidata item (plant-wiki.mjs finds its articles)
    const kind = { n: 'node', w: 'way', r: 'relation' }[oid[0]];
    list.push({ n: name + (local ? `（${local}）` : ''), f, mw: mwv ? +mwv : 0, ...(mwv ? {} : { mu: 1 }), x, y, a: year ? +year : 2024, k: year ? 1 : 0,
      ...(op ? { o: op } : {}), ...(wd ? { q: wd } : {}), s: 'OpenStreetMap', u: `https://www.openstreetmap.org/${kind}/${oid.slice(1)}` });
    srcUrl.OpenStreetMap ||= 'https://www.openstreetmap.org/';
    osmAdded++;
  }
}
for (const [region, cs] of Object.entries(COUNTRIES)) {
  // China (Republic) mode: only plants known to have been built before 1950 belong to the Republic's China;
  // plants without a known commissioning year are counted with the modern country (the PRC mode), not here
  const plants = cs.flatMap(c => byCountry[c] || []).filter(p => region !== 'china' || (p.k && p.a <= 1949)).sort((a, b) => b.mw - a.mw);
  const sources = {};
  for (const p of plants) { delete p.om; delete p.fx; delete p.eia; if (p.u && p.u === srcUrl[p.s]) delete p.u; sources[p.s] = srcUrl[p.s] || ''; }
  const zf = path.join(DP, region, 'zones.tsv');
  const zones = fs.existsSync(zf) ? rows(zf).map(([kind, id, a, b, lon, lat, hant, en, ja, dh = '', de = '', dj = '', wzh = '', wen = '', key = '']) => {
    if (!ZONE_KINDS.includes(kind)) throw new Error(`${region}/zones.tsv ${id}: kind ${kind}`);
    if (!isFinite(+lon) || !isFinite(+lat)) throw new Error(`${region}/zones.tsv ${id}: place`);
    return { kind, id, a: ym(a), b: b ? ym(b) : 9999, x: +lon, y: +lat, n: [en, hant, toHans(hant), ja], d: [de, dh, toHans(dh), dj], w: [wzh, wen], ...(key === '1' ? { key: 1 } : {}) };
  }) : [];
  fs.writeFileSync(path.join(OUT, region + '.json'), JSON.stringify({ plants, sources, zones }));
  { const { splitEcon } = await import('./split-econ.mjs'); splitEcon(region); }      // the site reads <region>.big / .small.json
  if (region === 'taiwan') console.log('OpenStreetMap 補充', osmAdded, '座；位置較遠但同一座而合併', moved, '座');
  console.log(region.padEnd(12), String(plants.length).padStart(5), 'plants', String(zones.length).padStart(3), 'zones');
}
{ const { writeEconIndex } = await import('./split-econ.mjs'); writeEconIndex(); }   // econ/index.json: which modes have plants and zones, from when
