import { FUEL, drawGlyph } from './econ.js';
import { isEmph, ring } from './emph.js';
import { callout, obstacle } from './callouts.js';
import { fmtMW } from './renew.js';
import { isHidden } from './filter.js';
// The agencies' own capacity figures for the water and power modes of Japan, Korea and the PRC
// (data-pipeline/energy/build-official.py → data/econ/official_<region>.json):
// - the national capacity by fuel, for the mode's panel (in place of the plant list's sums);
// - each region's capacity of the kinds in `regKinds` (solar, and wind where published), as a dashed circle at the
//   region's middle on the plant circles' scale, like Taiwan's counties (renew.js). Those plants are then not drawn
//   one by one, so nothing is counted twice.
const S = new Map();      // region → { data, loading }
export function loadOfficial(region) {
  const s = S.get(region) || S.set(region, { data: null, loading: null }).get(region);
  s.loading ||= fetch(import.meta.env.BASE_URL + `data/econ/official_${region}.json`).then(x => (x.ok ? x.json() : null)).catch(() => null)
    .then(d => { if (d?.nat) s.data = d; else s.loading = null; return s.data; });   // not there (yet): asked again next time
  return s.loading;
}
export const officialData = region => S.get(region)?.data || null;
export const officialKinds = region => new Set(officialData(region)?.regKinds || []);
export const regionName = (r, col) => r.n[col] || r.n[0];

export function drawOfficial(ctx, project, region, { z, font, col }, hits) {
  const d = officialData(region); if (!d?.reg) return;
  const W = ctx.canvas.clientWidth || 2000, H = ctx.canvas.clientHeight || 2000, labels = [];
  ctx.save();
  for (const [key, r] of Object.entries(d.reg)) {
    const m = project(r.c); if (!m || m[0] < -200 || m[1] < -200 || m[0] > W + 200 || m[1] > H + 200) continue;
    const list = d.regKinds.map(f => [f, r.v[f] || 0]).filter(([f, mw]) => mw > 0 && !isHidden('f' + f)).sort((a, b) => b[1] - a[1]);
    for (const [f, mw] of list) {                       // the larger behind
      const rr = Math.max(2.2, 0.28 * Math.sqrt(mw) * z), c = FUEL[f][0];
      ctx.beginPath(); ctx.arc(m[0], m[1], rr, 0, 2 * Math.PI);
      ctx.globalAlpha = 0.72; ctx.fillStyle = c; ctx.fill(); ctx.globalAlpha = 1;
      ctx.lineWidth = rr > 6 ? 1.4 : 0.8; ctx.strokeStyle = '#fff'; ctx.setLineDash([4, 3]); ctx.stroke(); ctx.setLineDash([]);   // dashed: a region's total, not one plant
      if (rr >= 9) drawGlyph(ctx, m[0], m[1], Math.min(22, rr * 0.9), f);
      if (isEmph('or:' + f + ':' + key)) ring(ctx, m[0], m[1], rr + 3, c);
      hits.push({ x0: m[0] - rr, y0: m[1] - rr, x1: m[0] + rr, y1: m[1] + rr, r: rr, oreg: { region, key, f } }); obstacle(m[0], m[1], rr);
      if (rr >= 8) labels.push([f, mw, m, rr, key, r]);
    }
  }
  for (const [f, mw, m, rr, key, r] of labels.sort((a, b) => b[1] - a[1]).slice(0, W < 600 ? 6 : 40)) {
    const c = FUEL[f][0];
    callout(ctx, { key: 'or:' + f + ':' + key, x: m[0], y: m[1], r: rr, pri: rr, color: c, lines: [{ t: regionName(r, col), font: `700 11px ${font}`, color: '#1f2937' }, { t: fmtMW(mw), font: `600 10.5px ${font}`, color: c }] });
  }
  ctx.restore();
}
