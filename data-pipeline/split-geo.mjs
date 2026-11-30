// Moves the routes of a regional mode's line works (railways, motorways, cables … : "path" and "parts") out of
// public/data/<region>.json into <region>.geo.json, which the site loads after the first map. The routes were most
// of some files (Russia 96 of 151 kB compressed) and the first map does not draw them. A moved work keeps "ln": 1.
// build_region.mjs calls it for the region it builds; by hand (e.g. for files built before):
//   node data-pipeline/split-geo.mjs [region …]      (no region: every regional file that still holds routes)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DATA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'data');
export function splitGeo(region) {
  const f = path.join(DATA, region + '.json'), g = path.join(DATA, region + '.geo.json');
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  if (!(d.works || []).some(w => w.path)) return 0;                // already split (or no lines)
  // routes already moved stay; the ones put back into the main file (a rebuild, new cable or OSM routes) replace them
  let geo = {}; try { geo = JSON.parse(fs.readFileSync(g, 'utf8')); } catch { /* none yet */ }
  const ids = new Set(d.works.map(w => w.id)); for (const k of Object.keys(geo)) if (!ids.has(k)) delete geo[k];
  for (const w of d.works) {
    if (!w.path) continue;
    geo[w.id] = w.parts ? { path: w.path, parts: w.parts } : { path: w.path };
    delete w.path; delete w.parts; w.ln = 1;
  }
  fs.writeFileSync(g, JSON.stringify(geo));
  fs.writeFileSync(f, JSON.stringify(d));
  return Object.keys(geo).length;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  let list = process.argv.slice(2);
  if (!list.length) list = fs.readdirSync(DATA).filter(x => /^[a-z]+\.json$/.test(x)).map(x => x.slice(0, -5))
    .filter(r => { try { return Array.isArray(JSON.parse(fs.readFileSync(path.join(DATA, r + '.json'), 'utf8')).works); } catch { return false; } });
  for (const r of list) { const n = splitGeo(r); if (n) console.log(`${r}: ${n} 條路線移到 ${r}.geo.json`); }
}
