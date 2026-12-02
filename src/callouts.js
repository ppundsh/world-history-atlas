import { slideTo } from './flat.js';
// Names of the water and power mode's circles (plants, the counties' solar, reservoirs): each wants to sit under
// its own circle; where it would cover another circle or another name, it moves out around its circle, nearest
// spot first, like the event pictures do, and a thin line leads back to the circle. All the layers' circles
// are known before any name is placed: the renderer opens a frame (calloutBegin), the layers report their circles
// (obstacle) and names (callout), and the renderer places and draws the names last (calloutFlush).
const Q = { on: false, items: [], obs: [] };
export function calloutBegin() { Q.on = true; Q.items = []; Q.obs = []; }
export function obstacle(x, y, r) { if (Q.on) Q.obs.push([x, y, r]); }
// item: { key, x, y, r (its circle), lines: [{ t, font, color }], pri (larger placed first), color (the pointer) }
export function callout(ctx, item) {
  if (Q.on) { Q.items.push(item); return; }
  const m = measure(ctx, item);                       // no frame open: straight under the circle
  draw(ctx, item, item.x - m.w / 2, item.y + item.r + 2, m);
}
function measure(ctx, it) {
  let w = 0;
  for (const l of it.lines) w = Math.max(w, textW(ctx, l.font, l.t));
  return { w: w + 4, h: it.lines.length * 13 + 2 };
}
function draw(ctx, it, bx, by, m) {
  ctx.textAlign = 'center'; ctx.textBaseline = 'top'; ctx.lineJoin = 'round';
  it.lines.forEach((l, i) => {
    const y = by + 1 + i * 13;
    ctx.font = l.font; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.92)'; ctx.strokeText(l.t, bx + m.w / 2, y);
    ctx.fillStyle = l.color; ctx.fillText(l.t, bx + m.w / 2, y);
  });
}
// how much of a box (x0, y0, w, h) a circle covers, roughly (its bounding square, cut to the box)
function onCircle(x0, y0, w, h, [cx, cy, r]) {
  const ox = Math.min(x0 + w, cx + r * 0.85) - Math.max(x0, cx - r * 0.85), oy = Math.min(y0 + h, cy + r * 0.85) - Math.max(y0, cy - r * 0.85);
  return ox > 0 && oy > 0 ? ox * oy : 0;
}
const DIRS = [[0, 1], [0.85, 0.85], [-0.85, 0.85], [1, 0], [-1, 0], [0.85, -0.85], [-0.85, -0.85], [0, -1]];
// the circles and the names already placed are kept in screen cells of CELL px, so each try looks only at what
// is near it (thousands of plants with every circle tested at every try made panning slow)
const CELL = 64;
function cells(x0, y0, x1, y1, fn) {
  const i0 = Math.floor(x0 / CELL), i1 = Math.floor(x1 / CELL), j0 = Math.floor(y0 / CELL), j1 = Math.floor(y1 / CELL);
  for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) fn(i * 4096 + j);
}
// text widths, by font and text: the same names are measured again in every frame
const widths = new Map();
function textW(ctx, font, t) {
  const k = font + '\u0001' + t; let w = widths.get(k);
  if (w == null) { ctx.font = font; w = ctx.measureText(t).width; if (widths.size > 20000) widths.clear(); widths.set(k, w); }
  return w;
}
export function calloutFlush(ctx, W, H) {
  if (!Q.on) return;
  Q.on = false;
  const placed = [], items = Q.items.sort((a, b) => b.pri - a.pri);
  const obsAt = new Map(), boxAt = new Map(), add = (M, k, v) => { const l = M.get(k); l ? l.push(v) : M.set(k, [v]); };
  const PAD = 200;                                     // circles just off the screen still push names
  for (const o of Q.obs) {
    const r = o[2] * 0.85;
    if (o[0] + r < -PAD || o[1] + r < -PAD || o[0] - r > W + PAD || o[1] - r > H + PAD) continue;
    cells(o[0] - r, o[1] - r, o[0] + r, o[1] + r, k => add(obsAt, k, o));
  }
  let stamp = 0; const seen = new Map();
  ctx.save();
  for (const it of items) {
    // a name whose circle is far off the screen cannot be seen wherever it goes
    if (it.x + it.r < -PAD || it.y + it.r < -PAD || it.x - it.r > W + PAD || it.y - it.r > H + PAD) continue;
    const m = measure(ctx, it);
    const cost = (x0, y0) => {
      let c = 0; stamp++;
      cells(x0, y0, x0 + m.w, y0 + m.h, k => {
        for (const b of boxAt.get(k) || []) {
          if (seen.get(b) === stamp) continue; seen.set(b, stamp);
          const ox = Math.min(x0 + m.w, b[2]) - Math.max(x0, b[0]), oy = Math.min(y0 + m.h, b[3]) - Math.max(y0, b[1]); if (ox > 0 && oy > 0) c += 1e6 + ox * oy;
        }
        for (const o of obsAt.get(k) || []) { if (seen.get(o) === stamp) continue; seen.set(o, stamp); c += onCircle(x0, y0, m.w, m.h, o); }
      });
      if (x0 < 0 || y0 < 0 || x0 + m.w > W || y0 + m.h > H) c += 50;      // off the screen
      return c;
    };
    // its own place first (under the circle, which it does not count as covering), then around the circle
    const home = [it.x - m.w / 2, it.y + it.r + 2];
    // a little cover (a tenth of the name, the edge of a small circle) is let pass; a name with no spot nearby is
    // left out rather than sent far away
    const ok = m.w * m.h * 0.1;
    let best = [...home, cost(...home) - onCircle(...home, m.w, m.h, [it.x, it.y, it.r])];
    if (best[2] > ok) {
      for (const ring of [1, 1.6]) {
        for (const [dx, dy] of DIRS) {
          const cx = it.x + dx * (it.r + m.w / 2 + 6) * ring, cy = it.y + dy * (it.r + m.h / 2 + 6) * ring;
          const p = [cx - m.w / 2, cy - m.h / 2], c = cost(...p);
          if (c < best[2]) best = [...p, c];
          if (c <= ok) break;
        }
        if (best[2] <= ok) break;
      }
    }
    if (best[2] >= 1e6 || (best[2] > ok * 4 && it.pri < 14)) continue;   // nowhere without covering another name (or, for a small one, much of a circle): left out
    const box = [best[0] - 1, best[1] - 1, best[0] + m.w + 1, best[1] + m.h + 1];
    placed.push(box); cells(box[0], box[1], box[2], box[3], k => add(boxAt, k, box));
    const moved = Math.hypot(best[0] - home[0], best[1] - home[1]) > 3;
    const [bx, by] = slideTo('co:' + it.key, it.x, it.y, best[0], best[1]);
    if (moved || Math.hypot(bx - home[0], by - home[1]) > 3) {
      // a thin line from the nearest point of the name to the edge of its circle
      const nx = Math.max(bx, Math.min(bx + m.w, it.x)), ny = Math.max(by, Math.min(by + m.h, it.y));
      const d = Math.hypot(nx - it.x, ny - it.y);
      if (d > it.r + 3) {
        const ex = it.x + (nx - it.x) / d * it.r, ey = it.y + (ny - it.y) / d * it.r;
        ctx.beginPath(); ctx.moveTo(nx, ny); ctx.lineTo(ex, ey); ctx.lineCap = 'round';
        ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.stroke();
        ctx.lineWidth = 1.3; ctx.strokeStyle = it.color; ctx.stroke();
      }
    }
    draw(ctx, it, bx, by, m);
  }
  ctx.restore();
}
