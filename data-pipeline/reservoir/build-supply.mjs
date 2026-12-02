// The water-supply areas of the Taiwan reservoir mode: which reservoir each township's tap water comes from.
//   台灣自來水公司供水轄區資訊 (data.gov.tw 36602, 政府資料開放授權條款－第1版): every treatment plant with its
//     position (TWD97), the area it mainly supplies (free text) and its raw water source (free text);
//   township outlines: 內政部 鄉鎮市區界線, through the npm package taiwan-atlas (towns-10t.json);
//   flood.tsv beside this script: detention basins, flood diversions and desilting tunnels (the flood-control switch);
//   links.tsv beside this script: the cross-region transfer mains with their sources; those whose roads the documents name are drawn on them (OpenStreetMap), the rest as sketches.
// For each plant the raw water source is read for a reservoir's name (the reservoirs of reservoirs.json), else the
// source's kind (river, groundwater, sea water …); the townships named in its supply area are found by name (a name
// that several counties share, such as 東區, counts only within the county the text or the plant is in). A township
// supplied from several reservoirs keeps them all; its colour is that of the reservoir named by most of its plants.
// Taipei City and parts of New Taipei are supplied by the Taipei Water Department, which this dataset does not
// cover: taipei_water.tsv adds them (hand-made from the department's published supply areas).
// Writes public/data/supply_tw.json.
//   node data-pipeline/reservoir/build-supply.mjs [--refresh]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '..', '..');
const SRC = path.join(ROOT, 'data-pipeline', 'sources', 'reservoir'), OUT = path.join(ROOT, 'public', 'data', 'supply_tw.json');
const UA = 'WorldHistoryAtlas/1.0 (https://github.com/ppundsh/world-history-atlas; reservoir mode)';
const REFRESH = process.argv.includes('--refresh');
async function cached(file, url) {
  const f = path.join(SRC, file);
  if (!REFRESH && fs.existsSync(f)) return fs.readFileSync(f, 'utf8');
  const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(120000) });
  if (!r.ok) throw new Error(`${url}：HTTP ${r.status}`);
  const t = await r.text(); fs.mkdirSync(SRC, { recursive: true }); fs.writeFileSync(f, t); return t;
}
// CSV with quoted fields that may hold commas and line breaks
function parseCsv(text) {
  const rows = []; let row = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; continue; }
    if (c === '"') q = true; else if (c === ',') { row.push(f); f = ''; } else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; } else f += c;
  }
  if (f || row.length) { row.push(f); rows.push(row); }
  return rows;
}
// TWD97 TM2 (central meridian 121°E, scale 0.9999, false easting 250 km) → longitude, latitude
function twd97(x, y) {
  const a = 6378137, f = 1 / 298.257222101, b = a * (1 - f), e2 = 1 - (b * b) / (a * a), e = Math.sqrt(e2), k0 = 0.9999, lon0 = (121 * Math.PI) / 180;
  x -= 250000; const M = y / k0, mu = M / (a * (1 - e2 / 4 - (3 * e2 * e2) / 64 - (5 * e2 ** 3) / 256));
  const e1 = (1 - Math.sqrt(1 - e2)) / (1 + Math.sqrt(1 - e2));
  const fp = mu + ((3 * e1) / 2 - (27 * e1 ** 3) / 32) * Math.sin(2 * mu) + ((21 * e1 * e1) / 16 - (55 * e1 ** 4) / 32) * Math.sin(4 * mu) + ((151 * e1 ** 3) / 96) * Math.sin(6 * mu) + ((1097 * e1 ** 4) / 512) * Math.sin(8 * mu);
  const ep2 = e2 / (1 - e2), C1 = ep2 * Math.cos(fp) ** 2, T1 = Math.tan(fp) ** 2, N1 = a / Math.sqrt(1 - e2 * Math.sin(fp) ** 2), R1 = (a * (1 - e2)) / (1 - e2 * Math.sin(fp) ** 2) ** 1.5, D = x / (N1 * k0);
  const lat = fp - ((N1 * Math.tan(fp)) / R1) * (D * D / 2 - ((5 + 3 * T1 + 10 * C1 - 4 * C1 * C1 - 9 * ep2) * D ** 4) / 24 + ((61 + 90 * T1 + 298 * C1 + 45 * T1 * T1 - 252 * ep2 - 3 * C1 * C1) * D ** 6) / 720);
  const lon = lon0 + (D - ((1 + 2 * T1 + C1) * D ** 3) / 6 + ((5 - 2 * C1 + 28 * T1 - 3 * C1 * C1 + 8 * ep2 + 24 * T1 * T1) * D ** 5) / 120) / Math.cos(fp);
  return [(lon * 180) / Math.PI, (lat * 180) / Math.PI];
}
const norm = s => String(s || '').replace(/臺/g, '台').replace(/\s+/g, '');
// topojson arcs → rings (for the point-in-polygon of each plant's own county)
function rings(topo, geom) {
  const tf = topo.transform, arcs = topo.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return tf ? [x * tf.scale[0] + tf.translate[0], y * tf.scale[1] + tf.translate[1]] : [x, y]; }); });
  const ring = idx => idx.flatMap((i, k) => { const r = i < 0 ? [...arcs[~i]].reverse() : arcs[i]; return k ? r.slice(1) : r; });
  return geom.type === 'Polygon' ? geom.arcs.map(ring) : geom.type === 'MultiPolygon' ? geom.arcs.flatMap(p => p.map(ring)) : [];
}
const inside = (pt, rs) => { let c = false; for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > pt[1]) !== (r[j][1] > pt[1]) && pt[0] < ((r[j][0] - r[i][0]) * (pt[1] - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };

const csv = parseCsv(await cached('plants.csv', 'https://www.water.gov.tw/opendata/supp7.csv'));
const head = csv[0].map(h => h.replace(/^﻿/, '').trim()), col = n => head.findIndex(h => h.startsWith(n));
const [cR, cN, cX, cY, cA, cS] = ['區處別', '淨水場名稱', 'X座標', 'Y座標', '主要供水轄區', '原水來源'].map(col);
const towns = JSON.parse(fs.existsSync(path.join(SRC, 'towns-10t.json')) ? fs.readFileSync(path.join(SRC, 'towns-10t.json'), 'utf8') : await cached('towns-10t.json', 'https://unpkg.com/taiwan-atlas/towns-10t.json'));
const TG = towns.objects.towns.geometries;
const townList = TG.map((g, i) => ({ i, county: norm(g.properties.COUNTYNAME), town: norm(g.properties.TOWNNAME), rings: rings(towns, g) }));
const counties = [...new Set(townList.map(t => t.county))];
const reservoirs = JSON.parse(fs.readFileSync(path.join(ROOT, 'public', 'data', 'reservoirs.json'), 'utf8')).list;
const core = s => norm(s).replace(/(水庫|水壩|攔河堰|人工湖|壩|堰)$/, '');
const resNames = reservoirs.map(r => r.n).filter(n => core(n).length >= 2).sort((a, b) => core(b).length - core(a).length);
// raw water named without its reservoir: the river below a reservoir or weir that regulates it (only where the
// supply is taken from that reservoir's release), for plants in the counties given (the same river names recur:
// 南投's 北勢溪 is not the one below 翡翠水庫)
const VIA = [
  [/大漢溪|鳶山堰/, '石門水庫', ['桃園市', '新北市']],
  [/新店溪|南勢溪|北勢溪/, '翡翠水庫', ['新北市', '台北市']],
  [/大安溪/, '鯉魚潭水庫', ['台中市']],                       // 鯉魚潭淨水場 (后里) treats the reservoir's water
  [/大甲溪|石岡/, '石岡壩', ['台中市']],
  [/人工湖/, '鳥嘴潭人工湖', ['彰化縣', '南投縣']],            // 嘉興淨水場 (彰化) beside 鳥嘴潭
  [/濁水溪|集集/, '集集攔河堰', ['彰化縣', '雲林縣']],
  [/高屏溪|高屏堰/, '高屏溪攔河堰', ['高雄市', '屏東縣']],
];
// (the reservoir behind a weir first: 鳶山堰's water is 石門水庫's)
const resOf = (s, county) => [...new Set(VIA.filter(([re, , cs]) => re.test(s) && (!county || cs.includes(county))).map(v => v[1]).concat(resNames.filter(n => s.includes(core(n)))))];
// counties renamed in 2010–2014, as older texts write them
const OLD = [[/台北縣/g, '新北市'], [/台中縣/g, '台中市'], [/台南縣/g, '台南市'], [/高雄縣/g, '高雄市'], [/桃園縣/g, '桃園市']];
const KIND = [[/海水|淡化/, 'sea'], [/地下水|深井|井/, 'well'], [/伏流/, 'bed'], [/湧泉|山澗|澗水/, 'spring'], [/溪|河|圳|川|潭/, 'river']];

const plants = [], townPlants = new Map(), skipped = [];
for (const r of csv.slice(1)) {
  if (!r[cN]) continue;
  const x = parseFloat(r[cX]), y = parseFloat(r[cY]);
  if (!isFinite(x) || !isFinite(y) || x < -200000 || x > 500000 || y < 2300000 || y > 2850000) { skipped.push(r[cN]); continue; }
  const [lon, lat] = twd97(x, y), src = (r[cS] || '').trim(), area = (r[cA] || '').trim();
  const s = norm(src), home = townList.find(t => inside([lon, lat], t.rings));
  const res = resOf(s, home?.county);
  const kind = res.length ? 'res' : (KIND.find(([re]) => re.test(s)) || [null, 'other'])[1];
  // the townships named in its area, in a county the text names or else the plant's own (信義、仁愛 are 基隆's
  // districts for a 基隆 plant, not 南投's townships)
  const a = OLD.reduce((t, [re, to]) => t.replace(re, to), norm(area)), named = counties.filter(c => a.includes(c) || new RegExp(`${c.replace(/[縣市]$/, '')}(?![里村路街巷鄰])`).test(a));   // not 新北里
  const served = [];
  for (const t of townList) {
    const short = t.town.replace(/[區鄉鎮市]$/, '');
    if (!(a.includes(t.town) || (short.length >= 2 && new RegExp(`[（(、：:，,]${short}[（(、：:，,區鄉鎮市]|^${short}[（(、：:，,區鄉鎮市]`).test(a)))) continue;
    if (!(named.includes(t.county) || home?.county === t.county)) continue;
    served.push(t.i);
  }
  // a whole county or city named without townships (嘉義市, 大台中地區): all its townships, counted at half weight
  // where the township also has plants of its own named for it
  const whole = new Set();
  for (const c of named) if ((new RegExp(`${c}(、|，|$|等|全)`).test(a) || new RegExp(`大${c.replace(/[縣市]$/, '')}地區|全${c.replace(/[縣市]$/, '')}`).test(a)) && !served.some(i => townList[i].county === c)) for (const t of townList) if (t.county === c) { served.push(t.i); whole.add(t.i); }
  const id = plants.length;
  plants.push({ n: r[cN].trim(), x: +lon.toFixed(5), y: +lat.toFixed(5), src, area, res, kind, reg: r[cR] });
  for (const i of served) (townPlants.get(i) || townPlants.set(i, []).get(i)).push([id, whole.has(i) ? 0.5 : 1]);
}
// Taipei Water Department (not in the dataset): taipei_water.tsv, county	town	plant	source
const TW = path.join(HERE, 'taipei_water.tsv');
if (fs.existsSync(TW)) for (const l of fs.readFileSync(TW, 'utf8').split('\n')) {
  if (!l.trim() || l.startsWith('#')) continue;
  const [county, town, plant, src, lon, lat] = l.split('\t').map(s => s.trim());
  let id = plants.findIndex(p => p.n === plant);
  if (id < 0) { id = plants.length; const s = norm(src), res = resOf(s, norm(county)); plants.push({ n: plant, x: +lon, y: +lat, src, area: '', res, kind: res.length ? 'res' : (KIND.find(([re]) => re.test(s)) || [null, 'other'])[1], reg: 'tpe' }); }
  const t = townList.find(t => t.county === norm(county) && t.town === norm(town)); if (t) (townPlants.get(t.i) || townPlants.set(t.i, []).get(t.i)).push([id, 1]);
}
// each township: its plants and reservoirs; the reservoir most of its plants draw on
const props = TG.map((g, i) => {
  const tp = townPlants.get(i) || [], ps = [...new Set(tp.map(([p]) => p))], count = new Map();
  for (const [p, w] of tp) for (const r of plants[p].res) count.set(r, (count.get(r) || 0) + w);
  const main = [...count].sort((a, b) => b[1] - a[1])[0]?.[0] || '';
  const kinds = [...new Set(ps.map(p => plants[p].kind).filter(k => k !== 'res'))];
  return { c: g.properties.COUNTYNAME, t: g.properties.TOWNNAME, p: ps, r: [...count.keys()], m: main, k: kinds };
});
TG.forEach((g, i) => { g.properties = props[i]; });
// links.tsv
const links = fs.readFileSync(path.join(HERE, 'links.tsv'), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => {
  const [id, kind, status, year, route, zh, en, ja, dzh, den, src, km, acc, rzh, ren, rsrc] = l.split('\t');
  // acc: road (drawn on the roads or canals the documents name), part, or sketch (straight lines between the works)
  return { id, kind, status, y: year ? +year : null, p: route.trim().split(/\s+/).map(t => t.split(',').map(Number)), n: [en, zh, zh, ja], d: [den, dzh], src,
    ...(km ? { km: +km } : {}), acc: acc || 'sketch', ...(rzh ? { r: [ren, rzh] } : {}), ...(rsrc ? { rs: rsrc } : {}) };
});
// flood.tsv: flood-control works (detention basins, diversions, desilting tunnels), with their picture and sources
const flood = fs.readFileSync(path.join(HERE, 'flood.tsv'), 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => {
  const [id, kind, status, year, geom, zh, en, ja, cap, dzh, den, wzh, wen, wja, img, src, by = '', pg = ''] = l.split('\t');
  // the picture column holds a Commons file, or the address of a government photo with its agency and page
  const pic = !img ? {} : /^https?:/.test(img) ? { photo: { u: img, by: by.trim(), pg: pg.trim() } } : { img };
  return { id, kind, status, y: year ? +year : null, p: geom.trim().split(/\s+/).map(t => t.split(',').map(Number)), n: [en, zh, zh, ja], ...(cap ? { cap: +cap } : {}), d: [den, dzh], w: [wzh, wen, wja], ...pic, src };
});
const out = { made: new Date().toISOString().slice(0, 10), plants, towns: { type: 'Topology', transform: towns.transform, arcs: towns.arcs, objects: { towns: towns.objects.towns } }, links, flood };
fs.writeFileSync(OUT, JSON.stringify(out));
const withRes = props.filter(p => p.m).length, withAny = props.filter(p => p.p.length).length;
console.log(`供水分區：淨水場 ${plants.length} 座（略過座標不明 ${skipped.length} 筆），鄉鎮 ${props.length} 個，其中 ${withAny} 個找到淨水場、${withRes} 個對到水庫；調度管線 ${links.length} 條（${(JSON.stringify(out).length / 1e3).toFixed(0)} kB）`);
const resCount = new Map(); for (const p of plants) for (const r of p.res) resCount.set(r, (resCount.get(r) || 0) + 1);
console.log('  各水庫的淨水場數：' + [...resCount].sort((a, b) => b[1] - a[1]).map(([r, n]) => `${r} ${n}`).join('、'));
fs.writeFileSync(path.join(SRC, 'supply-report.txt'), `略過：${skipped.join('、')}\n沒有淨水場的鄉鎮：${props.filter(p => !p.p.length).map(p => p.c + p.t).join('、')}\n`);
