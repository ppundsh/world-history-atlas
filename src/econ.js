import { isEmph, ring } from './emph.js';
// Power plants and special economic zones of a country mode (data-pipeline/econ/build-econ.mjs), each layer with its
// own switch. Loaded the first time either switch is on in that mode; drawn over the map, under the other markers.
const BASE = import.meta.env.BASE_URL + 'data/econ/';
const cache = new Map();
// First the zones and the large plants (<region>.big.json, data-pipeline/econ/split-econ.mjs); the small ones
// (<region>.small.json) once the map is zoomed in far enough to show them. A build without the split: the whole file.
const get = u => fetch(BASE + u).then(r => (r.ok ? r.json() : null)).catch(() => null);
const EMPTY = { plants: [], zones: [] };
let moreListener = null;
export function onEconMore(fn) { moreListener = fn; }
const moreLoading = new Set();
function loadMore(region, d) {
  if (!d.more || moreLoading.has(region)) return;
  moreLoading.add(region);
  get(region + '.small.json').then(s => {
    if (!s?.plants?.length) return;
    d.plants = [...d.plants, ...s.plants].sort((a, b) => a.i - b.i); d.more = false;
    moreListener?.(region);
  });
}
export function loadEcon(region) {
  if (!cache.has(region)) cache.set(region, get(region + '.big.json').then(d => d || get(region + '.json')).then(d => d || EMPTY).then(d => { cache.set(region, d); return d; }));
  const v = cache.get(region);
  return v instanceof Promise ? v : Promise.resolve(v);
}
export const econData = region => { const v = cache.get(region); return v && !(v instanceof Promise) ? v : null; };

// fuels in build-econ.mjs order: colour, then names (English, 繁中, 简中, 日本語)
export const FUEL = [
  ['#374151', 'Coal', '燃煤', '燃煤', '石炭'], ['#f59e0b', 'Gas', '天然氣', '天然气', 'ガス'], ['#92400e', 'Oil', '燃油', '燃油', '石油'],
  ['#7c3aed', 'Nuclear', '核能', '核能', '原子力'], ['#0284c7', 'Hydro', '水力', '水力', '水力'], ['#059669', 'Wind', '風力', '风力', '風力'],
  ['#eab308', 'Solar', '太陽能', '太阳能', '太陽光'], ['#65a30d', 'Biomass', '生質能', '生物质能', 'バイオマス'], ['#dc2626', 'Geothermal', '地熱', '地热', '地熱'],
  ['#78716c', 'Waste', '廢棄物', '废弃物', '廃棄物'], ['#0ea5e9', 'Storage', '儲能', '储能', '蓄電'], ['#a855f7', 'Cogeneration', '汽電共生', '热电联产', 'コージェネ'],
  ['#57534e', 'Petcoke', '石油焦', '石油焦', '石油コークス'], ['#0891b2', 'Wave and tidal', '潮汐・波浪', '潮汐・波浪', '潮力・波力'], ['#9ca3af', 'Other', '其他', '其他', 'その他'],
];
export const ZONE = {
  epz: ['#0d9488', '▣', 'Export-processing zone', '加工出口區', '加工出口区', '輸出加工区'],
  sez: ['#dc2626', '◆', 'Special economic zone', '經濟特區', '经济特区', '経済特区'],
  ftz: ['#2563eb', '◈', 'Free-trade zone', '自由貿易區', '自由贸易区', '自由貿易区'],
  park: ['#ca8a04', '▤', 'Industrial park', '工業區', '工业区', '工業団地'],
  sci: ['#7c3aed', '◉', 'Science park', '科學園區', '科学园区', 'サイエンスパーク'],
  fin: ['#047857', '¤', 'Financial centre', '金融特區', '金融特区', '金融特区'],
  biz: ['#be185d', '▦', 'Business district', '商業特區', '商业特区', 'ビジネス地区'],
};
const minMW = k => (k < 1.5 ? 300 : k < 3 ? 80 : k < 6 ? 20 : k < 12 ? 5 : 1);   // small plants only once zoomed in

// A power plant: a rounded square for every plant (so a plant never looks like a city or an event dot), in its
// fuel's colour, with a white pictogram of the fuel once it is drawn 9 px or larger
const GLYPH = [
  c => { c.fillRect(-0.32, -0.05, 0.22, 0.4); c.fillRect(0.04, -0.2, 0.2, 0.55); c.beginPath(); c.arc(-0.2, -0.22, 0.1, 0, 7); c.arc(-0.06, -0.33, 0.12, 0, 7); c.fill(); },   // coal: chimneys and smoke
  c => { c.beginPath(); c.moveTo(0, -0.42); c.bezierCurveTo(0.34, -0.05, 0.32, 0.36, 0, 0.38); c.bezierCurveTo(-0.32, 0.36, -0.34, -0.05, 0, -0.42); c.fill(); c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(0, 0.17, 0.11, 0, 7); c.fill(); },   // gas: a flame
  c => { c.beginPath(); c.moveTo(0, -0.4); c.lineTo(0.24, 0.05); c.arc(0, 0.12, 0.25, -0.3, Math.PI + 0.3); c.closePath(); c.fill(); },   // oil: a drop
  c => { for (let i = 0; i < 3; i++) { const a0 = -Math.PI / 2 + i * 2 * Math.PI / 3 - 0.5; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 0.4, a0, a0 + 1); c.closePath(); c.fill(); } c.globalCompositeOperation = 'destination-out'; c.beginPath(); c.arc(0, 0, 0.14, 0, 7); c.fill(); c.globalCompositeOperation = 'source-over'; c.beginPath(); c.arc(0, 0, 0.08, 0, 7); c.fill(); },   // nuclear: the trefoil
  c => { c.beginPath(); for (const y of [-0.15, 0.15]) { c.moveTo(-0.38, y); c.bezierCurveTo(-0.2, y - 0.16, -0.05, y + 0.16, 0.08, y); c.bezierCurveTo(0.2, y - 0.16, 0.32, y + 0.12, 0.38, y); } c.stroke(); },   // hydro: water
  c => { c.beginPath(); c.moveTo(0, -0.05); c.lineTo(0, 0.42); c.stroke(); for (let i = 0; i < 3; i++) { const a = -Math.PI / 2 + i * 2 * Math.PI / 3; c.beginPath(); c.moveTo(0, -0.05); c.lineTo(Math.cos(a) * 0.38, -0.05 + Math.sin(a) * 0.38); c.stroke(); } },   // wind: a turbine
  c => { c.beginPath(); c.arc(0, 0, 0.15, 0, 7); c.fill(); for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; c.beginPath(); c.moveTo(Math.cos(a) * 0.24, Math.sin(a) * 0.24); c.lineTo(Math.cos(a) * 0.4, Math.sin(a) * 0.4); c.stroke(); } },   // solar: the sun
  c => { c.beginPath(); c.moveTo(-0.3, 0.32); c.bezierCurveTo(-0.32, -0.2, 0.05, -0.38, 0.34, -0.36); c.bezierCurveTo(0.36, 0.05, 0.05, 0.36, -0.3, 0.32); c.fill(); },   // biomass: a leaf
  c => { c.beginPath(); for (const x of [-0.2, 0, 0.2]) { c.moveTo(x, 0.38); c.bezierCurveTo(x - 0.12, 0.2, x + 0.12, 0.05, x, -0.12); } c.stroke(); c.beginPath(); c.arc(0, -0.25, 0.12, 0, 7); c.fill(); },   // geothermal: steam
  c => { c.beginPath(); c.moveTo(0, -0.38); c.lineTo(0.36, 0.3); c.lineTo(-0.36, 0.3); c.closePath(); c.stroke(); },   // waste: the recycling triangle
  c => { c.strokeRect(-0.36, -0.22, 0.66, 0.44); c.fillRect(0.3, -0.09, 0.08, 0.18); c.fillRect(-0.28, -0.14, 0.2, 0.28); },   // storage: a battery
  c => { c.beginPath(); c.arc(-0.13, 0, 0.2, 0, 7); c.stroke(); c.beginPath(); c.arc(0.15, 0, 0.2, 0, 7); c.stroke(); },   // cogeneration: heat and power
  c => { c.fillRect(-0.3, -0.12, 0.6, 0.36); c.beginPath(); c.moveTo(-0.3, -0.12); c.lineTo(-0.1, -0.32); c.lineTo(0.38, -0.32); c.lineTo(0.3, -0.12); c.fill(); },   // petcoke: a block
  c => { c.beginPath(); c.moveTo(-0.38, 0.08); c.bezierCurveTo(-0.3, -0.35, 0.2, -0.35, 0.18, 0.02); c.bezierCurveTo(0.05, -0.12, -0.08, 0, 0.02, 0.1); c.lineTo(0.38, 0.1); c.stroke(); },   // wave and tidal: a breaking wave
  c => { c.beginPath(); c.moveTo(0.06, -0.4); c.lineTo(-0.2, 0.06); c.lineTo(0.02, 0.06); c.lineTo(-0.06, 0.4); c.lineTo(0.22, -0.08); c.lineTo(0, -0.08); c.closePath(); c.fill(); },   // other: a lightning bolt
];
export function drawPlant(ctx, x, y, side, f, alpha = 1) {
  const r = side / 2, rr = side * 0.24;
  ctx.save();
  ctx.globalAlpha = alpha; ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x - r, y - r, side, side, rr); else ctx.rect(x - r, y - r, side, side);
  ctx.fillStyle = (FUEL[f] || FUEL[FUEL.length - 1])[0]; ctx.fill();
  ctx.globalAlpha = 1; ctx.lineWidth = 1; ctx.strokeStyle = '#fff'; ctx.stroke();
  if (side >= 9 && GLYPH[f]) {
    // drawn on its own layer so the cut-outs (flame, atom) show the badge's colour, not the map
    const g = side * 0.78, cv = drawPlant.cv ||= document.createElement('canvas'), n = Math.ceil(g + 2);
    cv.width = cv.height = n; const c = cv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, n, n); c.translate(n / 2, n / 2); c.scale(g, g);
    c.fillStyle = c.strokeStyle = '#fff'; c.lineWidth = Math.max(0.09, 1.3 / g); c.lineCap = 'round'; c.globalCompositeOperation = 'source-over';
    GLYPH[f](c);
    ctx.drawImage(cv, x - n / 2, y - n / 2);
  }
  ctx.restore();
}

// draws the layers; fills `hits` with clickable boxes ({x0, y0, x1, y1, plant | zone})
export function drawEcon(ctx, project, { region, plants: showPlants, zones: showZones, year, k, col, font }, hits) {
  const d = econData(region); if (!d) return;
  ctx.save();
  const boxes = [], free = bx => !boxes.some(q => bx[0] < q[2] && q[0] < bx[2] && bx[1] < q[3] && q[1] < bx[3]);
  if (showPlants) {
    if (k >= 6 && d.more) loadMore(region, d);
    const lim = minMW(k), list = d.plants, W = ctx.canvas.clientWidth || 2000, H = ctx.canvas.clientHeight || 2000;
    // the 300 largest on screen (the list is sorted by size; size unknown, from OpenStreetMap, only zoomed in),
    // drawn largest last so they sit on top
    const shown = [];
    for (const p of list) {
      if (shown.length >= 300) break;
      if ((p.mu ? k < 6 : p.mw < lim) || p.a > year || (p.b != null && year >= p.b)) continue;     // not built yet, or closed (retired.tsv)
      const q = project([p.x, p.y]); if (!q || q[0] < -10 || q[1] < -10 || q[0] > W + 10 || q[1] > H + 10) continue;
      shown.push([p, q]);
    }
    for (let i = shown.length - 1; i >= 0; i--) {
      const [p, q] = shown[i];
      const side = p.mu ? 7 : Math.min(20, 7 + Math.sqrt(p.mw) / 5.5), r = side / 2;
      drawPlant(ctx, q[0], q[1], side, p.f, p.k ? 0.95 : 0.7);
      if (isEmph('e:p:' + p.n + ':' + p.x)) ring(ctx, q[0], q[1], r + 3, FUEL[p.f][0]);
      hits.push({ x0: q[0] - r - 2, y0: q[1] - r - 2, x1: q[0] + r + 2, y1: q[1] + r + 2, plant: p, r });
    }
    // names of the largest, once zoomed in, where they do not run into one another
    const drawn = hits.filter(h => h.plant).length;
    if (drawn && drawn <= 60) {
      ctx.font = `600 10px ${font}`; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
      let n = 0;
      for (let i = hits.length - 1; i >= 0 && n < 40; i--) {
        const h = hits[i]; if (!h.plant) continue;
        const x = h.x1 + 1, y = (h.y0 + h.y1) / 2, w = ctx.measureText(h.plant.n).width, bx = [x, y - 7, x + w, y + 7];
        if (!free(bx)) continue;
        boxes.push(bx); n++;
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.strokeText(h.plant.n, x, y);
        ctx.fillStyle = '#1f2937'; ctx.fillText(h.plant.n, x, y);
      }
    }
  }
  // zones over the plants. A country's key zones (z.key) are drawn larger and always named; the others are
  // smaller, and named only once zoomed in where there is room
  if (showZones) {
    const live = d.zones.filter(z => !(z.a > year + 0.999 || z.b < year));
    const zboxes = [], freeZ = bx => !zboxes.some(q => bx[0] < q[2] && q[0] < bx[2] && bx[1] < q[3] && q[1] < bx[3]);
    for (const pass of [1, 0]) for (const z of live) {
      if (!!z.key !== !!pass) continue;
      const q = project([z.x, z.y]); if (!q) continue;
      const [color, sym] = ZONE[z.kind], name = z.n[col] || z.n[0], big = !!z.key, r = big ? 10 : 7;
      ctx.save(); if (!big) ctx.globalAlpha = 0.85;
      if (big) { ctx.beginPath(); ctx.arc(q[0], q[1], 11, 0, 2 * Math.PI); ctx.fillStyle = 'rgba(255,255,255,0.9)'; ctx.fill(); ctx.lineWidth = 2; ctx.strokeStyle = color; ctx.stroke(); }
      ctx.font = `700 ${big ? 15 : 12}px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 3; ctx.strokeStyle = '#fff'; if (!big) ctx.strokeText(sym, q[0], q[1]); ctx.fillStyle = color; ctx.fillText(sym, q[0], q[1]);
      const named = big || k >= 6;
      if (named) {
        ctx.font = `${big ? 700 : 600} ${big ? 12 : 10.5}px ${font}`;
        const w = ctx.measureText(name).width, h = big ? 8 : 7, test = big ? freeZ : (bx => freeZ(bx) && free(bx));
        // the name to the right, else to the left, else left out (the symbol stays, and the card names it)
        let bx = [q[0] + r + 2, q[1] - h, q[0] + r + 4 + w, q[1] + h], x = q[0] + r + 3, al = 'left';
        if (!test(bx)) { bx = [q[0] - r - 4 - w, q[1] - h, q[0] - r - 2, q[1] + h]; x = q[0] - r - 3; al = 'right'; }
        if (test(bx)) {
          zboxes.push(bx); boxes.push(bx); ctx.textAlign = al;
          ctx.lineWidth = 3.2; ctx.strokeStyle = 'rgba(255,255,255,0.94)'; ctx.strokeText(name, x, q[1]); ctx.fillStyle = color; ctx.fillText(name, x, q[1]);
        }
      }
      ctx.restore();
      zboxes.push([q[0] - r, q[1] - r, q[0] + r, q[1] + r]);
      if (isEmph('e:z:' + z.id)) ring(ctx, q[0], q[1], r + 3, color);
      hits.push({ x0: q[0] - r - 1, y0: q[1] - r - 1, x1: q[0] + r + 1, y1: q[1] + r + 1, zone: z });
    }
  }
  ctx.restore();
}
// the plant or zone nearest the pointer: small plants are only a few pixels across, so anything within 9 px (or
// its own size, if larger) counts; on a tie the last drawn (on top) wins
export const econAt = (hits, x, y) => {
  let best = null, bd = Infinity;
  for (const h of hits || []) {
    const cx = (h.x0 + h.x1) / 2, cy = (h.y0 + h.y1) / 2, reach = Math.max(9, (h.x1 - h.x0) / 2);
    const d = Math.hypot(x - cx, y - cy); if (d <= reach && d <= bd) { bd = d; best = h; }
  }
  return best;
};
