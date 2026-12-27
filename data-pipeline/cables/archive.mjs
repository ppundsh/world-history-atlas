// TeleGeography's Submarine Cable Map data, as last published in its public repository
// (https://github.com/telegeography/www.submarinecablemap.com, removed in November 2022), whose README and LICENSE
// offered the map's data sets under CC BY-NC-SA 3.0 Unported. The site reads only this fixed version, kept by
// Software Heritage; nothing is read from www.submarinecablemap.com, whose data is no longer offered under an open
// licence. Cables that this version does not have are drawn from their landing stations (cables.tsv "route").
//   revision   0d684b2aedeae0f7473280270f3f71fa0983f0b3, 2022-11-11 ("Added: Asia Link Cable (ALC), Gold Data-1")
//   directory  web/public/api/v3 of that revision
// The directory is downloaded once (one archive of about 1 MB) into data-pipeline/sources/cables/archive/.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

export const ARCHIVE = {
  origin: 'https://github.com/telegeography/www.submarinecablemap.com',
  revision: '0d684b2aedeae0f7473280270f3f71fa0983f0b3',
  date: '2022-11-11',
  dir: 'swh:1:dir:a0ada39b7193336b1149920e8e6c0302a73db345',
  url: 'https://archive.softwareheritage.org/swh:1:rev:0d684b2aedeae0f7473280270f3f71fa0983f0b3',
  licence: 'CC BY-NC-SA 3.0',
  // git blob ids of the two files every step reads, as Software Heritage lists them: checked after download
  blobs: { 'cable/cable-geo.json': '4d6cff3d11c92c2c0565e84905793925d6ae57b4', 'landing-point/landing-point-geo.json': '8253a963bce30d254cc92e7b7fc10b16a5b8fedf' },
};
const DP = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIR = path.join(DP, 'sources', 'cables', 'archive');
const API = 'https://archive.softwareheritage.org/api/1/vault/flat/' + ARCHIVE.dir + '/';
const UA = { 'User-Agent': 'atlas-data-pipeline/1.0' };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const blobId = f => { const b = fs.readFileSync(f); return crypto.createHash('sha1').update(`blob ${b.length}\0`).update(b).digest('hex'); };

// the folder holding the archived api/v3 files (cable/, landing-point/, …), downloaded when it is not there yet
export async function archiveDir({ refresh = false } = {}) {
  const ok = path.join(DIR, 'ok.json');
  if (fs.existsSync(ok) && !refresh) return DIR;
  fs.mkdirSync(DIR, { recursive: true });
  process.stdout.write(`下載 TeleGeography ${ARCHIVE.date} 存檔（Software Heritage）… `);
  let st = null;
  for (let i = 0; i < 40; i++) {                      // ask for the archive to be made, then wait until it is ready
    const r = await fetch(API, { method: i ? 'GET' : 'POST', headers: UA, signal: AbortSignal.timeout(60000) });
    if (!r.ok) throw new Error('Software Heritage: HTTP ' + r.status);
    st = await r.json();
    if (st.status === 'done') break;
    if (st.status === 'failed') throw new Error('Software Heritage could not make the archive');
    await sleep(15000);
  }
  if (st?.status !== 'done') throw new Error('Software Heritage: the archive is not ready yet; run again later');
  const r = await fetch(API + 'raw/', { headers: UA, signal: AbortSignal.timeout(300000) });
  if (!r.ok) throw new Error('Software Heritage: HTTP ' + r.status);
  const tgz = path.join(DIR, 'v3.tar.gz');
  fs.writeFileSync(tgz, Buffer.from(await r.arrayBuffer()));
  // the archive's top folder is named after the directory id (with colons): its contents go straight into DIR
  execFileSync('tar', ['-xzf', path.basename(tgz), '--strip-components=1'], { cwd: DIR, stdio: 'inherit' });
  fs.rmSync(tgz);
  for (const [f, id] of Object.entries(ARCHIVE.blobs)) {
    const got = blobId(path.join(DIR, f));
    if (got !== id) throw new Error(`${f}: not the archived file (${got})`);
  }
  fs.writeFileSync(ok, JSON.stringify({ ...ARCHIVE, at: new Date().toISOString() }));
  console.log('完成');
  return DIR;
}
