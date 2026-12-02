// Flood-control works of the Japan and Korea water and power modes (Taiwan's are in supply_tw.json, from flood.tsv):
//   flood_japan.tsv, flood_korea.tsv beside this script → public/data/flood_japan.json, flood_korea.json
// Same columns as flood.tsv (a government photo: its address in the picture column, then two more columns after the
// source, the agency and the page it is on). The Wikipedia column after English holds the Japanese article, or a native one written
// "ko:Title". With no picture, the page column alone is an official page with photos of the work, linked from its card. A last column,
// "group:volume", gives the joint official volume of basins that have only that figure (counted once in the panel's total).
//   node data-pipeline/reservoir/build-flood.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), OUT = path.join(HERE, '..', '..', 'public', 'data');
export function floodRows(file) {
  return fs.readFileSync(file, 'utf8').split('\n').filter(l => l.trim() && !l.startsWith('#')).map(l => {
    const [id, kind, status, year, geom, zh, en, ja, cap, dzh, den, wzh, wen, wja = '', img, src, by = '', pg = '', grp = ''] = l.split('\t');
    const pic = !img ? (pg.trim() ? { page: pg.trim() } : {}) : /^https?:/.test(img) ? { photo: { u: img, by: by.trim(), pg: pg.trim() } } : { img };
    const p = geom.trim().split(/\s+/).map(t => t.split(',').map(Number));
    if (p.some(q => q.length !== 2 || !q.every(Number.isFinite))) throw new Error(`${path.basename(file)} ${id}: bad position`);
    const native = /^[a-z]{2,3}:/.test(wja);
    return { id, kind, status, y: year ? +year : null, p, n: [en, zh, zh, ja], ...(cap ? { cap: +cap } : {}), d: [den, dzh],
      w: [wzh, wen, native ? '' : wja, native ? wja : ''], ...pic, src,
      ...(grp.trim() ? { g: { k: grp.split(':')[0], c: +grp.split(':')[1] } } : {}) };
  });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const region of ['japan', 'korea']) {
    const rows = floodRows(path.join(HERE, `flood_${region}.tsv`));
    fs.writeFileSync(path.join(OUT, `flood_${region}.json`), JSON.stringify(rows));
    console.log(`flood_${region}.json: ${rows.length}`);
  }
}
