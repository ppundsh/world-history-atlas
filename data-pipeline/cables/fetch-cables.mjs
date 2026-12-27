// Get the submarine cable routes of TeleGeography's Submarine Cable Map as archived on 2022-11-11 (CC BY-NC-SA 3.0;
// see archive.mjs: one download of about 1 MB from Software Heritage, kept in data-pipeline/sources/cables/archive/)
// and rebuild every cable listed in data-pipeline/cables/cables.tsv (build-cables.mjs) — only when the routes,
// cables.tsv or the build code changed.
//   node data-pipeline/cables/fetch-cables.mjs [--refresh]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { archiveDir } from './archive.mjs';

const DP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = path.join(DP, 'sources', 'cables');
let f;
try { f = path.join(await archiveDir({ refresh: process.argv.includes('--refresh') }), 'cable', 'cable-geo.json'); }
catch (e) { console.log(`無法取得存檔（${e.message}），沿用原有路線。`); process.exit(1); }
// rebuild only when something it depends on changed: the downloaded routes, cables.tsv, or the build code
import crypto from 'node:crypto';
const stampFile = path.join(dir, 'built.json');
const h = crypto.createHash('sha1');
for (const x of [f, path.join(DP, 'cables', 'cables.tsv'), path.join(DP, 'cables', 'build-cables.mjs'), path.join(DP, 'cables', 'geo.mjs'), path.join(DP, '..', 'public', 'data', 'base50.json')])
  h.update(fs.readFileSync(x));
const stamp = h.digest('hex');
if (!process.argv.includes('--refresh') && fs.existsSync(stampFile) && JSON.parse(fs.readFileSync(stampFile, 'utf8')).stamp === stamp) {
  console.log('海纜路線與 cables.tsv 都沒有變動，略過重建。');
} else {
  execFileSync(process.execPath, [path.join(DP, 'cables', 'build-cables.mjs')], { stdio: 'inherit' });
  fs.writeFileSync(stampFile, JSON.stringify({ stamp, at: new Date().toISOString() }));
}
