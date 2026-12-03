// 色彩史盤點：把 areas.tsv 依「地區 × 色相」排成一張表，寫到 coverage.md，空格就是還沒收錄的組合。
// 用法：node data-pipeline/color/coverage.mjs
// 地區依起源經緯度（沒有就用中心）判斷；色相依顏色的色碼判斷。放在南極洲、格陵蘭、加拿大北部與俄羅斯
// 的「地點不明」項目另列。查過但找不到可靠來源的項目寫在 checked.tsv，表格下方會一併列出。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const rows = fs.readFileSync(path.join(here, 'areas.tsv'), 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t'));

const REGIONS = [
  ['東亞', (x, y) => x >= 100 && x <= 150 && y >= 18 && y <= 50],
  ['東南亞', (x, y) => x >= 92 && x <= 150 && y >= -11 && y < 18],
  ['南亞', (x, y) => x >= 60 && x < 92 && y >= 5 && y <= 34],
  ['兩河與黎凡特', (x, y) => x >= 34 && x < 48 && y >= 28 && y <= 42],
  ['中亞與波斯', (x, y) => x >= 45 && x < 100 && y > 24 && y <= 55],
  ['埃及與北非', (x, y) => x >= -18 && x < 36 && y >= 15 && y < 33],
  ['撒哈拉以南非洲', (x, y) => x >= -18 && x < 52 && y >= -36 && y < 15],
  ['歐洲與地中海', (x, y) => x >= -12 && x < 45 && y >= 33 && y <= 72],
  ['北美', (x, y) => x >= -170 && x < -50 && y >= 24 && y < 72],
  ['中美與加勒比', (x, y) => x >= -120 && x < -58 && y >= 7 && y < 24],
  ['南美', (x, y) => x >= -82 && x < -34 && y >= -56 && y < 7],
  ['大洋洲', (x, y) => (x >= 110 && y < -11) || x >= 150 || x < -150],
];
const UNKNOWN = r => r[22] === 'place' || r[22] === 'both' || (r[22] === 'none' && false);
const regionOf = (x, y) => REGIONS.find(([, f]) => f(x, y))?.[0] || '其他';

// 色相：由色碼的 HSL 判斷
function hue(hex) {
  const n = parseInt(hex.slice(1), 16), r = (n >> 16 & 255) / 255, g = (n >> 8 & 255) / 255, b = (n & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn, s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  if (l < 0.2) return '黑';
  if (l > 0.82 && s < 0.5) return '白';
  if (s < 0.2) return l < 0.5 ? '黑' : '白';
  let h = d === 0 ? 0 : mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360;
  if (l < 0.42 && h >= 10 && h < 50) return '褐';
  if (h < 20 || h >= 340) return '紅';
  if (h < 45) return '橙';
  if (h < 70) return '黃';
  if (h < 165) return '綠';
  if (h < 255) return '藍';
  return '紫';
}
const HUES = ['紅', '黃', '綠', '藍', '紫', '褐', '白', '黑'];
// the family decides where it is unambiguous; the colour code only for mixed families (橙 is counted as 黃)
const FAM = { white: '白', black: '黑', egyblue: '藍', ultra: '藍', indigo: '藍', purple: '紫', cinnabar: '紅', red: '紅', yellowpig: '黃', yellowdye: '黃' };
const hueOf = r => { if (r[0] === 'hanpurple') return '紫'; const f = FAM[r[1]]; if (f) return f; const h = hue(r[15]); if (r[1] === 'ochre') return h === '紅' ? '紅' : h === '黑' ? '黑' : '褐'; return h === '橙' ? '黃' : h; };
const era = a => a < -3000 ? '史前' : a < 500 ? '古代' : a < 1500 ? '中古' : a < 1850 ? '近代' : '現代';

const grid = new Map(), unknown = [];
for (const r of rows) {
  const [id, , a, , lon, lat] = r, x = +(r[18] || lon), y = +(r[19] || lat), name = r[8], hx = r[15];
  if (UNKNOWN(r)) { unknown.push(`${name}（${id}）`); continue; }
  const key = regionOf(x, y) + '|' + hueOf(r);
  if (!grid.has(key)) grid.set(key, []);
  grid.get(key).push(`${name}〔${era(+a)}〕`);
}

const checked = fs.existsSync(path.join(here, 'checked.tsv'))
  ? fs.readFileSync(path.join(here, 'checked.tsv'), 'utf8').split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t')) : [];

let md = `# 色彩史盤點\n\n由 \`node data-pipeline/color/coverage.mjs\` 產生，共 ${rows.length} 種顏色。表格是「地區 × 色相」，括號是起始的時代；空格（—）代表該地區還沒有那個色相的顏色，是下一輪查證的優先順序。\n\n`;
md += '| 地區 | ' + HUES.join(' | ') + ' |\n|' + '---|'.repeat(HUES.length + 1) + '\n';
for (const [reg] of [...REGIONS, ['其他']]) {
  const cells = HUES.map(h => (grid.get(reg + '|' + h) || []).join('<br>') || '—');
  if (reg === '其他' && cells.every(c => c === '—')) continue;
  md += `| ${reg} | ${cells.join(' | ')} |\n`;
}
const empty = [];
for (const [reg] of REGIONS) for (const h of HUES) if (!grid.has(reg + '|' + h)) empty.push(`${reg}・${h}`);
md += `\n## 空格（${empty.length}）\n\n${empty.join('、')}\n`;
md += `\n## 地點不明（畫在南極洲、格陵蘭、加拿大北部或俄羅斯）\n\n${unknown.join('、') || '—'}\n`;
md += `\n## 查過但沒有收錄（checked.tsv）\n\n| 項目 | 原因 |\n|---|---|\n${checked.map(c => `| ${c[0]} | ${c[1]} |`).join('\n') || '| — | — |'}\n`;
fs.writeFileSync(path.join(here, 'coverage.md'), md);
console.log('coverage.md:', rows.length, 'colours,', empty.length, 'empty cells');
