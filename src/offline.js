// Pictures and descriptions bundled with the site (public/offline, built by data-pipeline/offline/fetch.mjs):
// thumbnails from Wikimedia Commons, shrunk and re-encoded as WebP, with each file's author and licence;
// introductions of Wikipedia articles (CC BY-SA 4.0) with links to them; Wikidata facts for the artworks.
// When the bundle is there the site asks Wikimedia for nothing at all (it also works offline); before it has
// been generated, the modules fall back to asking Wikipedia / Wikidata in the browser as they used to.

const BASE = import.meta.env.BASE_URL + 'offline/';
const cache = {};
export function offlineJson(name) {
  return (cache[name] ||= fetch(BASE + name).then(r => { if (!r.ok) throw r.status; return r.json(); }).catch(() => null));
}
// files.json: Commons file name → [image file in offline/img, author, licence]. It is large (1.7 MB), so it is
// fetched only when a picture is first needed, or once the first map is on screen (warmOffline); whether the bundle
// is there at all is told by the small ev/meta.json written in the same step
let sheetsP, swP;
export async function isOffline() { return (await offlineJson('ev/meta.json')) != null; }

// The big lookup tables are published in 64 small pieces (offline/s, data-pipeline/offline/shard.mjs): a lookup
// downloads only the piece that holds its key (10–20 kB instead of up to 1 MB). Without the pieces (a bundle built
// before they existed) the whole table is read as before.
export const shardOf = (s, n) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return (h % n).toString(16).padStart(2, '0'); };
const smeta = () => offlineJson('s/meta.json');
const WHOLE = { files: 'files.json', pages: 'pages.json', 'sheets-at': null };
// set: "files", "pages", "sheets-at" or "ev-<lang>"
export async function offlineLookup(set, key) {
  if (!key) return null;
  const m = await smeta();
  if (m?.n) return (await offlineJson(`s/${set}/${shardOf(key, m.n)}.json`))?.[key] ?? null;
  const whole = set.startsWith('ev-') ? `ev/${set.slice(3)}.json` : WHOLE[set];
  if (whole) return (await offlineJson(whole))?.[key] ?? null;
  return (await sheets())?.at?.[key] ?? null;
}

// The thumbnails are published packed into period sheets (offline/sheets.json, data-pipeline/offline/sheets.mjs).
// public/sw.js cuts each picture out of its sheet when the page asks for offline/img/<name>.webp, so only the
// sheets of the periods being viewed are downloaded. Where a service worker can't run, the page cuts them itself.
const sheets = () => (sheetsP ||= offlineJson('sheets.json'));
// whether the pictures come packed in sheets: the pieces' meta.json says so without the 545 kB sheets.json
const hasSheets = async () => ((await smeta())?.sheets?.length > 0) || !!(await sheets());
const swReady = () => (swP ||= (async () => {
  const sw = navigator.serviceWorker;
  if (!sw || !(await hasSheets()) || !/^https?:$/.test(location.protocol)) return false;
  try {
    await sw.register(import.meta.env.BASE_URL + 'sw.js');
    if (sw.controller) { sw.controller.postMessage('reload-sheets'); return true; }   // sheets rebuilt since it started
    return await new Promise(res => { sw.addEventListener('controllerchange', () => res(true), { once: true }); setTimeout(() => res(!!sw.controller), 4000); });
  } catch { return false; }
})());
const sheetBitmaps = new Map(), cuts = new Map();
async function cutLocal(name) {                        // no service worker: cut the picture out here
  const a = await offlineLookup('sheets-at', name.replace(/\.webp$/, '')); if (!a) return null;
  const list = (await smeta())?.sheets?.length ? (await smeta()).sheets : (await sheets())?.sheets;
  if (!cuts.has(name)) cuts.set(name, (async () => {
    const [s, x, y, w, h] = a, f = list[s].f;
    if (!sheetBitmaps.has(f)) sheetBitmaps.set(f, fetch(BASE + f).then(r => r.blob()).then(b => createImageBitmap(b)));
    const bmp = await sheetBitmaps.get(f), c = document.createElement('canvas'); c.width = w; c.height = h;
    c.getContext('2d').drawImage(bmp, x, y, w, h, 0, 0, w, h);
    return URL.createObjectURL(await new Promise(r => c.toBlob(r, 'image/webp', 0.9)));
  })().catch(() => null));
  return cuts.get(name);
}
async function thumbUrl(name) {
  if (await swReady()) return BASE + 'img/' + name;
  return (await cutLocal(name)) || BASE + 'img/' + name;
}

const commonsPage = f => 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(f.replace(/ /g, '_'));
// a bundled picture: { thumb, page, author, lic, credit }, or null when the file isn't in the bundle
export async function offlineFile(name) {
  if (!name) return null;
  const e = await offlineLookup('files', name.replace(/_/g, ' ')); if (!e) return null;
  return { thumb: await thumbUrl(e[0]), page: commonsPage(name), author: e[1] || '', lic: e[2] || '', credit: [e[1], e[2]].filter(Boolean).join(' · '), file: name };
}

// called once the first map is drawn: fetch the picture lists and start the service worker in the background
export function warmOffline() { swReady(); }
