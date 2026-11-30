// A light version of the terrain base map (public/data/physical.json → physical_lo.json, about 50 kB instead of
// 217 kB compressed): shapes simplified, and sea-depth bands and ice smaller than 2,000 km² left out, which cannot
// be seen when the whole world is on screen. The site draws it first and loads the full file once the map is
// zoomed in. Run by build-all.sh after physical.json is made.   node data-pipeline/make-physical-lo.mjs
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), D = path.join(ROOT, 'public', 'data');
execFileSync(process.execPath, [path.join(ROOT, 'node_modules', 'mapshaper', 'bin', 'mapshaper'), '-i', path.join(D, 'physical.json'),
  '-simplify', '12%', 'weighted', 'keep-shapes', 'target=*', '-filter', 'this.area > 2e9', 'target=bathy,ice',
  '-o', 'format=topojson', 'quantization=20000', 'target=*', path.join(D, 'physical_lo.json')], { stdio: 'ignore' });
console.log('地形底圖輕量版：public/data/physical_lo.json');
