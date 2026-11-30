// UI strings. Polity names come from data/polities.json (columns per language), not from here.
// zh-Hant uses Taiwan usage; zh-Hans uses mainland usage — maintained separately, never auto-converted.
export const LANGS = [
  { id: 'zh-Hant', label: '繁體中文（臺灣）', col: 1, altCol: 7 },
  { id: 'zh-Hans', label: '简体中文', col: 2, altCol: 8 },
  { id: 'en', label: 'English', col: 0, altCol: 6 },
  { id: 'ja', label: '日本語', col: 3, altCol: 9 },
];


// the strings of each language live in src/lang/<id>.js and are loaded on demand: only the reader's language is
// downloaded with the page (the four together were the biggest part of the code)
const S = {};
const LOADERS = { 'zh-Hant': () => import('./lang/zh-Hant.js'), 'zh-Hans': () => import('./lang/zh-Hans.js'), en: () => import('./lang/en.js'), ja: () => import('./lang/ja.js') };
const loading = {};
let onLoad = null;
export function loadLang(lang) {
  if (!LOADERS[lang]) lang = 'zh-Hant';
  return (loading[lang] ||= LOADERS[lang]().then(m => (S[lang] = m.default)));
}
// called when a language that was asked for before it had arrived is ready (the page then redraws its text)
export function onLangLoad(fn) { onLoad = fn; }


export function t(lang) {
  if (!S[lang]) { loadLang(lang).then(() => onLoad?.()); return S['zh-Hant'] || Object.values(S)[0]; }
  return S[lang];
}

export function formatYear(lang, y) {
  const s = t(lang);
  return y < 0 ? s.bc(-y) : s.ad(y === 0 ? 1 : y);
}

export function detectLang() {
  const saved = safeGet('lang');
  if (saved && LANGS.some(l => l.id === saved)) return saved;
  // the browser's languages in order of preference; a language the site does not have falls back to English
  const langs = (navigator.languages?.length ? navigator.languages : [navigator.language || '']).map(x => x.toLowerCase());
  for (const n of langs) {
    if (n.startsWith('zh')) return /-(cn|sg|my)\b|hans/.test(n) ? 'zh-Hans' : 'zh-Hant';
    if (n.startsWith('ja')) return 'ja';
    if (n.startsWith('en')) return 'en';
  }
  return langs.length ? 'en' : 'zh-Hant';
}

export function safeGet(k) { try { return localStorage.getItem('ch.' + k); } catch { return null; } }
export function safeSet(k, v) { try { localStorage.setItem('ch.' + k, v); } catch { /* storage unavailable */ } }
