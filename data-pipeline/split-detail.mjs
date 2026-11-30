// Cuts the detailed rivers and lakes (public/data/detail.json, 1:10m, shown when the map is zoomed in) into
// 20° × 20° tiles, public/data/detail/<x>_<y>.json (x = floor(lon / 20), y = floor(lat / 20)), with
// public/data/detail/index.json listing the tiles that hold anything. The site loads only the tiles around the
// part of the map on screen (a few dozen kB) instead of the whole 325 kB file. Shapes are clipped at the tile
// edges, so neighbouring tiles join without overlap. Run by build-all.sh after detail.json is made.
//   node data-pipeline/split-detail.mjs
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'public', 'data', 'detail.json'), DIR = path.join(ROOT, 'public', 'data', 'detail');
const MS = path.join(ROOT, 'node_modules', 'mapshaper', 'bin', 'mapshaper');
export const TILE = 20;
fs.rmSync(DIR, { recursive: true, force: true }); fs.mkdirSync(DIR, { recursive: true });
const tiles = [];
for (let x = Math.floor(-180 / TILE); x < Math.ceil(180 / TILE); x++) for (let y = Math.floor(-90 / TILE); y < Math.ceil(90 / TILE); y++) {
  const o = path.join(DIR, `${x}_${y}.json`), box = [x * TILE, y * TILE, (x + 1) * TILE, (y + 1) * TILE].join(',');
  execFileSync(process.execPath, [MS, '-i', SRC, '-clip', `bbox=${box}`, 'target=*', '-o', 'format=topojson', 'quantization=100000', o], { stdio: 'ignore' });
  let t; try { t = JSON.parse(fs.readFileSync(o, 'utf8')); } catch { continue; }
  const n = Object.values(t.objects || {}).reduce((a, l) => a + (l.geometries || []).filter(g => g.type).length, 0);
  if (!n) { fs.unlinkSync(o); continue; }
  tiles.push(`${x}_${y}`);
}
fs.writeFileSync(path.join(DIR, 'index.json'), JSON.stringify({ tile: TILE, tiles }));
console.log(`細部河湖：切成 ${tiles.length} 塊（${TILE}° 見方，public/data/detail）`);
