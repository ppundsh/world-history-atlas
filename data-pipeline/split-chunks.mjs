// Cuts the world map's period files (public/data/chunks/<from>_<to>.json, one per century or so) into shorter
// slices. A period file held every polity shape of its whole period (800–1,200), while any one year shows only
// 100–150 of them: the first map of a year downloaded about 120 kB, mostly shapes of other decades. Each slice now
// holds at most 1.6 times as many shapes as the busiest single year inside it, so the first map needs a fraction
// and moving along the timeline loads the next small slice. meta.json's chunk list is rewritten to match.
// Run by build-all.sh after the period files are made; running it again on cut files changes nothing.
//   node data-pipeline/split-chunks.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public', 'data'), DIR = path.join(DATA, 'chunks');
const MS = path.join(ROOT, 'node_modules', 'mapshaper', 'bin', 'mapshaper');
const meta = JSON.parse(fs.readFileSync(path.join(DATA, 'meta.json'), 'utf8'));
const FACTOR = 1.6;
const out = [];
let made = 0;
for (const c of meta.chunks) {
  const f = path.join(DIR, c.id + '.json'), t = JSON.parse(fs.readFileSync(f, 'utf8'));
  const geoms = t.objects[c.id].geometries.map(g => g.properties);
  const live = (s, e) => geoms.filter(p => p.a <= e && p.b >= s).length;
  let peak = 0; for (let y = c.from; y <= c.to; y++) peak = Math.max(peak, live(y, y));
  const cap = Math.max(60, Math.ceil(peak * FACTOR)), slices = [];
  for (let s = c.from; s <= c.to;) {
    let e = s; while (e < c.to && live(s, e + 1) <= cap) e++;
    slices.push([s, e]); s = e + 1;
  }
  if (slices.length === 1) { out.push(c); continue; }
  for (const [s, e] of slices) {
    const id = `${s}_${e}`, o = path.join(DIR, id + '.tmp.json');
    execFileSync(process.execPath, [MS, '-i', f, '-filter', `a <= ${e} && b >= ${s}`, '-rename-layers', id,
      '-o', 'format=topojson', 'quantization=200000', o], { stdio: 'ignore' });
    out.push({ id, from: s, to: e, n: live(s, e) }); made++;
  }
  fs.unlinkSync(f);
  for (const [s, e] of slices) fs.renameSync(path.join(DIR, `${s}_${e}.tmp.json`), path.join(DIR, `${s}_${e}.json`));
}
meta.chunks = out;
fs.writeFileSync(path.join(DATA, 'meta.json'), JSON.stringify(meta));
console.log(`世界地圖年代檔：${out.length} 段${made ? `（這次切出 ${made} 段）` : '（不需再切）'}`);
