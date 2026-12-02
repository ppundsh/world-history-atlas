import { isEmph, ring } from './emph.js';
import { isHidden } from './filter.js';
// Dams (Wikidata) and the high-voltage grid (OpenStreetMap) of a country mode: data-pipeline/grid/build-grid.mjs.
// Two switches of their own (標記 › 水利與電網). <region>.json (dams and substations) is loaded the first time either
// is on; <region>.lines.json (the transmission lines, the larger file) only for the grid switch.
const BASE = import.meta.env.BASE_URL + 'data/grid/';
const cache = new Map(), linesCache = new Map();
const get = u => fetch(BASE + u).then(r => (r.ok ? r.json() : null)).catch(() => null);
const EMPTY = { dams: [], subs: [], kv: 0 };
const once = (map, key, url, empty) => {
  if (!map.has(key)) map.set(key, get(url).then(d => d || empty).then(d => { map.set(key, d); return d; }));
  const v = map.get(key); return v instanceof Promise ? v : Promise.resolve(v);
};
export const loadGrid = (region, lines) => Promise.all([once(cache, region, region + '.json', EMPTY), lines ? once(linesCache, region, region + '.lines.json', { lines: [] }) : null]);
const ready = (map, key) => { const v = map.get(key); return v && !(v instanceof Promise) ? v : null; };
export const gridData = region => ready(cache, region);

// OpenStreetMap splits a transmission line into many ways (at every tap, tower change or tag change): pointing at
// one should light the whole line. chain(region, i) follows line i on from each of its ends, through joints with
// another line of the same voltage (and the same kind: overhead, underground or undersea): the one going on most nearly straight
// where several meet (within 60°), or the only one, round any corner short of doubling back, and returns the indices of all the pieces.
const TOL = 0.004, MAXTURN = 60 * Math.PI / 180, BEND = 150 * Math.PI / 180;
const ends = new Map(), chains = new Map();
const cellOf = (x, y) => Math.round(x / TOL) + ':' + Math.round(y / TOL);
function endIndex(region, L) {
  let E = ends.get(region); if (E && E.L === L) return E;
  E = { L, m: new Map() };
  L.lines.forEach((ln, i) => { const p = ln.p; if (p.length < 2) return; for (const e of [0, 1]) { const q = p[e ? p.length - 1 : 0], k = cellOf(q[0], q[1]); (E.m.get(k) || E.m.set(k, []).get(k)).push([i, e]); } });
  ends.set(region, E); return E;
}
// the direction a line leaves its end e by (e 0: its first point, 1: its last), on the ground (longitude shrunk by latitude)
function leaving(p, e) {
  const n = p.length, a = e ? p[n - 1] : p[0];
  let b = e ? p[n - 2] : p[1];
  for (let j = 2; j < n && Math.hypot(b[0] - a[0], b[1] - a[1]) < TOL * 2; j++) b = e ? p[n - 1 - j] : p[j];   // past a tiny first step
  const c = Math.cos(a[1] * Math.PI / 180);
  return Math.atan2(b[1] - a[1], (b[0] - a[0]) * c);
}
export function chain(region, i) {
  const L = ready(linesCache, region); if (!L || !L.lines[i]) return [i];
  const key = region + ':' + i; if (chains.has(key)) return chains.get(key);
  const E = endIndex(region, L), out = new Set([i]);
  for (const e0 of [0, 1]) {
    let cur = i, e = e0;
    for (let step = 0; step < 400; step++) {
      const ln = L.lines[cur], p = ln.p, q = e ? p[p.length - 1] : p[0];
      const d = leaving(p, e) + Math.PI;                 // the way the line goes on past this end
      const [cx, cy] = [Math.round(q[0] / TOL), Math.round(q[1] / TOL)];
      let best = null, bt = MAXTURN, n = 0, only = null;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (const [j, f] of E.m.get((cx + dx) + ':' + (cy + dy)) || []) {
        if (out.has(j)) continue;
        const o = L.lines[j]; if (o.v !== ln.v || (o.u || 0) !== (ln.u || 0)) continue;
        const r = o.p[f ? o.p.length - 1 : 0]; if (Math.abs(r[0] - q[0]) > TOL || Math.abs(r[1] - q[1]) > TOL) continue;
        let t = Math.abs(leaving(o.p, f) - d) % (2 * Math.PI); if (t > Math.PI) t = 2 * Math.PI - t;
        n++; only = t < BEND ? [j, f] : null;
        if (t < bt) { bt = t; best = [j, f]; }
      }
      // the only line of its voltage meeting this end: the same line turning a corner, followed round sharper bends
      if (!best && n === 1) best = only;
      if (!best) break;
      out.add(best[0]); cur = best[0]; e = 1 - best[1];   // on from the piece's other end
    }
  }
  const r = [...out]; chains.set(key, r); return r;
}

// the grid existed only from the 1890s; OpenStreetMap gives today's network, mostly without the year each part was
// built, so it is shown from 1900 on as it is now (a substation whose year is known appears from then)
export const GRID_FROM = 1900;
// voltage classes: colour, line width (px), names (English, 繁中, 简中, 日本語)
export const KV_CLASS = [
  [700, '#7f1d1d', 2.8, '700 kV +'], [450, '#c2410c', 2.3, '450–699 kV'], [300, '#d97706', 1.8, '300–449 kV'], [0, '#8b5cf6', 1.3, '150–299 kV'],
];
export const kvClass = v => KV_CLASS.find(c => v >= c[0]);
const segDist = (x, y, a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, t = L ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / L)) : 0; return Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); };
const DAM = '#1d4ed8';

// a dam: a trapezoid (the wall in cross-section) with water against it, blue on white
export function drawDam(ctx, x, y, side, alpha = 1) {
  const s = side, h = s * 0.5;
  ctx.save(); ctx.globalAlpha = alpha;
  ctx.beginPath(); ctx.arc(x, y, s * 0.62, 0, 2 * Math.PI); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.2; ctx.strokeStyle = DAM; ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x - s * 0.08, y - h); ctx.lineTo(x + s * 0.1, y - h); ctx.lineTo(x + s * 0.34, y + h * 0.7); ctx.lineTo(x - s * 0.08, y + h * 0.7); ctx.closePath();
  ctx.fillStyle = DAM; ctx.fill();
  ctx.beginPath(); ctx.moveTo(x - s * 0.44, y - h * 0.25); ctx.quadraticCurveTo(x - s * 0.3, y - h * 0.45, x - s * 0.16, y - h * 0.25);
  ctx.moveTo(x - s * 0.44, y + h * 0.2); ctx.quadraticCurveTo(x - s * 0.3, y, x - s * 0.16, y + h * 0.2);
  ctx.lineWidth = Math.max(1, s * 0.09); ctx.strokeStyle = '#38bdf8'; ctx.lineCap = 'round'; ctx.stroke();
  ctx.restore();
}
// a substation: a small square turned on its corner, white with the colour of its voltage
export function drawSub(ctx, x, y, side, v, dc = false) {
  const r = side / 2;
  ctx.save(); ctx.beginPath(); ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath();
  ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = Math.max(1.4, side / 5); ctx.strokeStyle = kvClass(v)[1]; ctx.stroke();
  if (dc) { ctx.beginPath(); ctx.arc(x, y, r * 0.32, 0, 2 * Math.PI); ctx.fillStyle = kvClass(v)[1]; ctx.fill(); }   // converter station (HVDC)
  ctx.restore();
}
const minHeight = k => (k < 1.5 ? 100 : k < 3 ? 60 : k < 6 ? 30 : 0);       // smaller dams only once zoomed in
const minKv = (k, base) => (k < 2 ? 450 : k < 4 ? 300 : base);              // lower-voltage substations only zoomed in

// draws the lines, substations and dams; adds clickable boxes ({dam | sub}) to `hits`
// whether a lon/lat box is certainly off the screen: all four corners (and its middle) project beyond the same edge
function offScreen(project, [x0, y0, x1, y1], W, H) {
  const q = [project([x0, y0]), project([x1, y0]), project([x0, y1]), project([x1, y1]), project([(x0 + x1) / 2, (y0 + y1) / 2])];
  if (q.some(p => !p)) return false;
  const M = 12;
  return q.every(p => p[0] < -M) || q.every(p => p[0] > W + M) || q.every(p => p[1] < -M) || q.every(p => p[1] > H + M);
}
export function drawGrid(ctx, project, { region, dams: showDams, grid: showGrid, subs: showSubs, year, k, col, font }, hits) {
  const d = gridData(region); if (!d) return;
  const W = ctx.canvas.clientWidth || 2000, H = ctx.canvas.clientHeight || 2000;
  const onScreen = q => q && q[0] > -10 && q[1] > -10 && q[0] < W + 10 && q[1] < H + 10;
  ctx.save();
  if (showGrid && year >= GRID_FROM) {
    const L = ready(linesCache, region);
    if (L) {
      const wk = Math.min(1.6, Math.max(0.7, Math.sqrt(k) / 1.6));
      ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.globalAlpha = 0.8;
      // underground and undersea cables (u) dashed; each line on screen can be pointed at (hits, when not too many)
      let cls = null, dash = false, hot = null;   // hot: the index of the selected line
      const seen = [], few = L.lines.length <= 20000 || k >= 8, shown = new Map();
      for (let i = 0; i < L.lines.length; i++) {
        const ln = L.lines[i], c = kvClass(ln.v), u = !!ln.u;
        if (k < 2 && ln.v < 300 && d.kv < 300) continue;
        if (isHidden('v' + KV_CLASS.indexOf(c))) continue;     // the low class only once zoomed in a little
        // a line wholly off the screen: its box's corners all beyond one edge (box worked out once per line)
        const bb = ln.bb ||= ln.p.reduce((b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [Infinity, Infinity, -Infinity, -Infinity]);
        if (offScreen(project, bb, W, H)) continue;
        if (c !== cls || u !== dash) { if (cls) ctx.stroke(); cls = c; dash = u; ctx.setLineDash(u ? [5, 3] : []); ctx.beginPath(); ctx.strokeStyle = c[1]; ctx.lineWidth = c[2] * wk; }
        let prev = null, pts = few ? [] : null, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const pt of ln.p) {
          const q = project(pt);
          if (!q) { prev = null; continue; }
          if (prev && Math.abs(q[0] - prev[0]) < W / 2) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]);
          prev = q;
          if (pts) { pts.push(q); if (q[0] < x0) x0 = q[0]; if (q[0] > x1) x1 = q[0]; if (q[1] < y0) y0 = q[1]; if (q[1] > y1) y1 = q[1]; }
        }
        if (pts && pts.length > 1 && x1 > -10 && y1 > -10 && x0 < W + 10 && y0 < H + 10) {
          const key = region + ':' + i;
          if (isEmph('g:l:' + key)) hot = i;
          shown.set(i, [pts, c, u]);
          hits.push({ x0, y0, x1, y1, pts, color: c[1], w: c[2] * wk, u, gline: { ...ln, key }, test: (x, y) => { if (x < x0 - 6 || x > x1 + 6 || y < y0 - 6 || y > y1 + 6) return Infinity; let b = Infinity; for (let j = 1; j < pts.length; j++) b = Math.min(b, segDist(x, y, pts[j - 1], pts[j])); return b <= 6 ? b + 0.5 : Infinity; } });
        }
      }
      if (cls) ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
      // the line under the pointer, thick over a white edge (as the cables of the other modes)
      if (hot != null) {
        const parts = chain(region, hot).map(j => shown.get(j)).filter(Boolean), [, c, u] = shown.get(hot);
        ctx.beginPath(); for (const [pts] of parts) pts.forEach((q, j) => (j ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
        ctx.lineWidth = c[2] * wk * 2.4 + 4; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.stroke();
        ctx.setLineDash(u ? [7, 4] : []); ctx.lineWidth = c[2] * wk * 2.4; ctx.strokeStyle = c[1]; ctx.stroke(); ctx.setLineDash([]);
      }
    }
  }
  // the substations: their own switch
  if (showSubs && year >= GRID_FROM) {
    const lim = minKv(k, d.kv), side = k < 3 ? 6 : k < 8 ? 8 : 10;
    let n = 0;
    for (const s of d.subs) {
      if (n >= 600) break;
      if (s.v < lim || (s.a && s.a > year) || isHidden('v' + KV_CLASS.indexOf(kvClass(s.v)))) continue;
      const q = project([s.x, s.y]); if (!onScreen(q)) continue;
      drawSub(ctx, q[0], q[1], side + (s.v >= 450 ? 2 : 0), s.v, s.dc);
      if (isEmph('g:s:' + s.u)) ring(ctx, q[0], q[1], side / 2 + 3, kvClass(s.v)[1]);
      const r = side / 2 + 1; hits.push({ x0: q[0] - r, y0: q[1] - r, x1: q[0] + r, y1: q[1] + r, sub: s }); n++;
    }
  }
  if (showDams) {
    // a dam whose year of completion is unknown is shown from 2000 on, paler
    const lim = minHeight(k), shown = [];
    for (const m of d.dams) {
      if (shown.length >= (k < 10 ? 80 : k < 25 ? 160 : 300)) break;   // the tallest first (d.dams is sorted): fewer at a country's whole view
      const a = m.a ?? 2000;
      if (a > year || (m.h || 20) < lim && !(m.w && k >= 3)) continue;
      const q = project([m.x, m.y]); if (!onScreen(q)) continue;
      shown.push([m, q]);
    }
    const boxes = [];
    for (let i = shown.length - 1; i >= 0; i--) {
      const [m, q] = shown[i], side = Math.min(18, 9 + (m.h || 20) / 18);
      drawDam(ctx, q[0], q[1], side, m.a != null ? 1 : 0.65);
      if (isEmph('g:d:' + m.q)) ring(ctx, q[0], q[1], side * 0.62 + 3, DAM);
      const r = side * 0.62; hits.push({ x0: q[0] - r, y0: q[1] - r, x1: q[0] + r, y1: q[1] + r, dam: m });
      boxes.push([q[0] - r, q[1] - r, q[0] + r, q[1] + r]);
    }
    // names of the tallest on screen, once zoomed in, where there is room
    if (k >= 3 && shown.length) {
      ctx.font = `600 10.5px ${font}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      let named = 0;
      for (const [m, q] of shown) {
        if (named >= 30) break;
        const name = m.n[col] || m.n[0] || m.n[1]; if (!name) continue;
        const x = q[0] + 10, w = ctx.measureText(name).width, bx = [x, q[1] - 7, x + w, q[1] + 7];
        if (boxes.some(b => bx[0] < b[2] && b[0] < bx[2] && bx[1] < b[3] && b[1] < bx[3])) continue;
        boxes.push(bx); named++;
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.strokeText(name, x, q[1]); ctx.fillStyle = DAM; ctx.fillText(name, x, q[1]);
      }
    }
  }
  ctx.restore();
}
