import { merge } from 'topojson-client';
import { FUEL, drawGlyph } from './econ.js';
import { supplyData } from './reservoir.js';
import { isEmph, ring } from './emph.js';
import { callout, obstacle } from './callouts.js';
import { isHidden } from './filter.js';
// Solar and wind in the water and power mode (data-pipeline/energy/build-renew.py → data/econ/renew_tw.json):
// - each county's solar capacity, a circle at the county's middle on the plant circles' scale, outlined dashed;
// - the large solar farms mapped as areas in OpenStreetMap, drawn with their own outlines once zoomed in (their
//   capacity is already in the county's figure, so they add no area of their own);
// - the national totals of the latest month, for the mode's panel.
const r = { data: null, loading: null, shapes: null, from: null };
export function loadRenew() {
  r.loading ||= fetch(import.meta.env.BASE_URL + 'data/econ/renew_tw.json').then(x => (x.ok ? x.json() : null)).catch(() => null)
    .then(d => { if (d?.county) r.data = d; else r.loading = null; return r.data; });   // not there (yet): asked again next time
  return r.loading;
}
export const renewData = () => r.data;
const norm = s => s.replace(/臺/g, '台');
export const SOLAR = 6, WIND = 5;

// the counties' outlines (the townships of supply_tw.json merged), with the small bends dropped
function countyShapes() {
  const d = supplyData(); if (!d) return null;
  if (r.shapes && r.from === d) return r.shapes;
  const o = d.towns.objects.towns, by = new Map();
  for (const g of o.geometries) { const c = norm(g.properties.c); (by.get(c) || by.set(c, []).get(c)).push(g); }
  const out = new Map();
  for (const [c, gs] of by) {
    const m = merge(d.towns, gs), polys = m.type === 'Polygon' ? [m.coordinates] : m.coordinates, rings = [];
    let sx = 0, sy = 0, sa = 0;
    for (const poly of polys) poly.forEach((rg, i) => {
      const s = [rg[0]]; for (const p of rg) { const q = s[s.length - 1]; if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) > 0.004) s.push(p); }
      if (s.length < 4) return;
      rings.push(s);
      if (i === 0) { const a = Math.abs(area(s)); sx += a * s.reduce((t, p) => t + p[0], 0) / s.length; sy += a * s.reduce((t, p) => t + p[1], 0) / s.length; sa += a; }
    });
    if (sa) out.set(c, { rings, mid: [sx / sa, sy / sa] });
  }
  r.from = d; r.shapes = out;
  return out;
}
const area = s => { let a = 0; for (let i = 0, j = s.length - 1; i < s.length; j = i++) a += (s[j][0] + s[i][0]) * (s[j][1] - s[i][1]); return a / 2; };
const inRings = (x, y, rs) => { let c = false; for (const q of rs) for (let i = 0, j = q.length - 1; i < q.length; j = i++) if ((q[i][1] > y) !== (q[j][1] > y) && x < ((q[j][0] - q[i][0]) * (y - q[i][1])) / (q[j][1] - q[i][1]) + q[i][0]) c = !c; return c; };
export const fmtMW = v => (v >= 1000 ? (v / 1000).toFixed(2) + ' GW' : (v >= 10 ? Math.round(v) : v.toFixed(1)) + ' MW');

// the county figures of one kind ('solar' or 'wind'): name → MW (wind: onshore and offshore together)
export function countyMW(kind) {
  const c = r.data?.county?.[kind]; if (!c) return [];
  return Object.entries(c.v).map(([n, v]) => [n, kind === 'wind' ? (v.on || 0) + (v.off || 0) : v.mw]).filter(([, mw]) => mw > 0);
}

// under the plant circles. z is the circles' zoom factor: a circle of `mw` has the radius 0.28·√mw·z
export function drawRenew(ctx, project, { k, z, font, col }, hits) {
  const d = r.data, shapes = countyShapes(); if (!d) return;
  const W = ctx.canvas.clientWidth || 2000, H = ctx.canvas.clientHeight || 2000;
  ctx.save(); ctx.lineJoin = 'round';
  if (shapes) {
    // each county: a circle at its middle, on the plant circles' scale (radius 0.28·√MW·z), the larger behind
    const per = new Map();
    for (const kind of ['solar', 'wind']) if (!isHidden('f' + (kind === 'solar' ? SOLAR : WIND))) for (const [n, mw] of countyMW(kind)) (per.get(norm(n)) || per.set(norm(n), []).get(norm(n))).push([kind, mw]);
    const labels = [];
    for (const [n, list] of per) {
      const sh = shapes.get(n); if (!sh) continue;
      const m = project(sh.mid); if (!m || m[0] < -200 || m[1] < -200 || m[0] > W + 200 || m[1] > H + 200) continue;
      list.sort((a, b) => b[1] - a[1]);
      for (const [kind, mw] of list) {
        const rr = Math.max(2.2, 0.28 * Math.sqrt(mw) * z), fi = kind === 'solar' ? SOLAR : WIND, f = FUEL[fi][0];
        ctx.beginPath(); ctx.arc(m[0], m[1], rr, 0, 2 * Math.PI);
        ctx.globalAlpha = 0.72; ctx.fillStyle = f; ctx.fill(); ctx.globalAlpha = 1;
        ctx.lineWidth = rr > 6 ? 1.4 : 0.8; ctx.strokeStyle = '#fff'; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);   // dashed: a county's total, not one plant
        if (rr >= 9) drawGlyph(ctx, m[0], m[1], Math.min(22, rr * 0.9), fi);
        if (isEmph('rc:' + kind + ':' + n)) ring(ctx, m[0], m[1], rr + 3, f);
        const v = d.county[kind].v[Object.keys(d.county[kind].v).find(q => norm(q) === n)];
        hits.push({ x0: m[0] - rr, y0: m[1] - rr, x1: m[0] + rr, y1: m[1] + rr, r: rr, rcounty: { n, kind, v, y: d.county[kind].y } }); obstacle(m[0], m[1], rr);
        if (rr >= 8) labels.push([kind, mw, m, rr, n]);
      }
    }
    // the county and its capacity under the larger ones (placed with the other layers' names: callouts.js)
    for (const [kind, mw, m, rr, n] of labels.sort((a, b) => b[1] - a[1]).slice(0, W < 600 ? 6 : 40)) {   // a phone: the largest few
      const c = FUEL[kind === 'solar' ? SOLAR : WIND][0];
      callout(ctx, { key: 'rc:' + kind + ':' + n, x: m[0], y: m[1], r: rr, pri: rr, color: c, lines: [{ t: col === 2 ? n : n.replace(/^台/, '臺'), font: `700 11px ${font}`, color: '#1f2937' }, { t: fmtMW(mw), font: `600 10.5px ${font}`, color: c }] });
    }
  }
  // the large solar farms, once zoomed in far enough to tell them apart
  if (k >= 140 && d.farms?.length && !isHidden('f' + SOLAR)) {
    for (const fm of d.farms) {
      const c = project(fm.c); if (!c || c[0] < -300 || c[1] < -300 || c[0] > W + 300 || c[1] > H + 300) continue;
      const rs = fm.r.map(rg => rg.map(p => project(p))).filter(q => q.every(Boolean));
      if (!rs.length) continue;
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      ctx.beginPath();
      for (const q of rs) { q.forEach(([x, y], i) => { i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }); ctx.closePath(); }
      ctx.fillStyle = FUEL[SOLAR][0]; ctx.globalAlpha = 0.35; ctx.fill('evenodd'); ctx.globalAlpha = 1;
      ctx.lineWidth = 1.4; ctx.strokeStyle = FUEL[SOLAR][0]; ctx.setLineDash([4, 2]); ctx.stroke(); ctx.setLineDash([]);
      if (isEmph('rf:' + fm.u)) ring(ctx, c[0], c[1], Math.max(8, (x1 - x0) / 2 + 3), FUEL[SOLAR][0]);
      if (x1 - x0 < 4 && y1 - y0 < 4) { x0 -= 4; x1 += 4; y0 -= 4; y1 += 4; }
      hits.push({ x0, y0, x1, y1, farm: fm, test: (x, y) => (x >= x0 - 3 && x <= x1 + 3 && y >= y0 - 3 && y <= y1 + 3 ? (inRings(x, y, rs) ? 0 : 3) : Infinity) });
    }
  }
  ctx.restore();
}
