// Serves the bundled thumbnails (offline/img/<name>.webp) by cutting them out of the period sheets made by
// data-pipeline/offline/sheets.mjs. A sheet is downloaded only when one of its pictures is first shown; the cut-out
// pictures are kept in the browser's cache, so later visits (and offline use) need no download at all.
// Without sheets.json, or for a picture not in any sheet, the request goes to the network as usual.
const SCOPE = self.registration.scope;
const INDEX = SCOPE + 'offline/sheets.json', PIECES = SCOPE + 'offline/s/';
let index = null, indexAt = 0, indexV;               // Promise<{ v, sheets, at?, n? } | null>, when it was read, its version
// the cut-out pictures of one version of the sheets; ".2": the caches of the versions before this fix were dropped, as
// they could hold pictures cut with the positions of newer sheets (a mix of old and new, shown as wrong pictures)
const cacheName = v => 'pics-' + v + '.2';
// the sheet positions come in small pieces (offline/s/sheets-at/<hh>.json, data-pipeline/offline/shard.mjs): only
// the piece of the picture asked for is read; a bundle without pieces still has the whole sheets.json
const shardOf = (s, n) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return (h % n).toString(16).padStart(2, '0'); };
const pieces = new Map();
const bitmaps = new Map();                           // sheet file → Promise<ImageBitmap>, the last few kept

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
// the page asks for this when it loads, so sheets rebuilt since the worker started are seen (the positions and the
// list of sheets must come from the same build, or pictures are cut from the wrong sheet)
self.addEventListener('message', e => { if (e.data === 'reload-sheets') index = null; });
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = e.request.url;
  if (!url.startsWith(SCOPE + 'offline/img/')) return;
  const name = url.slice((SCOPE + 'offline/img/').length).split(/[?#]/)[0].replace(/\.webp$/, '');
  e.respondWith(serve(name, e.request).catch(() => fetch(e.request)));
});

const json = u => fetch(u, { cache: 'no-cache' }).then(r => r.ok ? r.json() : null).catch(() => null);
function loadIndex() {
  if (index && Date.now() - indexAt < 60000) return index;   // read again after a minute too
  indexAt = Date.now();
  return index = json(PIECES + 'meta.json').then(m => (m?.n && m.sheets?.length ? m : json(INDEX))).then(async I => {
    if (I?.v !== indexV) { indexV = I?.v; pieces.clear(); }    // new sheets: their positions too
    if (I) for (const k of await caches.keys()) if (k.startsWith('pics-') && k !== cacheName(I.v)) caches.delete(k);   // older sheets
    return I;
  });
}
function sheetBitmap(f) {
  if (!bitmaps.has(f)) {
    bitmaps.set(f, fetch(SCOPE + 'offline/' + f).then(r => { if (!r.ok) throw r.status; return r.blob(); }).then(b => createImageBitmap(b)));
    bitmaps.get(f).catch(() => bitmaps.delete(f));
    while (bitmaps.size > 3) { const [k, p] = bitmaps.entries().next().value; bitmaps.delete(k); p.then(b => b.close?.()).catch(() => {}); }
  } else { const p = bitmaps.get(f); bitmaps.delete(f); bitmaps.set(f, p); }       // most recently used last
  return bitmaps.get(f);
}
async function serve(name, req) {
  const I = await loadIndex();
  let a = I?.at?.[name];
  if (I?.n && !I.at) {
    const p = shardOf(name, I.n);
    if (!pieces.has(p)) pieces.set(p, json(PIECES + 'sheets-at/' + p + '.json'));
    a = (await pieces.get(p))?.[name];
  }
  if (!a) return fetch(req);
  const cache = await caches.open(cacheName(I.v)), key = SCOPE + 'offline/img/' + name + '.webp';
  const hit = await cache.match(key); if (hit) return hit;
  const [s, x, y, w, h] = a, bmp = await sheetBitmap(I.sheets[s].f);
  const c = new OffscreenCanvas(w, h); c.getContext('2d').drawImage(bmp, x, y, w, h, 0, 0, w, h);
  let blob = await c.convertToBlob({ type: 'image/webp', quality: 0.9 });
  const res = new Response(blob, { headers: { 'Content-Type': blob.type, 'Cache-Control': 'max-age=31536000' } });
  cache.put(key, res.clone()).catch(() => {});
  return res;
}
