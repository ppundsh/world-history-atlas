// The lead picture of a Wikipedia article, for places, buildings, banks and currencies mentioned in the modes.
// Only pictures hosted on Wikimedia Commons are used (free licences), with their author and licence.

import { isOffline, offlineFile, offlineLookup, offlineJson } from './offline.js';
import { MAPLIKE, altPhoto } from './photos.js';

const info = new Map(), imgs = new Map();
let listener = null;
export function setPageImageListener(fn) { listener = fn; }

export function pageImage(title, wl = 'en') {
  if (!title) return Promise.resolve(null);
  const key = wl + ':' + title;
  if (!info.has(key)) info.set(key, (async () => {
    if (await isOffline()) {                          // offline/pages.json: "wl:title" → Commons file
      const f = await offlineFile(await offlineLookup('pages', key));
      return f && { thumb: f.thumb, page: f.page, credit: f.credit };
    }
    const j = await (await fetch(`https://${wl}.wikipedia.org/w/api.php?action=query&format=json&origin=*&redirects=1&prop=pageimages&piprop=thumbnail|name&pithumbsize=320&titles=`
      + encodeURIComponent(title))).json();
    const p = Object.values(j.query?.pages || {})[0], th = p?.thumbnail?.source;
    if (p?.pageimage && MAPLIKE.test(p.pageimage)) { const a = await altPhoto(title, wl, 320); return a && { thumb: a.thumb, page: a.page, credit: a.credit }; }   // a map: another photo
    if (!th || !/\/wikipedia\/commons\//.test(th) || !p.pageimage) return null;
    const out = { thumb: th, page: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(p.pageimage), credit: '' };
    try {
      const c = await (await fetch('https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=extmetadata'
        + '&iiextmetadatafilter=LicenseShortName|Artist&titles=' + encodeURIComponent('File:' + p.pageimage))).json();
      const m = Object.values(c.query?.pages || {})[0]?.imageinfo?.[0]?.extmetadata || {};
      out.credit = [(m.Artist?.value || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 50), m.LicenseShortName?.value].filter(Boolean).join(' · ');
    } catch { /* credit stays empty; the file page is linked */ }
    return out;
  })().catch(() => null));
  return info.get(key);
}

// the picture as a loaded image for drawing on the map (null until it has loaded)
export function pagePicture(title, wl = 'en') {
  if (!title) return null;
  const key = wl + ':' + title;
  let e = imgs.get(key);
  if (!e) {
    e = { img: null }; imgs.set(key, e);
    pageImage(title, wl).then(i => { if (!i) return; const im = new Image(); if (!/^https?:/.test(i.thumb) || /wikimedia/.test(i.thumb)) im.crossOrigin = 'anonymous'; im.onload = () => { e.img = im; listener?.(); }; im.src = i.thumb; });
  }
  return e.img;
}

// a named Commons file (for places without a Wikipedia article): its thumbnail, file page and credit
const files = new Map();
export function commonsImage(file) {
  if (!file) return Promise.resolve(null);
  if (!files.has(file)) files.set(file, (async () => {
    if (await isOffline()) { const f = await offlineFile(file); return f && { thumb: f.thumb, page: f.page, credit: f.credit }; }
    const j = await (await fetch('https://commons.wikimedia.org/w/api.php?action=query&format=json&origin=*&prop=imageinfo&iiprop=url|extmetadata&iiurlwidth=320'
      + '&iiextmetadatafilter=LicenseShortName|Artist&titles=' + encodeURIComponent('File:' + file))).json();
    const ii = Object.values(j.query?.pages || {})[0]?.imageinfo?.[0]; if (!ii?.thumburl) return null;
    const m = ii.extmetadata || {};
    return { thumb: ii.thumburl, page: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(file.replace(/ /g, '_')),
      credit: [(m.Artist?.value || '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim().slice(0, 50), m.LicenseShortName?.value].filter(Boolean).join(' · ') };
  })().catch(() => null));
  return files.get(file);
}
export function commonsPicture(file) {
  if (!file) return null;
  const key = 'file:' + file;
  let e = imgs.get(key);
  if (!e) {
    e = { img: null }; imgs.set(key, e);
    commonsImage(file).then(i => { if (!i) return; const im = new Image(); im.crossOrigin = 'anonymous'; im.onload = () => { e.img = im; listener?.(); }; im.src = i.thumb; });
  }
  return e.img;
}

// a photo published on a Taiwanese government website, whose open-data declaration (政府網站資料開放宣告, 政府資料開放
//授權條款) lets it be reused with the source named: { u: picture URL, by: agency, pg: the page it is on }. The offline
// bundle keeps a small copy (offline/gov.json → offline/gov/*.webp, data-pipeline/offline/fetch.mjs); only that
// same-site copy is drawn on the map (a picture from another site without CORS headers would block the map's
// screenshot and recording), while the info panel can show the original either way.
const photos = new Map();
export function govImage(p) {
  if (!p?.u) return Promise.resolve(null);
  if (!photos.has(p.u)) photos.set(p.u, (async () => {
    const site = new URL(p.pg || p.u).hostname.replace(/^www\./, '');
    if (await isOffline()) {
      const name = (await offlineJson('gov.json'))?.[p.u];
      if (name) return { thumb: import.meta.env.BASE_URL + 'offline/gov/' + name, page: p.pg || p.u, credit: p.by, site, local: true };
    }
    return { thumb: p.u, page: p.pg || p.u, credit: p.by, site };
  })().catch(() => null));
  return photos.get(p.u);
}
export function govPicture(p) {
  if (!p?.u) return null;
  const key = 'gov:' + p.u;
  let e = imgs.get(key);
  if (!e) {
    e = { img: null }; imgs.set(key, e);
    govImage(p).then(i => { if (!i?.local) return; const im = new Image(); im.onload = () => { e.img = im; listener?.(); }; im.src = i.thumb; });
  }
  return e.img;
}

// a figure for an info panel
export function figureHtml(i, label, esc) {
  if (!i) return '';
  return `<figure class="evpic"><a href="${esc(i.page)}" target="_blank" rel="noopener"><img src="${esc(i.thumb)}" alt=""></a>
    <figcaption>${label}：${esc(i.credit || '—')} · <a href="${esc(i.page)}" target="_blank" rel="noopener">${esc(i.site || 'Wikimedia Commons')}</a></figcaption></figure>`;
}
