// Loads the pre-built data in public/data (all self-hosted, nothing fetched from third parties).
import { feature } from 'topojson-client';
import { geoArea, geoCentroid } from 'd3-geo';
import polylabel from 'polylabel';

const BASE = import.meta.env.BASE_URL + 'data/';
const json = p => fetch(BASE + p).then(r => { if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); });

export const store = {
  meta: null, polities: null, base: null, physical: null, disputed: [], chunks: new Map(), pending: new Map(),
};

export async function loadCore() {
  // the first map needs only the coarse 1:110m land: the 1:50m coastline (260 kB) follows in the background and
  // replaces it when it arrives (store.onBase redraws), so a slow connection gets a map sooner
  const [meta, polities, disputed, base110, anchors] = await Promise.all([
    json('meta.json'), json('polities.json'), json('disputed.json'), json('base110.json'), json('anchors.json').catch(() => ({})),
  ]);
  // coarse 1:110m land, used while the map is being dragged (re-projecting 1:50m every frame is slow)
  const o = Object.keys(base110.objects);
  store.coarse = { land: feature(base110, base110.objects[o.find(k => /land/.test(k))]), lakes: { type: 'FeatureCollection', features: [] }, rivers: { type: 'FeatureCollection', features: [] } };
  store.meta = meta;
  store.polities = polities;
  // modern countries' own label points (anchors.py): label a polity in its home part, not its biggest piece
  store.anchors = anchors;
  store.base = store.coarse;
  store.baseReady = json('base50.json').then(base => {
    store.base = {
      land: feature(base, base.objects.ne_50m_land),
      lakes: feature(base, base.objects.ne_50m_lakes),
      rivers: feature(base, base.objects.ne_50m_rivers_lake_centerlines),
    };
    store.onBase?.();
  }).catch(() => {});
  store.disputed = feature(disputed, disputed.objects.disputed).features;
  for (const f of store.disputed) f.properties.lp = labelPoint(f);
  return store;
}

const physOf = t => ({
  bathy: feature(t, t.objects.bathy).features.sort((a, b) => +a.properties.depth - +b.properties.depth),
  regions: feature(t, t.objects.regions).features,
  ice: feature(t, t.objects.ice),
});
// the terrain base map: first the light version (physical_lo.json, data-pipeline/make-physical-lo.mjs), the full
// one when the map is zoomed in (loadPhysicalFull)
export async function loadPhysical() {
  if (store.physical) return store.physical;
  store.physicalP ||= json('physical_lo.json').catch(() => { store.physicalFull = true; return json('physical.json'); })
    .then(t => (store.physical ||= physOf(t)));
  return store.physicalP;
}
let physFullP = null;
// resolves true when the full terrain has replaced the light one
export function loadPhysicalFull() {
  if (store.physicalFull) return Promise.resolve(false);
  return (physFullP ||= json('physical.json').then(t => { store.physical = physOf(t); store.physicalFull = true; return true; }).catch(() => false));
}

// present-day borders (Natural Earth 1:50m land boundary lines) for the "modern borders" overlay
export async function loadModern() {
  if (store.modern) return store.modern;
  const t = await json('modern.json');
  store.modern = feature(t, t.objects.modern);
  return store.modern;
}
// 1:10m rivers and lakes, used when zoomed in; plus local river sets (Taiwan) where Natural Earth has none
// The detailed rivers and lakes come in 20° tiles (data/detail, data-pipeline/split-detail.mjs): only the tiles
// around the part of the map on screen are loaded. view: { lon, lat, k }. Resolves true when something new arrived
// (store.detail then holds every tile loaded so far, store.detailV counts the changes).
const detailTiles = new Map();                     // "x_y" → Promise<{ rivers, lakes }>
let detailIndex = null, twRivers = null;
export async function loadDetail(view = { lon: 0, lat: 0, k: 4 }) {
  detailIndex ||= json('detail/index.json').catch(() => null);
  twRivers ||= fetch(BASE + 'rivers_tw.json').then(r => (r.ok ? r.json() : null)).then(tw => tw && feature(tw, tw.objects[Object.keys(tw.objects)[0]])).catch(() => null);
  const I = await detailIndex;
  let want;
  if (!I) want = ['all'];                           // a build without tiles: the whole file
  else {
    const T = I.tile, have = new Set(I.tiles), r = Math.min(180, 220 / Math.max(1, view.k));
    const lat0 = Math.max(-90, view.lat - r * 0.6), lat1 = Math.min(90, view.lat + r * 0.6);
    want = [];
    for (let x = Math.floor((view.lon - r) / T); x <= Math.floor((view.lon + r) / T); x++)
      for (let y = Math.floor(lat0 / T); y <= Math.floor(Math.min(89.9, lat1) / T); y++) {
        const n = 360 / T, xx = (((x + n / 2) % n) + n) % n - n / 2, key = `${xx}_${y}`;   // across the date line
        if (have.has(key) && !want.includes(key)) want.push(key);
      }
  }
  const fresh = want.filter(k => !detailTiles.has(k));
  for (const k of fresh) detailTiles.set(k, json(k === 'all' ? 'detail.json' : `detail/${k}.json`)
    .then(t => ({ rivers: feature(t, t.objects.rivers).features, lakes: feature(t, t.objects.lakes).features })).catch(() => null));
  if (!fresh.length && store.detail) return false;
  await Promise.all(want.map(k => detailTiles.get(k)));
  const all = (await Promise.all([...detailTiles.values()])).filter(Boolean);
  store.detail = { rivers: { type: 'FeatureCollection', features: all.flatMap(t => t.rivers) },
    lakes: { type: 'FeatureCollection', features: all.flatMap(t => t.lakes) }, local: await twRivers };
  store.detailV = (store.detailV || 0) + 1;
  return true;
}

export function chunkFor(year) {
  return store.meta.chunks.find(c => year >= c.from && year <= c.to);
}

export function loadChunk(c) {
  if (store.chunks.has(c.id)) return Promise.resolve(store.chunks.get(c.id));
  if (store.pending.has(c.id)) return store.pending.get(c.id);
  // a failed download (a request cut off while the timeline is dragged fast) is tried again, and if it still fails
  // it is forgotten, so that the next request for this period starts afresh instead of failing for ever
  const get = (n = 2) => json('chunks/' + c.id + '.json').catch(e => { if (n > 0) return new Promise(r => setTimeout(r, 400)).then(() => get(n - 1)); throw e; });
  const p = get().then(t => {
    const fc = feature(t, t.objects[c.id]).features;
    for (const f of fc) {
      f.properties.area = flatArea(f);
      lazyLabelPoint(f);
    }
    // big polities first, so that enclaves and small states are drawn on top
    fc.sort((a, b) => b.properties.area - a.properties.area);
    store.chunks.set(c.id, fc);
    store.pending.delete(c.id);
    return fc;
  }, e => { store.pending.delete(c.id); throw e; });
  store.pending.set(c.id, p);
  return p;
}

// features alive in `year` (synchronous; returns null if the chunk is not loaded yet)
export function featuresFor(year) {
  const c = chunkFor(year);
  if (!c) return null;
  const fc = store.chunks.get(c.id);
  if (!fc) return null;
  return fc.filter(f => f.properties.a <= year && year <= f.properties.b);
}

// is this point well inland? From a picture of the land on a 0.1° grid with a wide coast line drawn over it
let inlandOf = null;
function inland(lon, lat) {
  if (inlandOf?.land !== store.base.land) {
    const W = 3600, H = 1800, c = document.createElement('canvas'); c.width = W; c.height = H;
    const g = c.getContext('2d', { willReadFrequently: true }), path = new Path2D();
    for (const f of store.base.land.features) { const m = f.geometry; if (!m) continue;
      for (const poly of m.type === 'Polygon' ? [m.coordinates] : m.coordinates) for (const r of poly) { r.forEach((p, i) => path[i ? 'lineTo' : 'moveTo']((p[0] + 180) * 10, (90 - p[1]) * 10)); path.closePath(); } }
    g.fillStyle = g.strokeStyle = '#000'; g.fillRect(0, 0, W, H); g.fillStyle = '#fff'; g.fill(path, 'evenodd'); g.lineWidth = 8; g.stroke(path);
    const d = g.getImageData(0, 0, W, H).data, px = new Uint8Array(W * H); for (let i = 0; i < px.length; i++) px[i] = d[i * 4] > 127 ? 1 : 0;
    inlandOf = { land: store.base.land, px };
  }
  return inlandOf.px[Math.max(0, Math.min(1799, Math.floor((90 - lat) * 10))) * 3600 + Math.max(0, Math.min(3599, Math.floor((lon + 180) * 10)))] === 1;
}
// the lines between different polities, without their coasts: the polities' own shapes are coarser than the 1:50m land
// and run out over the sea, which a mode that draws submarine cables must not show (feats: from featuresFor).
// Lines that two polities share are kept, and so are those of one alone (neighbours whose shapes do not quite meet)
// where they run well inland.
let innerLast = null;
export function innerBorders(feats) {
  if (innerLast && innerLast.land === store.base.land && innerLast.feats.length === feats.length && feats.every((f, i) => f === innerLast.feats[i])) return innerLast.line;
  const key = p => p[0].toFixed(4) + ',' + p[1].toFixed(4), segs = new Map();
  const rings = f => { const g = f.geometry; return !g ? [] : g.type === 'Polygon' ? g.coordinates : g.type === 'MultiPolygon' ? g.coordinates.flat() : []; };
  const each = (f, fn) => { for (const r of rings(f)) { let a = key(r[0]); for (let i = 1; i < r.length; i++) { const b = key(r[i]); fn(a < b ? a + '|' + b : b + '|' + a, r[i - 1], r[i]); a = b; } fn(null); } };
  for (const f of feats) each(f, k => { if (!k) return; const p = segs.get(k); if (p === undefined) segs.set(k, f.properties.p); else if (p !== f.properties.p) segs.set(k, true); });
  const out = [];
  for (const f of feats) { let cur = null;
    each(f, (k, a, b) => {
      if (k && (segs.get(k) === true || segs.get(k) !== false && inland((a[0] + b[0]) / 2, (a[1] + b[1]) / 2))) { segs.set(k, false); if (cur) cur.push(b); else out.push(cur = [a, b]); } else cur = null;
    }); }
  const line = { type: 'MultiLineString', coordinates: out };
  innerLast = { feats, line, land: store.base.land };
  return line;
}

export function countFor(year) {
  const m = store.meta;
  return m.counts[Math.max(0, Math.min(m.counts.length - 1, year - m.from))];
}

// area in steradians, from the flat lon/lat rings scaled by the cosine of their latitude: within a few per cent of
// the spherical area (enough for drawing order and size thresholds) at a fraction of its cost, for a whole chunk
function flatArea(f) {
  const g = f.geometry; if (!g) return 0;
  const polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : null;
  if (!polys) return geoArea(f);
  const k = (Math.PI / 180) ** 2; let t = 0;
  for (const p of polys) p.forEach((r, i) => {
    let y = 0; for (const c of r) y += c[1];
    const a = Math.abs(ringArea(r)) * Math.cos(y / r.length * Math.PI / 180) * k;
    t += i ? -a : a;
  });
  return t;
}
// a chunk holds every polity of a few centuries: the label point (a costly search) is found only for those
// actually drawn, the first time one is asked for, and kept
function lazyLabelPoint(f) {
  let v;
  Object.defineProperty(f.properties, 'lp', { configurable: true, enumerable: true, get: () => (v === undefined ? (v = labelPoint(f)) : v), set: x => { v = x; } });
}

// Label anchor: pole of inaccessibility of the home ring — the one containing (or nearest to) the polity's
// anchor when it has one (modern countries, see anchors.py), otherwise the largest ring
// (planar lon/lat is good enough for placement)
function labelPoint(f) {
  const g = f.geometry;
  if (!g) return null;
  let polys = g.type === 'Polygon' ? [g.coordinates] : g.type === 'MultiPolygon' ? g.coordinates : [];
  if (!polys.length) return geoCentroid(f);
  let best = null, bestA = -1;
  for (const p of polys) {
    const a = Math.abs(ringArea(p[0]));
    if (a > bestA) { bestA = a; best = p; }
  }
  const an = store.anchors?.[f.properties.p];
  if (an && polys.length > 1) {
    let home = polys.find(p => inRing(an, p[0]));
    if (!home) {                                   // nearest sizeable ring within ~6°
      let d0 = 36;
      for (const p of polys) {
        if (Math.abs(ringArea(p[0])) < bestA * 0.02) continue;
        for (const c of p[0]) { const d = (c[0] - an[0]) ** 2 + (c[1] - an[1]) ** 2; if (d < d0) { d0 = d; home = p; } }
      }
    }
    if (home && Math.abs(ringArea(home[0])) > bestA * 0.02) best = home;
  }
  // rings that cross the antimeridian: fall back to the spherical centroid
  const xs = best[0].map(c => c[0]);
  if (Math.max(...xs) - Math.min(...xs) > 300) return geoCentroid(f);
  // precision relative to the ring's size: a continent-sized ring needs no 0.05° search
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const c of best[0]) { if (c[0] < x0) x0 = c[0]; if (c[0] > x1) x1 = c[0]; if (c[1] < y0) y0 = c[1]; if (c[1] > y1) y1 = c[1]; }
  const pt = polylabel(best, Math.max(0.05, Math.min(x1 - x0, y1 - y0) / 40));
  return [pt[0], pt[1]];
}
function inRing([x, y], r) {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function ringArea(r) {
  let s = 0;
  for (let i = 0, n = r.length, j = n - 1; i < n; j = i++) s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]);
  return s / 2;
}

// ---- polity table helpers --------------------------------------------------------------------
// row: [en, zhHant, zhHans, ja, color, flags, altEn, altHant, altHans, altJa, qid, y0, y1]
// Names that change within one polity's years, until the next full build splits the row (overrides/names.tsv has
// the same change): by the polity's English name, from a year on, the name in each column [en, zh-Hant, zh-Hans,
// ja] (empty keeps it) and an alternate name shown beside it. The Republic of China after its government moved to
// Taiwan in December 1949: "Taiwan" in English.
const ERA_NAMES = { 'Republic of China': [[1950, ['Taiwan', '', '', ''], ['Republic of China', '', '', '']]] };
const eraOf = (r, year) => (ERA_NAMES[r[0]] || []).find(([from]) => year >= from);
export const P = {
  name(id, col) { const r = store.polities[id], e = eraOf(r, store.year ?? -Infinity); return (e && e[1][col]) || r[col] || r[0]; },
  alt(id, altCol) { const r = store.polities[id], e = eraOf(r, store.year ?? -Infinity), c = { 6: 0, 7: 1, 8: 2, 9: 3 }[altCol]; return (e && e[2][c]) || r[altCol] || ''; },
  color(id) { return store.polities[id][4]; },
  flags(id) { return store.polities[id][5]; },
  row(id) { return store.polities[id]; },
};
