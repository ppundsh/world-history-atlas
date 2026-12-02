// One-off check before building the Taiwan reservoir mode: where the Water Resources Agency's open data actually is,
// what its records look like, and whether a browser may read it directly (CORS), so the site could show live levels.
// Looks up three datasets on data.gov.tw (政府資料開放授權條款－第1版):
//   45501 水庫水情資料 (hourly: level, effective storage, percentage)   41568 水庫每日營運狀況 (daily: effective capacity …)
//   13795 水庫蓄水範圍 (KML outlines of the reservoirs)
// Saves what it gets in data-pipeline/sources/reservoir/ and writes a short report, probe.txt, beside it.
//   node data-pipeline/reservoir/probe.mjs [dataset id …]   (default: the three above)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'sources', 'reservoir');
fs.mkdirSync(OUT, { recursive: true });
const UA = 'WorldHistoryAtlas/1.0 (https://github.com/ppundsh/world-history-atlas; reservoir mode)';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const report = [];
const say = s => { console.log(s); report.push(s); };

const ids = process.argv.slice(2).filter(a => /^\d+$/.test(a)).map(Number);
for (const id of ids.length ? ids : [45501, 41568, 13795]) {
  say(`\n== data.gov.tw 資料集 ${id}`);
  let meta;
  try {
    const r = await fetch(`https://data.gov.tw/api/v2/rest/dataset/${id}`, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60000) });
    meta = await r.json();
  } catch (e) { say(`  讀不到資料集說明：${e.message}`); continue; }
  const res = meta?.result || meta;
  say(`  名稱：${res?.title || '?'}`);
  const dist = res?.distribution || [];
  for (const [i, d] of dist.entries()) {
    const url = d.resourceDownloadUrl || d.downloadURL || d.accessURL; if (!url) continue;
    say(`  資源 ${i}：${d.resourceFormat || d.format || ''} ${url}`);
    try {
      const r = await fetch(url, { headers: { 'User-Agent': UA, Origin: 'https://ppundsh.github.io' }, signal: AbortSignal.timeout(120000) });
      const buf = Buffer.from(await r.arrayBuffer());
      const ext = /json/i.test(d.resourceFormat || '') ? 'json' : /kml/i.test(d.resourceFormat || '') ? 'kml' : /csv/i.test(d.resourceFormat || '') ? 'csv' : /xml/i.test(d.resourceFormat || '') ? 'xml' : 'bin';
      const f = path.join(OUT, `${id}_${i}.${ext}`); fs.writeFileSync(f, buf);
      say(`    HTTP ${r.status}，${buf.length.toLocaleString()} bytes → ${path.basename(f)}；CORS：${r.headers.get('access-control-allow-origin') ?? '（沒有 Access-Control-Allow-Origin）'}`);
      say(`    開頭：${buf.toString('utf8', 0, 400).replace(/\s+/g, ' ')}`);
    } catch (e) { say(`    下載失敗：${e.message}`); }
    await sleep(1500);
  }
}
fs.writeFileSync(path.join(OUT, ids.length ? `probe_${ids.join('_')}.txt` : 'probe.txt'), report.join('\n') + '\n');
console.log(`\n報告已存到 ${path.join(OUT, 'probe.txt')}`);
