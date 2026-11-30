// Wikipedia articles (sitelinks) of Wikidata items, from the Wikidata Query Service (query.wikidata.org).
// The query service is a separate, read-only copy of Wikidata: it does not refuse readers when the main database
// lags behind (maxlag), which is what kept the API (wbgetentities) busy for hours at a time.
// One request at a time, 100 items each, with a pause; a busy or failing service is waited for (with a visible
// countdown) and retried, then given up on: the caller keeps what it has and asks again next run.
//   const got = await sitelinks(['Q42', …], { ua, onProgress })  →  { Q42: { en: 'Douglas Adams', zh: '…', … }, … }
const sleep = ms => new Promise(r => setTimeout(r, ms));
export const waitNote = async (why, ms, n, of = 6) => {
  for (let t = Math.ceil(ms / 1000); t > 0; t--) { process.stdout.write(`\r  ⏳ ${why}：${t} 秒後重試（第 ${n}/${of} 次）   `); await sleep(1000); }
  process.stdout.write('\r' + ' '.repeat(70) + '\r');
};
export async function sparql(query, ua) {
  let why = '';
  for (let k = 0; k < 6; k++) {
    try {
      const r = await fetch('https://query.wikidata.org/sparql', { method: 'POST', signal: AbortSignal.timeout(90000),
        headers: { Accept: 'application/sparql-results+json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': ua }, body: new URLSearchParams({ query }) });
      if (r.status === 429 || r.status >= 500) { why = `HTTP ${r.status}`; await waitNote(`Wikidata 查詢服務回應 ${r.status}`, Math.max(+(r.headers.get('retry-after') || 0) * 1000, 15000 * (k + 1)), k + 1); continue; }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()).results.bindings;
    } catch (e) { why = e.message; if (k < 5) await waitNote(`連線錯誤（${e.message}）`, 10000 * (k + 1), k + 1); }
  }
  throw new Error(`Wikidata 查詢服務重試 6 次仍未回應（${why}）；稍後再執行一次即可從中斷處繼續`);
}
export async function sitelinks(ids, { ua, size = 100, pause = 1500, onBatch } = {}) {
  const out = {};
  for (let i = 0; i < ids.length; i += size) {
    const batch = ids.slice(i, i + size);
    const rows = await sparql(`SELECT ?item ?site ?title WHERE { VALUES ?item { ${batch.map(q => 'wd:' + q).join(' ')} }
      ?a schema:about ?item ; schema:isPartOf ?site ; schema:name ?title . FILTER(STRENDS(STR(?site), ".wikipedia.org/")) }`, ua);
    const got = Object.fromEntries(batch.map(q => [q, {}]));
    for (const b of rows) {
      const q = b.item.value.split('/').pop(), l = new URL(b.site.value).host.split('.')[0];
      if (got[q] && l !== 'simple') got[q][l] = b.title.value;
    }
    Object.assign(out, got);
    await onBatch?.(got, Math.min(i + size, ids.length));
    if (i + size < ids.length) await sleep(pause);
  }
  return out;
}
