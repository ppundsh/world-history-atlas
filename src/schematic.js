// The internet mode's cables as a transit diagram (路線示意圖), like a metro map. Each country is one hexagon, near
// where the country is and pushed clear of its neighbours; its landing stations sit inside it, in roughly their
// real order; each cable runs from station to station along horizontal, vertical and 45° legs, and cables sharing
// a leg run side by side in lanes. Only which country a station is in, roughly where, and the order a cable
// joins its stations are kept; the real routes are the map's other projections.
//
// Stations: the landings each cable lists (data/internet_landings.json), else the ends of its pieces; landings of
// all cables within ~2.5° of one another are one station. A cable is the tree of its landings that is shortest
// along the cable itself (a chain for a straight cable, a trunk with stubs for one with branches).
// Built once per cable list; the countries' hexagons once per set of countries (the year's polities); drawn in
// screen space each frame, so the lanes stay a fixed number of pixels apart at any zoom.
const CACHE = new WeakMap();
const JOIN = 2.5;                                     // landings closer than this (degrees) are one station
const BU_JOIN = 2.7;                                  // a cable's branching units within ~300 km of one another are one
const JOIN_LISTED = 0.25;                             // … when the landings are listed ones: only the same site (Chikura and Maruyama, not Tanshui and Toucheng)
const d2 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
// lands: { cable id: [[lon, lat, English name, 繁中, 简中, 日本語], …] } — the landing stations as TeleGeography and cables.tsv list them
// (data/internet_landings.json, data-pipeline/cables/fetch-landings.mjs); without it, the ends of the pieces
export function schematicOf(flows, lands = null) {
  let s = CACHE.get(flows);
  if (s && s.lands === lands) return s;
  const cables = flows.filter(f => f.g != null && f.pipe !== false && (f.path || f.parts));
  // 1. landings → stations
  const st = [];                                      // { p: [lon, lat], n: count, cables: Set }
  const stationAt = (p, name) => {
    let best = null, bd = name ? JOIN_LISTED : JOIN;
    for (const x of st) { const d = d2(x.p, p); if (d < bd) { bd = d; best = x; } }
    const add = x => { if (name?.[0]) { x.names[name[0]] = (x.names[name[0]] || 0) + 1; if (name[1] || name[2] || name[3]) x.loc[name[0]] ||= name; } return x; };
    if (best) { if (!name) best.p = [(best.p[0] * best.n + p[0]) / (best.n + 1), (best.p[1] * best.n + p[1]) / (best.n + 1)]; best.n++; return add(best); }   // (a listed landing stays where it is: no drifting chain of merges)
    const x = { p: [...p], n: 1, cables: new Set(), id: st.length, names: {}, loc: {} }; st.push(x); return add(x);
  };
  const lines = [];
  for (const f of cables) {
    const trunk = f.path || f.parts[0], pieces = [trunk, ...(f.parts || []).filter(q => q !== trunk && q.length > 1)];
    // a piece's end is a landing unless it is where the route was cut at the 180° meridian or where it meets
    // another of its pieces (a branch leaving the trunk, a route continued in the next piece)
    const near = (p, i) => pieces.some((q, j) => j !== i && q.some(v => Math.abs(v[0] - p[0]) < 0.05 && Math.abs(v[1] - p[1]) < 0.05));
    const ends = [];
    const listed = lands?.[f.id];
    if (listed?.length) for (const [x, y, ...name] of listed) ends.push([[x, y], -1, 0, name]);
    else pieces.forEach((q, i) => { for (const [p, e] of [[q[0], 0], [q[q.length - 1], 1]]) if (Math.abs(p[0]) < 179.9 && !near(p, i)) ends.push([p, i, e]); });
    lines.push({ f, trunk, pieces, ends: ends.map(([p, i, e, name]) => ({ p, piece: i, end: e, s: stationAt(p, name) })) });
  }
  // 3. each cable as a tree of its landings: the shortest way along the cable between landings (its pieces joined
  // where they touch, and across the 180° meridian where they were cut), and of those the shortest that join them
  // all (a minimum spanning tree). A straight cable becomes a chain, a cable with branches a trunk with stubs.
  const edges = new Map(), edges0 = new Map();       // 'a>b' (a.id < b.id) → { a, b, cables: [] }: with the branching units, and without
  const edge = (a, b, f, E = edges) => {
    const k = a.id < b.id ? a.id + '>' + b.id : b.id + '>' + a.id;
    let e = E.get(k); if (!e) E.set(k, e = { a: a.id < b.id ? a : b, b: a.id < b.id ? b : a, cables: [] });
    if (!e.cables.includes(f)) e.cables.push(f);
  };
  const km = (a, b) => { let dx = Math.abs(a[0] - b[0]); if (dx > 180) dx = 360 - dx; return Math.hypot(dx * Math.cos((a[1] + b[1]) / 2 * Math.PI / 180), a[1] - b[1]); };
  for (const L of lines) {
    const key = p => (Math.abs(p[0]) > 179.9 ? 'D' : Math.round(p[0] * 20)) + ',' + Math.round(p[1] * 20);   // (D: the 180° meridian, where a route was cut)
    const id = new Map(), adj = [];
    const v = p => { const k = key(p); if (!id.has(k)) { id.set(k, adj.length); adj.push([]); } return id.get(k); };
    for (const q of L.pieces) for (let i = 1; i < q.length; i++) { const a = v(q[i - 1]), b = v(q[i]), w = km(q[i - 1], q[i]); adj[a].push([b, w]); adj[b].push([a, w]); }
    // a landing not on the drawn route (a listed station): joined to the route's nearest point
    const pts = []; for (const q of L.pieces) for (const p of q) pts.push(p);
    const lands = L.ends.map(e => {
      const k = key(e.p); if (id.has(k)) return { ...e, v: id.get(k) };
      let bp = pts[0], bd = Infinity; for (const p of pts) { const d = km(p, e.p); if (d < bd) { bd = d; bp = p; } }
      const a = v(e.p), b = v(bp); adj[a].push([b, bd]); adj[b].push([a, bd]);
      return { ...e, v: a };
    });
    if (!lands.length) continue;
    // the cable's own shape, reduced to what matters: its landings and its branching units at sea (points where
    // three or more of its pieces meet), joined as the cable joins them. Branching units within ~1.5° of a landing,
    // or within ~300 km of one another, are one point; a dead end that is no landing (where a route was cut) is dropped.
    const nb = adj.map(l => [...new Set(l.map(([w]) => w))]);
    const isLand = new Map(); for (const l of lands) if (!isLand.has(l.v)) isLand.set(l.v, l);
    const keyNode = u => isLand.has(u) || nb[u].length >= 3;
    const keys = [...nb.keys()].filter(keyNode), hop = [];
    for (const k0 of keys) for (const n0 of nb[k0]) {
      let prev = k0, cur = n0, len = adj[k0].find(([w]) => w === n0)[1], guard = 0;
      while (!keyNode(cur) && nb[cur].length === 2 && guard++ < 100000) { const nx = nb[cur][0] === prev ? nb[cur][1] : nb[cur][0]; len += adj[cur].find(([w]) => w === nx)[1]; prev = cur; cur = nx; }
      if (keyNode(cur) && cur !== k0) hop.push([k0, cur, len]);
    }
    // which point each key stands for: a landing's station, or a branching unit of this cable
    const pos = u => { for (const [k, i] of id) if (i === u) { const [x, y] = k.split(','); return [x === 'D' ? 180 : +x / 20, +y / 20]; } return null; };
    const node = new Map(), bus = [];
    for (const u of keys) if (isLand.has(u)) node.set(u, isLand.get(u).s);
    for (const u of keys) {
      if (node.has(u)) continue;
      const p = pos(u); if (!p) continue;
      const nearL = lands.find(l => km(l.p, p) < JOIN * 0.6);
      if (nearL) { node.set(u, nearL.s); continue; }
      let b = bus.find(x => km(x.p, p) < BU_JOIN);
      if (!b) { b = { p, bu: true, n: 1, cables: new Set(), id: st.length, names: {}, loc: {} }; st.push(b); bus.push(b); }
      node.set(u, b);
    }
    // the reduced graph, and how far along the cable each point is from where it starts (its landing nearest `from`)
    const g = new Map(); const link = (a, b, w) => { if (a === b) return; (g.get(a) || g.set(a, new Map()).get(a)); (g.get(b) || g.set(b, new Map()).get(b)); if (!(g.get(a).get(b) <= w)) { g.get(a).set(b, w); g.get(b).set(a, w); } };
    for (const [a, b, w] of hop) if (node.has(a) && node.has(b)) link(node.get(a), node.get(b), w);
    // a branching unit left with one link leads nowhere (a cut route): drop it, again until none is left
    for (let again = true; again;) { again = false; for (const [x, m] of g) if (x.bu && m.size < 2) { for (const y of m.keys()) g.get(y)?.delete(x); g.delete(x); again = true; } }
    let s0 = 0; if (L.f.from) lands.forEach((l, i) => { if (km(l.p, L.f.from) < km(lands[s0].p, L.f.from)) s0 = i; });
    const home = lands[s0].s, at = new Map([[home, 0]]), todo = [home];
    while (todo.length) {                               // (a few dozen points: a simple relaxation will do)
      const x = todo.shift();
      for (const [y, w] of g.get(x) || []) if (!(at.get(y) <= at.get(x) + w)) { at.set(y, at.get(x) + w); todo.push(y); }
    }
    // landings the cable's shape does not reach (pieces that do not touch): hung off the nearest point reached
    for (const l of lands) if (!at.has(l.s)) {
      let best = home, bd = Infinity; for (const x of at.keys()) { const d = km(x.p, l.s.p); if (d < bd) { bd = d; best = x; } }
      link(best, l.s, bd); at.set(l.s, at.get(best) + bd);
    }
    const max = Math.max(1e-9, ...at.values());
    L.tree = [];
    const seenE = new Set();
    for (const [a, m] of g) for (const b of m.keys()) {
      const k = a.id < b.id ? a.id + '>' + b.id : b.id + '>' + a.id; if (seenE.has(k) || !at.has(a) || !at.has(b)) continue; seenE.add(k);
      const [u, v] = at.get(a) <= at.get(b) ? [a, b] : [b, a];
      L.tree.push([u, v, at.get(u) / max, at.get(v) / max]);   // from, to, and how far along the cable each is (0–1)
      edge(u, v, L.f); u.cables.add(L.f.id); v.cables.add(L.f.id);
    }
    // the simpler drawing (branching units off): the landings only, each joined to the one nearest along the cable
    // (a minimum spanning tree over the distances along the cable through its branching units)
    {
      const ls = [...new Set(lands.map(l => l.s))], along = from => {
        const d = new Map([[from, 0]]), q = [from];
        while (q.length) { const x = q.shift(); for (const [y, w] of g.get(x) || []) if (!(d.get(y) <= d.get(x) + w)) { d.set(y, d.get(x) + w); q.push(y); } }
        return d;
      };
      const D = new Map(ls.map(x => [x, along(x)])), far = (a, b) => D.get(a).get(b) ?? km(a.p, b.p) * 3;
      const inT = new Set([home]), at0 = new Map([[home, 0]]);
      L.simple = [];
      while (inT.size < ls.length) {
        let best = null;
        for (const a of inT) for (const b of ls) if (!inT.has(b)) { const c = far(a, b); if (!best || c < best[2]) best = [a, b, c]; }
        if (!best) break;
        inT.add(best[1]); at0.set(best[1], at0.get(best[0]) + best[2]);
        L.simple.push([best[0], best[1]]);
      }
      const m0 = Math.max(1e-9, ...at0.values());
      L.simple = L.simple.map(([a, b]) => { edge(a, b, L.f, edges0); return [a, b, at0.get(a) / m0, at0.get(b) / m0]; });
    }
    L.home = home; home.cables.add(L.f.id);
  }
  // lanes: a steady order of the cables (by year laid, then name), so a cable keeps its side along its route
  const order = new Map([...cables].sort((a, b) => a.a - b.a || String(a.id).localeCompare(String(b.id))).map((f, i) => [f.id, i]));
  for (const E of [edges, edges0]) for (const e of E.values()) e.cables.sort((x, y) => order.get(x.id) - order.get(y.id));
  // each station's name: the one its landings give most often, without the country ("Chikura, Japan" → "Chikura")
  for (const x of st) { const n = Object.entries(x.names).sort((a, b) => b[1] - a[1])[0]?.[0]; if (n) { x.full = n; x.name = n.split(',')[0]; const l = x.loc[n]; x.nm = [x.name, l?.[1], l?.[2], l?.[3]]; } }
  s = { st: st.filter(x => x.cables.size), lines: lines.filter(L => L.home), edges, edges0, lands };
  CACHE.set(flows, s);
  return s;
}

// the octilinear legs from a to b (grid lon/lat): the longer direction straight, then 45° into the station;
// across the 180° meridian when that is the shorter way
function legs(a, b, tiles = null, own = null) {
  let bx = b[0]; if (bx - a[0] > 180) bx -= 360; else if (a[0] - bx > 180) bx += 360;
  const B = [bx, b[1]], dx = bx - a[0], dy = b[1] - a[1], ax = Math.abs(dx), ay = Math.abs(dy), sx = Math.sign(dx), sy = Math.sign(dy);
  const st = Math.abs(ax - ay), sd = Math.min(ax, ay);   // the straight part and the diagonal part
  const S = (p, k) => (ax >= ay ? [p[0] + sx * k, p[1]] : [p[0], p[1] + sy * k]), D = (p, k) => [p[0] + sx * k, p[1] + sy * k];
  // the ways with one or two bends: straight then 45°, 45° then straight, and each split in two around the other
  const ways = [
    [a, S(a, st), B],
    [a, D(a, sd), B],
    [a, D(a, sd / 2), S(D(a, sd / 2), st), B],
    [a, S(a, st / 2), D(S(a, st / 2), sd), B],
  ];
  if (!tiles) return ways[0];
  // the one that crosses no other country's hexagon if it can (a cable passing a country does not land there),
  // else the one crossing the fewest; then the first in that order
  const lonD = (u, v) => { let d = u - v; if (d > 180) d -= 360; if (d < -180) d += 360; return d; };
  const cross = way => {
    let n = 0;
    for (const t of tiles) {
      if (own.has(t)) continue;
      const r = t.R * 0.85;
      for (let i = 1; i < way.length; i++) {
        const p = way[i - 1], q = way[i], ux = q[0] - p[0], uy = q[1] - p[1], L = ux * ux + uy * uy;
        const cx = p[0] + lonD(t.at[0], p[0]), cy = t.at[1];
        const k = L ? Math.max(0, Math.min(1, ((cx - p[0]) * ux + (cy - p[1]) * uy) / L)) : 0;
        if (Math.hypot(p[0] + ux * k - cx, p[1] + uy * k - cy) < r) { n++; break; }
      }
    }
    return n;
  };
  let best = ways[0], bn = Infinity;
  for (const w of ways) { const n = cross(w); if (n < bn) { bn = n; best = w; } if (!n) break; }
  return best;
}
// a leg's shape, once per layout: the way round the hexagons of the countries the cable does not land in
function legShape(S, lo, hi) {
  const k = lo.id + '>' + hi.id; let v = S.shapes?.get(k);
  if (!v) { v = legs(lo.g, hi.g, S.tiles, new Set([lo.tile, hi.tile])); S.shapes?.set(k, v); }
  return v;
}
// a line in lon/lat (lon may run past ±180) → screen pieces. The map's own seam (opposite its centre) can be
// anywhere, so each leg is walked in steps of 2° and the line is broken where the screen jumps the wrong way
function screenPieces(project, line) {
  const out = []; let cur = [], prev = null;
  const wrap = x => ((x + 540) % 360) - 180;
  const put = (p, dl) => {
    const s = project([wrap(p[0]), p[1]]);
    if (!s) { if (cur.length > 1) out.push(cur); cur = []; prev = null; return; }
    if (prev && dl && Math.sign(s[0] - prev[0]) !== Math.sign(dl) && Math.abs(s[0] - prev[0]) > 40) { if (cur.length > 1) out.push(cur); cur = []; }
    cur.push(s); prev = s;
  };
  put(line[0], 0);
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1], b = line[i], n = Math.max(1, Math.ceil(Math.max(Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])) / 2));
    for (let k = 1; k <= n; k++) put([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n], (b[0] - a[0]) / n);
  }
  if (cur.length > 1) out.push(cur);
  // the steps along a straight leg are collinear: keep only the corners
  return out.map(pc => pc.filter((q, i) => i === 0 || i === pc.length - 1 || Math.abs((q[0] - pc[i - 1][0]) * (pc[i + 1][1] - q[1]) - (q[1] - pc[i - 1][1]) * (pc[i + 1][0] - q[0])) > 0.5));
}
// a screen polyline moved sideways by `off` px (left of its direction), mitred at the bends
function offset(pts, off) {
  if (!off) return pts;
  const n = pts.length, out = [];
  const nrm = (a, b) => { const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1; return [-dy / d, dx / d]; };
  for (let i = 0; i < n; i++) {
    const n1 = i > 0 ? nrm(pts[i - 1], pts[i]) : null, n2 = i < n - 1 ? nrm(pts[i], pts[i + 1]) : null;
    let nx, ny;
    if (n1 && n2) { nx = n1[0] + n2[0]; ny = n1[1] + n2[1]; const l = Math.hypot(nx, ny) || 1; nx /= l; ny /= l; const c = nx * n1[0] + ny * n1[1]; nx /= Math.max(0.5, c); ny /= Math.max(0.5, c); }
    else [nx, ny] = n1 || n2;
    out.push([pts[i][0] + nx * off, pts[i][1] + ny * off]);
  }
  return out;
}
// part of a polyline up to fraction t of its length
function cut(pts, t) {
  if (t >= 1) return pts;
  let L = 0; for (let i = 1; i < pts.length; i++) L += d2(pts[i - 1], pts[i]);
  let d = Math.max(0, t) * L; const out = [pts[0]];
  for (let i = 1; i < pts.length; i++) {
    const s = d2(pts[i - 1], pts[i]);
    if (d <= s) { const k = s ? d / s : 0; out.push([pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * k, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * k]); return out; }
    out.push(pts[i]); d -= s;
  }
  return out;
}

// draws the active cables (flows with p, alpha, color) as the diagram; returns hit entries { kind, id, name, pts }
export function drawSchematic(ctx, project, all, active, { width = 1, hot = () => false, font, lands = null, countryOf = null, col = 0, showBU = true }) {
  const S = schematicOf(all, lands); place(S, countryOf);
  const byId = new Map(active.map(f => [f.id, f])), hits = [];
  const lane = 2.2 * width + 1.6, w0 = 1.6 * width;
  // each leg's screen line, once per frame
  const legCache = new Map();
  // a leg is shaped once, from its lower-numbered station, so cables running it either way lie side by side
  const legPts = (a, b, o) => {
    const [lo, hi] = a.id < b.id ? [a, b] : [b, a], k = lo.id + '>' + hi.id;
    let v = legCache.get(k); if (!v) legCache.set(k, v = screenPieces(project, legShape(S, lo, hi)));
    const pcs = v.map(pc => offset(pc, o));
    return a === lo ? pcs : pcs.reverse().map(pc => pc.slice().reverse());
  };
  const laneOf = (a, b, f) => {
    const e = (showBU ? S.edges : S.edges0).get(a.id < b.id ? a.id + '>' + b.id : b.id + '>' + a.id); if (!e) return 0;
    const live = e.cables.filter(c => byId.has(c.id)), i = live.findIndex(c => c.id === f.id), n = live.length;
    return (i - (n - 1) / 2) * lane;
  };
  ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  const busy = new Map();                             // station → cables drawn through it now
  for (const L of S.lines) {
    const f = byId.get(L.f.id); if (!f || f.p <= 0 || f.alpha <= 0.02) continue;
    const on = hot(f.id), w = w0 * (on ? 2.2 : 1);
    // each leg of its tree, grown from its start as the cable is laid (f.p: how far along it is)
    const drawn = [];
    busy.set(L.home, (busy.get(L.home) || 0) + 1);
    for (const [a, b, ta, tb] of showBU ? L.tree : L.simple) {
      if (f.p <= ta) continue;
      const t = Math.min(1, (f.p - ta) / Math.max(1e-6, tb - ta)), o = laneOf(a, b, f);
      for (const pc of legPts(a, b, o)) drawn.push(cut(pc, t));
      busy.set(a, (busy.get(a) || 0) + 1); if (t >= 1) busy.set(b, (busy.get(b) || 0) + 1);
    }
    ctx.globalAlpha = on ? 1 : f.alpha;
    ctx.beginPath(); for (const pc of drawn) pc.forEach((q, i) => (i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1])));
    if (on) { ctx.strokeStyle = 'rgba(255,255,255,0.95)'; ctx.lineWidth = w + 3; ctx.stroke(); }
    ctx.strokeStyle = f.color; ctx.lineWidth = w; ctx.stroke();
    for (const pc of drawn) hits.push({ kind: 'cable', id: f.id, name: f.name || f.label, pts: pc });
  }
  ctx.globalAlpha = 1;
  // stations: white with a dark rim, larger where more cables meet
  for (const [x, n] of busy) {
    const q = project(x.g); if (!q) continue;
    if (x.bu && !showBU) continue;                     // (their switch off: the lines still bend there)
    if (x.bu) {                                        // a branching unit at sea: a small diamond
      const r = 3.6; ctx.beginPath(); ctx.moveTo(q[0], q[1] - r); ctx.lineTo(q[0] + r, q[1]); ctx.lineTo(q[0], q[1] + r); ctx.lineTo(q[0] - r, q[1]); ctx.closePath();
      ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = 1.4; ctx.strokeStyle = '#64748b'; ctx.stroke();
      continue;
    }
    const r = Math.max(3, Math.min(9, 2 + Math.sqrt(n) * lane * 0.5));
    ctx.beginPath(); ctx.arc(q[0], q[1], r, 0, 2 * Math.PI);
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.lineWidth = n > 1 ? 2 : 1.5; ctx.strokeStyle = '#374151'; ctx.stroke();
  }
  // station names, the busiest first, beside the station (right, left, above, below), none over another
  const W = ctx.canvas.clientWidth || 2000, H = ctx.canvas.clientHeight || 2000, boxes = [];
  if (S.countryNames) drawCountryNames(ctx, S.countryNames, font || 'sans-serif', boxes);
  ctx.font = `600 11px ${font || 'sans-serif'}`; ctx.textBaseline = 'middle';
  const label = x => x.nm[col] || x.nm[col === 2 ? 1 : col === 1 ? 2 : 0] || x.nm[0];   // the reader's language, else the other Chinese, else English
  for (const [x, n] of [...busy].filter(([x]) => x.name).sort((a, b) => b[1] - a[1])) {
    const q = project(x.g); if (!q || q[0] < 0 || q[1] < 0 || q[0] > W || q[1] > H) continue;
    const t = label(x), r = Math.max(3, Math.min(9, 2 + Math.sqrt(n) * lane * 0.5)) + 3, w = ctx.measureText(t).width, h = 13;
    const spots = [[q[0] + r, q[1] - h / 2, 'left'], [q[0] - r - w, q[1] - h / 2, 'left'], [q[0] - w / 2, q[1] - r - h, 'left'], [q[0] - w / 2, q[1] + r, 'left']];
    const at = spots.find(([bx, by]) => !boxes.some(o => bx < o[2] && o[0] < bx + w && by < o[3] && o[1] < by + h));
    if (!at) continue;
    boxes.push([at[0], at[1], at[0] + w, at[1] + h]);
    ctx.textAlign = 'left'; ctx.lineWidth = 3; ctx.strokeStyle = 'rgba(238,242,247,0.95)'; ctx.strokeText(t, at[0], at[1] + h / 2);
    ctx.fillStyle = '#1f2937'; ctx.fillText(t, at[0], at[1] + h / 2);
    hits.push({ kind: 'station', id: x.full, name: (t !== x.name ? t + ' ' : '') + x.full + `（${x.cables.size}）`, pts: [[q[0] - r, q[1]], [q[0] + r, q[1]]] });
  }
  ctx.restore();
  return hits;
}

// The countries' hexagons, one for each country. Each starts at the middle of its stations,
// its stations laid inside it on a small lattice in their real order, large enough to hold them; then the
// hexagons are pushed apart until none overlaps another, each pulled gently back toward its place.
const LAT = 2.2;                                       // the lattice step inside a country, degrees
function place(S, countryOf) {
  const k = countryOf || place;
  if (S.placedFor === k) return S.tiles;
  const lonD = (a, b) => { let d = a - b; if (d > 180) d -= 360; if (d < -180) d += 360; return d; };
  for (const x of S.st) if (countryOf && !x.bu) { x.cty = countryOf(x.p); }
  // countries: one hexagon each, at the middle of its stations (the median, measured from its busiest station, so a
  // far-off island or territory does not drag the hexagon out to sea)
  const by = new Map();
  for (const x of S.st) { if (x.bu) continue; const id = x.cty?.id ?? 'sea' + x.id; (by.get(id) || by.set(id, []).get(id)).push(x); }
  const tiles = [];
  const median = a => { const v = [...a].sort((p, q) => p - q), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
  for (const [id, piece] of by) {
    {
      const top = piece.reduce((b, y) => (y.cables.size > b.cables.size ? y : b), piece[0]);
      const c0 = [top.p[0] + median(piece.map(y => lonD(y.p[0], top.p[0]))), median(piece.map(y => y.p[1]))];
      // the stations inside: their offsets from the middle, shrunk to at most a lattice step a station, then each
      // on the free lattice point nearest its offset (the busiest first)
      const off = piece.map(y => [lonD(y.p[0], c0[0]), y.p[1] - c0[1]]);
      const spread = Math.max(1e-6, ...off.map(o => Math.hypot(o[0], o[1]))), room = LAT * Math.max(0.8, Math.sqrt(piece.length) * 0.9);
      const f = Math.min(1, room / spread), taken = new Set();
      const order = piece.map((y, i) => i).sort((a, b) => piece[b].cables.size - piece[a].cables.size);
      for (const i of order) {
        const want = [off[i][0] * f, off[i][1] * f];
        let best = null, bd = Infinity;
        for (let r = 0; r < 8 && (!best || r < 2); r++) for (let qx = -r; qx <= r; qx++) for (let qy = -r; qy <= r; qy++) {
          if (Math.max(Math.abs(qx), Math.abs(qy)) !== r) continue;
          const gx = Math.round(want[0] / LAT) + qx, gy = Math.round(want[1] / LAT) + qy, key = gx + ',' + gy;
          if (taken.has(key)) continue;
          const d = Math.hypot(gx * LAT - want[0], gy * LAT - want[1]); if (d < bd) { bd = d; best = [gx, gy, key]; }
        }
        taken.add(best[2]); piece[i].local = [best[0] * LAT, best[1] * LAT];
      }
      const R = Math.max(LAT * 1.35, ...piece.map(y => Math.hypot(y.local[0], y.local[1]) + LAT * 1.1));
      const t = { c: piece[0].cty || null, id, st: piece, home: c0, at: [...c0], R }; tiles.push(t); for (const y of piece) y.tile = t;
    }
  }
  // push apart: circles of the hexagons' size plus a gap, a few hundred rounds
  const GAP = 0.8;
  for (let it = 0; it < 300; it++) {
    for (let i = 0; i < tiles.length; i++) for (let j = i + 1; j < tiles.length; j++) {
      const a = tiles[i], b = tiles[j]; let dx = lonD(b.at[0], a.at[0]), dy = b.at[1] - a.at[1];
      const need = (a.R + b.R) * 0.93 + GAP, d = Math.hypot(dx, dy);
      if (d >= need) continue;
      if (d < 1e-6) { dx = 1; dy = 0; } else { dx /= d; dy /= d; }
      const push = (need - d) / 2, wa = b.R / (a.R + b.R), wb = a.R / (a.R + b.R);   // the smaller moves more
      a.at[0] -= dx * push * 2 * wa; a.at[1] -= dy * push * 2 * wa; b.at[0] += dx * push * 2 * wb; b.at[1] += dy * push * 2 * wb;
    }
    for (const t of tiles) { t.at[0] += lonD(t.home[0], t.at[0]) * 0.03; t.at[1] += (t.home[1] - t.at[1]) * 0.03; t.at[1] = Math.max(-80, Math.min(80, t.at[1])); }
  }
  for (const t of tiles) for (const y of t.st) y.g = [t.at[0] + y.local[0], t.at[1] + y.local[1]];
  // the branching units at sea: at their real places, moved out of any hexagon (they are in no country) and a
  // little apart from one another
  const bus = S.st.filter(x => x.bu);
  for (const b of bus) b.g = [...b.p];
  for (let it = 0; it < 60; it++) {
    for (const b of bus) for (const t of tiles) {
      let dx = lonD(b.g[0], t.at[0]), dy = b.g[1] - t.at[1]; const d = Math.hypot(dx, dy), need = t.R * 1.05 + 0.6;
      if (d >= need) continue;
      if (d < 1e-6) { dx = 0; dy = 1; } else { dx /= d; dy /= d; }
      b.g[0] += dx * (need - d); b.g[1] += dy * (need - d);
    }
    for (let i = 0; i < bus.length; i++) for (let j = i + 1; j < bus.length; j++) {
      const a = bus[i], c = bus[j]; let dx = lonD(c.g[0], a.g[0]), dy = c.g[1] - a.g[1]; const d = Math.hypot(dx, dy);
      if (d >= 1.2 || d < 1e-6) continue; dx /= d; dy /= d; const m = (1.2 - d) / 2;
      a.g[0] -= dx * m; a.g[1] -= dy * m; c.g[0] += dx * m; c.g[1] += dy * m;
    }
  }
  S.placedFor = k; S.tiles = tiles; S.shapes = new Map();
  return tiles;
}

// the land under the diagram: each country (or piece of one) a hexagon in a light tint of its colour, white-edged,
// its name above it; only the hexagons with a station in use this year
const tint = (hex, k) => { const m = /^#?([\da-f]{2})([\da-f]{2})([\da-f]{2})/i.exec(hex || ''); if (!m) return '#d5dae3'; const c = [1, 2, 3].map(i => Math.round(parseInt(m[i], 16) * (1 - k) + 236 * k)); return `rgb(${c.join(',')})`; };
export function drawSchematicLand(ctx, project, all, active, lands = null, countryOf = null, font = 'sans-serif', showBU = true) {
  const S = schematicOf(all, lands), tiles = place(S, countryOf), live = new Set(active.filter(f => f.p > 0 && f.alpha > 0.02).map(f => f.id));
  const used = new Set();
  for (const L of S.lines) if (live.has(L.f.id)) { used.add(L.home); for (const [a, b] of showBU ? L.tree : L.simple) { used.add(a); used.add(b); } }
  const W = ctx.canvas.clientWidth || 2000, names = [];
  ctx.save(); ctx.lineJoin = 'round';
  for (const t of tiles) {
    if (!t.st.some(y => used.has(y))) continue;
    const pts = []; for (let i = 0; i < 6; i++) { const a = (30 + 60 * i) * Math.PI / 180; pts.push(project([t.at[0] + t.R * Math.cos(a), t.at[1] + t.R * Math.sin(a)])); }
    if (pts.some(v => !v)) continue;
    if (Math.max(...pts.map(v => v[0])) - Math.min(...pts.map(v => v[0])) > W * 0.5) continue;   // cut by the map's seam
    ctx.beginPath(); pts.forEach((v, i) => (i ? ctx.lineTo(v[0], v[1]) : ctx.moveTo(v[0], v[1]))); ctx.closePath();
    ctx.fillStyle = tint(t.c?.color, 0.66); ctx.fill();
    ctx.lineWidth = 2.5; ctx.strokeStyle = '#ffffff'; ctx.stroke();
    ctx.lineWidth = 1; ctx.strokeStyle = 'rgba(100,116,139,0.45)'; ctx.stroke();
    if (t.c?.name) names.push([t.c.name, pts[1][0], pts[1][1] - 4, t.st.length]);    // above the top corner
  }
  S.countryNames = names;                              // drawn over the lines, before the stations' names (drawSchematic)
  ctx.restore();
}
// the countries' names, over everything else of the diagram on a white label, the larger countries first; their
// boxes then keep the stations' names away
function drawCountryNames(ctx, names, font, boxes) {
  const W = ctx.canvas.clientWidth || 2000, H = ctx.canvas.clientHeight || 2000;
  ctx.font = `700 12.5px ${font}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  for (const [n, x, y0] of [...names].sort((a, b) => b[3] - a[3])) {
    const y = y0 - 8, w = ctx.measureText(n).width + 10, bx = [x - w / 2, y - 9, x + w / 2, y + 9];
    if (bx[2] < 0 || bx[0] > W || bx[3] < 0 || bx[1] > H || boxes.some(o => bx[0] < o[2] && o[0] < bx[2] && bx[1] < o[3] && o[1] < bx[3])) continue;
    boxes.push(bx);
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.strokeStyle = 'rgba(100,116,139,0.5)'; ctx.lineWidth = 1;
    ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(bx[0], bx[1], w, 18, 9); else ctx.rect(bx[0], bx[1], w, 18); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#374151'; ctx.fillText(n, x, y + 0.5);
  }
}
