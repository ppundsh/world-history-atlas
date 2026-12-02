import { isEmph, ring } from './emph.js';
import { callout, obstacle } from './callouts.js';
import { feature, mesh } from 'topojson-client';
// The Taiwan reservoir mode (臺灣水庫水情): every reservoir drawn as its real storage area, at its real size, filled
// from the bottom as far as it is full. The outlines are built ahead (data-pipeline/reservoir/build-reservoirs.mjs,
// public/data/reservoirs.json); the readings are fetched live from the Water Resources Agency's open data (both under
// 政府資料開放授權條款－第1版), which lets browsers read it, and refreshed every ten minutes while the mode is on.
// The agency asks that storage levels not be shown in green, yellow, orange or red (its water-supply warning
// lights use those): only blues here.
const HOURLY = 'https://opendata.wra.gov.tw/api/v2/2be9044c-6e44-4856-aad5-dd108c2e6679?sort=_importdate%20asc&format=JSON';
const DAILY = 'https://opendata.wra.gov.tw/api/v2/51023e88-4c76-4dbc-bbb9-470da690d539?sort=_importdate%20asc&format=JSON';
export const RES_SOURCES = { hourly: 'https://data.gov.tw/dataset/45501', daily: 'https://data.gov.tw/dataset/41568', shape: 'https://data.gov.tw/dataset/13795' };
const REFRESH_MS = 10 * 60 * 1000;
const state = { shapes: null, live: null, error: null, at: 0, loading: null };
let onChange = null;
export const onReservoirs = fn => { onChange = fn; };
export const resState = () => state;

const num = v => (v === '' || v == null || !isFinite(+v) ? null : +v);
const time = s => (s ? new Date(s.replace(/^(\d{4}-\d\d-\d\d)T?(\d\d:\d\d(:\d\d)?)?$/, (m, d, t) => `${d}T${t || '00:00:00'}+08:00`)).getTime() : NaN);
// the readings of each reservoir: the latest effective storage and water level, and the change over about a day
function digest(hourly, daily) {
  const by = new Map();
  for (const r of hourly || []) {
    const id = r.reservoiridentifier, t = time(r.observationtime), v = num(r.effectivewaterstoragecapacity); if (!id || !isFinite(t)) continue;
    (by.get(id) || by.set(id, []).get(id)).push({ t, v, lv: num(r.waterlevel), st: r.statustype });
  }
  const cap = new Map((daily || []).map(r => [r.reservoiridentifier, num(r.capacity)]));
  const out = new Map();
  for (const [id, list] of by) {
    list.sort((a, b) => a.t - b.t);
    const withV = list.filter(x => x.v != null), cur = withV[withV.length - 1]; if (!cur) continue;
    // the reading closest to 24 hours before the latest one (between 18 and 30 hours before)
    let prev = null; for (const x of withV) { const d = cur.t - x.t; if (d >= 18 * 3600e3 && d <= 30 * 3600e3 && (!prev || Math.abs(d - 86400e3) < Math.abs(cur.t - prev.t - 86400e3))) prev = x; }
    out.set(id, { v: cur.v, lv: cur.lv ?? list[list.length - 1].lv, t: cur.t, d: prev ? cur.v - prev.v : null, dh: prev ? Math.round((cur.t - prev.t) / 3600e3) : null, cap: cap.get(id) ?? null });
  }
  return out;
}
const getJson = (u, ms = 30000) => fetch(u, { signal: AbortSignal.timeout(ms) }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); });
export function loadReservoirs(force = false) {
  if (state.loading) return state.loading;
  if (!force && state.live && Date.now() - state.at < REFRESH_MS) return Promise.resolve(state);
  state.loading = (async () => {
    if (!state.shapes) state.shapes = await getJson(import.meta.env.BASE_URL + 'data/reservoirs.json').then(d => d.list).catch(() => []);
    try {
      const [h, d] = await Promise.all([getJson(HOURLY), getJson(DAILY).catch(() => null)]);
      state.live = digest(h, d); state.error = null; state.at = Date.now();
    } catch (e) { state.error = e.message || String(e); }
    state.loading = null; onChange?.(); return state;
  })();
  return state.loading;
}
let timer = 0;
export function reservoirTimer(on) {
  clearInterval(timer);
  if (on) timer = setInterval(() => loadReservoirs(true), REFRESH_MS);
}
// a reservoir's numbers, with its effective capacity from the live daily list, else the one stored with its outline
export function reading(s) {
  const r = s.id && state.live?.get(s.id); if (!r) return null;
  const cap = r.cap ?? s.cap, pct = cap ? Math.max(0, Math.min(100, (r.v / cap) * 100)) : null;
  return { ...r, cap, pct };
}
// blues only: pale when nearly empty, deep when full
export const waterColor = pct => { const k = Math.max(0, Math.min(1, (pct ?? 0) / 100)); return `hsl(${208 - k * 12}, ${70 + k * 15}%, ${74 - k * 40}%)`; };
const EMPTY = '#eef2f7', EDGE = '#1e3a8a';

// draws the reservoirs; adds clickable boxes ({res}) to `hits`
export function drawReservoirs(ctx, project, { k, font, col, res = true }, hits) {
  if (!res) return;                                   // the reservoirs switch
  const list = state.shapes; if (!list?.length) return;
  const W = ctx.canvas.clientWidth || 2000, H = ctx.canvas.clientHeight || 2000;
  ctx.save();
  const labels = [];
  for (const s of list) {
    const rings = []; let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, ok = true;
    for (const g of s.poly) {
      const pts = [];
      for (const p of g) { const q = project(p); if (!q) { ok = false; break; } pts.push(q); if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
      if (!ok) break; rings.push(pts);
    }
    if (!ok || x1 < -20 || y1 < -20 || x0 > W + 20 || y0 > H + 20) continue;
    const r = reading(s), size = Math.max(x1 - x0, y1 - y0), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const path = () => { ctx.beginPath(); for (const pts of rings) { pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); } };
    if (size >= 7) {
      // the real outline: empty above, water below up to the share it is full
      path(); ctx.fillStyle = EMPTY; ctx.fill('evenodd');
      if (r?.pct != null) {
        ctx.save(); path(); ctx.clip('evenodd');
        const top = y1 - (y1 - y0) * (r.pct / 100);
        ctx.fillStyle = waterColor(r.pct); ctx.fillRect(x0 - 1, top, x1 - x0 + 2, y1 - top + 1);
        ctx.restore();
      }
      path(); ctx.lineWidth = r ? 1.2 : 0.8; ctx.strokeStyle = r ? EDGE : '#64748b'; ctx.setLineDash(r ? [] : [3, 2]); ctx.stroke(); ctx.setLineDash([]);
    }
    // too small to see at this zoom: a round gauge over it, as large as its capacity allows (it still shows the level)
    let rr = 0;
    if (size < 14) {
      rr = Math.max(4, Math.min(11, 3 + Math.sqrt((r?.cap ?? s.cap ?? 100)) / 14));
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 2 * Math.PI); ctx.fillStyle = EMPTY; ctx.fill();
      if (r?.pct != null) { ctx.save(); ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 2 * Math.PI); ctx.clip(); const top = cy + rr - 2 * rr * (r.pct / 100); ctx.fillStyle = waterColor(r.pct); ctx.fillRect(cx - rr, top, 2 * rr, cy + rr - top); ctx.restore(); }
      ctx.beginPath(); ctx.arc(cx, cy, rr, 0, 2 * Math.PI); ctx.lineWidth = 1.2; ctx.strokeStyle = r ? EDGE : '#64748b'; ctx.stroke();
    }
    if (isEmph('r:' + s.n)) ring(ctx, cx, cy, Math.max(rr, size / 2) + 3, EDGE);
    const reach = Math.max(rr, size / 2, 6);
    hits.push({ x0: cx - reach, y0: cy - reach, x1: cx + reach, y1: cy + reach, res: s }); obstacle(cx, cy, reach);
    if (r || k >= 120) labels.push([s, r, cx, Math.max(cy + rr, y1), (r?.cap ?? s.cap ?? 0), cy, reach]);
  }
  // names (and how full), the largest first (placed with the other layers' names: callouts.js)
  const z = k / 30;                                    // zoom relative to the mode's whole-Taiwan view (k ≈ 46)
  labels.sort((a, b) => b[4] - a[4]);
  const phone = W < 600;                               // a phone: fewer names
  for (const [s, r, x, y, , cy, reach] of labels.slice(0, phone ? (z < 4 ? 8 : 30) : z < 2 ? 22 : z < 4 ? 50 : 140)) {
    const t2 = r?.pct != null ? `${r.pct.toFixed(1)}%` : '';
    callout(ctx, { key: 'r:' + s.n, x, y: cy, r: y - cy, pri: reach, color: EDGE, lines: [{ t: s.n, font: `700 11px ${font}`, color: '#0f172a' }, ...(t2 ? [{ t: t2, font: `600 11px ${font}`, color: EDGE }] : [])] });
  }
  ctx.restore();
}

// ---- supply areas, treatment plants and transfer mains (data-pipeline/reservoir/build-supply.mjs → supply_tw.json)
const supply = { data: null, towns: null, loading: null };
export function loadSupply() {
  supply.loading ||= fetch(import.meta.env.BASE_URL + 'data/supply_tw.json').then(r => (r.ok ? r.json() : null)).then(d => {
    if (!d) return null;
    const o = d.towns.objects.towns;
    supply.data = d; supply.towns = feature(d.towns, o).features;
    // the boundaries: between townships, and the thicker ones between counties
    supply.townLines = mesh(d.towns, o, (a, b) => a !== b && a.properties.c === b.properties.c);
    supply.countyLines = mesh(d.towns, o, (a, b) => a !== b && a.properties.c !== b.properties.c);
    // a label point for each township (the middle of its largest ring) and each county (the middle of its townships)
    const cs = new Map();
    for (const f of supply.towns) {
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
      const big = polys.map(p => p[0]).reduce((a, b) => (Math.abs(ringArea(b)) > Math.abs(ringArea(a)) ? b : a));
      f.properties.lp = [big.reduce((t, q) => t + q[0], 0) / big.length, big.reduce((t, q) => t + q[1], 0) / big.length];
      const a = Math.abs(ringArea(big)), c = cs.get(f.properties.c) || cs.set(f.properties.c, [0, 0, 0]).get(f.properties.c);
      c[0] += f.properties.lp[0] * a; c[1] += f.properties.lp[1] * a; c[2] += a;
    }
    supply.counties = [...cs].map(([n, [x, y, a]]) => ({ n, p: [x / a, y / a], a }));
    onChange?.(); return d;
  }).catch(() => null);
  return supply.loading;
}
export const supplyData = () => supply.data;
// one colour per reservoir (never the warning-light colours: no green, yellow, orange or red; and no pink, which is
// solar's), the same each time
const ZONE = ['#3b82f6', '#8b5cf6', '#0e7490', '#64748b', '#6366f1', '#a16207', '#0369a1', '#7c3aed', '#1e3a8a', '#475569', '#1d4ed8', '#9333ea', '#155e75', '#4338ca', '#78350f', '#334155'];
const zoneColor = name => { let h = 0; for (const c of name) h = (h * 31 + c.codePointAt(0)) >>> 0; return ZONE[h % ZONE.length]; };
const KIND_FILL = { well: '#a8a29e', river: '#94a3b8', bed: '#94a3b8', spring: '#cbd5e1', sea: '#64748b', other: '#cbd5e1' };
export const LINK = { raw: ['#7c2d12', 'Raw water', '原水聯通', '原水联通', '原水の連絡'], clean: ['#1d4ed8', 'Treated water', '清水聯通', '清水联通', '浄水の連絡'], agri: ['#6d28d9', 'Irrigation water', '農業用水聯通', '农业用水联通', '農業用水の連絡'] };
// flood-control works (flood.tsv): detention basins, diversion channels and tunnels, reservoir desilting tunnels
export const FLOOD = { detain: ['#0891b2', '🏞️', 'Detention basin', '滯洪池', '滞洪池', '調整池'], divert: ['#7c3aed', '🌀', 'Flood diversion', '分洪道', '分洪道', '分洪路'], desilt: ['#a16207', '⛏️', 'Desilting tunnel', '防淤隧道', '防淤隧道', '排砂トンネル'] };
// where a work's marker (and picture) sits: a point as it is, a line at its middle
// the Japan and Korea modes' works (flood_<region>.json, data-pipeline/reservoir/build-flood.mjs), loaded with the switch
const floods = {};
export function loadFlood(region) {
  const e = (floods[region] ||= { data: null, loading: null });
  e.loading ||= fetch(import.meta.env.BASE_URL + `data/flood_${region}.json`).then(r => (r.ok ? r.json() : null)).then(d => (e.data = d)).catch(() => null);
  return e.loading;
}
export const floodData = region => floods[region]?.data || null;
export const floodAt = f => (f.p.length === 1 ? f.p[0] : f.p[Math.floor(f.p.length / 2)]);
export const townColor = p => (p.m ? zoneColor(p.m) : p.k?.length ? KIND_FILL[p.k[0]] || KIND_FILL.other : null);
const ringArea = r => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]); return s / 2; };
const inRings = (x, y, rs) => { let c = false; for (const r of rs) for (let i = 0, j = r.length - 1; i < r.length; j = i++) if ((r[i][1] > y) !== (r[j][1] > y) && x < ((r[j][0] - r[i][0]) * (y - r[i][1])) / (r[j][1] - r[i][1]) + r[i][0]) c = !c; return c; };
const segDist = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy || 1, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)); return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };

// draws the chosen layers under the reservoirs; adds hit tests ({town | link | wplant, test}) to `hits`
export function drawSupply(ctx, project, { zones, links, plants, flood, admin, adminNames = true, k, font, col }, hits) {
  const d = supply.data; if (!d) return;
  const W = ctx.canvas.clientWidth || 2000, H = ctx.canvas.clientHeight || 2000;
  ctx.save();
  if (zones && supply.towns) {
    for (const f of supply.towns) {
      const p = f.properties, color = townColor(p); if (!color) continue;
      const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates, rs = [];
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const poly of polys) for (const ring of poly) { const r = []; for (const pt of ring) { const q = project(pt); if (!q) { r.length = 0; break; } r.push(q); if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; } if (r.length) rs.push(r); }
      if (!rs.length || x1 < 0 || y1 < 0 || x0 > W || y0 > H) continue;
      ctx.beginPath(); for (const r of rs) { r.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]))); ctx.closePath(); }
      ctx.globalAlpha = p.m ? 0.32 : 0.22; ctx.fillStyle = color; ctx.fill('evenodd');
      if (!admin) { ctx.globalAlpha = 0.5; ctx.lineWidth = 0.6; ctx.strokeStyle = '#fff'; ctx.stroke(); }
      ctx.globalAlpha = 1;
      hits.push({ x0, y0, x1, y1, town: p, area: true, test: (x, y) => (x >= x0 && x <= x1 && y >= y0 && y <= y1 && inRings(x, y, rs) ? 0 : Infinity) });
    }
  }
  if (admin && supply.townLines) {
    const z = k / 30;
    const lines = (ml, w, color, dash) => {
      ctx.beginPath();
      for (const line of ml.coordinates) { let pen = false; for (const pt of line) { const q = project(pt); if (!q) { pen = false; continue; } if (pen) ctx.lineTo(q[0], q[1]); else { ctx.moveTo(q[0], q[1]); pen = true; } } }
      ctx.lineWidth = w; ctx.strokeStyle = color; ctx.setLineDash(dash); ctx.stroke(); ctx.setLineDash([]);
    };
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    if (z >= 1.2) lines(supply.townLines, z < 3 ? 0.5 : 0.8, 'rgba(51,65,85,0.55)', []);
    lines(supply.countyLines, 2.6, 'rgba(255,255,255,0.75)', []);
    lines(supply.countyLines, 1.2, '#334155', [5, 3]);
    // names: the counties, and the townships once zoomed in far enough for them to fit
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const name = (t, q, size, weight, color) => { ctx.font = `${weight} ${size}px ${font}`; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.strokeText(t, q[0], q[1]); ctx.fillStyle = color; ctx.fillText(t, q[0], q[1]); };
    if (!adminNames) { /* names off (their own switch) */ }
    else if (z >= (W < 600 ? 9 : 4)) for (const f of supply.towns) { const q = project(f.properties.lp); if (q && q[0] > 0 && q[1] > 0 && q[0] < W && q[1] < H) name(f.properties.t, q, 10, 500, '#475569'); }
    else for (const c of supply.counties) { if (z < 1.6 && c.a < 0.02) continue; const q = project(c.p); if (q && q[0] > 0 && q[1] > 0 && q[0] < W && q[1] < H) name(c.n, q, 12, 700, '#1e293b'); }
  }
  if (plants) {
    const z = k / 30, side = z < 2 ? 4 : z < 5 ? 5.5 : 7;
    for (const pl of d.plants) {
      if (z < 2.5 && pl.kind !== 'res') continue;                  // zoomed out: only the plants that draw on a reservoir
      const q = project([pl.x, pl.y]); if (!q || q[0] < -5 || q[1] < -5 || q[0] > W + 5 || q[1] > H + 5) continue;
      ctx.fillStyle = pl.res.length ? zoneColor(pl.res[0]) : '#475569'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1;
      ctx.fillRect(q[0] - side / 2, q[1] - side / 2, side, side); ctx.strokeRect(q[0] - side / 2, q[1] - side / 2, side, side);
      hits.push({ x0: q[0] - side, y0: q[1] - side, x1: q[0] + side, y1: q[1] + side, wplant: pl });
    }
  }
  // the diversion channels and tunnels as lines (their markers and pictures come with the map's markers)
  if (flood) {
    for (const f of d.flood || []) {
      if (f.p.length < 2) continue;
      const pts = f.p.map(project); if (pts.some(q => !q)) continue;
      const [color] = FLOOD[f.kind] || FLOOD.divert;
      ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.lineWidth = 7; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.setLineDash([]); ctx.stroke();
      ctx.lineWidth = 4; ctx.strokeStyle = color; ctx.setLineDash(f.kind === 'desilt' ? [6, 4] : []); ctx.stroke(); ctx.setLineDash([]);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      hits.push({ x0, y0, x1, y1, flood: f, test: (x, y) => { let best = Infinity; for (let i = 1; i < pts.length; i++) best = Math.min(best, segDist(x, y, pts[i - 1], pts[i])); return best <= 7 ? best : Infinity; } });
    }
  }
  if (links) {
    for (const ln of d.links) {
      const pts = ln.p.map(project); if (pts.some(q => !q)) continue;
      const [color] = LINK[ln.kind] || LINK.clean, w = 3.2;
      ctx.beginPath(); pts.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
      ctx.lineWidth = w + 3; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.setLineDash([]); ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.lineWidth = w; ctx.strokeStyle = color; ctx.setLineDash(ln.status === 'done' ? [] : [7, 5]); ctx.stroke(); ctx.setLineDash([]);
      // an arrowhead at the end (the direction of the transfer; both ends for a two-way link)
      const head = (a, b) => { const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), s = 9; ctx.beginPath(); ctx.moveTo(b[0], b[1]); ctx.lineTo(b[0] - s * Math.cos(ang - 0.45), b[1] - s * Math.sin(ang - 0.45)); ctx.lineTo(b[0] - s * Math.cos(ang + 0.45), b[1] - s * Math.sin(ang + 0.45)); ctx.closePath(); ctx.fillStyle = color; ctx.fill(); };
      head(pts[pts.length - 2], pts[pts.length - 1]);
      if (/both|雙向/.test(ln.d[1] || '')) head(pts[1], pts[0]);
      if (k / 30 >= (W < 600 ? 7 : 2)) {                // (a phone: only far in)
        const m = pts[Math.floor(pts.length / 2)], name = ln.n[col] || ln.n[0];
        ctx.font = `700 11px ${font}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.strokeText(name, m[0] + 8, m[1]); ctx.fillStyle = color; ctx.fillText(name, m[0] + 8, m[1]);
      }
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity; for (const q of pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
      hits.push({ x0, y0, x1, y1, link: ln, test: (x, y) => { let best = Infinity; for (let i = 1; i < pts.length; i++) best = Math.min(best, segDist(x, y, pts[i - 1], pts[i])); return best <= 7 ? best : Infinity; } });
    }
  }
  ctx.restore();
}
