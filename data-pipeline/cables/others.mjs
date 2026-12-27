// The cables of TeleGeography's Submarine Cable Map as archived on 2022-11-11 that the internet mode does not draw as
// main cables (data-pipeline/internet/flows.tsv): drawn as thin lines, so that the map agrees with the yearly count
// (growth/build-growth.mjs), by the same rules: planned cables are left out unless growth/cables_since.tsv gives the year
// they entered service, retired ones end in the year growth/cables_retired.tsv gives.
//   others.tsv         — one line per cable; everything but the route is rewritten here from the archive, the route is
//                        filled in by build-cables.mjs --others (kept inside the sea like every other cable)
//   others_same.tsv    — cables that a main cable already shows
//   public/data/cables_other.json — what the site loads
//   node data-pipeline/cables/others.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url)), DP = path.resolve(HERE, '..'), END = 2026;
const OUT = path.join(HERE, 'others.tsv'), SRC = path.join(DP, 'sources', 'cables', 'archive', 'cable');
const rows = f => (fs.existsSync(f) ? fs.readFileSync(f, 'utf8') : '').split(/\r?\n/).filter(l => l && !l.startsWith('#')).map(l => l.split('\t'));
const HEAD = `# 網際網路模式「顯示全部海纜」的其餘海纜：TeleGeography 2022-11-11 存檔（CC BY-NC-SA 3.0）中，沒有列入 flows.tsv 的海纜。
# 由 others.mjs 產生，請勿手改；路徑由 build-cables.mjs --others 計算。
# id	啟用年	最後一年	名稱	長度	營運者(/)	登陸點(/)	路徑
`;

if (fs.existsSync(SRC)) {                         // (without the archive the lines stay as they are)
  const flows = new Map(rows(path.join(DP, 'internet', 'flows.tsv')).map(r => [r[0], r]));
  const drawn = new Set(rows(path.join(HERE, 'cables.tsv')).filter(r => r[0].startsWith('internet/') && r[1].startsWith('tg:')).flatMap(r => r[1].slice(3).split('+')));
  const same = new Map(rows(path.join(HERE, 'others_same.tsv')));
  const since = new Map(rows(path.join(DP, 'growth', 'cables_since.tsv')).map(r => [r[0], +r[1]]));
  const gone = new Map(rows(path.join(DP, 'growth', 'cables_retired.tsv')).map(r => [r[0], +r[1]]));
  const old = new Map(rows(OUT).map(r => [r[0], r[7] || '']));
  const undrawn = new Set(rows(path.join(HERE, 'others_skip.tsv')).map(r => r[0]));
  const lines = [];
  for (const [id, y, planned] of rows(path.join(DP, 'growth', 'cables.tsv'))) {
    if (drawn.has(id) || undrawn.has(id) || (planned && !since.has(id))) continue;
    let a = planned ? since.get(id) : +y; const b = gone.get(id) || END;
    if (same.has(id)) { const f = flows.get(same.get(id)); if (!f) throw new Error(`others_same.tsv: no main cable ${same.get(id)}`); a = Math.max(a, +f[3] + 1); }
    if (!a || a > b) continue;
    if (flows.has(id)) throw new Error(`${id} is also the id of a main cable`);
    const x = JSON.parse(fs.readFileSync(path.join(SRC, id + '.json'), 'utf8')), clean = s => String(s || '').replace(/[\t\r\n]+/g, ' ').trim();
    lines.push([id, a, b, clean(x.name), clean(x.length), clean(x.owners).split(/,\s+/).filter(Boolean).slice(0, 5).map(s => s.replace(/\//g, '∕')).join('/'),
      x.landing_points.map(p => clean(p.name).replace(/\//g, '∕')).slice(0, 8).join('/'), old.get(id) || ''].join('\t'));
  }
  fs.writeFileSync(OUT, HEAD + lines.join('\n') + '\n');
}
const list = s => s ? s.split('/').map(x => x.replace(/∕/g, '/')) : undefined;
const out = rows(OUT).filter(r => r[7]).map(([id, a, b, n, len, own, land, g]) => ({ id, a: +a, b: +b, n, len: len || undefined, own: list(own), land: list(land),
  parts: g.split(';').map(l => l.trim().split(/\s+/).map(p => p.split(',').map(Number))) }));
fs.writeFileSync(path.join(DP, '..', 'public', 'data', 'cables_other.json'), JSON.stringify({ cables: out }));
console.log(`cables_other.json：${out.length} 條（others.tsv ${rows(OUT).length} 條）`);
