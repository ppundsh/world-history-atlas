import { isEmph, ring } from './emph.js';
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

// the grid existed only from the 1890s; OpenStreetMap gives today's network, mostly without the year each part was
// built, so it is shown from 1900 on as it is now (a substation whose year is known appears from then)
export const GRID_FROM = 1900;
// voltage classes: colour, line width (px), names (English, 繁中, 简中, 日本語)
export const KV_CLASS = [
  [700, '#7f1d1d', 2.8, '700 kV +'], [450, '#c2410c', 2.3, '450–699 kV'], [300, '#d97706', 1.8, '300–449 kV'], [0, '#8b5cf6', 1.3, '150–299 kV'],
];
export const kvClass = v => KV_CLASS.find(c => v >= c[0]);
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
export function drawGrid(ctx, project, { region, dams: showDams, grid: showGrid, year, k, col, font }, hits) {
  const d = gridData(region); if (!d) return;
  const W = ctx.canvas.clientWidth || 2000, H = ctx.canvas.clientHeight || 2000;
  const onScreen = q => q && q[0] > -10 && q[1] > -10 && q[0] < W + 10 && q[1] < H + 10;
  ctx.save();
  if (showGrid && year >= GRID_FROM) {
    const L = ready(linesCache, region);
    if (L) {
      const wk = Math.min(1.6, Math.max(0.7, Math.sqrt(k) / 1.6));
      ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.globalAlpha = 0.8;
      let cls = null;
      for (const ln of L.lines) {
        const c = kvClass(ln.v);
        if (k < 2 && ln.v < 300 && d.kv < 300) continue;     // the low class only once zoomed in a little
        if (c !== cls) { if (cls) ctx.stroke(); cls = c; ctx.beginPath(); ctx.strokeStyle = c[1]; ctx.lineWidth = c[2] * wk; }
        let prev = null;
        for (const pt of ln.p) {
          const q = project(pt);
          if (!q) { prev = null; continue; }
          if (prev && Math.abs(q[0] - prev[0]) < W / 2) ctx.lineTo(q[0], q[1]); else ctx.moveTo(q[0], q[1]);
          prev = q;
        }
      }
      if (cls) ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const lim = minKv(k, d.kv), side = k < 3 ? 6 : k < 8 ? 8 : 10;
    let n = 0;
    for (const s of d.subs) {
      if (n >= 600) break;
      if (s.v < lim || (s.a && s.a > year)) continue;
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
      if (shown.length >= 300) break;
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
