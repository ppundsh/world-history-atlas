import { isEmph, ring } from './emph.js';
// Key terrain (地理要地) of the country modes: the passes, ranges, basins, plains, corridors, straits and rivers that
// steered wars, roads and trade (data-pipeline/geo/places.tsv → public/data/geo.json). Each is a badge with its
// kind's sign and its name; the card says why it mattered and links to the events of the mode that it shaped.
let data = null, loading = null;
export function loadGeo() {
  loading ||= fetch(import.meta.env.BASE_URL + 'data/geo.json').then(r => (r.ok ? r.json() : null)).then(d => { data = d; return d; }).catch(() => null);
  return loading;
}
export const geoFor = mode => (data ? data.places.filter(p => p.m.includes(mode)) : []);
// colour, sign, names (en / zh-Hant / zh-Hans / ja)
export const GEO_KIND = {
  pass: ['#b45309', '⊓', 'Pass', '關隘', '关隘', '関・峠'],
  range: ['#78350f', '⋀', 'Mountain range', '山脈', '山脉', '山脈'],
  basin: ['#0f766e', '◡', 'Basin', '盆地', '盆地', '盆地'],
  plain: ['#4d7c0f', '▭', 'Plain', '平原', '平原', '平野'],
  corridor: ['#a16207', '⇆', 'Corridor', '走廊', '走廊', '回廊'],
  plateau: ['#6b4f3a', '▲', 'Plateau', '高原', '高原', '高原'],
  strait: ['#1d4ed8', '≈', 'Strait or channel', '海峽・水道', '海峡・水道', '海峡・水道'],
  river: ['#0369a1', '∿', 'River', '河川', '河川', '河川'],
  valley: ['#15803d', '∨', 'Valley', '谷地', '谷地', '谷'],
  island: ['#0e7490', '◉', 'Islands', '島嶼', '岛屿', '島嶼'],
};
// draws the mode's places; adds clickable boxes ({geo}) to `hits`
export function drawGeo(ctx, project, { mode, col, font }, hits) {
  const list = geoFor(mode); if (!list.length) return;
  const W = ctx.canvas.clientWidth || 2000, H = ctx.canvas.clientHeight || 2000, boxes = [];
  ctx.save();
  ctx.textBaseline = 'middle';
  for (const p of list) {
    const q = project([p.lon, p.lat]); if (!q || q[0] < -60 || q[1] < -20 || q[0] > W + 60 || q[1] > H + 20) continue;
    const [color, sign] = GEO_KIND[p.k] || GEO_KIND.pass, name = p.n[col] || p.n[1];
    ctx.font = `700 12px ${font}`;
    const tw = ctx.measureText(name).width, x0 = q[0] - 9, y0 = q[1] - 9, x1 = q[0] + 13 + tw, y1 = q[1] + 9;
    const overlap = boxes.some(b => x0 < b[2] && b[0] < x1 && y0 < b[3] && b[1] < y1);
    // the badge
    ctx.beginPath(); ctx.arc(q[0], q[1], 8.5, 0, 2 * Math.PI); ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = color; ctx.stroke();
    ctx.font = `700 11px ${font}`; ctx.textAlign = 'center'; ctx.fillStyle = color; ctx.fillText(sign, q[0], q[1] + 0.5);
    if (isEmph('geo:' + p.id)) ring(ctx, q[0], q[1], 12, color);
    // its name, where it does not run into another
    if (!overlap) {
      ctx.font = `700 12px ${font}`; ctx.textAlign = 'left';
      ctx.lineWidth = 3.5; ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.strokeText(name, q[0] + 12, q[1]);
      ctx.fillStyle = color; ctx.fillText(name, q[0] + 12, q[1]);
      boxes.push([x0, y0, x1, y1]);
    } else boxes.push([x0, y0, q[0] + 9, y1]);
    hits.push({ x0: q[0] - 10, y0: q[1] - 10, x1: q[0] + 10, y1: q[1] + 10, geo: p });
  }
  ctx.restore();
}
