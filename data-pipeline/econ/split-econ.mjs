// Splits a country mode's power plants and economic zones (public/data/econ/<region>.json) in two:
//   <region>.big.json    the zones and the plants the map shows before it is zoomed in far (20 MW and more, size known)
//   <region>.small.json  the rest (small plants, and those of unknown size from OpenStreetMap), shown only zoomed in
// The site loads the first when a switch is turned on and the second when the map is zoomed in that far, instead of
// the whole file (the United States: 400 kB compressed). Every plant keeps "i", its place in the whole list (largest
// first), so the two parts merge back in the same order. Run by build-econ.mjs; by hand:
//   node data-pipeline/econ/split-econ.mjs [region …]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'data', 'econ');
export const BIG_MW = 20;                                   // econ.js shows smaller plants only from zoom 6
export function splitEcon(region) {
  const d = JSON.parse(fs.readFileSync(path.join(DIR, region + '.json'), 'utf8'));
  const plants = (d.plants || []).map((p, i) => ({ ...p, i }));
  const big = p => !p.mu && (p.mw || 0) >= BIG_MW;
  fs.writeFileSync(path.join(DIR, region + '.big.json'), JSON.stringify({ sources: d.sources, zones: d.zones, plants: plants.filter(big), more: plants.some(p => !big(p)) }));
  fs.writeFileSync(path.join(DIR, region + '.small.json'), JSON.stringify({ plants: plants.filter(p => !big(p)) }));
  return plants.length;
}
// index.json: for each country, how many plants and zones it has and the first year any of them shows, so the site
// can leave out a switch that would do nothing in a mode (no data, or a mode that ends before the first of them)
export function writeEconIndex() {
  const out = {};
  for (const f of fs.readdirSync(DIR).filter(f => /^[a-z]+\.json$/.test(f) && f !== 'index.json')) {
    const d = JSON.parse(fs.readFileSync(path.join(DIR, f), 'utf8')), first = l => (l.length ? Math.min(...l.map(x => x.a ?? 9999)) : null);
    out[f.slice(0, -5)] = { p: (d.plants || []).length, z: (d.zones || []).length, pa: first(d.plants || []), za: first(d.zones || []) };
  }
  fs.writeFileSync(path.join(DIR, 'index.json'), JSON.stringify(out));
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  let list = process.argv.slice(2);
  if (!list.length) list = fs.readdirSync(DIR).filter(f => /^[a-z]+\.json$/.test(f)).map(f => f.slice(0, -5));
  for (const r of list) splitEcon(r);
  writeEconIndex();
  console.log(`發電廠與經濟區：${list.length} 個國家分成大型（${BIG_MW} MW 以上）與小型兩個檔`);
}
