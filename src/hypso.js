import { Relief } from './relief.js';
// Height bands ("高度分層"): the land coloured by height class, so the shapes that steered history read at a
// country's scale — a basin ringed by mountains, a plain, a corridor between ranges, the edge of a plateau. Heights
// come from the Terrain Tiles on AWS Open Data (Mapzen / Tilezen "terrarium" PNGs: SRTM, GMTED2010, ETOPO1 and
// others; https://github.com/tilezen/joerd/blob/master/docs/attribution.md), read live for the area in view (the
// tiles allow other sites to read them) and coloured here: nothing is stored with the site.
// The colours sit under the political colours; the main breaks (1000, 2000, 3000, 4500 m) are also drawn as thin
// lines over them, so the rim of a basin or a plateau shows through any country's colour.
const SRC = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const HYPSO_SRC = 'https://registry.opendata.aws/terrain-tiles/';
// [lower bound (m), colour, names en / zh-Hant / zh-Hans / ja]
export const BANDS = [
  [-Infinity, null],
  [0, '#cfe3b4', 'Lowland (0–200 m)', '低地・平原（0–200 公尺）', '低地・平原（0–200 米）', '低地・平野（0–200 m）'],
  [200, '#e4e9b8', 'Low hills (200–500 m)', '台地・低丘（200–500 公尺）', '台地・低丘（200–500 米）', '台地・低い丘陵（200–500 m）'],
  [500, '#efe0ae', 'Hills (500–1000 m)', '丘陵（500–1000 公尺）', '丘陵（500–1000 米）', '丘陵（500–1000 m）'],
  [1000, '#e1c08a', 'Mountains (1000–2000 m)', '山地（1000–2000 公尺）', '山地（1000–2000 米）', '山地（1000–2000 m）'],
  [2000, '#c99c6e', 'High mountains (2000–3000 m)', '高山（2000–3000 公尺）', '高山（2000–3000 米）', '高山（2000–3000 m）'],
  [3000, '#a97f66', 'High plateau and ranges (3000–4500 m)', '高原與高山（3000–4500 公尺）', '高原与高山（3000–4500 米）', '高原・高山（3000–4500 m）'],
  [4500, '#e6e0e4', 'Highest ranges (over 4500 m)', '極高山（4500 公尺以上）', '极高山（4500 米以上）', '極高山（4500 m 以上）'],
];
const EDGE_FROM = 4;                                   // bands from 1000 m up get a line along their lower edge
const RGB = BANDS.map(b => (b[1] ? [parseInt(b[1].slice(1, 3), 16), parseInt(b[1].slice(3, 5), 16), parseInt(b[1].slice(5, 7), 16)] : null));
const bandOf = h => { let i = 0; while (i + 1 < BANDS.length && h >= BANDS[i + 1][0]) i++; return i; };

// box mean of radius r along one axis (step 1: rows, step w: columns), ignoring cells with no data
function blur(a, w, h, r, step) {
  const out = new Float32Array(a.length), lines = step === 1 ? h : w, len = step === 1 ? w : h, stride = step === 1 ? w : 1;
  for (let l = 0; l < lines; l++) {
    const base = l * stride;
    for (let i = 0; i < len; i++) {
      let s = 0, c = 0;
      for (let j = Math.max(0, i - r); j <= Math.min(len - 1, i + r); j++) { const v = a[base + j * step]; if (!Number.isNaN(v)) { s += v; c++; } }
      out[base + i * step] = c ? s / c : NaN;
    }
  }
  return out;
}
const merc = lat => { const s = Math.sin(lat * Math.PI / 180); return 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI); };

export class Hypso extends Relief {
  constructor(onload) {
    super([{ id: 'dem', bounds: [-180, -84, 180, 84], minzoom: 2, maxzoom: 9, tiles: SRC }], onload);
    this.only = ['dem'];
  }
  // the view's band colours (tint) and the band edges (lines), each a canvas the size of the view × scale
  render(proj, W, H, scale, clip) {
    const w = Math.max(1, Math.round(W * scale)), h = Math.max(1, Math.round(H * scale)), s = 1 / scale;
    let bb = [180, 90, -180, -90];
    for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) {
      const ll = proj.invert([i / 12 * W, j / 12 * H]);
      if (!ll || !isFinite(ll[0]) || !isFinite(ll[1])) continue;
      bb = [Math.min(bb[0], ll[0]), Math.min(bb[1], ll[1]), Math.max(bb[2], ll[0]), Math.max(bb[3], ll[1])];
    }
    if (bb[0] > bb[2]) return null;
    const r = this.regions[0], m = this.mosaic(r, bb, W / Math.max(0.01, bb[2] - bb[0]));
    if (!m) return null;
    const n = 2 ** m.z, el = new Float32Array(w * h).fill(NaN);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ll = proj.invert([x * s, y * s]);
      if (!ll || !isFinite(ll[0]) || (clip && !clip(ll))) continue;
      const px = Math.floor(((ll[0] + 180) / 360 * n - m.x0) * 256), py = Math.floor((merc(ll[1]) * n - m.y0) * 256);
      if (px < 0 || py < 0 || px >= m.w || py >= m.h) continue;
      const i = (py * m.w + px) * 4; if (m.d[i + 3] < 8) continue;
      el[y * w + x] = m.d[i] * 256 + m.d[i + 1] + m.d[i + 2] / 256 - 32768;
    }
    // smoothed a little before banding: rugged ground crossing a break many times would otherwise speckle
    const sm = blur(blur(el, w, h, 2, 1), w, h, 2, w), band = new Int8Array(w * h).fill(-1);
    for (let k = 0; k < w * h; k++) if (!Number.isNaN(el[k])) band[k] = el[k] <= 0 ? 0 : bandOf(Math.max(1, sm[k]));
    const tint = document.createElement('canvas'), edge = document.createElement('canvas');
    tint.width = edge.width = w; tint.height = edge.height = h;
    const ti = tint.getContext('2d').createImageData(w, h), ei = edge.getContext('2d').createImageData(w, h), t = ti.data, e = ei.data;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const k = y * w + x, b = band[k]; if (b <= 0) continue;
      const c = RGB[b], o = k * 4; t[o] = c[0]; t[o + 1] = c[1]; t[o + 2] = c[2]; t[o + 3] = 255;
      // the upper side of a break: a neighbour (right or below) in a lower band, with this band from 1000 m up
      const r2 = x + 1 < w ? band[k + 1] : b, d2 = y + 1 < h ? band[k + w] : b;
      if (b >= EDGE_FROM && ((r2 >= 0 && r2 < b) || (d2 >= 0 && d2 < b))) { e[o] = 92; e[o + 1] = 58; e[o + 2] = 30; e[o + 3] = 120 + 25 * (b - EDGE_FROM); }
      else if ((r2 >= EDGE_FROM && r2 > b) || (d2 >= EDGE_FROM && d2 > b)) { e[o] = 92; e[o + 1] = 58; e[o + 2] = 30; e[o + 3] = 120 + 25 * (Math.max(r2, d2) - EDGE_FROM); }
    }
    tint.getContext('2d').putImageData(ti, 0, 0); edge.getContext('2d').putImageData(ei, 0, 0);
    return { tint, edge };
  }
}
