import { warmOffline } from './offline.js';
import './style.css';
import { setHoverLine, setPickLine } from './langlayer.js';
import { setHover, setPick, hitKey } from './emph.js';
import { loadCore, loadChunk, chunkFor, countFor, store, P, loadPhysical, loadPhysicalFull, featuresFor, loadModern, loadDetail } from './data.js';
import { PROJ_INFO } from './projinfo.gen.js';
import { PROJ_METRICS } from './projmetrics.gen.js';
import { EventLayer, eventsEnabled } from './eventlayer.js';
import { Relief, availableRelief } from './relief.js';
import { Hypso, BANDS } from './hypso.js';
import { loadGeo, geoFor, GEO_KIND } from './geo.js';
import { TaiwanCompare } from './compare.js';
import { BASEMAPS } from './styles.js';
import { LANGS, t, formatYear, detectLang, safeGet, safeSet, loadLang, onLangLoad } from './i18n.js';
import { FlatMap, cardOffsets, closedCards } from './flat.js';
import { Music } from './audio.js';
import { PROJ, grouped } from './projections.js';
import { geoPath, geoGraticule, geoCircle, geoDistance } from 'd3-geo';
import { Capture } from './capture.js';
import { eventInfo, eventKey, wikidataPlace } from './eventinfo.js';
import { addPulse, setPulseThumb, pulsesActive, clearPulses, removePulse, holdPulse, removePulses, setPulseSize, setPulsesPaused } from './eventdots.js';
import { loadCapitals, capitalsReady, cityThumb, capitalOf, flagOf } from './capitals.js';
import { countryPhoto, nativeName } from './photos.js';
import { pageImage, pagePicture, figureHtml, setPageImageListener, commonsImage, govImage } from './pageimage.js';
import { classIconSvg } from './classicon.js';
import { loadEcon, econData, onEconMore, drawPlant, FUEL, ZONE, capacityByFuel, plantName } from './econ.js';
import { loadGrid, gridData, drawDam, drawSub, KV_CLASS, GRID_FROM, chain as gridChain } from './grid.js';
import { loadRenew, renewData, fmtMW, SOLAR, WIND } from './renew.js';
import { ASOF } from './asof.gen.js';
import { loadOfficial, officialData, regionName } from './official.js';
import { hidden, setHidden as hideKeys } from './filter.js';
import { loadReservoirs, onReservoirs, reservoirTimer, resState, reading, waterColor, RES_SOURCES, loadSupply, supplyData, LINK, FLOOD, loadFlood } from './reservoir.js';
import { loadWorks, worksFor, workTitle, workWiki, setPictureListener } from './artworks.js';
import { floodsOf, FLOOD_REGION, frame, loadRegion, prefetchRegion, onRegionGeo, REGIONS, LAYERED, regionYearMonth, monthOf, loadReligions, religionOf, religionShares, loadRegimes, regimeOf, regimeShares, REGIME_COLORS, loadArt, artActive, ART_COLORS, ART_SYM, THEMES, loadTheme, themeOf, themeActive, themeColor, isDyeFamily, paintAt, setOwnPictureListener, LOCAL_COLOR, WORK_ICON, WORK_COLOR, workName, PARTY_COLOR, partyAt, BACKBONE, minorEvents, applyMinorEvents, loadedRegions, hasMinorEvents, latestAdmin, onLandings, othersIn } from './modes.js';
import { drawAdmin } from './adminlayer.js';

const $ = s => document.querySelector(s);
const PROJECTIONS = Object.keys(PROJ);
const BASES = ['plain', 'physical', 'antique', 'satellite'];
const SPEEDS = [0.25, 0.5, 1, 2, 4, 8];

// Piecewise time scale for the slider: later centuries get more room (and more playing time),
// so recent history is easier to follow. A full run takes FULL_RUN seconds at 1×.
const SEG = [[-3400, 0], [-1000, 0.2], [0, 0.32], [1000, 0.5], [1500, 0.63], [1800, 0.77], [1900, 0.86], [2026, 1]];
const WORLD_SEG = SEG.map(s => [...s]);
// a thematic mode may bring its own timeline (data/<mode>.json "seg": [[year, position] …]), so that it starts
// where its history starts (the Internet mode: with the first signal fires) rather than in 3400 BC
const themeSeg = () => (THEMES.includes(st.mode) && store.theme?.[st.mode]?.seg) || null;
function applySeg() {
  const s = themeSeg();
  SEG.splice(0, SEG.length, ...(s || WORLD_SEG).map(x => [...x]));
  if (!s) SEG[0][0] = store.meta.from;
  SEG[SEG.length - 1][0] = maxYear();
}
function minYear() { return themeSeg()?.[0][0] ?? store.meta.from; }
const FULL_RUN = 240;
const yearToPos = y => { for (let i = 1; i < SEG.length; i++) if (y <= SEG[i][0]) { const [y0, p0] = SEG[i - 1], [y1, p1] = SEG[i]; return p0 + (y - y0) / (y1 - y0) * (p1 - p0); } return 1; };
// the regime mode ends with V-Dem's last year; the other world modes run to the map data's last year
const REGIME_LAST = 2025;
function maxYear() { return st.mode === 'regime' ? REGIME_LAST : store.meta.to; }
// years of history per second of playback at a year (world and thematic modes), at the current speed
function yearsPerSec(y) {
  for (let i = 1; i < SEG.length; i++) if (y <= SEG[i][0]) { const [y0, p0] = SEG[i - 1], [y1, p1] = SEG[i]; return (y1 - y0) / ((p1 - p0) * FULL_RUN) * (st.speed || 1); }
  return 1;
}
const posToYearF = p => { for (let i = 1; i < SEG.length; i++) if (p <= SEG[i][1]) { const [y0, p0] = SEG[i - 1], [y1, p1] = SEG[i]; return y0 + (p - p0) / (p1 - p0) * (y1 - y0); } return SEG.at(-1)[0]; };
const posToYear = p => { for (let i = 1; i < SEG.length; i++) if (p <= SEG[i][1]) { const [y0, p0] = SEG[i - 1], [y1, p1] = SEG[i]; return Math.round(y0 + (p - p0) / (p1 - p0) * (y1 - y0)); } return SEG.at(-1)[0]; };
const TICKS = [-3000, -2000, -1000, 0, 500, 1000, 1500, 1700, 1800, 1900, 1950, 2000];
const REGION_TICKS = {
  qing: [1636, 1683, 1759, 1842, 1864, 1895, 1912],
  china: [1912, 1916, 1920, 1924, 1928, 1931, 1937, 1941, 1945, 1949],
  taiwan: [1624, 1662, 1683, 1723, 1787, 1812, 1875, 1895, 1920, 1945, 1987, 2010],
  japan: [701, 794, 1185, 1336, 1467, 1603, 1868, 1945],
  russia: [862, 1132, 1240, 1480, 1547, 1721, 1917, 1991],
  korea: [313, 668, 936, 1392, 1592, 1910, 1953],
  vietnam: [544, 939, 1009, 1407, 1527, 1600, 1802, 1884, 1954],
  germany: [1648, 1742, 1806, 1815, 1871, 1918, 1945, 1990],
  india: [-261, 30, 320, 606, 1206, 1526, 1707, 1858, 1947, 1971],
  spain: [722, 1031, 1212, 1492, 1580, 1714, 1808, 1936, 1975],
  italy: [1494, 1559, 1713, 1797, 1815, 1861, 1918, 1946],
  poland: [1138, 1320, 1569, 1655, 1795, 1918, 1945, 1989],
  prc: [1950, 1958, 1966, 1978, 1989, 1997, 2008, 2020],
  usa: [1664, 1763, 1776, 1803, 1848, 1861, 1898, 1941, 1969, 2001],
  france: [987, 1204, 1453, 1589, 1715, 1789, 1871, 1945],
  egypt: [-2560, -1550, -332, -30, 641, 969, 1517, 1805, 1952],
  iran: [-330, 224, 651, 1055, 1256, 1501, 1796, 1925, 1979],
  turkey: [1071, 1299, 1453, 1566, 1699, 1839, 1923, 1980],
  uk: [871, 1066, 1215, 1485, 1603, 1707, 1801, 1914, 1945, 1999],
  mexico: [1428, 1521, 1810, 1846, 1867, 1910, 1929, 2000],
  morocco: [788, 1060, 1147, 1269, 1554, 1666, 1912, 1956],
  brazil: [1500, 1630, 1693, 1808, 1822, 1889, 1930, 1964, 1985],
  argentina: [1536, 1580, 1776, 1810, 1853, 1880, 1946, 1976, 1983],
  thailand: [1238, 1351, 1569, 1767, 1782, 1855, 1932, 1973],
  philippines: [1521, 1565, 1762, 1896, 1898, 1935, 1942, 1946, 1972, 1986],
  indonesia: [671, 1293, 1527, 1619, 1800, 1942, 1949, 1965, 1998],
};
const REGION_RUN = { china: 300, qing: 900, taiwan: 420, japan: 900, russia: 900, korea: 900, vietnam: 900, germany: 600, india: 900, spain: 900, italy: 900, poland: 900, prc: 420, usa: 900, france: 900, egypt: 900, iran: 900, turkey: 900, uk: 900, mexico: 900, morocco: 900, brazil: 900, argentina: 900, thailand: 900, indonesia: 900, philippines: 900 };        // seconds for a full run at 1×
const RES_VIEW = { lon: 120.85, lat: 23.65, k: 46 };
// The opening views were set on a landscape screen; a tall, narrow one (a phone held upright) shows the same width,
// so a country came out small in the middle: there the view is zoomed in by how much taller the screen is
const fitView = v => { const W = innerWidth, H = innerHeight - 160; return W < H ? { ...v, k: v.k * Math.min(3, Math.max(1, (H / W) * 1.5)) } : v; };
const REGION_VIEW = { qing: { lon: 100, lat: 40, k: 2.4 }, prc: { lon: 104, lat: 35.5, k: 3.2 }, usa: { lon: -97, lat: 39, k: 3.3 }, china: { lon: 106, lat: 36, k: 3.2 }, taiwan: { lon: 120.6, lat: 23.75, k: 36 }, japan: { lon: 137.5, lat: 37.5, k: 6.5 }, russia: { lon: 80, lat: 58, k: 1.9 }, korea: { lon: 127.6, lat: 39.5, k: 9 }, vietnam: { lon: 106.5, lat: 16, k: 7 }, germany: { lon: 13, lat: 51.5, k: 8 }, india: { lon: 79, lat: 22, k: 4 }, spain: { lon: -3.8, lat: 40.2, k: 6.5 }, italy: { lon: 12.5, lat: 42.3, k: 6.5 }, poland: { lon: 23, lat: 52, k: 6 }, france: { lon: 2.8, lat: 46.8, k: 7 }, egypt: { lon: 31.5, lat: 26.5, k: 5 }, iran: { lon: 55, lat: 33.5, k: 4.2 } , turkey: { lon: 34, lat: 39.5, k: 6.5 }, uk: { lon: -4, lat: 54.5, k: 9 }, mexico: { lon: -99, lat: 21.5, k: 4.2 }, morocco: { lon: -4, lat: 32, k: 4.5 }, brazil: { lon: -53, lat: -15, k: 2.7 }, argentina: { lon: -62, lat: -37, k: 2.6 }, thailand: { lon: 101, lat: 14, k: 5 }, indonesia: { lon: 118, lat: -2.5, k: 2.5 }, philippines: { lon: 122, lat: 12.3, k: 10 } };
// regional modes grouped in the mode menu: East Asia, South-East Asia, South and West Asia, Europe, Africa, the Americas
const CONTINENTS = [['qing', 'china', 'prc', 'taiwan', 'japan', 'korea'], ['vietnam', 'thailand', 'indonesia', 'philippines'], ['india', 'iran', 'turkey'],
  ['russia', 'germany', 'poland', 'italy', 'spain', 'france', 'uk'], ['egypt', 'morocco'], ['usa', 'mexico', 'brazil', 'argentina']];
// a flag before each country (China 1911–1951: the Republic of China's flag); drawn with the Twemoji flag font
const FLAG = { china: '🇹🇼', prc: '🇨🇳', taiwan: '🇹🇼', japan: '🇯🇵', korea: '🇰🇷', vietnam: '🇻🇳', thailand: '🇹🇭', philippines: '🇵🇭', indonesia: '🇮🇩', india: '🇮🇳', iran: '🇮🇷', turkey: '🇹🇷',
  russia: '🇷🇺', germany: '🇩🇪', poland: '🇵🇱', italy: '🇮🇹', spain: '🇪🇸', france: '🇫🇷', uk: '🇬🇧', egypt: '🇪🇬', morocco: '🇲🇦', usa: '🇺🇸', mexico: '🇲🇽', brazil: '🇧🇷', argentina: '🇦🇷' };
// modes reached under another in the mode menu (a country's own topics): Taiwan → its water and power data
const MODE_CHILDREN = { taiwan: ['reservoir'], japan: ['jpwater'], korea: ['krwater'], prc: ['cnwater'], usa: ['uswater'], mexico: ['mxwater'], brazil: ['brwater'], argentina: ['arwater'] };
// the water and power modes: today's map of a country's reservoirs, power plants and grid (no timeline); Taiwan's
// (reservoir) also has the live reservoir readings, the supply areas and the counties' solar
const WATER = { reservoir: 'taiwan', jpwater: 'japan', krwater: 'korea', cnwater: 'prc', uswater: 'usa', mxwater: 'mexico', brwater: 'brazil', arwater: 'argentina' };
const isWater = m => m in WATER;
// where a water and power mode opens: Taiwan's own view, else the country mode's
const waterView = m => ({ ...(m === 'reservoir' ? RES_VIEW : REGION_VIEW[WATER[m]]) });
const CHILD_OF = Object.fromEntries(Object.entries(MODE_CHILDREN).flatMap(([p, cs]) => cs.map(c => [c, p])));
const REGION_FIRST = { china: '1911-10', taiwan: '1600-01' };
const MODES = ['world', 'religion', 'regime', 'art', 'language', 'finance', 'internet', 'disaster', 'popculture', 'color', 'fgo', 'qing', 'china', 'prc', 'cnwater', 'taiwan', 'reservoir', 'japan', 'jpwater', 'russia', 'korea', 'krwater', 'vietnam', 'thailand', 'philippines', 'indonesia', 'germany', 'poland', 'italy', 'spain', 'france', 'uk', 'india', 'iran', 'turkey', 'egypt', 'morocco', 'usa', 'uswater', 'mexico', 'mxwater', 'brazil', 'brwater', 'argentina', 'arwater'];
const BEARINGS = { n: 0, e: 90, s: 180, w: -90 };          // MapLibre bearing that puts that direction on top
// the timeline's events: the mode's own list (thematic modes that have one), otherwise the world events
// the events of the timeline, the event table and the event places: the world mode has the world's events; the
// other global modes have their own (if any) and, with the "world events" switch on, the world's too
const GLOBAL_MODES = ['religion', 'regime', 'art', 'language', 'finance', 'internet', 'disaster', 'popculture', 'color', 'fgo'];
function ownEvents() {
  const T = themeOf(st.mode);
  return T?.events ? T.events.map(e => T.pointsAlways ? { ...e, servant: true } : e)     // fgo: each Servant's original
    : MODE_EV[st.mode] || [];                            // religion, regime, art: their own events (events_<mode>.tsv)
}
// the world events in a global thematic mode: off unless switched on, except in a mode without events of its own
// (whose timeline would otherwise be empty)
function worldEvOn() { return st.worldEv ?? !(themeOf(st.mode)?.events?.length || MODE_EV[st.mode]?.length); }
function evList() {
  if (isWater(st.mode)) return [];                      // today's map only: no timeline
  if (!GLOBAL_MODES.includes(st.mode)) return EVENTS;
  const world = worldEvOn(), own = ownEvents();
  if (!world) return own;
  const from = themeSeg()?.[0][0] ?? -Infinity;       // a mode with its own timeline: none from before it starts
  if (!own.length) return from > -Infinity ? EVENTS.filter(e => e.y >= from) : EVENTS;
  const key = st.mode + ':' + own.length + ':' + from;
  if (app.evMerged?.key !== key) app.evMerged = Object.assign([...EVENTS.filter(e => e.y >= from), ...own].sort((a, b) => a.y - b.y), { key });
  return app.evMerged.slice();
}
let EVENTS = [], MODE_EV = {};
// the world timeline's events (36 kB) are not needed for the first map of a country mode: they load beside the data
// and, when they arrive after the map, the marks and lists are rebuilt
let worldEvP = null;
const loadWorldEv = () => (worldEvP ||= import('./worldEvents.gen.js').then(({ WORLD_EVENTS, MODE_EVENTS }) => {
  EVENTS = WORLD_EVENTS.map(e => ({ ...e, n: [e.n[2], e.n[0], e.n[1], e.n[3]], d: [e.d[2], e.d[0], e.d[1], e.d[3]] }));   // → polity column order
  MODE_EV = Object.fromEntries(Object.entries(MODE_EVENTS).map(([m, l]) => [m, l.map(e => ({ ...e, n: [e.n[2], e.n[0], e.n[1], e.n[3]], d: [e.d[2], e.d[0], e.d[1], e.d[3]] }))]));
  app.evMerged = null;
  if (app.flat) { buildEventMarks(); buildEvTable?.(); redraw(); }
}));

let evRows = [];               // history event table rows (declared early: renderYear can run before buildEvTable's section)
const WIKI = { 'zh-Hant': ['zhwiki', 'zh', '&variant=zh-tw'], 'zh-Hans': ['zhwiki', 'zh', '&variant=zh-cn'], en: ['enwiki', 'en', ''], ja: ['jawiki', 'ja', ''] };
const R2 = 6371.0088 ** 2;                       // steradians → km²
const app = {
  state: {
    year: -3400, pos: 0, playing: false, speed: 1, dir: 1,
    lang: detectLang(), projection: 'equirect', basemap: 'plain', pov: 'defacto',
    labels: true, borders: true, rivers: false, graticule: false, selected: null,
    projBy: safeGet('projBy') || 'surface', density: +(safeGet('density') || 0.85),
    mode: 'world', cm: 1, layer: 'control', layers: { control: true, admin: false }, overseas: false, cmBy: {},
    animate: safeGet('animate') !== '0', transition: 'grow', relLabels: safeGet('relLabels') || 'religion',
    cmpCross: safeGet('cmpCross') === '1', minFont: safeGet('minFont') === '1', relief: safeGet('relief') === '1', hypso: safeGet('hypso') === '1', geo: safeGet('geo') !== '0', worldEv: safeGet('worldEv') == null ? null : safeGet('worldEv') === '1' /* null: not chosen yet, see worldEvOn */, evTable: safeGet('evTable') === '1', feuds: safeGet('feuds') === '1', party: false, usForces: safeGet('usForces') === '1', works: safeGet('works') === '1', network: safeGet('network') === '1', backbone: safeGet('backbone') === '1', plants: safeGet('plants') === '1', dams: safeGet('dams') === '1', grid: safeGet('grid') === '1', subs: safeGet('subs') == null ? safeGet('grid') === '1' : safeGet('subs') === '1',   // lines and substations: two switches (subs follows the old one switch until set)
  supply: safeGet('supply') !== '0', links: safeGet('links') !== '0', wplants: safeGet('wplants') === '1', flood: safeGet('flood') === '1', floodPics: safeGet('floodPics') !== '0', admin: safeGet('admin') !== '0', adminNames: safeGet('adminNames') !== '0', retired: safeGet('retired') === '1',   // shut-down plants: off unless turned on
  dwell: safeGet('dwell') !== '0', resOn: safeGet('resOn') !== '0', zones: safeGet('zones') === '1', evDots: safeGet('evDots') === '1', powers: safeGet('powers') === '1', distort: false /* mask disabled for now */,
    labelsIn: safeGet('labelsIn') !== '0', capitals: safeGet('capitals') === '1', thAreas: safeGet('thAreas') !== '0', thFood: safeGet('thFood') !== '0', thMarks: safeGet('thMarks') !== '0', warFlows: safeGet('warFlows') === '1', thFlows: safeGet('thFlows') !== '0', thPoints: safeGet('thPoints') !== '0', artPics: safeGet('artPics') !== '0', fgoCustom: safeGet('fgoCustom') !== '0', pics: safeGet('pics') !== '0', picSize: +(safeGet('picSize') || 54), cableW: +(safeGet('cableW') || 1), cableStyle: safeGet('cableStyle') || 'shade', cableBU: safeGet('cableBU') !== '0', cableAll: safeGet('cableAll') !== '0', modern: safeGet('modern') === '1', events: safeGet('events') !== '0', minorEv: safeGet('minorEv') === '1', bearing: 'n',
  },
  flat: null, globe: null, satTiles: null, satImage: null,
  legendCollapsed: window.innerWidth < 700,          // keep the map visible on phones
};
const st = app.state;
const TERRAIN_MODES = ['china', 'prc', 'qing', 'xinjiang', 'reservoir', 'jpwater', 'krwater', 'cnwater', 'uswater', 'mxwater', 'brwater', 'arwater'];   // modes that open on shaded relief
minorEvents.on = st.minorEv;                       // minor events of the country modes: off unless switched on

// ?tapdebug: a small panel at the foot of the page that names what each tap lands on (the element actually hit, and
// whether a click followed), with any script error, so a phone that will not respond can be checked without devtools
if (/[?&]tapdebug\b/.test(location.search)) {
  const box = document.createElement('div');
  box.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;max-height:30vh;overflow:auto;background:rgba(0,0,0,.85);color:#7CFC00;font:11px/1.35 monospace;padding:4px 6px;pointer-events:none;white-space:pre-wrap';
  const lines = [], log = t => { lines.push(new Date().toTimeString().slice(0, 8) + ' ' + t); while (lines.length > 14) lines.shift(); box.textContent = lines.join('\n'); };
  const name = el => !el ? '∅' : (el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (typeof el.className === 'string' && el.className ? '.' + el.className.trim().split(/\s+/).join('.') : '')).slice(0, 60);
  const path = el => { const out = []; for (let e = el; e && e !== document.body && out.length < 4; e = e.parentElement) out.push(name(e)); return out.join(' < '); };
  for (const ev of ['touchstart', 'pointerdown', 'click']) document.addEventListener(ev, e => {
    const pt = e.touches?.[0] || e;
    const hit = document.elementFromPoint(pt.clientX, pt.clientY);
    log(`${ev} ${Math.round(pt.clientX)},${Math.round(pt.clientY)} → ${path(hit)}${e.defaultPrevented ? ' (prevented)' : ''}`);
  }, { capture: true, passive: true });
  addEventListener('error', e => log('ERROR ' + (e.message || e.error) + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno));
  addEventListener('unhandledrejection', e => log('REJECT ' + (e.reason?.message || e.reason)));
  const add = () => { document.body.appendChild(box); log(`tapdebug ${innerWidth}×${innerHeight} ${navigator.userAgent.match(/OS [\d_]+|Version\/[\d.]+/g)?.join(' ') || ''}`); };
  document.body ? add() : addEventListener('DOMContentLoaded', add);
}
if (new URLSearchParams(location.search).has('debug')) { window.__app = app; window.__store = store; }     // for automated tests
st.langInfo = LANGS.find(l => l.id === st.lang);
const music = new Music();
let hashT = 0, lastT = 0, rafId = 0, busy = false, busySince = 0;   // declared before the top-level awaits below

// ---------------------------------------------------------------- bootstrap
// the loading screen (styled inline in index.html): a progress bar and what is being loaded
const BOOT_MSG = { 'zh-Hant': ['讀取國家資料', '讀取這個年代的疆域', '讀取地圖底圖', '讀取模式資料', '準備地圖'], 'zh-Hans': ['读取国家资料', '读取这个年代的疆域', '读取地图底图', '读取模式资料', '准备地图'], en: ['Loading countries', 'Loading borders for this period', 'Loading the base map', 'Loading this mode', 'Preparing the map'], ja: ['国のデータを読み込み中', 'この時代の国境を読み込み中', '基図を読み込み中', 'モードのデータを読み込み中', '地図を準備中'] };
const boot = (i, frac) => {
  const m = BOOT_MSG[st.lang] || BOOT_MSG.en, el = document.getElementById('loadMsg'), bar = document.getElementById('loadBar');
  if (el) el.textContent = m[i] + '…';
  if (bar) bar.style.width = Math.round(frac * 100) + '%';
};
readHash();
const langReady = loadLang(st.lang);
onLangLoad(() => { if (app.flat) { applyLang(); renderYear(); } });
boot(0, 0.08);
// what the first picture does not wait for is asked for at once, side by side with the core data, and awaited only
// where it is used: whether satellite pictures and terrain shading exist (two dozen small files, which were read
// one after another before the map could appear)
if (REGIONS.includes(st.mode)) prefetchRegion(st.mode);
// a regional mode's railway and road routes arrive after its first map: draw them then
onRegionGeo(name => { if (st.mode !== name) return; if (app.flat) redraw(); app.globe?.update?.(true); });
const satReady = detectSatellite(), reliefReady = availableRelief();
await Promise.all([loadCore(), langReady, REGIONS.includes(st.mode) ? null : loadWorldEv()]);
// the 1:50m coastline arrives after the first map: draw it then (and give it to the globe)
store.onBase = () => {
  const m = app.globe?.map; if (m) for (const k of ['land', 'lakes', 'rivers']) m.getSource(k)?.setData(store.base[k]);
  if (app.flat) redraw();
};
boot(1, 0.3);
SEG[0][0] = WORLD_SEG[0][0] = store.meta.from;
SEG[SEG.length - 1][0] = maxYear();
st.year = Math.max(store.meta.from, Math.min(maxYear(), st.year));
st.pos = yearToPos(st.year);
if (!REGIONS.includes(st.mode)) await loadChunk(chunkFor(st.year));        // a regional mode loads the chunk of its own start date below
boot(2, 0.5);
// China-related modes open on shaded relief (see autoTerrain) unless the link or the reader chose a base map
if (!app.baseChosen && TERRAIN_MODES.includes(st.mode)) { st.basemap = 'physical'; app.baseAuto = true; if (!safeGet('density')) st.density = 0.55; }
// the shaded relief (200 kB) is drawn when it arrives: the first map shows the plain base map meanwhile
if (st.basemap === 'physical') loadPhysical().then(() => { if (app.flat) redraw(); app.globe?.applyBasemap?.(); if (currentView().k >= 3) loadPhysicalFull().then(c => { if (c) redraw(); }); }).catch(() => {});
if (st.modern) await loadModern();
if (st.basemap === 'satellite') await satReady;
boot(3, 0.62);
if (st.mode === 'religion') await loadReligions();
if (st.mode === 'regime') await loadRegimes();
if (st.mode === 'art') { await loadArt(); loadWorks().then(() => redraw()); }
if (THEMES.includes(st.mode)) { await loadTheme(st.mode); if (themeOf(st.mode).pictures) loadWorks(st.mode).then(() => redraw()); applySeg(); st.year = Math.max(minYear(), st.year); st.pos = yearToPos(st.year); }
document.body.dataset.mode = st.mode; document.body.dataset.water = isWater(st.mode) ? '1' : '';
if (isWater(st.mode)) { st.year = maxYear(); st.pos = yearToPos(st.year); if (!app.initialView) { const v = waterView(st.mode); app.initialView = fitView({ ...v, ...(st.projection === 'globe' ? { k: v.k * 0.5 } : {}) }); } if (st.mode === 'reservoir') { loadReservoirs(); loadSupply(); reservoirTimer(true); } }
queueMicrotask(() => ensureFlood());
if (REGIONS.includes(st.mode) && !app.initialView) { const v = { ...REGION_VIEW[st.mode] }; if (st.projection === 'globe') v.k *= st.mode === 'taiwan' ? 0.5 : 0.7; app.initialView = fitView(v); }
if (REGIONS.includes(st.mode)) { await loadRegion(st.mode); if (!app.hashT) st.cm = regionStart(); st.year = regionYearMonth(reg(), st.cm)[0]; const c0 = chunkFor(st.year); if (c0) loadChunk(c0).then(() => { const r = store.regions?.[st.mode]; if (r) r.ctxYear = null; if (app.flat) redraw(); }).catch(() => {}); st.pos = st.cm / (reg().months - 1); }

boot(4, 0.8);
app.flat = new FlatMap($('#flat'), app);
// regional terrain shading on the physical base map (Japan: GSI tiles; Taiwan: tiles from the MOI DTM, when built)
app.reliefRegions = await reliefReady;
app.flat.setRelief(new Relief(app.reliefRegions, () => app.flat.reliefChanged()));
app.flat.setHypso(new Hypso(() => app.flat.hypsoChanged()));
app.updateReliefCredit = ids => { app.reliefIds = ids; projTags(); };
// distortion mask strength, kept per projection (each projection's mask measures something different)
app.compare = new TaiwanCompare(app);
// floating Taiwan: what is under it (cached per position and date), then drawn by compare.js
app.drawCompare = (ctx, project, invert) => {
  const cmp = app.compare; if (!cmp.shape || !cmp.center) return;
  const v = currentView();
  const key = [cmp.center.join(), st.mode, st.year, st.cm, st.projection, v.k.toFixed(2), v.lon.toFixed(1), v.lat.toFixed(1)].join('|');
  if (cmp.infoKey !== key) {
    cmp.infoKey = key;
    cmp.info = cmp.summary(ll => app.flat.featureAt(ll), project, invert);
    if (cmp.info.kind === 'area') { cmp.info.name = P.name(cmp.info.id, st.langInfo.col); cmp.info.lines = compareLines(cmp.info); }
  }
  const s = t(st.lang);
  cmp.draw(ctx, project, cmp.info, st.lang, { ...s, font: BASEMAPS[st.basemap].label.font });
};
// Figures beside the area ratio: area, population, GDP and power plants of the country under the floating shape
// and of the shape itself (Taiwan, or the pinned country). Modern states only (from 1946, with data): historical
// polities and places without figures get the area ratio alone. compare.json: build-compare.mjs.
let cmpData = null;
const SEP = '\u2500';                          // a line of its own: compare.js draws it as a rule
function compareLines(info) {
  if (REGIONS.includes(st.mode) || st.year < 1946) return [];
  if (!cmpData) { cmpData = {}; fetch(import.meta.env.BASE_URL + 'data/compare.json').then(r => r.json()).then(d => { cmpData = d; app.compare.infoKey = null; redraw(); }).catch(() => {}); return []; }
  const qOf = id => P.row(id)?.[10];
  const pin = app.pin, baseQ = !pin ? (app.compare.baseQ || 'Q865') : (!REGIONS.includes(pin.mode) && +String(pin.when).split('-')[0] >= 1946 ? qOf(pin.id) : null);
  const A = cmpData[qOf(info.id)], B = baseQ ? cmpData[baseQ] : null; if (!A) return [];
  const s = t(st.lang), nf = new Intl.NumberFormat(st.lang, { notation: 'compact', maximumFractionDigits: 1 }), big = new Intl.NumberFormat(st.lang, { maximumFractionDigits: 0 });
  const km = app.compare.km2, two = (a, b, f) => b != null ? `${f(a)} ／ ${f(b)}` : f(a), yr = (x, y) => y && x[1] !== y[1] ? `${x[1]}／${y[1]}` : `${x[1]}`;
  const out = [s.cmpArea(two(info.ratio * km, km, v => big.format(Math.round(v))))];
  if (A.pop) out.push(s.cmpPop(two(A.pop[0], B?.pop?.[0], v => nf.format(v)), yr(A.pop, B?.pop)));
  if (A.gdp) out.push(s.cmpGdp(two(A.gdp[0] * 1e6, B?.gdp?.[0] != null ? B.gdp[0] * 1e6 : null, v => nf.format(v)), yr(A.gdp, B?.gdp)));
  if (A.plants) out.push(s.cmpPlants(two(A.plants[0], B?.plants?.[0], v => big.format(v)), two(A.plants[1], B?.plants?.[1], v => big.format(v))));
  // shown by default: each figure as a ratio to the floating country; the numbers above come up on hover
  const rf = (a, b) => { if (!(a > 0 && b > 0)) return null; const r = a / b; return r >= 1 ? s.cmpTimes(r < 10 ? r.toFixed(1) : big.format(Math.round(r))) : `${r < 0.01 ? (r * 100).toFixed(1) : Math.round(r * 100)}%`; };
  const short = [];
  const rp = rf(A.pop?.[0], B?.pop?.[0]), rg = rf(A.gdp?.[0], B?.gdp?.[0]), rn = rf(A.plants?.[0], B?.plants?.[0]), rw = rf(A.plants?.[1], B?.plants?.[1]);
  if (rp) short.push(`${s.cmpPopL} ${rp}`); if (rg) short.push(`GDP ${rg}`);
  if (rn) short.push(`${s.cmpPlantsL} ${rn}${rw ? `${s.cmpSep}${s.cmpCapL} ${rw}` : ''}`);
  // cross ratios (the switch beside the button): each country's own proportions, compared — people per km², GDP per
  // person, GDP per MW of generating capacity
  if (st.cmpCross) {
    const aA = info.ratio * km, aB = km, cross = [], fullX = [];
    const add = (label, a, b, fmt, unit) => {
      if (!(a > 0)) return;
      const r = rf(a, b); if (r) cross.push(`${label} ${r}`);
      fullX.push(`${label} ${two(a, b > 0 ? b : null, fmt)}${unit}`);
    };
    if (A.pop) add(s.cmpDensity, A.pop[0] / aA, B?.pop ? B.pop[0] / aB : null, v => big.format(Math.round(v)), s.cmpDensityU);
    if (A.pop && A.gdp) add(s.cmpGdpCap, A.gdp[0] * 1e6 / A.pop[0], B?.pop && B?.gdp ? B.gdp[0] * 1e6 / B.pop[0] : null, v => nf.format(v), s.cmpUsd);
    if (A.gdp && A.plants?.[1]) add(s.cmpGdpMw, A.gdp[0] * 1e6 / A.plants[1], B?.gdp && B?.plants?.[1] ? B.gdp[0] * 1e6 / B.plants[1] : null, v => nf.format(v), s.cmpUsd);
    if (cross.length) { short.push(SEP, ...cross); out.push(SEP, ...fullX); }       // a rule between the figures and the cross ratios
  }
  const k = short.indexOf(SEP), base = k < 0 ? short : short.slice(0, k), rest = k < 0 ? [] : short.slice(k);
  return short.length ? { short: [...(base.length ? [base.slice(0, 2).join('　'), ...base.slice(2)] : []), ...rest], full: out } : { short: out, full: out };
}
app.distortStrength = name => { const v = +safeGet('distort:' + name); return v > 0 ? v : 0.55; };
let growData = null;                            // declared before the first renderYear below, which reads it
const LEAD = 3;                                 // seconds a country mode's start is held (startEvents, run at boot too)
const GRID_REGIONS = new Set(['taiwan', 'china', 'prc', 'japan', 'korea', 'vietnam', 'thailand', 'indonesia', 'philippines', 'india', 'iran', 'turkey', 'egypt', 'morocco', 'russia', 'poland', 'germany', 'france', 'uk', 'spain', 'italy', 'usa', 'mexico', 'brazil', 'argentina']);
// the country whose plants and grid a mode shows: the Taiwan water and power mode shows Taiwan's (in the Taiwan
// mode itself only the plants among its major works remain)
const powerRegion = () => WATER[st.mode] || st.mode;
// the dams: their own switch in the country modes; in a water and power mode the reservoirs switch (Taiwan's has its
// own reservoirs with live readings instead)
const damsOn = () => (isWater(st.mode) ? st.mode !== 'reservoir' && st.resOn : st.dams);
// dams, substations and lines: only in the water and power modes. OpenStreetMap and Wikidata mostly lack the years
// they were built and closed, so the country modes, which go through time, leave them out (their major works stay)
const gridMode = () => isWater(st.mode);
// numbers and times of the water and power panel (used by it from the first readings on, during the boot)
const fmtN = (v, d = 2) => (v == null ? '—' : v.toLocaleString(undefined, { minimumFractionDigits: d, maximumFractionDigits: d }));
const fmtT = ms => { const d = new Date(ms); return isFinite(d) ? d.toLocaleString(st.lang === 'en' ? 'en-GB' : st.lang, { timeZone: 'Asia/Taipei', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'; };
const panels = {};                               // the map's movable panels (floatPanel): place and fold
const KEYS = document.getElementById('mapKeys'), keyEl = id => KEYS?.querySelector(id);   // the map's keys (placeKeys): read at boot
// the keys as filters (filter.js): a fuel or a voltage class clicked in the keys or the panel's list is hidden on the
// map or shown again; 全選／清空 for each group. Kept between visits.
hideKeys((safeGet('hide') || '').split(',').filter(Boolean), true);
const HGROUP = { f: Array.from({ length: 16 }, (_, i) => 'f' + i), v: [0, 1, 2, 3].map(i => 'v' + i) };
function syncHidden() { for (const el of document.querySelectorAll('[data-h]')) el.classList.toggle('off', hidden.has(el.dataset.h)); }
document.addEventListener('click', e => {
  const el = e.target.closest('[data-h], [data-hall]'); if (!el || !el.closest('#mapKeys, #resPanel, #legend')) return;
  if (el.dataset.h) hideKeys([el.dataset.h], !hidden.has(el.dataset.h));
  else hideKeys(HGROUP[el.dataset.hall], el.dataset.on === '0');
  safeSet('hide', [...hidden].join(','));
  syncHidden(); app.globe?.update(true); redraw();
});
const hBar = g => { const T = t(st.lang); return `<div class="hbar" title="${esc(T.fuelTip)}"><button type="button" data-hall="${g}" data-on="1">${esc(T.fuelAll)}</button><button type="button" data-hall="${g}" data-on="0">${esc(T.fuelNone)}</button></div>`; };
let gridIndex = null;                           // grid/index.json: dams, substations and lines per country mode
fetch(import.meta.env.BASE_URL + 'data/grid/index.json').then(r => (r.ok && (r.headers.get('content-type') || '').includes('json') ? r.json() : null)).then(d => { gridIndex = d || {}; syncMarkMenu(); }).catch(() => { gridIndex = {}; });
let econIndex = null;                           // econ/index.json: which country modes have plants and zones, from when
fetch(import.meta.env.BASE_URL + 'data/econ/index.json').then(r => (r.ok ? r.json() : null)).then(d => { econIndex = d; if (d) syncMarkMenu(); }).catch(() => {});
await satReady;                                 // (long since in, as a rule) the base map list and the globe need it
buildUI();
applyLang();
await setProjection(st.projection);
music.load().then(ok => { $('#music').hidden = !ok; refreshMusic(); });
drawSpark();
renderYear();
if (isChina()) startEvents();                  // opened on a country at its start: its first events at once
boot(4, 1);
// once the map is up: the capitals (only for their markers and cards), and the neighbouring periods' borders, so
// that playing or dragging the timeline into them does not wait for the download
afterFirstPaint(() => { loadWorldEv(); ensureCapitals(); prefetchChunks(); ensureEcon(); ensureGrid(); loadGeo().then(() => redraw()); setTimeout(warmOffline, 3000); });
document.documentElement.classList.add('ready');
$('#loading').classList.add('done');
setTimeout(() => $('#loading')?.remove(), 500);

// ---------------------------------------------------------------- satellite availability
async function detectSatellite() {
  const base = import.meta.env.BASE_URL + 'basemap/';
  const ok = async p => { try { const r = await fetch(base + p, { method: 'HEAD' }); return r.ok && (r.headers.get('content-type') || '').startsWith('image'); } catch { return false; } };
  try {
    const r = await fetch(base + 'sat/meta.json');
    if (r.ok && (r.headers.get('content-type') || '').includes('json')) {
      const meta = await r.json();
      app.satMaxZoom = meta.maxzoom;
      app.satTiles = new URL(base, location.href).href + 'sat/{z}/{x}/{y}.jpg';
      // sharper regional layers (East Asia, Taiwan): tiles for the globe, equirectangular images for flat maps
      app.satRegions = (meta.regions || []).map(g => ({ ...g, tiles: new URL(base, location.href).href + g.id + '/{z}/{x}/{y}.webp', url: base + g.image }));
    }
  } catch { /* no satellite tiles */ }
  if (await ok('bluemarble.jpg')) app.satImageUrl = base + 'bluemarble.jpg';
}
function afterFirstPaint(fn) { requestAnimationFrame(() => setTimeout(() => (window.requestIdleCallback || setTimeout)(fn, { timeout: 1500 }), 0)); }
// the periods' borders next to the one on screen (both ways), read while the browser is idle
// After the first map, every period slice of the world map is fetched in the background, nearest to the year on
// screen first, one at a time when the browser is idle, so that a jump along the timeline finds its slice already
// there (about 2.7 MB in all). With the browser's data saver on, or on a 2G connection, only the neighbours are.
let prefetchRun = 0;
function prefetchChunks() {
  if (!store.meta) return;
  const cs = store.meta.chunks, i = Math.max(0, cs.findIndex(c => st.year >= c.from && st.year <= c.to));
  const conn = navigator.connection, light = conn?.saveData || /2g/.test(conn?.effectiveType || '');
  const order = cs.map((c, j) => [c, Math.abs(j - i) + (j < i ? 0.5 : 0)]).sort((a, b) => a[1] - b[1]).map(x => x[0]);
  // a country mode needs the world map only around itself, within its own timeline
  const R = REGIONS.includes(st.mode) && store.regions?.[st.mode], y0 = R ? R.start[0] : -Infinity, y1 = R ? R.start[0] + R.months / 12 : Infinity;
  const inRange = c => c.to >= y0 && c.from <= y1;
  const next = (light ? order.slice(0, 4) : order).filter(c => inRange(c) && !store.chunks.has(c.id));
  const run = ++prefetchRun;                         // a later call (the year moved) restarts from the new place
  const idle = fn => (window.requestIdleCallback || setTimeout)(fn, { timeout: 2000 });
  const one = () => { if (run !== prefetchRun) return; const c = next.shift(); if (c) loadChunk(c).then(() => idle(one)).catch(() => idle(one)); };
  one();
}
function satAvailable() { return !!(app.satTiles || app.satImageUrl); }
// regional images are only fetched once the flat map is zoomed in far enough to use them
// — only those covering the middle of the view (there is one for every regional mode, too many to hold at once);
// the last few stay loaded
const satLoaded = new Map();
async function loadSatRegions() {
  if (!app.satRegions?.length) return [];
  const v = currentView(), lon = ((v.lon + 540) % 360) - 180, lat = v.lat;
  const want = app.satRegions.filter(g => lon >= g.bounds[0] && lon <= g.bounds[2] && lat >= g.bounds[1] && lat <= g.bounds[3]);
  const key = want.map(g => g.id).join(',');
  if (key === app.satRegionKey) return app.satRegionImgs;
  app.satRegionKey = key;
  const load = g => satLoaded.get(g.id) || satLoaded.set(g.id, new Promise(res => { const im = new Image(); im.onload = () => res({ ...g, img: im }); im.onerror = () => res(null); im.src = g.url; })).get(g.id);
  const imgs = (await Promise.all(want.map(load))).filter(Boolean);
  if (app.satRegionKey !== key) return app.satRegionImgs;        // the view moved on meanwhile
  while (satLoaded.size > 6) { const k0 = [...satLoaded.keys()].find(k => !want.some(g => g.id === k)); if (!k0) break; satLoaded.delete(k0); }
  app.satRegionImgs = imgs;
  app.flat?.setHires(imgs);
  return imgs;
}
function loadSatImage() {
  if (app.satImage || !app.satImageUrl) return Promise.resolve(app.satImage);
  return new Promise(res => { const im = new Image(); im.onload = () => { app.satImage = im; res(im); }; im.onerror = () => res(null); im.src = app.satImageUrl; });
}

// ---------------------------------------------------------------- views
// MapLibre and the globe are created once, even when the projection is picked again while they still load
function ensureGlobe(prev) {
  return app.globeReady ||= (async () => {
    const { GlobeMap } = await import('./globe.js');     // MapLibre is only downloaded when the globe is opened
    const g = new GlobeMap($('#globe'), $('#globe-labels'), app);
    await g.init(prev); app.globe = g; app.initialView = null;
    return g;
  })();
}
async function setProjection(name) {
  const prev = currentView();
  const ticket = app.projTicket = (app.projTicket || 0) + 1;    // a later pick wins over one still loading
  st.projection = name;
  const isGlobe = name === 'globe';
  $('#flat').hidden = isGlobe;
  $('#globe').hidden = !isGlobe; $('#globe-labels').hidden = !isGlobe;
  $('#north').hidden = !(isGlobe || app.flat?.rotating);
  $('#lockBtn').hidden = true;
  // which way is up: the globe, and every flat map except the latitude-limited cylinders (Mercator and kin),
  // whose drawing relies on a horizontal world strip
  const turnable = isGlobe || !PROJ[st.projection]?.lat;
  $('#bearingBox').hidden = !turnable;
  if (!isGlobe) app.flat.setAngle(turnable ? BEARINGS[st.bearing] ?? 0 : 0);
  syncCmpBtn(); syncShowOpts(); renderLegend(frame(st));
  if ($('#distortBox')) syncDistort();
  if (isGlobe) {
    const fresh = !app.globe;
    $('#busy').hidden = !fresh;
    const g = await ensureGlobe(prev);
    $('#busy').hidden = true;
    if (ticket !== app.projTicket) return;           // another projection was chosen meanwhile
    if (!fresh) { g.setCenter(prev); g.resizeOverlay(); }
    g.applyBasemap(); g.update(true);
  } else {
    app.flat.free = !!st.free; app.flat.setProjection(name);
    syncLock();
    app.flat.setCenter(app.initialView || prev); app.initialView = null;
    if (st.basemap === 'satellite') {
      const img = await loadSatImage();
      if (ticket !== app.projTicket) return;
      app.flat.setRaster(img); if (app.flat.view.k >= 2.5) loadSatRegions();
    }
  }
  projTags();
  writeHash();
}
function syncBearing() {
  const b = ((app.globe?.map?.getBearing() ?? 0) + 540) % 360 - 180;
  const k = Object.keys(BEARINGS).find(k => Math.abs(((BEARINGS[k] - b + 540) % 360) - 180) < 0.5) || 'free';
  if (k !== st.bearing) { st.bearing = k; $('#bearing').value = k; }
}
function currentView() {
  if (st.projection === 'globe' && app.globe?.map) return app.globe.getCenter();
  return app.flat?.proj ? app.flat.getCenter() : (app.initialView || { lon: 60, lat: 25, k: 1 });
}
function redraw() {
  if (st.projection === 'globe') app.globe?.update();
  else app.flat.request();
}
let picT = 0;
setPictureListener(() => { clearTimeout(picT); picT = setTimeout(redraw, 120); });
setPageImageListener(() => { clearTimeout(picT); picT = setTimeout(redraw, 120); });
setOwnPictureListener(() => { clearTimeout(picT); picT = setTimeout(redraw, 120); });
app.yearTicket = 0;
app.upBearing = () => BEARINGS[st.bearing] ?? 0;
app.onViewChange = () => {
  writeHashSoon();
  const k = currentView().k;
  if (k >= 4) loadDetail(currentView()).then(changed => { if (changed) redraw(); });
  if (k >= 3 && st.basemap === 'physical' && store.physical && !store.physicalFull) loadPhysicalFull().then(changed => { if (changed) redraw(); });
  if (k >= 2.5 && st.basemap === 'satellite' && st.projection !== 'globe') loadSatRegions();
  if (st.projection === 'globe') syncBearing();
};

// ---------------------------------------------------------------- time
// a period's borders not downloaded yet: the spinner shows while they come; if the download fails the year stays
// where it was (playback carries on and asks again), rather than leaving the timeline waiting for ever
async function ensureChunk(c, ticket) {
  $('#busy').hidden = false;
  try { await loadChunk(c); afterFirstPaint(prefetchChunks); return true; }
  catch (e) { console.warn('period borders not loaded', c.id, e); return false; }
  finally { if (ticket === app.yearTicket || store.pending.size === 0) $('#busy').hidden = true; }
}
async function setYear(y, fromSlider = false) {
  y = Math.max(minYear(), Math.min(maxYear(), Math.round(y)));
  const c = chunkFor(y), ticket = ++app.yearTicket;
  if (!fromSlider) st.pos = yearToPos(y);           // set first, so playback carries on from the new place
  if (!store.chunks.has(c.id) && !(await ensureChunk(c, ticket))) return;
  if (ticket !== app.yearTicket) return;            // a later position (fast dragging) has already been asked for
  st.year = y;
  // prefetch the next era
  const nc = store.meta.chunks[store.meta.chunks.indexOf(c) + 1];
  if (nc && y > c.to - 40) loadChunk(nc);
  renderYear();
}
async function setMonth(m, fromSlider = false) {
  const c = reg();
  m = Math.max(0, Math.min(c.months - 1, Math.round(m)));
  const [y] = regionYearMonth(reg(), m);
  const ch = chunkFor(y), ticket = ++app.yearTicket;
  if (!fromSlider) st.pos = m / (c.months - 1);
  if (!store.chunks.has(ch.id) && !(await ensureChunk(ch, ticket))) return;
  if (ticket !== app.yearTicket) return;
  st.cm = m; st.year = y;
  renderYear();
}
function isChina() { return REGIONS.includes(st.mode); }    // any month-based regional mode
function reg() { return store.regions?.[st.mode]; }
function setPos(pos) {
  st.pos = Math.max(0, Math.min(1, pos));
  return isChina() ? setMonth(st.pos * (reg().months - 1), true) : setYear(posToYear(st.pos), true);
}
function step(d) { pause(); st.transition = 'grow'; return isChina() ? setMonth(st.cm + d) : setYear(st.year + d); }

// world mode: power plants, airports, ports and submarine cables counted per year (growth.json), each shown once
// its series has started
function growth(s) {
  const box = $('#growBox');
  if (st.mode !== 'world') { setHidden(box, true); return; }
  if (!growData) {
    growData = {};
    fetch(import.meta.env.BASE_URL + 'data/growth.json').then(r => r.json()).then(d => { growData = d; renderYear(); }).catch(() => {});
    setHidden(box, true); return;
  }
  const y = Math.floor(st.year), fmt = n => n.toLocaleString(st.lang), rows = [];
  for (const k of ['plants', 'airports', 'ports', 'cables']) {
    const d = growData[k]; if (!d || y < d.y0) continue;
    const i = Math.min(y, d.last ?? 1e9) - d.y0, n = d.v[Math.min(i, d.v.length - 1)];
    if (!n) continue;
    let extra = '';
    if (d.gw) extra += ` <small>${s.grow.gw.replace('{n}', fmt(d.gw[Math.min(i, d.gw.length - 1)]))}</small>`;
    if (d.last && y > d.last) extra += `<small>${s.grow.asOf.replace('{y}', d.last)}</small>`;
    rows.push(`<span title="${s.grow.tip[k].replace(/"/g, '&quot;')}">${s.grow[k]} <b>${fmt(n)}</b>${extra}</span>`);
  }
  const html = rows.join('');
  if (box.innerHTML !== html) box.innerHTML = html;
  setHidden(box, !rows.length);
}

function renderYear() {
  store.year = st.year;                              // names that change with the year (data.js ERA_NAMES)
  st.yps = yearsPerSec(st.year);
  syncEvTable();
  const s = t(st.lang);
  const F = frame(st);
  if (isChina()) {
    const [y, mo] = regionYearMonth(reg(), st.cm);
    setText($('#yearBig'), s.ym(y, mo));
    if (st.mode === 'china') {
      setText($('#countLabel'), s.rocGovs);
      setText($('#countNum'), F.govs.filter(g => g.roc).length);
    } else {
      setText($('#countLabel'), s.regimes);
      setText($('#countNum'), new Set(F.feats.map(f => f.properties.ctl)).size);
    }
    setText($('#ticker'), F.event && st.events ? (F.event.n[st.langInfo.col] || F.event.n[0]) : '');
    setHidden($('#ticker'), !(F.event && st.events));
    setHidden($('#growBox'), true);
  } else {
    setText($('#yearBig'), formatYear(st.lang, st.year));
    setText($('#countLabel'), s.countries);
    setText($('#countNum'), countFor(st.year));
    // the world-wide thematic modes: a figure for the mode's own subject beside the number of countries
    { const n = modeStat(F); setHidden($('#count2'), n == null);
      if (n != null) { setText($('#count2Label'), s.modeStat?.[st.mode] || ''); setText($('#count2Num'), n); } }
    growth(s);
    const ev = st.events ? evList().filter(e => e.y <= st.year && st.year <= Math.max(e.e ?? e.y, e.y + (st.year > 1800 ? 1 : 5))).at(-1) : null;
    setText($('#ticker'), ev ? (ev.n[st.langInfo.col] || ev.n[0]) : '');
    setHidden($('#ticker'), !ev);
  }
  eventPlaces();
  capitalPictures(F);
  // event pictures while playing
  const cur = currentEvent(F), ck = cur ? st.mode + cur.key : null;
  if (ck !== app.evNow) {
    const first = app.evNow === undefined; app.evNow = ck;
    if (cur && !first && st.projection !== 'schematic') popEvent(cur);   // (the cable diagram: no event pictures at their places)                  // playing, stepping or dragging the timeline onto or just past an event
    if (st.playing) { const nx = nextEvent(); if (nx) eventInfo(nx, st.lang, st.langInfo.col).then(i => { if (i?.thumb) new Image().src = i.thumb; }); }
  }
  { const v = String(Math.round(st.pos * 10000)); if ($('#slider').value !== v) $('#slider').value = v; }
  placeEvPop();
  if (document.activeElement !== $('#yearInput') && $('#yearInput').value !== String(st.year)) $('#yearInput').value = st.year;
  renderLegend(F);
  if (st.selected != null && !F.feats.some(f => f.properties.p === st.selected)) st.selected = null;
  // the selected country's card follows the year, but only while it is the card on show: a card opened since
  // (a colour, an event, a marker, a line …) stays, and the country's card does not come back over it
  const polityCard = !$('#info').hidden && $('#info').querySelector('.x[data-polity]');
  if (st.selected != null) { if (polityCard) app.selectedProv ? showProvince(app.selectedProv) : showPolity(st.selected); }
  else if (!$('#info').dataset.disputed && !$('#info').dataset.sticky) hideInfo();
  redraw();
  writeHashSoon();
}

// regime mode: short text (tooltip) and the info-panel rows
function regimeText(id) {
  const s = t(st.lang), g = regimeOf(id, st.year, frame(st).feats);
  return s.regimeNames[g.R] + (g.H && g.R !== 'M' ? '・' + s.monarch[g.H] : '') + (g.S ? '・' + s.regimeSub[g.S] : '');
}
function regimeRows(id) {
  const s = t(st.lang), g = regimeOf(id, st.year, frame(st).feats);
  const src = g.inferred ? s.regimeInferred : `${s.regimeVdem}（${esc(g.country)}${g.approx ? '，' + s.regimeApprox : ''}）`;
  return `<tr><th>${s.regimeRow}</th><td><i class="sw" style="background:${REGIME_COLORS[g.R]}"></i> ${s.regimeNames[g.R]}${g.S ? '・' + s.regimeSub[g.S] : ''}</td></tr>
    <tr><th>${s.headRow}</th><td>${g.R === 'M' ? s.monarch[2] : g.H ? s.monarch[g.H] : s.monarch[0]}</td></tr>
    <tr><th>${s.regimeSrc}</th><td><small>${src}</small></td></tr>`;
}
// the legend's search in the thematic modes: items whose names (any language), Wikipedia titles or kind contain q,
// in the order they began
function themeSearch(T, q, foodLabel = '') {
  const has = v => Array.isArray(v) ? v.some(has) : typeof v === 'string' && v.toLowerCase().includes(q);
  const famHit = new Set(T.families.filter(f => has(f.n)).map(f => f.id));
  return (T.pointsAlways ? T.points : [...T.areas, ...T.points]).filter(x => has(x.n) || has(x.w) || famHit.has(x.f) || x.food && (has(x.food) || foodLabel.toLowerCase().includes(q))).sort((a, b) => a.a - b.a);
}
// go to an item: the year it is fully shown (a colour once it has spread, before it ends), the map moved onto it
// and zoomed to its size, its card opened
function jumpToThemeItem(T, id) {
  const x = T.areas.find(a => a.id === id) || T.points.find(p => p.id === id); if (!x) return;
  const y = Math.floor(Math.min(x.b, x.a + (T.paint && x.sp ? x.sp : 0)));
  const k = x.rx ? Math.max(1.3, Math.min(6, 40 / Math.max(x.rx, 2 * x.ry, 3))) : 5;
  app.legendHold = null;
  const v = { lon: x.lon, lat: x.lat, k };
  st.projection === 'globe' ? app.globe.setCenter(v) : app.flat.setCenter(v);
  st.transition = 'jump'; setYear(y);
  showLang(id);
}
// what the second figure in the corner counts in each world-wide mode (null: none)
function modeStat(F) {
  const m = st.mode, y = st.year;
  if (m === 'religion') return store.religions ? religionShares(F.feats, y).filter(r => r.share >= 0.001).length : null;
  if (m === 'regime') {   // countries whose regime this year is an electoral or liberal democracy
    if (!store.regimes) return null;
    const seen = new Set(); let n = 0;
    for (const f of F.feats) { const p = f.properties.p; if (seen.has(p)) continue; seen.add(p); if (+regimeOf(p, y, F.feats).R >= 2) n++; }
    return n;
  }
  if (m === 'art') return store.art ? artActive(y).length : null;
  if (!THEMES.includes(m) || !themeOf(m)) return null;
  const act = themeActive(m, y);
  if (m === 'internet') return act.flows.filter(f => ['telegraph', 'coax', 'fibre'].includes(f.f) && f.a <= y && y <= f.b).length + (st.cableAll && st.projection !== 'schematic' ? othersIn(themeOf(m), y).length : 0);   // submarine cables in service (not signal towers, couriers or land lines)
  if (m === 'fgo') return act.points.length;
  if (m === 'disaster') return act.areas.filter(a => !a.faded).length;
  if (m === 'popculture') return act.areas.length + act.points.length;
  return act.areas.filter(a => !a.faded).length;                                                          // language, finance, colour
}
function renderLegend(F, typed = false) {
  const s = t(st.lang), box = $('#legend'), col = st.langInfo.col;
  // while someone is typing in the legend's search box, only their typing redraws it
  if (!typed && document.activeElement?.closest?.('#legend .lgsearch')) return;
  // while the pointer is over the legend (or one of its menus is open) it is left alone, so its buttons and
  // menus can be clicked during playback; it catches up as soon as the pointer leaves
  if (!box.dataset.hoverBound) {
    box.dataset.hoverBound = '1';
    box.addEventListener('pointerenter', () => { app.legendHold = st.mode; });
    box.addEventListener('pointerleave', () => { app.legendHold = null; if (!box.querySelector('.focusmenu:not([hidden])')) renderLegend(frame(st)); });
  }
  if (!typed && app.legendHold === st.mode && !box.hidden) return;
  if (st.mode === 'religion' && store.religions) {
    const shares = religionShares(F.feats, st.year).slice(0, 14);
    put(box, `<h3>${s.religionLegend}</h3><ul>` + shares.map(({ code, share }) => {
      const r = store.religions[store.relIndex[code]];
      return `<li ${r ? `data-rel="${code}"` : ''}><i style="background:${r ? r.color : '#e6e6e6'}"></i>${r ? (r.n[col] || r.n[0]) : s.unknownRel}<b>${(share * 100).toFixed(share < 0.01 ? 1 : 0)}%</b></li>`;
    }).join('') + `</ul><p>${s.relNote}</p>`);
    setHidden(box, false);
    bindLegendToggle(box);
    box.querySelectorAll('li[data-rel]').forEach(li => li.onclick = () => showReligion(li.dataset.rel));
  } else if (st.mode === 'art' && store.art) {
    const act = artActive(st.year).sort((a, b) => a.t.localeCompare(b.t) || a.a - b.a);
    put(box, `<h3>${s.artLegend}</h3><ul class="govs">` + (act.length ? act.map(x =>
      `<li data-art="${x.id}"><span style="color:${ART_COLORS[x.t]}">${ART_SYM[x.k] || '✦'}</span> ${esc(x.n[col] || x.n[0])}</li>`).join('') : `<li>${s.artNone}</li>`) +
      `</ul><p class="kinds">✦ ${s.artKinds.art}　◆ ${s.artKinds.sculpt}　⌂ ${s.artKinds.arch}　❖ ${s.artKinds.person}</p><ul>` + Object.entries(ART_COLORS).map(([k, c]) => `<li><i style="background:${c}"></i>${s.artTrad[k]}</li>`).join('') + `</ul><p>${s.artNote}</p>`);
    setHidden(box, false);
    bindLegendToggle(box);
    box.querySelectorAll('li[data-art]').forEach(li => li.onclick = () => showArt(li.dataset.art));
  } else if (THEMES.includes(st.mode) && themeOf(st.mode)) {
    const T = themeOf(st.mode), act = themeActive(st.mode, st.year), fams = [...new Set(act.areas.map(a => a.f).concat(act.flows.map(f => f.f), act.points.map(p => p.f)))];
    const order = T.families.map(f => f.id), L = s.theme[st.mode];
    const rows = (T.pointsAlways ? act.points : act.areas).slice().sort((a, b) => order.indexOf(a.f) - order.indexOf(b.f) || a.a - b.a);
    const fx = T.focus || [];
    // the hidden mode: this year's Servants grouped directly by class, each with the works they appear in
    if (T.pointsAlways) {
      const by = order.map(f => [f, act.points.filter(p => p.f === f)]).filter(([, l]) => l.length);
      put(box, `<h3>${L.legend}</h3>` + by.map(([f, l]) => `<h4 class="clshead">${classIconSvg(f, themeColor(st.mode, f), 16)} ${esc(T.fam[f].n[col] || T.fam[f].n[0])} <small>${l.length}</small></h4><ul class="govs">`
        + l.map(p => `<li data-lang="${p.id}">${p.series ? '<span style="color:#f5b301">◎</span> ' : ''}${esc(p.n[col] || p.n[0])}${p.series ? ` <small class="works">${p.series.map(w => L.works[w]).join(' · ')}</small>` : ''}</li>`).join('') + '</ul>').join('')
        + (by.length ? '' : `<p>${s.artNone}</p>`) + `<p>${L.note}</p>`);
      setHidden(box, false);
      bindLegendToggle(box);
      box.querySelectorAll('li[data-lang]').forEach(li => li.onclick = () => showLang(li.dataset.lang));
      return;
    }
    // the cable diagram: this year's cables (in their drawn colours) and their kinds only, nothing placed by area
    if (st.projection === 'schematic') {
      const cab = themeActive(st.mode, st.year, st).flows.filter(f => f.g != null && f.pipe).sort((a, b) => order.indexOf(a.f) - order.indexOf(b.f) || a.a - b.a);
      const kinds = order.filter(f => cab.some(c => c.f === f));
      put(box, `<h3>${esc(s.schemCables)} <small>${cab.length}</small></h3><ul class="govs">` + cab.map(c => `<li data-cable="${c.id}"><span style="color:${c.color}">━</span> ${esc(c.n[col] || c.n[0])}</li>`).join('') +
        `</ul><h3>${L.families}</h3><ul>` + kinds.map(f => `<li><i style="background:${themeColor(st.mode, f)}"></i>${esc(T.fam[f].n[col] || T.fam[f].n[0])}</li>`).join('') + `</ul><p>${esc(s.schemNote)}</p>`);
      setHidden(box, false); bindLegendToggle(box);
      box.querySelectorAll('li[data-cable]').forEach(li => li.onclick = () => showCable(li.dataset.cable));
      return;
    }
    // search: every item of the mode, whatever the year (names in all languages, Wikipedia titles, its kind)
    const qRaw = (app.lgQ ||= {})[st.mode] || '', q = qRaw.trim().toLowerCase();
    const hits = q ? themeSearch(T, q, L.food || '') : null;
    const sym = x => T.paint && isDyeFamily(x.f) ? '■' : '●';
    const yrs = x => `${formatYear(st.lang, Math.floor(x.a))}–${x.b >= 2026 ? '' : formatYear(st.lang, x.b)}`;
    const listHtml = hits ? (hits.length ? `<ul class="govs lghits">` + hits.slice(0, 40).map(x =>
      `<li data-jump="${x.id}"><span style="color:${x.pc || themeColor(st.mode, x.f)}">${sym(x)}</span> ${esc(x.n[col] || x.n[0])}${x.food ? ' 🍴' : ''} <small>${yrs(x)}</small></li>`).join('') + `</ul>`
      : `<p class="lgnohit">${s.lgNoHit}</p>`) : null;
    const listPart = (listHtml ?? `<ul class="govs">` + rows.map(a =>
      `<li data-lang="${a.id}"${a.wash && a.fading > 0.05 ? ' style="opacity:0.5"' : ''}><span style="color:${a.color || themeColor(st.mode, a.f)}">${a.dye ? '■' : '●'}</span> ${esc(a.n[col] || a.n[0])}${a.food ? ` <span title="${esc(L.food || "")}">🍴</span>` : ''}</li>`).join('') +
      `</ul>` + (T.points.some(p => p.series) ? `<h3>${L.series}</h3><ul class="govs series">` + T.points.filter(p => p.series).map(p =>
        `<li data-lang="${p.id}"><span style="color:#f5b301">◎</span> ${esc(p.n[col] || p.n[0])} <small>${p.series.map(w => L.works[w]).join(' · ')}</small></li>`).join('') + '</ul>' : ''));
    const bindItems = () => {
      box.querySelectorAll('li[data-lang]').forEach(li => li.onclick = () => showLang(li.dataset.lang));
      box.querySelectorAll('li[data-jump]').forEach(li => li.onclick = () => jumpToThemeItem(T, li.dataset.jump));
    };
    app.lgHits = hits;
    // typing: only the list changes, the box itself is left alone (replacing it would break an input method
    // halfway through composing a Chinese or Japanese word)
    if (typed && box.querySelector('.lgsearch input') && box.querySelector('.lglist')) {
      box.querySelector('.lglist').innerHTML = listPart; box._html = null; bindItems(); return;
    }
    put(box, `<div class="lghead"><h3>${L.legend}</h3>${fx.length ? `<div class="focuspick"><button class="langfocus" type="button">${L.focus} ▾</button><ul class="focusmenu" hidden>${fx.map((f, i) =>
      `<li data-f="${i}">${esc(f.n[col] || f.n[0])}</li>`).join('')}</ul></div>` : ''}</div>` +
      `<div class="lgsearch"><input type="search" placeholder="${esc(s.lgSearch)}" value="${esc(qRaw)}" aria-label="${esc(s.lgSearch)}"></div>` +
      `<div class="lglist">${listPart}</div>` +
      `<h3>${L.families}</h3><ul>` + order.filter(f => fams.includes(f)).map(f => `<li><i style="background:${themeColor(st.mode, f)}"></i>${esc(T.fam[f].n[col] || T.fam[f].n[0])}</li>`).join('') +
      `</ul><p>${L.note}</p>`);
    setHidden(box, false);
    bindLegendToggle(box);
    bindItems();
    { const inp = box.querySelector('.lgsearch input');
      const update = () => { app.lgQ[st.mode] = inp.value; renderLegend(F, true); };
      inp.oninput = e => { if (!e.isComposing) update(); };
      inp.addEventListener('compositionend', update);
      inp.onkeydown = e => {
        if (e.isComposing || e.keyCode === 229) { e.stopPropagation(); return; }   // keys that belong to the input method
        if (e.key === 'Enter' && app.lgHits?.length) { e.preventDefault(); jumpToThemeItem(T, app.lgHits[0].id); }
        else if (e.key === 'Escape') { inp.value = ''; update(); inp.blur(); }
        e.stopPropagation();   // typing here does not drive the map's keyboard shortcuts
      };
      inp.onblur = () => setTimeout(() => { if (!box.contains(document.activeElement)) renderLegend(frame(st)); }, 0);
    }
    // quick views: move the map there and go to the year that shows it best
    const fb = box.querySelector('.langfocus'), fm = box.querySelector('.focusmenu');
    if (fb) {
      fb.onclick = e => { e.stopPropagation(); fm.hidden = !fm.hidden; };
      fm.onclick = e => {
        const li = e.target.closest('li[data-f]'); if (!li) return;
        const f = fx[+li.dataset.f]; fm.hidden = true; app.legendHold = null;
        const v = { lon: f.lon, lat: f.lat, k: f.k };
        st.projection === 'globe' ? app.globe.setCenter(v) : app.flat.setCenter(v);
        st.transition = 'jump'; setYear(f.y);
      };
    }
  } else if (st.mode === 'regime' && store.regimes) {
    const shares = regimeShares(F.feats, st.year);
    put(box, `<h3>${s.regimeLegend}</h3><ul>` + shares.map(({ k, share }) =>
      `<li><i style="background:${REGIME_COLORS[k]}"></i>${s.regimeNames[k]}<b>${(share * 100).toFixed(share < 0.01 ? 1 : 0)}%</b></li>`).join('') +
      `</ul><ul><li><i class="mstripe h2"></i>${s.monarch[2]}</li><li><i class="mstripe h1"></i>${s.monarch[1]}</li></ul><p>${s.regimeNote}</p>`);
    setHidden(box, false);
    bindLegendToggle(box);
  } else if (isChina() && F.party) {
    // Taiwan's party view: how many counties / cities each party governs this month
    const c = reg(), n = new Map();
    for (const f of F.feats) { const d = f.properties.p - c.divOffset; if (!n.has(d)) n.set(d, partyAt(c, d, st.cm)); }
    const cnt = new Map(); for (const code of n.values()) if (code) cnt.set(code, (cnt.get(code) || 0) + 1);
    const pb = s.partyBy?.[st.mode] || {};
    put(box, `<h3>${pb.now || s.partyNow}</h3><ul>` + [...cnt.entries()].sort((a, b) => b[1] - a[1]).map(([code, k]) =>
      `<li><i style="background:${PARTY_COLOR[code]}"></i>${s.parties[code]}<b>${k}</b></li>`).join('') + `</ul><p>${pb.note || s.partyNote}</p>`);
    setHidden(box, false);
    bindLegendToggle(box);
  } else if (isChina()) {
    const area = new Map();
    for (const f of F.feats) {
      area.set(f.properties.p, (area.get(f.properties.p) || 0) + f.properties.area);
      if (f.properties.s != null) area.set(f.properties.s, (area.get(f.properties.s) || 0) + f.properties.area * 0.3);
    }
    const facs = [...area.entries()].sort((a, b) => b[1] - a[1]);
    const govs = F.govs.slice().sort((a, b) => b.roc - a.roc);
    const adminView = LAYERED.includes(st.mode) && st.layer === 'admin' && !F.party;
    const title = adminView ? s.adminNow : s.factionsNow;
    // divisions first; areas without a division at the time are shown by who ruled them, listed apart
    const rc = reg(), isFb = id => adminView && (id < rc.divOffset || id >= rc.divOffset + rc.divisions.length);
    const divs = facs.filter(([id]) => !isFb(id)), fbs = facs.filter(([id]) => isFb(id));
    const li = ([id]) => `<li><i style="background:${P.color(id)}"></i>${P.name(id, col)}</li>`;
    put(box, `<h3>${title}</h3>` + (divs.length ? `<ul>` + divs.map(li).join('') + `</ul>` : '') +
      (fbs.length ? `<p class="fbnote">${s.adminFallback}</p><ul class="fb">` + fbs.map(li).join('') + `</ul>` : '') + `<h3>${s.govs}</h3>` + (st.mode === 'china' ? `<p class="rockey"><i></i>${s.rocKey}</p>` : '') +
      `<ul class="govs">` + govs.map(g => `<li class="${g.roc ? 'roc' : ''}" data-gid="${g.id}">★ ${g.n[col] || g.n[0]}</li>`).join('') + `</ul>`);
    setHidden(box, false);
    bindLegendToggle(box);
    box.querySelectorAll('li[data-gid]').forEach(li => li.onclick = () => showGov(li.dataset.gid));
  } else setHidden(box, true);
}

// fill the legend only when its content changed, keeping its scroll position (it is redrawn every frame of playback)
function put(box, html) {
  if (box._html === html) return false;
  const sc = box.scrollTop; box._html = html; box.innerHTML = html; box.scrollTop = sc;
  return true;
}
function bindLegendToggle(box) {
  if (box.classList.contains('collapsed') !== !!app.legendCollapsed) box.classList.toggle('collapsed', !!app.legendCollapsed);
  const fold = () => { app.legendCollapsed = !app.legendCollapsed; box.classList.toggle('collapsed', app.legendCollapsed); const b = box.querySelector('.lfold'); if (b) b.textContent = app.legendCollapsed ? '▸' : '▾'; if (!app.legendCollapsed) box.scrollTop = 0; };
  box.querySelectorAll('h3').forEach(h => { h.onclick = () => { if (!app.legendDragged) fold(); }; });
  if (!box.querySelector('.lgrip')) {
    // its own row of handles, rebuilt with the legend: drag (⠿) and fold (▾ / ▸)
    box.insertAdjacentHTML('afterbegin', `<div class="lbar"><span class="lgrip" title="${esc(t(st.lang).legendDrag)}">⠿</span><button class="lfold" type="button" title="${esc(t(st.lang).legendFold)}">${app.legendCollapsed ? '▸' : '▾'}</button></div>`);
    box.querySelector('.lfold').onclick = e => { e.stopPropagation(); fold(); };
  }
}
// The map's other panels (the height bands' key, the water and power panel) get the legend's handles too: drag (⠿)
// and fold (▾ / ▸; folded, only the heading stays). Called after each rebuild of a panel's content; the place and
// the fold are kept for the visit (the fold also across visits).
function floatPanel(box, key) {
  // folded at first on a phone (the map comes first there), open elsewhere; then as the reader left it
  const saved = safeGet('fold.' + key), phone = matchMedia('(max-width: 720px)').matches;
  const P = panels[key] ||= { pos: null, folded: saved == null ? phone : saved === '1', bound: false };
  const head = [...box.children].find(c => !c.classList.contains('lbar'));
  if (head) head.classList.add('phead');
  if (!box.querySelector(':scope > .lbar')) {
    box.insertAdjacentHTML('afterbegin', `<div class="lbar"><span class="lgrip" title="${esc(t(st.lang).legendDrag)}">⠿</span><button class="lfold" type="button" title="${esc(t(st.lang).legendFold)}"></button></div>`);
    box.querySelector('.lfold').onclick = e => { e.stopPropagation(); P.folded = !P.folded; safeSet('fold.' + key, P.folded ? '1' : '0'); floatPanel(box, key); };
  }
  box.classList.add('fpanel'); box.classList.toggle('folded', P.folded);
  box.querySelector('.lfold').textContent = P.folded ? '▸' : '▾';
  if (P.pos) Object.assign(box.style, { left: P.pos[0] + 'px', top: P.pos[1] + 'px', bottom: 'auto', right: 'auto' });
  if (P.bound) return;
  P.bound = true;
  const stage = $('#stage'); let d = null;
  box.addEventListener('pointerdown', e => {
    if (!e.target.closest(e.pointerType === 'touch' ? '.lgrip' : '.lbar, .phead') || e.target.closest('.lfold') || e.button !== 0) return;
    const r = box.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    d = { x: e.clientX, y: e.clientY, l: r.left - sr.left, t: r.top - sr.top, moved: false }; box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', e => {
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    d.moved = true;
    const sr = stage.getBoundingClientRect(), r = box.getBoundingClientRect();
    P.pos = [Math.max(0, Math.min(sr.width - r.width, d.l + dx)), Math.max(0, Math.min(sr.height - 30, d.t + dy))];
    Object.assign(box.style, { left: P.pos[0] + 'px', top: P.pos[1] + 'px', bottom: 'auto', right: 'auto' });
  });
  const up = () => { if (d?.moved) { P.dragged = true; setTimeout(() => { P.dragged = false; }, 0); } d = null; };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  // a short click on the heading folds it, as the legend's (not the click that ends a drag)
  box.addEventListener('click', e => { if (e.target.closest('.phead') && !e.target.closest('a, button') && !P.dragged) box.querySelector('.lfold').click(); });
}
// The legend can be moved: drag it by its handle bar or its headings (a short click on a heading still folds it).
// Its place is kept for the visit, within the map.
function legendDrag() {
  const box = $('#legend'), stage = $('#stage');
  let d = null;
  box.addEventListener('pointerdown', e => {
    // on touch screens only the handle (⠿) drags: a heading is for tapping, and the list for scrolling
    if (!e.target.closest(e.pointerType === 'touch' ? '.lgrip' : '.lbar, h3') || e.target.closest('.lfold') || e.button !== 0) return;
    const r = box.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    d = { x: e.clientX, y: e.clientY, l: r.left - sr.left, t: r.top - sr.top, moved: false };
    app.legendDragged = false; box.setPointerCapture(e.pointerId);
  });
  box.addEventListener('pointermove', e => {
    if (!d) return;
    const dx = e.clientX - d.x, dy = e.clientY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) < 5) return;
    d.moved = true; app.legendDragged = true;
    const sr = stage.getBoundingClientRect(), r = box.getBoundingClientRect();
    const l = Math.max(0, Math.min(sr.width - r.width, d.l + dx)), tp = Math.max(0, Math.min(sr.height - 30, d.t + dy));
    Object.assign(box.style, { left: l + 'px', top: tp + 'px', bottom: 'auto', right: 'auto' });
    app.legendPos = [l, tp];
  });
  const up = () => { if (!d) return; d = null; setTimeout(() => { app.legendDragged = false; }, 0); };
  box.addEventListener('pointerup', up); box.addEventListener('pointercancel', up);
  // keep a moved legend inside the map when the window shrinks
  new ResizeObserver(() => {
    if (!app.legendPos) return;
    const sr = stage.getBoundingClientRect(), r = box.getBoundingClientRect();
    Object.assign(box.style, { left: Math.max(0, Math.min(sr.width - r.width, app.legendPos[0])) + 'px', top: Math.max(0, Math.min(sr.height - 30, app.legendPos[1])) + 'px' });
  }).observe(stage);
}

// China's history follows its terrain (the Tibetan plateau, the Hexi corridor, the Sichuan basin, the Yangtze), so
// these modes open on the shaded-relief base map unless the reader picked a base map; leaving them puts back the plain
// one that was swapped out
async function autoTerrain(mode) {
  if (app.baseChosen) return;
  const want = TERRAIN_MODES.includes(mode) ? 'physical' : app.baseAuto ? 'plain' : null;
  if (!want || want === st.basemap) return;
  app.baseAuto = want === 'physical';
  st.basemap = want; $('#base').value = want;
  // lighter colours so the relief shows through, unless the reader set the strength themselves
  if (!safeGet('density')) { st.density = want === 'physical' ? 0.55 : 0.85; $('#density').value = st.density; }
  if (want === 'physical') { await loadPhysical(); if (currentView().k >= 3) loadPhysicalFull().then(c => { if (c) redraw(); }); }
  document.body.dataset.base = st.basemap;
  app.globe?.applyBasemap(); projTags?.();
}
async function setMode(mode) {
  if (!REGIONS.includes(mode)) await loadWorldEv();
  // the timeline stops while the new mode loads, then carries on if it was playing (the music never stops)
  const wasPlaying = st.playing;
  if (wasPlaying) { st.playing = false; cancelAnimationFrame(rafId); }
  const prev = st.mode;
  if (isChina()) st.cmBy[prev] = st.cm;
  st.mode = mode;
  if (st.projection === 'schematic' && mode !== 'internet') { setProjection('equirect').then(fillProjections); }   // the cable diagram belongs to the internet mode only
  else if (THEMES.includes(mode) || mode === 'internet') fillProjections();
  document.body.dataset.mode = mode; document.body.dataset.water = isWater(mode) ? '1' : ''; reservoirTimer(mode === 'reservoir');
  updateSeo();
  cardOffsets.clear(); closedCards.clear(); setPick(null); setPickLine(null);                                 // cards moved by hand go back to their own places
  st.transition = 'jump';
  st.selected = null; app.selectedProv = null; hideInfo();
  if (app.pin && (REGIONS.includes(mode) || REGIONS.includes(prev))) unpin();   // regional maps don't share borders
  $('#relLabelsBox').hidden = mode !== 'religion';
  $('#l-labels').textContent = mode === 'religion' ? t(st.lang).labelsRel : t(st.lang).labels;
  if (mode === 'religion') await loadReligions();
  if (mode === 'regime') await loadRegimes();
  if (mode === 'art') { await loadArt(); loadWorks().then(() => redraw()); }
  modeMusic(mode, prev);
  await autoTerrain(mode);
  if (THEMES.includes(mode)) { await loadTheme(mode); if (themeOf(mode).pictures) loadWorks(mode).then(() => redraw()); }
  ensureCapitals();
  $('#layerBox').hidden = !LAYERED.includes(mode); $('#overseasBox').hidden = mode !== 'japan'; $('#toWorld').hidden = !REGIONS.includes(mode); syncModeBtn(); syncCmpBtn(); syncMarkMenu();
  if (REGIONS.includes(mode)) {
    $('#busy').hidden = false; await loadRegion(mode); $('#busy').hidden = true; syncMarkMenu();
    st.cm = st.cmBy[mode] ?? (REGION_FIRST[mode] ? monthOf(reg(), ...REGION_FIRST[mode].split('-').map(Number)) : 0);
    if (prev !== mode) {
      let v = { ...REGION_VIEW[mode] };
      if (st.projection === 'globe') v.k *= mode === 'taiwan' ? 0.5 : 0.7;
      v = fitView(v);
      if (st.projection === 'globe') app.globe?.setCenter(v); else app.flat.setCenter(v);
    }
    buildTicks(); drawSpark();
    await setMonth(st.cm);
    startEvents();
    ensureEcon(); ensureGrid();
  } else {
    if (REGIONS.includes(prev)) {
      st.year = Math.min(store.meta.to, regionYearMonth(store.regions[prev], st.cmBy[prev] ?? 0)[0]);
      const v = { lon: 60, lat: 25, k: 1 };
      if (st.projection === 'globe') app.globe?.setCenter(v); else app.flat.setCenter(v);
    }
    applySeg();
    st.year = Math.max(minYear(), Math.min(st.year, maxYear()));
    // the reservoir mode: today's Taiwan, with the readings fetched live
    if (isWater(mode)) { st.year = maxYear(); let v = waterView(mode); if (st.projection === 'globe') v.k *= 0.5; v = fitView(v); if (st.projection === 'globe') app.globe?.setCenter(v); else app.flat.setCenter(v); if (mode === 'reservoir') { loadReservoirs(); loadSupply(); } ensureEcon(); ensureGrid(); ensureFlood(); }
    buildTicks(); drawSpark();
    await setYear(st.year);
  }
  if (st.relief) app.globe?.applyBasemap();
  buildEvTable(); syncResPanel();
  app.globe?.update(true);
  writeHash();
  if (wasPlaying && !st.playing) { st.playing = true; lastT = performance.now(); rafId = requestAnimationFrame(tick); }
}

function buildTicks() {
  const ticks = isChina()
    ? REGION_TICKS[st.mode].map(y => ({ y, pos: monthOf(reg(), y) / (reg().months - 1) }))
    : (themeSeg() ? themeSeg().slice(0, -1).map(s => s[0]) : TICKS).map(y => ({ y, pos: yearToPos(y) }));
  $('#ticks').innerHTML = ticks.map(k => `<span style="left:${k.pos * 100}%" data-y="${k.y}" data-pos="${k.pos}"></span>`).join('');
  buildEventMarks();
}
// key events on the timeline: a thin mark (or a band for long events); hover for the name, click to jump
function buildEventMarks() {
  const box = $('#evmarks');
  box.hidden = !st.events;
  app.eventMarks = [];
  if (!st.events) { box.innerHTML = ''; return; }
  const col = st.langInfo.col;
  let marks;
  if (isChina()) {
    const c = reg();
    marks = c.events.map(e => { const [y, mo] = regionYearMonth(c, e.m); return { ...e, regional: true, a: e.m / (c.months - 1), b: e.m / (c.months - 1), n: e.n, when: t(st.lang).ym(y, mo) }; });
  } else {
    marks = evList().map(e => ({ ...e, a: yearToPos(e.y), b: yearToPos(e.e ?? e.y),
      when: formatYear(st.lang, e.y) + (e.e ? ' – ' + formatYear(st.lang, e.e) : '') }));
  }
  // an event dated before the timeline starts (or after it ends) sits at its edge, not outside the track over the
  // play buttons; its card still gives its own date
  for (const m of marks) { m.a = Math.min(1, Math.max(0, m.a)); m.b = Math.min(1, Math.max(m.a, m.b)); }
  app.eventMarks = marks;
  box.innerHTML = marks.map((m, i) => `<i class="${m.big ? 'big' : ''}${m.k ? ' work' : ''}" style="left:${m.a * 100}%;width:calc(${(m.b - m.a) * 100}% + 3px)${m.k ? ';background:' + WORK_COLOR[m.k] : ''}" data-ev="${i}"></i>`).join('');
  // hovering the timeline previews the nearest event (within a few pixels) with its picture
  // the whole track (slider and marks) previews; the marks themselves are thin
  const track = box.parentElement;
  track.onpointermove = e => {
    if (e.pointerType !== 'mouse' || e.buttons) return hoverEvent(null);
    const r = box.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, tol = 14 / r.width;
    let best = null, bd = tol;
    for (const m of app.eventMarks) { const d = x < m.a ? m.a - x : x > m.b ? x - m.b : 0; if (d <= bd) { bd = d; best = m; } }
    hoverEvent(best, best?.when, e, true);
  };
  track.onpointerleave = () => hoverEvent(null);
}
// a small card with the event's name and picture that follows the mouse
function hoverEvent(ev, when, e, above) {
  const card = $('#evHover');
  if (!ev) { card.hidden = true; app.hoverKey = null; return; }
  const col = st.langInfo.col, key = eventKey(ev, st.lang);
  if (key !== app.hoverKey) {
    app.hoverKey = key;
    card.innerHTML = `<div class="pic"></div><div class="cap"><small>${esc(when || '')}</small>${esc(workName(ev, col))}</div>`;
    card.classList.remove('haspic');
    eventInfo(ev, st.lang, col).then(info => {
      if (app.hoverKey !== key || !info?.thumb || !st.pics) return;
      const img = new Image(); img.alt = '';
      img.onload = () => { if (app.hoverKey !== key) return; card.querySelector('.pic').append(img); card.classList.add('haspic'); place(); };
      img.src = info.thumb;
    });
  }
  card.hidden = false;
  app.hoverXY = [e.clientX, e.clientY, above];
  const place = () => {
    const [x, y, up] = app.hoverXY, w = card.offsetWidth, h = card.offsetHeight;
    const left = Math.max(6, Math.min(innerWidth - w - 6, x + (up ? -w / 2 : 16)));
    const top = up ? Math.max(6, y - h - 16) : Math.max(6, Math.min(innerHeight - h - 6, y + 16));
    card.style.left = left + 'px'; card.style.top = top + 'px';
  };
  place();
}

// a country's first events usually fall on the very month its timeline starts, and at a country's playing speed
// (months per second) they were gone before they could be seen: at the start the timeline first stays a moment
// on them (their places and pictures already on the map), then moves on
function regionStart() { return REGION_FIRST[st.mode] ? monthOf(reg(), ...REGION_FIRST[st.mode].split('-').map(Number)) : 0; }
function startEvents() {
  app.lead = 0;
  if (!isChina() || st.cm !== regionStart()) return false;
  if (!(reg()?.events || []).some(e => e.m <= st.cm && st.cm - e.m <= 24)) return false;
  app.dotPrev = st.cm - 25; app.dotMode = st.mode; eventPlaces();   // their places and pictures
  app.lead = LEAD;
  return true;
}
function setDir(d) {
  st.dir = d; app.lead = 0;
  $('#start').classList.toggle('on', d < 0);
  $('#start').title = d < 0 ? t(st.lang).playFwd : t(st.lang).playRev;
}
function play() {
  if (st.playing) return;
  if (st.dir < 0) { if (st.pos <= 0) setPos(1); }
  else if (st.pos >= 1) { setPos(0); if (isChina()) { st.cm = 0; startEvents(); } }
  else if (isChina() && st.cm === regionStart() && !app.lead) startEvents();
  st.playing = true; busy = false; lastT = performance.now();
  setPulsesPaused(false);
  if (pulsesActive()) dotLoop();                        // the pictures still on the map start ageing (and their rings spreading) again
  if (!$('#evPop').hidden && !$('#evPop').classList.contains('fade')) { clearTimeout(app.popT); app.popT = setTimeout(() => $('#evPop').classList.add('fade'), 4500); }
  $('#play').classList.add('on'); $('#play').title = t(st.lang).pause;
  music.play();
  rafId = requestAnimationFrame(tick);
}
function syncDistort() {
  const box = $('#distortBox');
  box.hidden = !st.distort || st.projection === 'globe';
  $('#distortStr').value = String(app.distortStrength(st.projection));
  $('#t-distort').closest('label').title = t(st.lang).distortTip;
}
// free-movement lock for maps that can be turned in every direction
// the 標記 menu: general markers, then the switches that belong to the current mode (hidden elsewhere)
// world capitals come from Wikidata the first time a world map with capitals is shown
function ensureCapitals() {
  if (capitalsReady() || REGIONS.includes(st.mode) || !store.polities) return;   // a small bundled file; also used by pinned cards
  loadCapitals(store.polities.map(r => r[10]).filter(Boolean)).then(() => redraw());
}
// a capital that appears while the timeline moves shows a picture of the city for a few seconds; when the
// capital goes, its picture goes with it at once
function capitalPictures(F) {
  const now = new Map();
  for (const m of F.markers || []) if (m.kind === 'cap' || m.kind === 'gov') now.set(m.kind + ':' + m.id + ':' + (m.cap || m.lon + ',' + m.lat), m);
  const prev = app.capPrev, mode = app.capMode; app.capPrev = now; app.capMode = st.mode;
  if (!prev || mode !== st.mode) return;
  for (const k of prev.keys()) if (!now.has(k)) removePulse('cap:' + k);
  if (!st.capitals || !st.evDots || !st.pics) return;
  // only capital cities get a picture: a seat of government (★ in the regional modes) is named after the
  // government, whose Wikipedia picture is an emblem or flag rather than the place
  const fresh = [...now.entries()].filter(([k, m]) => !prev.has(k) && m.kind === 'cap');
  if (!fresh.length || fresh.length > 8) return;              // a big jump: no flood of pictures
  const col = st.langInfo.col;
  for (const [k, m] of fresh.slice(0, 3)) {
    const key = 'cap:' + k, name = (m.text[col] || m.text[0] || '').split(/[（(]/)[0];
    addPulse({ key, cap: true, lon: m.lon, lat: m.lat, name: '', polity: m.id }); dotLoop();
    if (!st.pics) { /* pictures off */ }
    else if (m.img) cityThumb(m.img).then(t => t && st.pics && setPulseThumb(key, t.url, redraw, t.credit));
    else eventInfo({ n: [name, name, name, name] }, st.lang, col).then(i => i?.thumb && st.pics && setPulseThumb(key, i.thumb, redraw, [i.author, i.lic].filter(Boolean).join(' · ')));
  }
}
// the display options that do nothing in this mode or projection are hidden (the setting itself is kept):
// - country names, and the two options that adjust them: the reservoir mode draws none, nor do the themed modes
//   (they name languages, cables, works … instead); the two follow the names switch;
// - today's borders: the country modes and the reservoir mode are drawn with their own borders already;
// - borders, the disputed-areas view and the transitions: the reservoir mode is today's plain base map, no years;
// - the graticule and the height bands: drawn on the flat maps only
function closeModeMenu() { $('#modeMenu').hidden = true; $('#modeBtn').setAttribute('aria-expanded', 'false'); }
function modeLabel(m, s = t(st.lang)) { return (FLAG[m] ? FLAG[m] + ' ' : '') + s.modes[m]; }
// a water and power mode's name carries the newest month its statistics describe (asof.gen.js; Taiwan's live reservoirs aside)
function childLabel(m, s = t(st.lang)) { const n = s.modeChild?.[m] || s.modes[m], d = ASOF[m]; return d ? (st.lang === 'en' ? `${n} (${d})` : `${n}（${d}）`) : n; }
function syncModeBtn() {
  const s = t(st.lang), p = CHILD_OF[st.mode];
  $('#modeBtn').textContent = p ? (FLAG[p] ? FLAG[p] + ' ' : '') + childLabel(st.mode, s) : modeLabel(st.mode, s);   // a country's water and power mode: its flag and the date are enough
  $('#modeMenu').querySelectorAll('.cur').forEach(x => x.classList.remove('cur'));
  $('#modeMenu').querySelectorAll(`[data-m="${st.mode}"]`).forEach(b => { for (let li = b.closest('li'); li; li = li.parentElement.closest('li')) li.classList.add('cur'); });
}
// the menu opens at the current mode's group (and, for a topic of a country, at the country)
function openCurrentMode() {
  const M = $('#modeMenu'); M.querySelectorAll('li.open').forEach(x => x.classList.remove('open'));
  M.querySelectorAll('li.cur').forEach(li => { if (li.querySelector(':scope > ul')) li.classList.add('open'); });
}
function buildModeMenu(s, hidden) {
  const esc2 = x => String(x).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const item = m => {
    const kids = (MODE_CHILDREN[m] || []).filter(c => MODES.includes(c));
    const btn = `<button type="button" role="menuitem" data-m="${m}">${esc2(modeLabel(m, s))}</button>`;
    if (!kids.length) return `<li>${btn}</li>`;
    return `<li class="has">${btn}<button type="button" class="arrow" data-open aria-label="${esc2(s.modes[m])}">▸</button><ul>${kids.map(c => `<li><button type="button" role="menuitem" data-m="${c}">${esc2(childLabel(c, s))}</button></li>`).join('')}</ul></li>`;
  };
  const group = (name, list) => `<li class="grp"><button type="button" data-open>${esc2(name)}<span>▸</span></button><ul>${list.map(item).join('')}</ul></li>`;
  const world = MODES.filter(m => !REGIONS.includes(m) && !CHILD_OF[m] && !hidden(m));
  $('#modeMenu').innerHTML = `<ul>${group(s.modeGroups[0], world)}<li class="head">${esc2(s.modeRegions || '')}</li>`
    + CONTINENTS.map((list, i) => group(s.modeGroups[i + 1].replace(/^[^・·]*[・·]\s*/, ''), MODES.filter(m => REGIONS.includes(m) && list.includes(m) && !CHILD_OF[m]))).join('') + '</ul>';
  syncModeBtn();
}
function syncShowOpts() {
  const res = isWater(st.mode), names = !res && !THEMES.includes(st.mode), globe = st.projection === 'globe';
  const hide = (id, h) => { const l = $(id)?.closest('label'); if (l) l.hidden = h; };
  hide('#t-labels', !names); hide('#t-labelsIn', !names || !st.labels); hide('#t-minFont', !names || !st.labels);
  hide('#t-modern', res || REGIONS.includes(st.mode));
  hide('#t-borders', res); hide('#t-animate', res); hide('#pov', res || REGIONS.includes(st.mode) || isChina());
  hide('#t-graticule', globe); hide('#t-hypso', globe);
  // the cable diagram (schematic.js) has no map: everything about the map, its countries and its places goes
  const sch = st.projection === 'schematic';
  // (options other code shows or hides: only hidden here, in the diagram)
  if (sch) for (const id of ['#pov', '#t-labels', '#t-labelsIn', '#t-minFont', '#t-borders', '#t-graticule', '#t-modern', '#t-distort', '#t-twCompare', '#t-hypso', '#t-animate']) hide(id, true);
  if (sch) for (const id of ['#distortBox', '#bearingBox', '#cmpBtn', '#hypsoLegend']) { const el = $(id); if (el) el.hidden = true; }
  // (options only this hides: back on outside the diagram)
  for (const id of ['#t-rivers', '#t-relief', '#t-capitals', '#t-evDots', '#t-events', '#t-pics', '#base', '#density']) hide(id, sch);
  hide('#picSize', sch || !st.pics);
  for (const id of ['#t-worldEv', '#t-minorEv', '#t-thAreas', '#t-thFood', '#t-thMarks', '#t-thPoints']) { const l = $(id)?.closest('label'); if (l) l.hidden = sch || !l.dataset.modes.split(' ').includes(st.mode); }
  { const l = $('#t-cableBU')?.closest('label'); if (l) l.hidden = !sch || st.mode !== 'internet'; }   // the branching units: a switch of the diagram only
  const steam = $('#cableStyle')?.querySelector('option[value="steam"]'); if (steam) steam.hidden = sch;
  if (sch && st.cableStyle === 'steam') { st.cableStyle = 'shade'; $('#cableStyle').value = 'shade'; }
  $('#projTags') && ($('#projTags').hidden = sch);
  document.body.dataset.schem = sch ? '1' : '';
}
function syncMarkMenu() {
  syncShowOpts();
  const s = t(st.lang); let any = false;
  // a water and power mode lists its switches as water, then power: the grid's two go under power there (and back
  // under 水利與電網 in the country modes)
  { const g = $('#lc-grid').closest('label'), sb = $('#lc-subs').closest('label'), after = isWater(st.mode) ? $('#lc-retired').closest('label') : $('#lc-dams').closest('label');
    if (after.nextElementSibling !== g) { after.after(g); g.after(sb); } }
  $('#l-secWater').textContent = s.secWater; $('#l-secPower').textContent = s.secPower;
  const schOff = new Set(['t-cableAll', 't-worldEv', 't-minorEv', 't-thAreas', 't-thFood', 't-thMarks', 't-thPoints']);
  for (const el of $('#modeMarks').querySelectorAll('[data-modes]')) { const on = el.dataset.modes.split(' ').includes(st.mode); el.hidden = !on || (st.projection === 'schematic' && schOff.has(el.querySelector('input')?.id)) || (el.querySelector('input')?.id === 't-cableBU' && st.projection !== 'schematic') || (el.querySelector('input')?.id === 'lc-adminNames' && !st.admin); any ||= on; }
  $('#t-worldEv').checked = worldEvOn();
  $('#modeMarks').hidden = !any;
  $('#l-markMode').textContent = s.markMode(s.modes[st.mode] || '');
  const th = s.theme[st.mode];
  if (th) { $('#l-thAreas').textContent = th.areas; $('#l-thFood').textContent = th.areasFood || ''; $('#l-thMarks').textContent = th.areaMarks || ''; $('#l-thFlows').textContent = th.flows; $('#l-thPoints').textContent = th.points; }
  syncLocalLabels();
}
// the floating-country comparison is for the world modes: a country mode (and the water and power mode) leaves it
// out, turning it off if it was on
// modes that come as a pair: instead of comparing countries, a button switches to the other one at the same
// year and place (colour history ⇄ art history)
function pairOf(m) { return { color: 'art', art: 'color' }[m]; }   // (a function: it is needed before this line runs)
function syncCmpBtn() {
  const off = REGIONS.includes(st.mode) || isWater(st.mode) || st.projection === 'schematic' || !!pairOf(st.mode);   // (the cable diagram has no countries to compare)
  $('#cmpBtn').hidden = off;
  const other = pairOf(st.mode), pb = $('#pairBtn');
  pb.hidden = !other;
  if (other) { const s = t(st.lang); pb.textContent = '⇄ ' + (s.modes[other] || other); pb.title = s.pairTip?.(s.modes[other] || other) || ''; }
  if (off && st.twCompare) { const el = $('#t-twCompare'); el.checked = false; el.onchange?.(); }
}
function syncLayers() { $('#ly-control').checked = st.layers.control; $('#ly-admin').checked = st.layers.admin; $('#ov-japan').checked = !!st.overseas; }
function syncLock() {
  const f = app.flat, s = t(st.lang);
  $('#lockBtn').hidden = !f.freeCapable;
  $('#lockBtn').textContent = st.free ? '🔓' : '🔒';
  $('#lockBtn').classList.toggle('on', !!st.free);
  $('#lockBtn').title = st.free ? s.lockOn : s.lockOff;
  $('#north').hidden = !f.rotating;
}
function pause() {
  st.playing = false; cancelAnimationFrame(rafId);
  st.pausedCm = st.cm;                         // routes drawn at this month stay as they were (modes.js)
  // the pictures on the map stay while paused; the event card above the timeline fades away
  setPulsesPaused(true);
  clearTimeout(app.popT); if (!$('#evPop').hidden) app.popT = setTimeout(() => $('#evPop').classList.add('fade'), 4500);
  $('#play').classList.remove('on'); $('#play').title = t(st.lang).play;
  music.pause();                               // music follows the timeline
  redraw();                                    // stopped: routes show what happened around this month only
}
// something of the thematic mode grows during this year: a cable (g) or a disaster's range or route (grow)
function growingNow() {
  const T = themeOf(st.mode); if (!T) return false;
  const y = st.year, here = x => Math.floor(x.a) === y || (x.grow > 1 && x.a <= y && y <= x.a + x.grow + 1);
  return T.flows.some(f => (f.g != null && f.a === y) || (f.grow != null && here(f))) || T.areas.some(a => a.grow != null && here(a));
}
async function tick(now) {
  if (!st.playing) return;
  if (isChina()) st.mps = Math.max(0.5, reg().months / REGION_RUN[st.mode] * (st.speed || 1));   // months per second, for the arrows' timing
  const dt = Math.min(0.1, (now - lastT) / 1000); lastT = now;
  if (app.lead > 0 && !(isChina() && st.cm === regionStart())) app.lead = 0;   // moved away (dragged, another mode)
  if (app.lead > 0) app.lead -= dt;                    // held at a country's start, on its first events
  else if (busy && now - busySince > 3000) busy = false;   // a year that never finished loading does not stop playback
  else if (!busy) {
    st.transition = 'grow';
    st.pos = Math.max(0, Math.min(1, st.pos + st.dir * dt / (isChina() ? REGION_RUN[st.mode] : FULL_RUN) * st.speed));
    // the year is changed without holding up the next frames for long: whatever happens to it (a download cut off,
    // an error while drawing), playback goes on
    const run = async f => { busy = true; busySince = now; try { await f(); } catch (e) { console.warn(e); } finally { busy = false; } };
    if (isChina()) {
      const m = Math.round(st.pos * (reg().months - 1));
      if (m !== st.cm) await run(() => setMonth(m, true));
    } else {
      const y = posToYear(st.pos);
      st.yearF = posToYearF(st.pos) + 0.5;          // exact year (posToYear rounds), for cables laid during the year
      if (y !== st.year) await run(() => setYear(y, true));
      else if (THEMES.includes(st.mode) && growingNow()) redraw();   // a cable being laid, a disaster's range spreading
    }
    if (!st.playing) return;
    // played backwards to the start: it stops there
    if (st.dir < 0 && st.pos <= 0) { pause(); return; }
    // at the end the player stays playing (button and music) while the event pictures and the card fade away
    if (st.dir > 0 && st.pos >= 1) {
      if (!app.atEnd) { app.atEnd = true; dotLoop(); clearTimeout(app.popT); if (!$('#evPop').hidden) app.popT = setTimeout(() => $('#evPop').classList.add('fade'), 4500); }
    } else app.atEnd = false;
  }
  rafId = requestAnimationFrame(tick);
}

// ---------------------------------------------------------------- UI
function buildUI() {
  legendDrag();
  $('#lang').innerHTML = LANGS.map(l => `<option value="${l.id}">${l.label}</option>`).join('');
  $('#lang').value = st.lang;
  $('#lang').onchange = async e => { st.lang = e.target.value; st.langInfo = LANGS.find(l => l.id === st.lang); safeSet('lang', st.lang); await loadLang(st.lang); applyLang(); renderYear(); };
  $('#projBtn').onclick = e => { e.stopPropagation(); toggleProjMenu(); import('./globe.js'); };   // start fetching MapLibre while the menu is open
  $('#showBtn').onclick = e => { e.stopPropagation(); $('#showMenu').hidden = !$('#showMenu').hidden; $('#projMenu').hidden = true; $('#markMenu').hidden = true; };
  $('#showMenu').onclick = e => e.stopPropagation();
  $('#markBtn').onclick = e => {
    e.stopPropagation(); const m = $('#markMenu'); m.hidden = !m.hidden; $('#projMenu').hidden = true; $('#showMenu').hidden = true;
    // keep the menu on screen: open to the left when it would run past the right edge
    m.style.left = '0'; m.style.right = 'auto';
    if (!m.hidden && m.getBoundingClientRect().right > innerWidth - 4) { m.style.left = 'auto'; m.style.right = '0'; }
  };
  $('#markMenu').onclick = e => e.stopPropagation();
  $('#projMenu').onclick = e => e.stopPropagation();
  document.addEventListener('click', () => { $('#projMenu').hidden = true; $('#showMenu').hidden = true; $('#markMenu').hidden = true; });
  $('#relLabels').onchange = e => { st.relLabels = e.target.value; safeSet('relLabels', st.relLabels); redraw(); app.globe?.map?.triggerRepaint(); };
  $('#bearing').onchange = e => {
    st.bearing = e.target.value;
    if (st.projection === 'globe') app.globe?.setBearing(BEARINGS[st.bearing] ?? null); else app.flat.setAngle(BEARINGS[st.bearing] ?? 0);
    writeHashSoon();
  };
  app.onAngle = a => { st.bearing = a ? st.bearing : 'n'; $('#bearing').value = st.bearing; };
  $('#projBy').onchange = e => { st.projBy = e.target.value; safeSet('projBy', st.projBy); fillProjections(); };
  $('#density').value = st.density;
  $('#density').oninput = e => { st.density = +e.target.value; safeSet('density', e.target.value); app.globe?.applyBasemap(); redraw(); };
  $('#base').onchange = async e => {
    app.baseChosen = true; app.baseAuto = false;
    st.basemap = e.target.value;
    if (st.basemap === 'physical') { await loadPhysical(); if (currentView().k >= 3) loadPhysicalFull().then(c => { if (c) redraw(); }); }
    if (st.basemap === 'satellite' && st.projection !== 'globe') { app.flat.setRaster(await loadSatImage()); if (app.flat.view.k >= 2.5) loadSatRegions(); }
    document.body.dataset.base = st.basemap;
    app.globe?.applyBasemap();
    projTags(); redraw(); writeHash();
  };
  $('#pov').onchange = e => { st.pov = e.target.value; redraw(); writeHash(); };
  for (const k of ['labels', 'labelsIn', 'capitals', 'artPics', 'evDots', 'warFlows', 'thAreas', 'thFood', 'thMarks', 'thFlows', 'thPoints', 'borders', 'rivers', 'graticule', 'modern', 'distort', 'relief', 'hypso', 'twCompare', 'evTable', 'minFont', 'animate', 'events', 'worldEv', 'minorEv']) {
    const el = $('#t-' + k); el.checked = k === 'worldEv' ? worldEvOn() : !!st[k];
    el.onchange = async () => {
      st[k] = el.checked;
      if (['modern', 'minFont', 'animate', 'events', 'relief', 'hypso', 'labelsIn', 'distort', 'evTable', 'capitals', 'artPics', 'evDots', 'warFlows', 'thAreas', 'thFood', 'thMarks', 'thFlows', 'thPoints', 'worldEv', 'minorEv'].includes(k)) safeSet(k, el.checked ? '1' : '0');
      // the world's events in a global mode: timeline marks, event table, caption and places all follow
      if (k === 'worldEv') { clearPulses(); holdPulse(null); $('#evPop').hidden = true; app.popKey = null; buildTicks(); buildEvTable(); renderYear(); }
      if (k === 'distort') syncDistort();
      if (k === 'labels') syncShowOpts();
      if (k === 'capitals') ensureCapitals();
      // the mode's map pictures need the general picture switch: turning them on turns it on too
      if (k === 'artPics' && el.checked && !st.pics) { $('#t-pics').checked = true; $('#t-pics').onchange({ target: $('#t-pics') }); }
      // switching event places (or capitals) off removes the pictures already on the map at once
      if (k === 'evDots' && !el.checked) { clearPulses(); holdPulse(null); $('#evPop').hidden = true; $('#evPop').classList.remove('show'); app.popKey = null; }
      if (k === 'capitals' && !el.checked) removeCapitalPulses();
      if (k === 'evTable') buildEvTable();
      if (k === 'twCompare') {
        $('#cmpBtn').classList.toggle('on', st.twCompare); $('#cmpBtn').setAttribute('aria-pressed', st.twCompare); $('#cmpCrossBox').hidden = !st.twCompare;
        await app.compare.load(); app.compare.on = st.twCompare;
        if (st.twCompare) { const v = currentView(); app.compare.center = [v.lon, Math.max(-60, Math.min(60, v.lat))]; app.compare.infoKey = null; }
      }
      // the detailed terrain shading shows only on the physical base map: turning it on switches to that map
      if (k === 'relief' && st.relief && st.basemap !== 'physical') { const b = $('#base'); b.value = 'physical'; await b.onchange({ target: b }); }
      if (k === 'relief') { app.flat.reliefChanged(); await app.globe?.applyBasemap(); }
      if (k === 'hypso') { app.flat.hypsoChanged(); syncHypsoLegend(); projTags(); }
      if (k === 'modern' && st.modern) await loadModern();
      if (k === 'rivers' && st.rivers && currentView().k >= 4) await loadDetail(currentView());
      if (k === 'events') { buildEventMarks(); renderYear(); }
      // minor events: the country's event list, timeline marks, table, caption and places all follow
      if (k === 'minorEv') { minorEvents.on = el.checked; loadedRegions().forEach(applyMinorEvents); clearPulses(); holdPulse(null); $('#evPop').hidden = true; app.popKey = null; buildEventMarks(); buildEvTable(); renderYear(); }
      app.globe?.update(true); app.globe?.map?.triggerRepaint();
      redraw();
    };
  }
  // phones: the music controls move into the menu (the player keeps only transport, year and speed)
  { const mq = matchMedia('(max-width: 860px)');
    // phones: the music player folds into one line of the menu, and the year and speed join the transport bar
    const place = () => {
      const m = $('#music'), side = $('#timeline .side'), bar = $('#timeline .buttons');
      $('#musicFold').hidden = !mq.matches;
      (mq.matches ? $('#musicSlot') : side).appendChild(m);
      const ys = [$('#yearInput'), $('#speed').closest('label')];
      if (mq.matches) bar.append(...ys); else side.prepend(...ys);
    };
    $('#musicToggle').onclick = () => { const slot = $('#musicSlot'); slot.hidden = !slot.hidden; $('#musicToggle').classList.toggle('open', !slot.hidden); };
    place(); mq.addEventListener('change', place); }
  $('#distortStr').oninput = e => { safeSet('distort:' + st.projection, e.target.value); redraw(); };
  syncDistort();
  $('#t-distort').closest('label').hidden = true;
  $('#speed').innerHTML = SPEEDS.map(s => `<option value="${s}">${s}×</option>`).join('');
  $('#speed').value = String(st.speed);
  $('#speed').onchange = e => { st.speed = +e.target.value; safeSet('speed', e.target.value); };
  $('#play').onclick = () => (st.playing ? pause() : play());
  $('#back').onclick = () => step(-1);
  $('#fwd').onclick = () => step(1);
  // the button left of the step buttons plays the timeline backwards (pressed again: forwards); a paused timeline
  // starts playing in the chosen direction
  $('#start').onclick = () => { setDir(st.dir > 0 ? -1 : 1); if (!st.playing) play(); };
  // dragging fires many input events per frame: show only the latest position, once per frame
  let slideTo = null;
  $('#slider').addEventListener('pointerdown', () => { st.dragging = true; });
  const endDrag = () => { if (!st.dragging) return; st.dragging = false; redraw(); };
  addEventListener('pointerup', endDrag); addEventListener('pointercancel', endDrag);
  $('#slider').oninput = e => {
    st.transition = 'grow';
    const first = slideTo == null; slideTo = e.target.value / 10000;
    if (first) requestAnimationFrame(() => { const v = slideTo; slideTo = null; setPos(v); });
  };
  $('#yearInput').onchange = e => { pause(); st.transition = 'jump'; isChina() ? setMonth(monthOf(reg(), +e.target.value)) : setYear(+e.target.value); };
  $('#mode').onchange = e => { setMode(e.target.value); syncModeBtn(); };
  // the mode menu: groups (world topics, then the regions by continent) opening into their modes, and a mode with
  // topics of its own (Taiwan's water and power data) opening into those; hover or focus opens a submenu, a tap
  // on a group or an arrow opens it in place (touch screens, the narrow layout)
  $('#modeBtn').onclick = e => { e.stopPropagation(); const m = $('#modeMenu'); m.hidden = !m.hidden; $('#modeBtn').setAttribute('aria-expanded', String(!m.hidden)); if (!m.hidden) openCurrentMode(); };
  $('#modeMenu').onclick = e => {
    e.stopPropagation();
    const pick = e.target.closest('[data-m]'), open = e.target.closest('[data-open]');
    if (open) { const li = open.closest('li'); const was = li.classList.contains('open'); li.parentElement.querySelectorAll(':scope > li.open').forEach(x => x.classList.remove('open')); li.classList.toggle('open', !was); return; }
    if (pick) { closeModeMenu(); if (pick.dataset.m !== st.mode) { $('#mode').value = pick.dataset.m; setMode(pick.dataset.m); } syncModeBtn(); }
  };
  // moving onto another group closes the one opened for the current mode
  $('#modeMenu').onmouseover = e => {
    const li = e.target.closest('li'); if (!li) return;
    li.parentElement.querySelectorAll(':scope > li.open').forEach(x => x !== li && x.classList.remove('open'));
    // a submenu that would run past the window's right edge opens to the left instead
    const sub = li.querySelector(':scope > ul'); if (!sub || sub.classList.contains('flip')) return;
    requestAnimationFrame(() => { const r = sub.getBoundingClientRect(); if (r.width && r.right > document.documentElement.clientWidth - 4) sub.classList.add('flip'); });
  };
  $('#modeMenu').onkeydown = e => { if (e.key === 'Escape') { closeModeMenu(); $('#modeBtn').focus(); } };
  document.addEventListener('click', e => { if (!e.target.closest('#modePick')) closeModeMenu(); }, true);
  // regional modes: one click back to world history at the same year
  $('#toWorld').onclick = () => { $('#mode').value = 'world'; setMode('world'); };
  // hovering over a mark opens its card after a moment: a switch on the toolbar
  $('#t-dwell').checked = st.dwell;
  $('#t-dwell').onchange = e => { st.dwell = e.target.checked; safeSet('dwell', st.dwell ? '1' : '0'); };
  // floating-country comparison: a button in the top bar (the menu's checkbox stays as its state)
  $('#cmpBtn').onclick = () => { const el = $('#t-twCompare'); el.checked = !el.checked; el.onchange(); };
  app.paintAt = ll => themeOf(st.mode)?.paint ? paintAt(ll[0], ll[1]) : null;   // (only the colours on show are in the parts)
  $('#pairBtn').onclick = () => { const m = pairOf(st.mode); if (!m) return; $('#mode').value = m; setMode(m); };
  $('#t-cmpCross').checked = st.cmpCross;
  $('#t-cmpCross').onchange = e => { st.cmpCross = e.target.checked; safeSet('cmpCross', st.cmpCross ? '1' : '0'); app.compare.infoKey = null; redraw(); };
  // Japan: overseas territories on / off
  $('#ov-japan').onchange = e => { st.overseas = e.target.checked; st.transition = 'jump'; st.selected = null; hideInfo(); app.globe?.update(true); renderYear(); writeHash(); };
  for (const [el, k] of [['#lc-plants', 'plants'], ['#lc-zones', 'zones']]) {
    $(el).checked = !!st[k];
    $(el).onchange = e => { st[k] = e.target.checked; safeSet(k, st[k] ? '1' : '0'); ensureEcon(); syncFuelLegend(); syncResPanel(); app.globe?.update(true); redraw(); };
  }
  $('#lc-geo').checked = !!st.geo;
  $('#lc-geo').onchange = e => { st.geo = e.target.checked; safeSet('geo', st.geo ? '1' : '0'); loadGeo().then(() => { app.globe?.update(true); redraw(); }); };
  for (const [el, k] of [['#lc-admin', 'admin'], ['#lc-adminNames', 'adminNames'], ['#lc-res', 'resOn'], ['#lc-retired', 'retired'], ['#lc-supply', 'supply'], ['#lc-links', 'links'], ['#lc-wplants', 'wplants'], ['#lc-flood', 'flood'], ['#lc-floodPics', 'floodPics']]) {
    $(el).checked = !!st[k];
    $(el).onchange = e => { st[k] = e.target.checked; safeSet(k, st[k] ? '1' : '0'); if (st[k] && st.mode === 'reservoir') loadSupply(); if (k === 'flood' && st[k]) ensureFlood(); if (k === 'admin') { ensureAdmin(); syncMarkMenu(); } if (k === 'resOn' && st.mode !== 'reservoir') { ensureGrid(); syncGridLegend(); } if (k !== 'admin') syncResPanel(); app.globe?.update(true); redraw(); };
  }
  for (const [el, k] of [['#lc-dams', 'dams'], ['#lc-grid', 'grid'], ['#lc-subs', 'subs']]) {
    $(el).checked = !!st[k];
    $(el).onchange = e => { st[k] = e.target.checked; safeSet(k, st[k] ? '1' : '0'); ensureGrid(); syncGridLegend(); app.globe?.update(true); redraw(); };
  }
  for (const [el, k] of [['#lc-feud', 'feuds'], ['#lc-power', 'powers'], ['#lc-us', 'usForces'], ['#lc-works', 'works'], ['#lc-network', 'network'], ['#lc-backbone', 'backbone'], ['#lc-fgoCustom', 'fgoCustom']]) {
    $(el).checked = !!st[k];
    $(el).onchange = e => { st[k] = e.target.checked; safeSet(k, st[k] ? '1' : '0'); app.globe?.update(true); redraw(); };
  }
  // Taiwan: counties and cities coloured by the party of their head
  $('#ly-party').onchange = e => { st.party = e.target.checked; st.transition = 'jump'; st.selected = null; app.selectedProv = null; hideInfo(); app.globe?.update(true); renderYear(); writeHash(); };
  // Taiwan layers: control areas and/or administrative divisions (at least one stays on)
  for (const k of ['control', 'admin']) $('#ly-' + k).onchange = e => {
    st.layers[k] = e.target.checked;
    if (!st.layers.control && !st.layers.admin) st.layers[k === 'control' ? 'admin' : 'control'] = true;
    st.layer = st.layers.control ? 'control' : 'admin';
    syncLayers(); st.transition = 'jump'; st.selected = null; app.selectedProv = null; hideInfo(); app.globe?.update(true); renderYear(); writeHash();
  };
  $('#zin').onclick = () => (st.projection === 'globe' ? app.globe.zoomBy(2) : app.flat.animateZoom(2));
  $('#zout').onclick = () => (st.projection === 'globe' ? app.globe.zoomBy(0.5) : app.flat.animateZoom(0.5));
  $('#reset').onclick = () => (st.projection === 'globe' ? app.globe.reset() : app.flat.reset());
  $('#lockBtn').onclick = () => { st.free = !st.free; app.flat.setFree(st.free); syncLock(); };
  $('#north').onclick = () => (st.projection === 'globe' ? app.globe?.northUp() : app.flat.northUp());
  $('#cableW').value = st.cableW; $('#cableStyle').value = st.cableStyle;
  $('#t-cableAll').checked = st.cableAll; $('#t-cableAll').onchange = e => { st.cableAll = e.target.checked; safeSet('cableAll', st.cableAll ? '1' : '0'); renderYear(); redraw(); };
  $('#t-cableBU').checked = st.cableBU; $('#t-cableBU').onchange = e => { st.cableBU = e.target.checked; safeSet('cableBU', st.cableBU ? '1' : '0'); redraw(); };
  $('#cableW').oninput = e => { st.cableW = +e.target.value; safeSet('cableW', e.target.value); redraw(); };
  $('#cableStyle').onchange = e => { st.cableStyle = e.target.value; safeSet('cableStyle', e.target.value); redraw(); };
  $('#picSize').value = st.picSize;
  $('#picSize').oninput = e => { st.picSize = +e.target.value; safeSet('picSize', e.target.value); setPulseSize(st.picSize); syncPicSize(); redraw(); };
  setPulseSize(st.picSize); syncPicSize();
  // one switch for every picture: on the map, above the timeline, in the previews and in the cards
  $('#t-pics').checked = st.pics;
  document.documentElement.classList.toggle('nopics', !st.pics);
  $('#t-pics').onchange = e => {
    st.pics = e.target.checked; safeSet('pics', st.pics ? '1' : '0');
    $('#t-artPics').checked = st.artPics && st.pics;      // (the mode's map pictures show as off while every picture is)
    document.documentElement.classList.toggle('nopics', !st.pics);
    $('#picSize').closest('label').hidden = !st.pics;
    if (!st.pics) { clearPulses(); holdPulse(null); $('#evPop').hidden = true; $('#evPop').classList.remove('show'); app.popKey = null; hoverEvent(null); }
    app.globe?.update(true); redraw();
  };
  $('#picSize').closest('label').hidden = !st.pics;
  $('#t-artPics').checked = st.artPics && st.pics;
  // screenshot and recording (with the music)
  app.capture = new Capture({ stage: $('#stage'), music, info: () => {
    const s = t(st.lang);
    return { title: s.title, mode: $('#mode').selectedOptions[0]?.textContent || '', year: $('#yearBig').textContent, credit: s.capCredit + ' · ' + location.host + location.pathname };
  } });
  const capName = () => `atlas-${st.mode}-${($('#yearBig').textContent || '').replace(/[^\w\u3000-\u9fff-]+/g, '')}`;
  $('#shotBtn').onclick = () => app.capture.screenshot(capName()).catch(() => alert(t(st.lang).capFail));
  const recStop = () => { app.capture.stop(); $('#recBar').hidden = true; $('#recBtn').classList.remove('on'); };
  // ⏺ opens a small menu: include the music or not, then start
  $('#recMusic').checked = safeGet('recMusic') !== '0';
  $('#recMusic').onchange = e => safeSet('recMusic', e.target.checked ? '1' : '0');
  $('#recBtn').onclick = () => {
    if (app.capture.recording) return recStop();
    if (!app.capture.supported()) return alert(t(st.lang).capNoRec);
    const b = $('#recBtn'), z = $('#zoomCtl'), row = getComputedStyle(z).flexDirection === 'row';
    $('#recMenu').style.top = row ? '' : (z.offsetTop + b.offsetTop - 8) + 'px';
    $('#recMenu').hidden = !$('#recMenu').hidden;
  };
  $('#recGo').onclick = () => {
    $('#recMenu').hidden = true;
    try { app.capture.start(capName(), sec => { $('#recTime').textContent = `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`; }, $('#recMusic').checked && music.tracks.length > 0); }
    catch { return alert(t(st.lang).capFail); }
    $('#recBar').hidden = false; $('#recBtn').classList.add('on');
  };
  $('#recStop').onclick = recStop;
  $('#full').onclick = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
  $('#menuBtn').onclick = () => document.body.classList.toggle('menu-open');
  // phones: language, About and music are used rarely; they fold under one row at the end of the menu
  $('#moreBtn').onclick = () => { const on = document.body.classList.toggle('more-open'); $('#moreBtn').setAttribute('aria-expanded', on); };
  // the page itself never zooms (the map has its own zoom): iOS Safari ignores maximum-scale for pinching, so stop
  // its pinch gestures, and if the page did get zoomed (an accessibility setting, say) put it back after a moment
  for (const ev of ['gesturestart', 'gesturechange']) document.addEventListener(ev, e => { if (!e.target.closest?.('#globe')) e.preventDefault(); }, { passive: false });
  if (window.visualViewport) {
    let tm = 0;
    visualViewport.addEventListener('resize', () => {
      clearTimeout(tm);
      if (visualViewport.scale > 1.02) tm = setTimeout(() => { const m = document.querySelector('meta[name=viewport]'); const c = m.content; m.content = c + ' '; m.content = c; }, 1500);
    });
  }
  $('#aboutBtn').onclick = () => { $('#about').hidden = false; renderWikiStats(); };
  // About: close with the × (always visible), the button at the end, a click outside the card, or Esc
  const closeAbout = () => { $('#about').hidden = true; };
  $('#aboutClose').onclick = closeAbout; $('#aboutX').onclick = closeAbout;
  $('#about').onclick = e => { if (e.target === $('#about')) closeAbout(); };
  window.addEventListener('keydown', e => { if (e.key === 'Escape' && !$('#about').hidden) closeAbout(); });
  $('#musicBtn').onclick = () => { music.setEnabled(!music.enabled); if (!st.playing) music.pause(); refreshMusic(); };
  $('#trackSel').onchange = e => { music.select(+e.target.value); refreshMusic(); };
  $('#nextTrack').onclick = () => { music.next(st.mode); refreshMusic(); };
  music.onchange = () => refreshMusic();
  $('#volume').value = music.el.volume;
  $('#volume').oninput = e => music.setVolume(+e.target.value);
  // ticks under the slider
  buildTicks();
  $('#ticks').onclick = e => { const p = e.target.dataset?.pos; if (p != null) { pause(); st.transition = 'jump'; setPos(+p); } };
  // a key event: jump there and show what it was
  $('#evmarks').onclick = e => {
    const ev = app.eventMarks?.[+e.target.dataset?.ev];
    if (!ev) return;
    st.transition = 'jump'; setPos(ev.a); showEvent(ev); pulseEvent(ev);      // jumping keeps playing or paused as it was
  };
  document.addEventListener('keydown', e => {
    if (/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && e.target.type !== 'range') return;
    if (e.code === 'Space') { e.preventDefault(); st.playing ? pause() : play(); }
    if (e.key === ',' || e.key === '<') step(-1);
    if (e.key === '.' || e.key === '>') step(1);
    if (e.key === 'Escape') { st.selected = null; setPick(null); setPickLine(null); hideInfo(); redraw(); }
  });
  app.onSelect = (hit, e, byDwell = false) => {
    if (isWater(st.mode) && hit && !hit.econ && !hit.close && hit.marker?.kind !== 'flood') hit = null;   // the reservoir mode: countries are not clickable
    if (!byDwell) { dwellPaused = !!(hit && !hit.close && (hit.econ || hit.marker || hit.pulse || hit.line)); clearTimeout(dwellTimer); dwellKey = null; }
    { // a tap on the comparison label shows or hides the actual figures (touch screens have no hover)
      const c = app.compare, lb = c.labelBox, r = $('#stage').getBoundingClientRect(), x = e?.clientX - r.left, y = e?.clientY - r.top;
      if (c.on && lb && x >= lb[0] && x <= lb[2] && y >= lb[1] && y <= lb[3]) { c.showFull = !c.showFull; redraw(); return; }
    }
    if (hit?.close) { closedCards.add(hit.close); st.projection === 'globe' ? app.globe?.map?.triggerRepaint() : app.flat.request(); return; }
    // what was clicked keeps its thick outline until the next click (on empty map: nothing); a card opened by resting
    // the pointer leaves the map as it is (no redraw)
    if (!byDwell) {
      setPick(hitKey(hit)); setPickLine(hit?.line ? hit.line.kind + ':' + hit.line.id : null);
      st.projection === 'globe' ? app.globe?.update() : app.flat.request();
    }
    if (hit?.pulse) { openPulse(hit.pulse); return; }
    if (hit?.econ) { const ec = hit.econ; ec.geo ? showGeo(ec.geo) : ec.rcounty ? showRenew(ec.rcounty) : ec.oreg ? showOreg(ec.oreg) : ec.farm ? showFarm(ec.farm) : ec.plant ? showPlant(ec.plant) : ec.dam ? showDam(ec.dam) : ec.gline ? showGline(ec.gline) : ec.sub ? showSub(ec.sub) : ec.res ? showRes(ec.res) : ec.flood ? showFlood(ec.flood) : ec.town || ec.link || ec.wplant ? showSupply(ec) : showZone(ec.zone); return; }
    if (hit?.line) { if (hit.line.kind === 'station') return; if (hit.line.kind === 'work') showWork(hit.line.id); else if (hit.line.kind === 'cable') showCable(hit.line.id); else if (st.mode === 'disaster') showLang(hit.line.id); else showFlow(hit.line.id); return; }
    if (hit?.marker) { hit.marker.kind === 'gov' ? showGov(hit.marker.id) : hit.marker.kind === 'art' ? showArt(hit.marker.id) : hit.marker.kind === 'lang' || hit.marker.kind === 'langArea' ? showLang(hit.marker.id) : hit.marker.kind === 'cap' ? showCapital(hit.marker) : hit.marker.kind === 'work' ? showWork(hit.marker.id) : hit.marker.kind === 'flood' ? showFlood(floodsOf(st.mode).find(f => f.id === hit.marker.id)) : showSeat(hit.marker.id, hit.marker.kind); return; }
    app.selectedProv = null;
    if (!hit) { st.selected = null; hideInfo(); redraw(); return; }
    if (hit.prov) { st.selected = hit.polity; app.selectedProv = hit.prov; showProvince(hit.prov); }
    else if (hit.disputed) { st.selected = hit.polity; showDisputed(hit.disputed, hit.polity); }
    else { st.selected = hit.polity; showPolity(hit.polity); }
    addPinButton();
    redraw();
  };
  let hoverT = 0, hoverTrail = 0;
  // resting the pointer on a marker, a plant, a line or an event picture for a moment opens its card, as a click does
  // (mouse only; areas of a country do not, or cards would open all the time while the pointer crosses the map)
  let dwellKey = null, dwellTimer = 0, dwellShown = null;
  // after a click opens a card, resting on other things does not open theirs until the next click anywhere
  let dwellPaused = false;
  const keyOf = h => hitKey(h) || (h?.line ? 'l:' + h.line.kind + ':' + h.line.id : null);
  function dwell(hit, e) {
    const k = st.dwell && hit && e?.pointerType !== 'touch' && !dwellPaused ? keyOf(hit) : null;
    if (k === dwellKey) return;
    dwellKey = k; clearTimeout(dwellTimer);
    if (!k) { dwellShown = null; return; }
    if (k === dwellShown) return;
    dwellTimer = setTimeout(() => { if (dwellKey !== k) return; dwellShown = k; app.onSelect(hit, e, true); }, 700);
  }
  app.onHover = (hit, e) => {
    if (isWater(st.mode) && hit && !hit.econ && hit.marker?.kind !== 'flood') hit = null;
    { // the comparison label: the actual figures while the pointer is on it
      const c = app.compare, lb = c.labelBox, r = $('#stage').getBoundingClientRect();
      const over = !!(c.on && lb && e && e.clientX - r.left >= lb[0] && e.clientX - r.left <= lb[2] && e.clientY - r.top >= lb[1] && e.clientY - r.top <= lb[3]);
      if (over !== !!c.showFull) { c.showFull = over; redraw(); }
      if (over) { $('#tooltip').hidden = true; return; }        // the label itself shows the figures; no country name over it
    }
    holdPulse(hit?.pulse || null);
    // the line under the mouse is drawn thicker
    if (setHoverLine(hit?.line ? hit.line.kind + ':' + hit.line.id : null)) st.projection === 'globe' ? app.globe?.map?.triggerRepaint() : app.flat.request();
    // the water and power mode: no hover outline (the whole map, with its terrain and every name, would be redrawn
    // each time the pointer crossed something); a click still outlines what it picks. A grid line is the exception:
    // like a cable, the one under the pointer is drawn thick at once, on a layer of its own over the map, so nothing
    // else is redrawn (hoverGline)
    const quiet = isWater(st.mode);
    hoverGline(st.projection !== 'globe' && hit?.econ?.gline ? hit.econ.gline.key : null);
    if (setHover(quiet ? null : hitKey(hit))) st.projection === 'globe' ? app.globe?.update() : app.flat.request();
    const info = hit?.line ? hit.line.kind !== 'station' && (hit.line.kind !== 'flow' || !!flowOf(hit.line.id)) : hit?.marker || hit?.pulse;     // theme arrows have no panel
    dwell(info || hit?.econ ? hit : null, e);
    // at most one update every 60 ms, but the last position (where the pointer comes to rest) is never dropped
    const now = performance.now();
    clearTimeout(hoverTrail);
    if (now - hoverT < 60) { hoverTrail = setTimeout(() => app.onHover(hit, e), 70); return; }
    hoverT = now;
    const tip = $('#tooltip');
    $('#stage').style.cursor = info || hit?.econ ? 'pointer' : '';
    if (hit?.marker || hit?.pulse || hit?.line || hit?.econ) {
      const ec = hit.econ, col = st.langInfo.col, gn = x => x.n[col] || x.n[0] || x.n[1] || x.n[3];
      const ecName = ec && (ec.geo ? (ec.geo.n[col] || ec.geo.n[1]) + '（' + (GEO_KIND[ec.geo.k][3 + col] || GEO_KIND[ec.geo.k][2]) + '）' : ec.rcounty ? renewTip(ec.rcounty) : ec.oreg ? oregTip(ec.oreg) : ec.flood ? floodName(ec.flood) : ec.farm ? farmName(ec.farm) : ec.town ? ec.town.c + ec.town.t : ec.link ? ec.link.n[0] : ec.wplant ? ec.wplant.n : ec.res ? ec.res.n : ec.plant ? plantName(ec.plant.site ? ec.plant.site.parts.find(q => q.w) || ec.plant : ec.plant, col) : ec.dam ? gn(ec.dam) : ec.sub ? (gn(ec.sub) || t(st.lang).subKind) + `（${ec.sub.v} kV）` : ec.gline ? glineTip(ec.gline) : ec.zone.n[col] || ec.zone.n[0]);
      if (ec?.town || ec?.link || ec?.wplant) { tip.innerHTML = supplyHtml(ec, true); tip.hidden = false; const r = $('#stage').getBoundingClientRect(); tip.style.left = (e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; return; }
      if (ec?.res) { tip.dataset.res = ec.res.n; tip.innerHTML = resTip(ec.res); tip.hidden = false; const r = $('#stage').getBoundingClientRect(); tip.style.left = (e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px'; return; }
      tip.textContent = (ec ? ecName : hit.pulse ? hit.pulse.name || hit.pulse.title || '' : hit.line ? hit.line.name || '' : hit.marker.text[st.langInfo.col] || hit.marker.text[0]);
      tip.hidden = false;
      const r = $('#stage').getBoundingClientRect();
      tip.style.left = (e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px';
      return;
    }
    if (!hit || hit.polity == null) { tip.hidden = true; return; }
    const col = st.langInfo.col;
    let text = P.name(hit.polity, col);
    const pn = hit.prov && (hit.prov[st.lang] || hit.prov.en);      // merged areas have no single unit name
    if (pn) text = `${pn}：${text}` + (hit.sec != null ? ` ／ ${P.name(hit.sec, col)}` : '');
    if (st.mode === 'regime') text += ' · ' + regimeText(hit.polity);
    if (st.mode === 'religion') { const r = religionOf(hit.polity, st.year); text += ' · ' + (r ? store.religions[store.relIndex[r]].n[col] : t(st.lang).unknownRel); }
    if (hit.disputed) text += ' · ' + t(st.lang).disputed;
    tip.textContent = text;
    tip.hidden = false;
    const r = $('#stage').getBoundingClientRect();
    tip.style.left = (e.clientX - r.left + 14) + 'px'; tip.style.top = (e.clientY - r.top + 14) + 'px';
  };
  $('#stage').addEventListener('pointerleave', () => { $('#tooltip').hidden = true; if (setHoverLine(null) | setHover(null)) redraw(); });
  window.addEventListener('resize', drawSpark);
}

// the page's title, description and canonical address for the current mode and language (search engines read
// the page as the app draws it; link previews read the static tags in index.html)
function setHead(sel, attr, v) { const el = document.head.querySelector(sel); if (el && el.getAttribute(attr) !== v) el.setAttribute(attr, v); }
function updateSeo() {
  const SITE = 'https://ppundsh.github.io/world-history-atlas/';     // the published site (runs before module constants are set)
  const s = t(st.lang), world = st.mode === 'world', name = s.modes[st.mode] || '';
  const title = world ? `${s.title} — ${s.subtitle}` : `${name}${s.seoMap} — ${s.title}`;
  const desc = world ? s.seoDesc : isWater(st.mode) ? s.seoWater(name) : REGIONS.includes(st.mode) ? s.seoMode(name) : s.seoTheme(name);
  if (document.title !== title) document.title = title;
  setHead('meta[name="description"]', 'content', desc);
  setHead('meta[property="og:title"]', 'content', title); setHead('meta[property="og:description"]', 'content', desc);
  setHead('meta[name="twitter:title"]', 'content', title); setHead('meta[name="twitter:description"]', 'content', desc);
  const q = new URLSearchParams(); if (!world && st.mode !== 'fgo') q.set('m', st.mode); if (app.queryLang) q.set('lang', st.lang);
  const href = SITE + (q.toString() ? '?' + q : '');
  setHead('link[rel="canonical"]', 'href', href); setHead('meta[property="og:url"]', 'content', href);
  // the language versions of this mode
  for (const l of ['zh-Hant', 'zh-Hans', 'en', 'ja']) {
    const a = new URLSearchParams(); if (!world && st.mode !== 'fgo') a.set('m', st.mode); a.set('lang', l);
    setHead(`link[rel="alternate"][hreflang="${l}"]`, 'href', SITE + '?' + a);
  }
  setHead('link[rel="alternate"][hreflang="x-default"]', 'href', SITE + (!world && st.mode !== 'fgo' ? '?m=' + st.mode : ''));
}
function applyLang() {
  const s = t(st.lang);
  document.documentElement.lang = st.lang;
  updateSeo();
  $('#title').textContent = s.title;
  $('#subtitle').textContent = s.subtitle;
  for (const [id, key] of [['#l-lang', 'language'], ['#l-proj', 'projection'], ['#l-base', 'basemap'], ['#l-pov', 'pov'], ['#l-labels', 'labels'], ['#l-borders', 'borders'], ['#l-rivers', 'rivers'], ['#l-graticule', 'graticule'], ['#l-speed', 'speed'],
    ['#l-modern', 'modern'], ['#l-relief', 'reliefOpt'], ['#l-hypso', 'hypsoL'], ['#l-distort', 'distort'], ['#l-twCompare', 'twCompare'], ['#l-evTable', 'evTable'], ['#l-distortStr', 'distortStr'], ['#l-labelsIn', 'labelsIn'], ['#l-capitals', 'capitals'], ['#l-artPics', 'artPics'], ['#l-evDots', 'evDots'], ['#l-worldEv', 'worldEv'], ['#l-minorEv', 'minorEv'], ['#l-warFlows', 'warFlows'], ['#recStop', 'capStop'], ['#l-recMusic', 'capMusic'], ['#recGo', 'capGo'], ['#l-minFont', 'minFont'], ['#l-animate', 'animate'], ['#l-events', 'events'], ['#l-bearing', 'bearing'], ['#l-relLabels', 'relLabels'], ['#showBtn', 'show']]) $(id).textContent = s[key];
  syncHypsoLegend();
  $('#showBtn').textContent = s.show + ' ▾';
  $('#relLabels').innerHTML = ['religion', 'both', 'country'].map(k => `<option value="${k}">${s.relLabelOpts[k]}</option>`).join('');
  $('#relLabels').value = st.relLabels;
  $('#relLabelsBox').hidden = st.mode !== 'religion';
  $('#l-labels').textContent = st.mode === 'religion' ? s.labelsRel : s.labels;
  $('#bearing').innerHTML = ['n', 'e', 's', 'w', 'free'].map(k => `<option value="${k}" ${k === 'free' ? 'hidden' : ''}>${s.bearings[k]}</option>`).join('');
  $('#bearing').value = st.bearing;
  buildEventMarks();
  // world-wide modes, then the regional ones, in two labelled groups
  const opt = m => `<option value="${m}">${FLAG[m] ? FLAG[m] + ' ' : ''}${s.modes[m]}</option>`;
  const hidden = m => m === 'fgo' && !app.fgoOn && st.mode !== 'fgo';     // the hidden mode is listed once unlocked
  $('#mode').innerHTML = `<optgroup label="${s.modeGroups[0]}">${MODES.filter(m => !REGIONS.includes(m) && !hidden(m)).map(opt).join('')}</optgroup>`
    // regional modes, by continent
    + CONTINENTS.map((list, i) => `<optgroup label="${s.modeGroups[i + 1]}">${MODES.filter(m => REGIONS.includes(m) && list.includes(m)).map(opt).join('')}</optgroup>`).join('');
  $('#mode').value = st.mode;
  $('#l-mode').textContent = s.mode;
  buildModeMenu(s, hidden);
  syncShowOpts();
  $('#l-ly-control').textContent = s.layers.control; $('#l-ly-admin').textContent = s.layers.admin;
  $('#l-layer').textContent = s.layer;
  $('#layerBox').hidden = !LAYERED.includes(st.mode); $('#overseasBox').hidden = st.mode !== 'japan'; syncMarkMenu(); syncCmpBtn(); $('#toWorld').hidden = !REGIONS.includes(st.mode); $('#toWorld').textContent = s.toWorld; $('#toWorld').title = s.toWorldTip;
  $('#l-dwell').textContent = s.dwellL; $('#dwellBox').title = s.dwellTip;
  $('#l-overseas').textContent = s.overseas;
  syncLayers();
  $('#projBy').innerHTML = ['surface', 'prop', 'light'].map(k => `<option value="${k}">${s.cls[k]}</option>`).join('');
  $('#projBy').value = st.projBy;
  $('#l-projBy').textContent = s.cls.by;
  $('#l-density').textContent = s.density;
  fillProjections();
  $('#base').innerHTML = BASES.map(b => `<option value="${b}" ${b === 'satellite' && !satAvailable() ? `disabled title="${s.satMissing}"` : ''}>${s.base[b]}${b === 'satellite' && !satAvailable() ? ' ⓘ' : ''}</option>`).join('');
  $('#base').value = st.basemap;
  $('#pov').innerHTML = ['defacto', ...store.meta.povs].map(p => `<option value="${p}">${s.povs[p]}</option>`).join('');
  $('#pov').value = st.pov;
  $('#play').title = st.playing ? s.pause : s.play;
  $('#back').title = s.stepBack; $('#fwd').title = s.stepFwd; $('#start').title = st.dir < 0 ? s.playFwd : s.playRev;
  $('#zin').title = s.zoomIn; $('#zout').title = s.zoomOut; $('#reset').title = s.reset; $('#north').title = s.north; if (st.projection !== 'globe') syncLock(); $('#full').title = s.fullscreen;
  $('#t-twCompare').closest('label').title = s.twShapeTip + '\n' + s.twInspired;
  $('#l-cmpCross').textContent = s.cmpCrossL; $('#cmpCrossBox').title = s.cmpCrossTip;
  $('#cmpBtn').textContent = '⇄ ' + s.cmpBtn; $('#cmpBtn').title = s.twShapeTip + '\n' + s.twInspired;
  $('#capSwitch').title = s.capitalsTip; $('#t-artPics').closest('label').title = s.artPicsTip;
  $('#markBtn').textContent = s.marks + ' ▾'; $('#l-markGeneral').textContent = s.markGeneral; $('#l-picSize').textContent = s.picSize; $('#l-cableW').textContent = s.cableW; $('#l-cableStyle').textContent = s.cableStyle; $('#l-cableBU').textContent = s.cableBU; $('#l-cableAll').textContent = s.cableAll; [...$('#cableStyle').options].forEach(o => { o.textContent = s.cableStyles[o.value]; }); $('#l-pics').textContent = s.picsL;
  syncMarkMenu();
  $('#dotSwitch').title = s.evDotsTip; $('#shotBtn').title = s.capShot; $('#recBtn').title = s.capRec;
  if (app.pin) renderPin();
  $('#aboutBtn').textContent = s.about; $('#moreBtn').textContent = s.more; $('#aboutClose').textContent = s.close; $('#aboutTitle').textContent = s.about;
  // About: every data source, project, music and software with its licence (data-pipeline/credits.mjs)
  import('./credits.gen.js').then(({ CREDITS }) => { const c = st.langInfo.col;
    $('#credits').innerHTML = CREDITS.map(sec => `<h3>${esc(sec.t[c])}</h3><table class="credits">` + sec.items.map(i =>
      `<tr><td><a href="${i.url}" target="_blank" rel="noopener">${esc(i.n[c])}</a>${i.u[c] ? `<br><small>${esc(i.u[c])}</small>` : ''}</td>` +
      `<td>${i.licUrl ? `<a href="${i.licUrl}" target="_blank" rel="noopener">${esc(i.lic[c])}</a>` : esc(i.lic[c])}</td></tr>`).join('') + '</table>').join(''); });
  $('#aboutText').textContent = s.aboutText; $('#aboutPrivacy').textContent = s.aboutPrivacy;
  $('#aboutWhy').textContent = s.aboutWhy;
  $('#aboutQuoteText').textContent = s.aboutQuote;
  $('#aboutQuoteBy').textContent = s.aboutQuoteBy;
  $('#aboutHint').textContent = s.aboutHint;
  $('#countNote').textContent = s.countNote;
  if (!$('#about').hidden) renderWikiStats();
  $('#countBox').title = s.countNote;
  $('#trackInfo').textContent = music.current() ? `♪ ${music.current().title}` : '';
  refreshMusic();
  document.body.dataset.base = st.basemap;
}

function fillProjections() {
  const s = t(st.lang);
  const star = id => (PROJ_INFO[id]?.star ? '★ ' : '');
  const groups = [{ key: null, ids: ['globe', ...(st.mode === 'internet' ? ['schematic'] : [])] }, ...grouped(st.projBy).map(g => ({ key: g.key, ids: g.ids.filter(i => i !== 'globe') }))];
  $('#projMenu .plist').innerHTML = groups.map(g => (g.key ? `<h4>${s.cls[g.key]}</h4>` : '') +
    g.ids.map(i => `<button type="button" role="option" data-p="${i}" class="${i === st.projection ? 'cur' : ''}">${star(i)}${s.proj[i]}</button>`).join('')).join('');
  $('#projBtn').textContent = star(st.projection) + s.proj[st.projection];
  $('#projMenu .plist').querySelectorAll('button').forEach(b => {
    b.onmouseenter = b.onfocus = () => projDetail(b.dataset.p);
    b.onclick = () => setProjection(b.dataset.p).then(fillProjections);       // the menu stays open to compare
  });
  projDetail(st.projection);
  projTags();
}
// A toolbar menu kept inside the window: shifted sideways where it would run past an edge (the toolbar wraps on
// narrow windows, so a menu may open at the left), and no taller than the room under it (it scrolls)
function fitMenu(m) {
  m.style.transform = ''; m.style.maxHeight = '';
  if (m.hidden) return;
  const r = m.getBoundingClientRect(), W = document.documentElement.clientWidth, H = window.innerHeight;
  const dx = r.left < 6 ? 6 - r.left : r.right > W - 6 ? Math.max(6 - r.left, W - 6 - r.right) : 0;
  if (dx) m.style.transform = `translateX(${dx}px)`;
  if (r.bottom > H - 6) { m.style.maxHeight = Math.max(160, H - 6 - r.top) + 'px'; m.style.overflowY = 'auto'; }
}
for (const id of ['#showMenu', '#markMenu', '#projMenu', '#modeMenu']) { const m = $(id); if (m) new MutationObserver(() => fitMenu(m)).observe(m, { attributes: true, attributeFilter: ['hidden'] }); }
window.addEventListener('resize', () => { for (const id of ['#showMenu', '#markMenu', '#projMenu', '#modeMenu']) { const m = $(id); if (m && !m.hidden) fitMenu(m); } });
function toggleProjMenu() {
  const m = $('#projMenu');
  m.hidden = !m.hidden; $('#showMenu').hidden = true;
  if (!m.hidden) { projDetail(st.projection); m.querySelector('.cur')?.scrollIntoView({ block: 'nearest' }); }
}
// strengths, weaknesses, purpose and construction of a projection (hover in the menu)
function projDetail(id) {
  const s = t(st.lang), p = PROJ[id], info = PROJ_INFO[id], d = info?.[st.lang] || info?.en;
  if (p.schematic) { $('#projMenu .pdetail').innerHTML = `<h3>${s.proj[id]}</h3><p>${esc(s.schemDesc)}</p>`; return; }
  const tags = [s.cls[p.prop], p.light ? s.cls[p.light] : null, s.cls[p.surface]].filter(Boolean).join(' · ');
  $('#projMenu .pdetail').innerHTML = `<h3>${s.proj[id]}</h3><div class="tags">${tags}${info?.star ? ' ｜ ' + s.pinfo.star : ''}</div>` + projThumb(id) +
    (d ? `<dl><dt>${s.pinfo.use}</dt><dd>${esc(d.use)}</dd><dt>${s.pinfo.pros}</dt><dd>${esc(d.pros)}</dd><dt>${s.pinfo.cons}</dt><dd>${esc(d.cons)}</dd><dt>${s.pinfo.design}</dt><dd>${esc(d.design)}</dd></dl>` : '') +
    radarSvg(id);
}
// a small vector drawing of the whole map in this projection: sea, graticule every 30° and land (1:110m)
function projThumb(id) {
  const thumbCache = (projThumb.cache ||= new Map());      // created on first use (called while the UI is built)
  if (thumbCache.has(id)) return thumbCache.get(id);
  const p = PROJ[id], W = 240, H = 140;
  let svg = '';
  try {
    const proj = p.globe ? (PROJ.orthographic.make)().rotate([-100, -25]) : p.make();
    let outline = { type: 'Sphere' };
    if (p.lat) outline = geoGraticule().extentMajor([[-180, p.lat[0]], [180, p.lat[1]]]).outline();
    if (p.clip || p.globe) { proj.rotate([-100, -25]).clipAngle(p.clip || 90); outline = geoCircle().center([100, 25]).radius(p.clip || 90)(); }
    proj.precision(0.5).fitExtent([[4, 4], [W - 4, H - 4]], outline);
    if (p.lat) proj.clipExtent([[4, 4], [W - 4, H - 4]]);
    const path = geoPath(proj).digits(1);
    const land = store.coarse?.land;
    // the map's edge: for clipped projections the sphere as clipped (the fitting circle's own winding can turn
    // inside out); everything inside is clipped to it, so cones cut to a band of latitudes keep their fan shape
    const edge = path(p.clip || p.globe ? { type: 'Sphere' } : outline), cid = 'pt-' + id;
    svg = `<svg class="pthumb" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t(st.lang).proj[id] || id)}">
      <defs><clipPath id="${cid}"><path d="${edge}"/></clipPath></defs>
      <path d="${edge}" fill="#cfe3f3"/>
      <g clip-path="url(#${cid})"><path d="${path(geoGraticule().step([30, 30])())}" fill="none" stroke="#9db8d1" stroke-width="0.5"/>
      ${land ? `<path d="${path(land)}" fill="#e8dcc0" stroke="#a08b5c" stroke-width="0.4"/>` : ''}</g>
      <path d="${edge}" fill="none" stroke="#33506e" stroke-width="1.2"/></svg>`;
  } catch { svg = ''; }
  if (store.coarse?.land) thumbCache.set(id, svg);
  return svg;
}
// hexagon chart: this projection's distortion scores against all the others (grey)
function radarSvg(id) {
  const AXES = ['area', 'shape', 'distance', 'coverage', 'edges', 'balance'];
  const s = t(st.lang), W = 300, H = 250, cx = 150, cy = 128, R = 88;
  const pt = (k, v) => { const a = -Math.PI / 2 + k * Math.PI / 3; return [cx + Math.cos(a) * R * v, cy + Math.sin(a) * R * v]; };
  const poly = m => AXES.map((ax, k) => pt(k, Math.max(0.04, m[ax])).map(v => v.toFixed(1)).join(',')).join(' ');
  const grid = [0.25, 0.5, 0.75, 1].map(v => `<polygon points="${AXES.map((_, k) => pt(k, v).join(',')).join(' ')}" fill="none" stroke="rgba(255,255,255,.15)"/>`).join('');
  const spokes = AXES.map((_, k) => `<line x1="${cx}" y1="${cy}" x2="${pt(k, 1)[0]}" y2="${pt(k, 1)[1]}" stroke="rgba(255,255,255,.15)"/>`).join('');
  const others = Object.entries(PROJ_METRICS).filter(([k]) => k !== id).map(([, m]) => `<polygon points="${poly(m)}" fill="none" stroke="rgba(200,210,230,.18)"/>`).join('');
  const m = PROJ_METRICS[id];
  const labels = AXES.map((ax, k) => { const [x, y] = pt(k, 1.2); return `<text x="${x}" y="${y}" text-anchor="middle" dominant-baseline="middle">${s.metric[ax]}${m ? ' ' + Math.round(m[ax] * 100) : ''}</text>`; }).join('');
  return `<div class="radar"><svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="${esc(s.metricTitle)}">${grid}${spokes}${others}` +
    (m ? `<polygon points="${poly(m)}" fill="rgba(242,193,78,.35)" stroke="#f2c14e" stroke-width="2"/>` : '') + labels +
    `</svg><p>${s.metricNote}</p></div>`;
}
function projTags() {
  const s = t(st.lang), p = PROJ[st.projection];
  const tags = [s.cls[p.prop], p.light ? s.cls[p.light].replace(/（.*/, '') : null, s.cls[p.surface]].filter(Boolean);
  $('#projTags').textContent = `${s.proj[st.projection]}：${tags.join(' · ')}` + (st.basemap === 'satellite' ? ` ｜ ${s.satCredit}` : '') + reliefCredit();
}
function reliefCredit() {
  const on = st.basemap === 'physical' ? (app.reliefRegions || []).filter(r => (app.reliefIds || []).includes(r.id)) : [];
  return [...new Set(on.map(r => r.credit[st.lang] || r.credit.en))].map(c => ' ｜ ' + c).join('')   // bands and shading share one credit
    + (st.hypso ? ' ｜ ' + t(st.lang).hypsoCredit : '');
}
// the height bands' key, while they are on
function syncHypsoLegend() {
  const box = $('#hypsoLegend'); if (!box) return;
  box.hidden = !st.hypso || st.projection === 'globe'; if (box.hidden) return;
  const col = st.langInfo.col, key = st.lang;
  if (box.dataset.lang === key) return;
  box.dataset.lang = key;
  box.innerHTML = `<b>${esc(t(st.lang).hypsoL)}</b>` + BANDS.slice(1).reverse().map(b => `<span><i style="background:${b[1]}"></i>${esc(b[2 + col] || b[2])}</span>`).join('') + `<small>${esc(t(st.lang).hypsoLine)}</small>`;
  floatPanel(box, 'hypso');
}

// a mode with its own track (tracks.json "mode") switches to it; leaving it goes back to the earlier track
function modeMusic(mode, prev) {
  if (!music.tracks.length) return;
  const own = music.tracks.findIndex(t => t.mode === mode);
  if (own >= 0 && music.i !== own) { app.trackBefore = music.i; music.select(own); }
  else if (own < 0 && music.tracks[music.i]?.mode) music.select(app.trackBefore ?? music.usable(mode)[0]);
  refreshMusic();
}
function refreshMusic() {
  const s = t(st.lang);
  $('#musicBtn').classList.toggle('on', music.enabled);
  $('#musicBtn').title = s.music; $('#musicToggle').textContent = '♫ ' + s.music;
  $('#trackInfo').textContent = music.current() ? `♪ ${music.current().title} — ${music.current().credit}` : '';
  $('#trackSel').innerHTML = music.usable(st.mode).map(i => `<option value="${i}">${esc(music.tracks[i].title)}</option>`).join('');
  $('#trackSel').value = String(music.i);
  $('#trackSel').title = $('#nextTrack').title = s.track;
}

// ---------------------------------------------------------------- info panel
function spanText(id) {
  const r = P.row(id);
  return `${formatYear(st.lang, r[11])} – ${r[12] >= store.meta.to ? '' : formatYear(st.lang, r[12])}`;
}
// Wikipedia in the reader's language: through Wikidata when the polity has an item, else a title search
// (which opens the article directly when the title matches)
// the name in the original language under a card's title: the local-language article's title (w[3]), when it
// differs from the title shown
function origName(w, shown) {
  const n = w?.[3], i = n ? n.indexOf(':') : -1; if (i < 1) return '';
  const l = n.slice(0, i); if (l === wikiLang()) return '';      // the reader reads that language already
  const title = n.slice(i + 1).replace(/ \([^)]*\)$/, '');   // without a disambiguating "(…)"
  return title && title !== shown ? `<p class="origname" lang="${l}">${esc(title)}</p>` : '';
}
// the article in the local language (w[3], "pl:Tytuł", added by data-pipeline/wiki) as a link
// an entry without a Wikipedia article: its news or official source (data-pipeline/wiki/manual.tsv)
function srcLink(x) {
  if (!x?.src) return '';
  let host = x.src; try { host = new URL(x.src).hostname.replace(/^www\./, ''); } catch { /* as is */ }
  return `${t(st.lang).srcL}：<a href="${esc(x.src)}" target="_blank" rel="noopener">${esc(host)}</a>`;
}
// About: how the data uses Wikipedia, for the current mode and the whole site (public/data/wikistats.json,
// made by data-pipeline/wiki/wiki-stats.mjs): entries with articles, links per language, local-language articles
let wikiStats = null;
function renderWikiStats() {
  const box = $('#wikiStats'); if (!box) return;
  if (!wikiStats) {
    wikiStats = fetch(import.meta.env.BASE_URL + 'data/wikistats.json').then(r => r.json()).catch(() => ({}));
    wikiStats.then(d => { wikiStats = d; renderWikiStats(); }); return;
  }
  if (wikiStats instanceof Promise || !wikiStats.all) return;
  const s = t(st.lang), loc = st.lang === 'zh-Hant' ? 'zh-Hant-TW' : st.lang;
  let names; try { names = new Intl.DisplayNames([loc], { type: 'language' }); } catch { names = null; }
  const langName = c => { try { return names?.of(c) || c; } catch { return c; } };
  const nf = n => n.toLocaleString(loc);
  const bars = m => {
    const list = Object.entries(m.langs).sort((a, b) => b[1] - a[1]), top = list.slice(0, 8), rest = list.slice(8);
    if (rest.length) top.push([s.wsOther(rest.length), rest.reduce((a, [, n]) => a + n, 0), true]);
    const max = top[0]?.[1] || 1;
    return `<div class="wsbars" title="${esc(s.wsShare)}">` + top.map(([c, n, other]) => `<div class="wsrow"><span class="wsl">${esc(other ? c : langName(c))}</span>` +
      `<span class="wsb"><i style="width:${(100 * n / max).toFixed(1)}%"></i></span><span class="wsn">${nf(n)}<small>${Math.round(100 * n / m.entries)}%</small></span></div>`).join('') + '</div>';
  };
  const block = m => m && m.entries ? `<p>${esc(s.wsLine(nf(m.entries), nf(m.links), Object.keys(m.langs).length, nf(m.local)))}${m.src ? (st.lang === 'en' ? ' ' : '') + esc(s.wsSrc(nf(m.src))) : ''}</p>` + bars(m) : `<p>${esc(s.wsNone)}</p>`;
  const modeName = k => s.modes[k] || k;
  const rows = MODES.filter(k => wikiStats.modes[k]).map(k => { const m = wikiStats.modes[k];
    return `<tr${k === st.mode ? ' class="cur"' : ''}><td>${esc(modeName(k))}</td><td>${nf(m.entries)}</td><td>${nf(m.links)}</td><td>${Object.keys(m.langs).length}</td><td>${nf(m.local)}</td></tr>`; }).join('');
  box.innerHTML = `<h3>${esc(s.wsTitle)}</h3><p class="small">${esc(s.wsIntro)}</p>` +
    `<h4>${esc(s.wsMode(modeName(st.mode)))}</h4>${block(wikiStats.modes[st.mode])}<div id="wsModeSrc"></div>` +
    `<h4>${esc(s.wsAll)}</h4>${block(wikiStats.all)}` +
    `<div class="wstable"><table><thead><tr>${s.wsCols.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  // the mode's other sources (government open data and the like): the credits marked for it (data-pipeline/credits.mjs "m")
  import('./credits.gen.js').then(({ CREDITS }) => {
    const c = st.langInfo.col, list = CREDITS.flatMap(x => x.items).filter(i => i.m?.includes(st.mode)), el = $('#wsModeSrc');
    if (!el || !list.length) return;
    el.innerHTML = `<h5>${esc(s.wsModeSrc)}</h5><ul class="wsrc">` + list.map(i => `<li><a href="${esc(i.url)}" target="_blank" rel="noopener">${esc(i.n[c] || i.n[0])}</a>（${esc(i.lic[c] || i.lic[0])}）：${esc(i.u[c] || i.u[0])}</li>`).join('') + '</ul>';
  });
}
function nativeLink(w) {
  const n = w?.[3], i = n ? n.indexOf(':') : -1; if (i < 1) return '';
  const l = n.slice(0, i), title = n.slice(i + 1);
  if (['zh', 'en', 'ja'].includes(l)) return '';                // already among the article links
  return `<a href="https://${l}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}" target="_blank" rel="noopener" lang="${l}">${esc(title)}</a> <small>(${l})</small>`;
}
function wikiLink(qid, title, lang = st.lang) {
  const [site, host, variant] = WIKI[lang];
  return qid ? `https://www.wikidata.org/wiki/Special:GoToLinkedPage/${site}/${qid}`
    : `https://${host}.wikipedia.org/w/index.php?search=${encodeURIComponent(title)}${variant}`;
}
function fmtKm2(n) {
  const L = st.lang, s = t(L);
  let v;
  if (L === 'en') v = n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 1 : 2) + ' million' : (Math.round(n / 1000) * 1000 || Math.round(n)).toLocaleString('en');
  else v = n >= 1e4 ? Math.round(n / 1e4).toLocaleString('en') + (L === 'zh-Hant' ? ' 萬' : ' 万') : Math.round(n).toLocaleString('en');
  return s.km2(v);
}
function polityChip(id, year) {
  return `<a href="#" class="chip" data-jump="${id}" data-year="${year}"><i style="background:${P.color(id)}"></i>${esc(P.name(id, st.langInfo.col))}</a>`;
}
function polityHtml(id) {
  const s = t(st.lang), r = P.row(id), f = r[5], col = st.langInfo.col;
  const name = P.name(id, col), alt = P.alt(id, st.langInfo.altCol);
  const others = LANGS.filter(l => l.id !== st.lang).map(l => `<li><b>${l.label}</b> ${esc(P.name(id, l.col))}</li>`).join('');
  const now = (frame(st).feats || []).filter(x => x.properties.p === id).reduce((a, x) => a + x.properties.area, 0) * R2;
  const [y0, y1] = [r[11], r[12]];
  const dur = y1 >= store.meta.to ? null : y1 - y0 + 1;
  const pred = (r[17] || []).map(p => polityChip(p, y0 - 1)).join(' ');
  const succ = (r[18] || []).map(p => polityChip(p, y1 + 1)).join(' ');
  const src = r[10] ? `<a href="https://www.wikidata.org/wiki/${r[10]}" target="_blank" rel="noopener">Wikidata ${r[10]}</a> · ` : '';
  return `<h2><i style="background:${r[4]}"></i>${esc(name)}</h2>
    ${alt && alt !== name ? `<p>${s.alsoKnown}：${esc(alt)}</p>` : ''}
    <table class="facts">
      <tr><th>${s.span}</th><td>${spanText(id)}${dur ? `（${s.yrs(dur)}）` : ''}</td></tr>
      ${now ? `<tr><th>${s.area}</th><td>${fmtKm2(now)}</td></tr>` : ''}
      ${r[15] ? `<tr><th>${s.peak}</th><td>${fmtKm2(r[15])}（${formatYear(st.lang, r[16])}）</td></tr>` : ''}
      ${st.mode === 'regime' ? regimeRows(id) : ''}
      ${st.mode === 'religion' ? (() => { const c = religionOf(id, st.year); const rr = c && store.religions[store.relIndex[c]];
        return `<tr><th>${s.religion}</th><td>${rr ? `<a href="#" class="rel" data-rel="${c}">${esc(rr.n[col] || rr.n[0])}</a>` : s.unknownRel}${rr && r[14] ? `（${s.inferred}）` : ''}</td></tr>`; })() : ''}
      ${pred ? `<tr><th>${s.pred}</th><td>${pred}</td></tr>` : ''}
      ${succ ? `<tr><th>${s.succ}</th><td>${succ}</td></tr>` : ''}
    </table>
    ${f & 1 ? `<p class="note">${s.nonstate}</p>` : ''}${f & 2 ? `<p class="note">${s.unrecognized}</p>` : ''}${f & 4 ? `<p class="note">${s.review}</p>` : ''}
    <p class="links">${s.links}：<a href="${wikiLink(r[10], name)}" target="_blank" rel="noopener">${s.wiki}</a>${r[10] ? '' : ` <small>(${s.wikiSearch})</small>`}</p>
    <details><summary>${s.otherNames}</summary><ul>${others}</ul></details>
    <p class="src">${s.source}：${src}<a href="https://github.com/Seshat-Global-History-Databank/cliopatria" target="_blank" rel="noopener">Seshat Cliopatria</a> (CC BY 4.0)${String(store.polities[id][0]).startsWith('NE:') ? ' · Natural Earth' : ''}<br><small>${s.extentNote}</small></p>`;
}
// clicking a predecessor / successor jumps to the year it existed and selects it
// a religion: what it is, with a Wikipedia article
function religionHtml(code) {
  const s = t(st.lang), col = st.langInfo.col, r = store.religions?.[store.relIndex[code]];
  if (!r) return '';
  const li = { 'zh-Hant': 0, 'zh-Hans': 0, en: 1, ja: 2 }[st.lang];
  const title = r.info ? (r.info.w[li] || r.info.w[1]) : (r.n[col] || r.n[0]);
  return `<h2><i style="background:${r.color}"></i>${esc(r.n[col] || r.n[0])}</h2>
    ${r.info ? `<p class="desc">${esc(r.info.d[col] || r.info.d[0])}</p>` : ''}
    <p class="links">${ev.src && !ev.w?.slice(0, 3).some(Boolean) ? srcLink(ev) : `${s.links}：<a href="${wikiLink(null, title)}" target="_blank" rel="noopener">${s.wiki}「${esc(title)}」</a>${nativeLink(ev.w) ? ' · ' + nativeLink(ev.w) : ''}`}</p>
    <p class="src">${s.relSrc}</p>`;
}
function showReligion(code) {
  const box = $('#info');
  delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>` + religionHtml(code);
  box.hidden = false;
  box.querySelector('.x').onclick = () => hideInfo();
}
// a key event on the timeline: when, what, and where to read more
// history event table (Show menu): the events of the current mode, the latest one so far highlighted;
// clicking a row jumps there. Built on mode / language change, highlighted on every frame (cheap).
function buildEvTable() {
  const box = $('#evTable'); if (!box) return;
  box.hidden = !st.evTable;
  if (!st.evTable) return;
  const s = t(st.lang), col = st.langInfo.col;
  if (isChina() && !reg()) return;
  box.dataset.mode = st.mode + st.lang;
  if (isChina()) {
    const c = reg();
    evRows = (c.events || []).map(e => { const [y, mo] = regionYearMonth(c, e.m); return { key: e.m, when: s.ym(y, mo), name: workName(e, col), ev: { ...e, regional: true }, go: () => { st.transition = 'jump'; setMonth(e.m, false); showEvent({ ...e, when: s.ym(y, mo), regional: true }); pulseEvent({ ...e, regional: true }); } }; });
  } else {
    evRows = evList().map(e => ({ key: e.y, when: formatYear(st.lang, e.y), name: e.n[col] || e.n[0], ev: e,
      go: () => { st.transition = 'jump'; setYear(e.y); pulseEvent(e); showEvent({ ...e, when: formatYear(st.lang, e.y) + (e.e ? ' – ' + formatYear(st.lang, e.e) : '') }); } }));
  }
  box.innerHTML = `<div class="evhead"><b>${s.evTable}</b><input class="evfilter" type="search" placeholder="${esc(s.evFilter)}" value="${esc(app.evFilter || '')}"><button class="x" aria-label="close">×</button></div><ol>${evRows.map((r, i) =>
    `<li data-i="${i}"><span class="w">${esc(r.when)}</span><span class="n">${esc(r.name)}</span></li>`).join('')}</ol>`;
  box.querySelector('.x').onclick = () => { st.evTable = false; $('#t-evTable').checked = false; safeSet('evTable', '0'); box.hidden = true; };
  // filter as you type; typing "fgo" opens the Heroic Spirits mode
  const fi = box.querySelector('.evfilter');
  const filter = () => {
    const q = fi.value.trim().toLowerCase(); app.evFilter = fi.value;
    box.querySelectorAll('ol li').forEach((li, i) => { const r = evRows[i]; li.hidden = !!q && !(r.name + ' ' + r.when).toLowerCase().includes(q); });
  };
  // the Heroic Spirits mode opens as soon as its three letters are typed (no Enter needed)
  const summon = () => {
    if (fi.value.trim().toLowerCase() !== 'fgo' || st.mode === 'fgo') return false;
    fi.value = ''; app.evFilter = ''; app.fgoOn = true; applyLang(); $('#mode').value = 'fgo'; setMode('fgo');
    return true;
  };
  fi.oninput = () => { if (!summon()) filter(); };
  fi.onkeydown = e => e.stopPropagation();
  fi.onpointerdown = e => e.stopPropagation();          // typing in the box does not drag the panel
  if (app.evFilter) filter();
  box.insertAdjacentHTML('beforeend', '<div class="evgrip" aria-hidden="true"></div>');
  movableBox(box, box.querySelector('.evhead'), box.querySelector('.evgrip'), 'evBox');
  box.querySelector('ol').onclick = e => { const li = e.target.closest('li'); if (li) evRows[+li.dataset.i].go(); };
  const ol = box.querySelector('ol');
  ol.onpointermove = e => { const li = e.target.closest('li'); if (e.pointerType !== 'mouse' || !li) return hoverEvent(null); const r = evRows[+li.dataset.i]; hoverEvent(r.ev, r.when, e); };
  ol.onpointerleave = () => hoverEvent(null);
  box.dataset.cur = '';
  syncEvTable();
}
// a floating panel that can be dragged by its header and resized from its corner (mouse or touch);
// the place and size are remembered and kept inside the map area
function movableBox(box, handle, grip, store) {
  const stage = $('#stage');
  const apply = g => {
    if (!g) return;
    const W = stage.clientWidth, H = stage.clientHeight;
    const w = Math.max(200, Math.min(W - 8, g.w)), h = Math.max(140, Math.min(H - 8, g.h));
    Object.assign(box.style, { width: w + 'px', height: h + 'px', maxHeight: 'none', right: 'auto', bottom: 'auto',
      left: Math.max(4, Math.min(W - w - 4, g.l)) + 'px', top: Math.max(4, Math.min(H - h - 4, g.t)) + 'px' });
  };
  let saved = null; try { saved = JSON.parse(safeGet(store) || 'null'); } catch { /* ignore */ }
  apply(saved);
  const geom = () => ({ l: box.offsetLeft, t: box.offsetTop, w: box.offsetWidth, h: box.offsetHeight });
  const drag = (el, move) => el.addEventListener('pointerdown', e => {
    if (e.target.closest('button')) return;
    e.preventDefault(); el.setPointerCapture(e.pointerId);
    const g0 = geom(), x0 = e.clientX, y0 = e.clientY;
    const mv = ev => apply(move(g0, ev.clientX - x0, ev.clientY - y0));
    const up = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up); safeSet(store, JSON.stringify(geom())); };
    el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  });
  drag(handle, (g, dx, dy) => ({ ...g, l: g.l + dx, t: g.t + dy }));
  drag(grip, (g, dx, dy) => ({ ...g, w: g.w + dx, h: g.h + dy }));
  if (!box.dataset.fit) { box.dataset.fit = '1'; addEventListener('resize', () => { try { apply(JSON.parse(safeGet(store) || 'null')); } catch { /* ignore */ } }); }
}
function syncEvTable() {
  const box = $('#evTable'); if (!box || !st.evTable) return;
  if (box.dataset.mode !== st.mode + st.lang) return buildEvTable();
  if (!evRows.length) return;
  const now = isChina() ? st.cm : st.year;
  let cur = -1; for (let i = 0; i < evRows.length; i++) if (evRows[i].key <= now) cur = i;
  if (box.dataset.cur === String(cur)) return;
  box.dataset.cur = String(cur);
  box.querySelectorAll('li.cur, li.past').forEach(li => li.classList.remove('cur', 'past'));
  const lis = box.querySelectorAll('li');
  for (let i = 0; i < cur; i++) lis[i].classList.add('past');
  if (cur >= 0) { lis[cur].classList.add('cur'); lis[cur].scrollIntoView({ block: 'nearest' }); }
}
function showEvent(ev) {
  const s = t(st.lang), col = st.langInfo.col, box = $('#info');
  const li = { 'zh-Hant': 0, 'zh-Hans': 0, en: 1, ja: 2 }[st.lang];
  const name = ev.n[col] || ev.n[0];
  const title = ev.w?.slice(0, 3).some(Boolean) ? (ev.w[li] || ev.w[1] || ev.w[0] || ev.w[2]) : name.split(/[（(；]/)[0];
  delete box.dataset.disputed; delete box.dataset.sticky;
  box.dataset.sticky = '1';               // stays open while the timeline jumps to the event
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2>${ev.k ? `<span class="star" style="color:${WORK_COLOR[ev.k]}">${WORK_ICON[ev.k]}</span>` : ''}${esc(name)}</h2>${origName(ev.w, name)}<p class="when">${esc(ev.when)}</p>
    ${ev.d ? `<p class="desc">${esc(ev.d[col] || ev.d[0])}</p>` : ''}
    <p class="links">${s.links}：<a href="${wikiLink(null, title)}" target="_blank" rel="noopener">${s.wiki}「${esc(title)}」</a></p>
    <div class="evinfo"></div>
    <p class="src">${ev.d ? s.eventSrc : ev.regional ? s.regionEventSrc : ''}</p>`;
  box.hidden = false;
  box.querySelector('.x').onclick = () => hideInfo();
  const key = eventKey(ev, st.lang); box.dataset.ev = key;
  eventInfo(ev, st.lang, col).then(info => {
    const slot = box.querySelector('.evinfo'); if (!info || !slot || box.dataset.ev !== key) return;
    const a = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`;
    slot.innerHTML = (info.thumb && st.pics ? `<figure class="evpic"><a href="${esc(info.page)}" target="_blank" rel="noopener"><img src="${esc(info.thumb)}" alt=""></a>
        <figcaption>${s.artPhoto}：${esc(info.author || '—')} · ${esc(info.lic || '')} · ${a(info.page, 'Wikimedia Commons')}</figcaption></figure>` : '')
      + (!ev.d && info.extract ? `<p class="desc">${esc(info.extract)}</p><p class="src">${s.wikiExcerpt(a(info.url, info.title), wikiLangName(info.url))}</p>` : '');
  });
}
// the language of an excerpt's Wikipedia when it is not the reader's own (an event with no article in the
// reader's language shows the English, Chinese, Japanese or local-language one): "English", "Italian"…
function wikiLangName(url) {
  const code = /^https?:\/\/([a-z-]+)\.(?:m\.)?wikipedia\.org/.exec(url || '')?.[1];
  if (!code || code === ({ 'zh-Hant': 'zh', 'zh-Hans': 'zh' }[st.lang] || st.lang)) return '';
  try { return new Intl.DisplayNames([st.lang], { type: 'language' }).of(code) || ''; } catch { return ''; }
}
// when the timeline reaches an event (playing, stepping or dragging) that has a picture, show it for a while, then fade it out;
// the next event's picture replaces it at once
function popEvent(ev) {
  const key = eventKey(ev, st.lang), col = st.langInfo.col, box = $('#evPop');
  app.popKey = key;
  eventInfo(ev, st.lang, col).then(info => {
    if (app.popKey !== key || !info?.thumb || !st.pics) return;
    const img = new Image();
    img.onload = () => {
      if (app.popKey !== key) return;
      box.innerHTML = `<button class="x" type="button" aria-label="×">×</button><img src="${esc(info.thumb)}" alt=""><div class="cap">${esc(ev.n[col] || ev.n[0])}<small>${esc(info.author || '')}${info.lic ? ' · ' + esc(info.lic) : ''} · Wikimedia Commons</small></div>`;
      box.hidden = false; placeEvPop(); box.classList.remove('fade'); void box.offsetWidth; box.classList.add('show');
      clearTimeout(app.popT); if (st.playing) app.popT = setTimeout(() => box.classList.add('fade'), 4500);
      box.onclick = e => {
        if (e.target.closest('.x')) { box.classList.remove('show'); box.hidden = true; return; }      // the ×: close this picture
        showEvent({ ...ev, when: $('#yearBig').textContent });
      };
    };
    img.src = info.thumb;
  });
}
// the event picture sits right above the timeline's current position
function placeEvPop() {
  const box = $('#evPop'); if (box.hidden) return;
  const sl = $('#slider').getBoundingClientRect(), sr = $('#stage').getBoundingClientRect(), w = box.offsetWidth;
  const x = sl.left - sr.left + st.pos * sl.width;
  const left = Math.max(6, Math.min(sr.width - w - 6, x - w / 2));
  box.style.left = left + 'px';
  box.style.setProperty('--arrow', Math.max(10, Math.min(w - 10, x - left)) + 'px');
}
// ---------------------------------------------------------------- event places
// Moving forward along the timeline (playing, stepping or dragging) past events marks where they happened.
// Places come from the event list (regional modes, Taiwan's feuds) or from Wikipedia / Wikidata.
function eventPlaces() {
  const now = isChina() ? st.cm : st.year, prev = app.dotPrev, mode = app.dotMode;
  // pictures of events the timeline has left behind (jumped back, or far ahead) go at once, even while paused
  // "far ahead" is measured in playing time, not a fixed number of years: where the timeline is compressed (the
  // ancient eras, the Internet mode's first two thousand years) twelve years go by in a fraction of a second,
  // which made the pictures vanish at once; a picture may stay as long as its lifetime at the current speed
  const reach = isChina() ? 36 : Math.max(12, yearsPerSec(st.year) * 11);
  removePulses(p => p.when != null && (p.when > now || now - p.when > reach));
  app.dotPrev = now; app.dotMode = st.mode;
  if (mode !== st.mode) { clearPulses(); return; }
  if (!st.evDots || prev == null || now <= prev) return;
  let list;
  if (isChina()) {
    const c = reg(); if (!c) return;
    list = (c.events || []).map(e => ({ ...e, t: e.m, regional: true }));
    if (st.mode === 'taiwan' && st.feuds) list = list.concat((c.local || []).filter(x => x.kind === 'feud').map(x => ({ n: x.n, t: x.a, m: x.a, lon: x.lon, lat: x.lat, feud: true })));
  } else list = evList().map(e => ({ ...e, t: e.y }));
  const crossed = list.filter(e => e.t > prev && e.t <= now).sort((a, b) => a.t - b.t).slice(-3);
  for (const e of crossed) pulseEvent(e);
}
// mark one event's place (from its own coordinates, else Wikipedia / Wikidata), with its picture when there is one
function pulseEvent(e) {
  if (!st.evDots || e.servant) return;              // a Servant is already on the map with its portrait
  // a thematic mode's own event that is already on the map as a marker (a disaster's range with its name and
  // picture): a second card for it would only repeat it
  if (e.id != null && THEMES.includes(st.mode) && frame(st).markers?.some(m => m.id === e.id)) return;
  // …or the same thing under another id (the colour mode's 2014 event "Vantablack" and its Vantablack range):
  // same name or same Wikipedia article as an item whose marker is on the map now
  if (THEMES.includes(st.mode) && themeOf(st.mode)) {
    const T = themeOf(st.mode), names = new Set((e.n || []).filter(Boolean)), wikis = new Set((e.w || []).filter(Boolean));
    // (a shared article counts only near the marker: an event at a colour's birthplace far from its range stays)
    const near = m => e.lon == null || Math.abs(m.lon - e.lon) < 3 && Math.abs(m.lat - e.lat) < 3;
    const same = (x, m) => x && (x.n.some(n => n && names.has(n)) || near(m) && (x.w || []).some(w => w && wikis.has(w)));
    if (frame(st).markers?.some(m => same(T.areas.find(a => a.id === m.id) || T.points.find(p => p.id === m.id), m))) return;
  }
  const col = st.langInfo.col, view = REGION_VIEW[st.mode];
  const t0 = e.t ?? e.m ?? e.y, key = st.mode + ':' + t0 + ':' + e.n[0], name = (e.k ? WORK_ICON[e.k] + ' ' : '') + (e.n[col] || e.n[0]).split(/[，,；;（(]/)[0];
  const near = ll => !view || geoDistance(ll, [view.lon, view.lat]) < Math.min(1.2, 2.2 / view.k);
  const place = ll => { if (!ll || !near(ll) || !st.evDots) return false; addPulse({ key, lon: ll[0], lat: ll[1], name, ev: e, when: t0 }); dotLoop(); return true; };
  if (e.lon != null) place([e.lon, e.lat]);
  if (e.feud) return;
  eventInfo(e, st.lang, col).then(async info => {
    if (!info) return;
    if (e.lon == null) {
      const ll = info.ll || (info.qid ? await wikidataPlace(info.qid) : null);
      if (!place(ll)) return;
    }
    if (st.pics) setPulseThumb(key, info.thumb, redraw);
  });
}
function removeCapitalPulses() { removePulses(p => p.cap); }
// the regional layers' names differ by country (Taiwan's feuds are Japan's uprisings…)
function localLabel(kind) { const s = t(st.lang); return s.localBy?.[st.mode]?.[kind] || s.local[kind]; }
function syncLocalLabels() {
  const s = t(st.lang), c = REGIONS.includes(st.mode) ? store.regions?.[st.mode] : null;
  for (const k of ['feud', 'power', 'us']) { $('#l-lc-' + k).textContent = localLabel(k); $('#lc-' + k).closest('label').hidden = !(c?.local || []).some(x => x.kind === k); }
  $('#l-lc-works').textContent = t(st.lang).worksL; $('#lc-works').closest('label').hidden = !(c?.works || []).length;
  $('#l-lc-network').textContent = t(st.lang).networkL; $('#lc-network').closest('label').hidden = !(c?.works || []).some(w => (w.path || w.ln) && !BACKBONE.has(w.kind));
  $('#l-lc-backbone').textContent = t(st.lang).backboneL; $('#lc-backbone').closest('label').hidden = !(c?.works || []).some(w => (w.path || w.ln) && BACKBONE.has(w.kind));
  $('#l-lc-plants').textContent = s.plantsL; $('#l-lc-zones').textContent = s.zonesL;
  // dams and the grid (grid/index.json): left out where the mode has none (or before they are built)
  {
    const g = gridIndex?.[powerRegion()];
    $('#lc-dams').closest('label').hidden ||= !(g?.d) || isWater(st.mode) || !gridMode();
    if (isWater(st.mode) && st.mode !== 'reservoir') $('#lc-res').closest('label').hidden ||= !(g?.d);   // its reservoirs are the dams
    $('#lc-grid').closest('label').hidden ||= !(g?.l) || !gridMode();
    $('#lc-subs').closest('label').hidden ||= !(g?.s) || !gridMode();
    $('#l-markWater').hidden = isWater(st.mode) || $('#lc-dams').closest('label').hidden && $('#lc-grid').closest('label').hidden && $('#lc-subs').closest('label').hidden;
  }
  // minor events: only where the mode has some
  if (REGIONS.includes(st.mode) && store.regions?.[st.mode]) $('#t-minorEv').closest('label').hidden ||= !hasMinorEvents(st.mode);
  // power plants and zones: left out where the mode has none, or ends before the first of them opens
  if (econIndex && REGIONS.includes(st.mode)) {
    const e = econIndex[st.mode], R = store.regions?.[st.mode], end = R ? regionYearMonth(R, R.months - 1)[0] : 9999;
    $('#lc-plants').closest('label').hidden ||= !(e?.p && e.pa <= end) || !isWater(st.mode);
    $('#lc-zones').closest('label').hidden ||= !(e?.z && e.za <= end);
  }
  $('#l-lc-geo').textContent = s.geoL; $('#l-lc-admin').textContent = s.adminL; $('#l-lc-adminNames').textContent = s.adminNamesL; $('#l-lc-res').textContent = s.resL; $('#l-lc-floodPics').textContent = s.floodPicsL; $('#l-lc-retired').textContent = s.retiredL; $('#l-lc-supply').textContent = s.supplyL; $('#l-lc-links').textContent = s.linksL; $('#l-lc-flood').textContent = s.floodL; $('#l-secFlood').textContent = s.secFlood; $('#l-lc-wplants').textContent = s.wplantsL;
  $('#l-markWater').textContent = s.markWater; $('#l-lc-dams').textContent = s.damsL; $('#l-lc-grid').textContent = s.gridL; $('#l-lc-subs').textContent = s.subsL;
  syncFuelLegend(); syncGridLegend(); syncResPanel();
  $('#l-lc-fgoCustom').textContent = s.fgoCustomL; $('#lc-fgoCustom').closest('label').hidden = !themeOf('fgo')?.points?.some(p => p.custom);
  $('#l-ly-party').textContent = s.partyBy?.[st.mode]?.layer || s.partyLayer;
  $('#partyBox').hidden = !c?.party;
}
// one size for every picture: on the map, above the timeline and in the event preview
function syncPicSize() {
  const k = st.picSize / 54;
  document.documentElement.style.setProperty('--picscale', k.toFixed(2));
}
// a picture that popped up on the map: its event, or the country whose capital it is
function openPulse(p) {
  if (p.polity != null) { st.selected = p.polity; showPolity(p.polity); addPinButton(); redraw(); return; }
  const e = p.ev; if (!e) return;
  const s = t(st.lang);
  const when = e.regional ? (() => { const [y, mo] = regionYearMonth(reg(), e.m); return s.ym(y, mo); })() : formatYear(st.lang, e.y) + (e.e ? ' – ' + formatYear(st.lang, e.e) : '');
  showEvent({ ...e, when });
}
// redraw while dots are on the map, so they pulse and fade
function dotLoop() {
  if (app.dotTimer) return;
  // the dots' rings spread while the timeline plays; paused, the pictures stand still (they don't age) and the map
  // is not redrawn ten times a second for nothing, which made names and pictures flicker
  app.dotTimer = setInterval(() => { redraw(); if (!pulsesActive() || !st.playing) { clearInterval(app.dotTimer); app.dotTimer = 0; redraw(); } }, 80);
}
function currentEvent(F) {
  if (!st.events) return null;
  if (isChina()) { const e = F.event; if (!e) return null; const [y, mo] = regionYearMonth(reg(), e.m); return { ...e, regional: true, key: 'm' + e.m, when: t(st.lang).ym(y, mo) }; }
  const ev = evList().filter(e => e.y <= st.year && st.year <= Math.max(e.e ?? e.y, e.y + (st.year > 1800 ? 1 : 5))).at(-1);
  return ev ? { ...ev, key: 'y' + ev.y } : null;
}
function nextEvent() {
  if (isChina()) { const c = reg(), e = (c?.events || []).find(e => e.m > st.cm); return e ? { ...e, regional: true } : null; }
  return evList().find(e => e.y > st.year) || null;
}
function bindChips(box) {
  box.querySelectorAll('a.rel').forEach(a => a.onclick = e => { e.preventDefault(); showReligion(a.dataset.rel); });
  box.querySelectorAll('a.chip').forEach(a => a.onclick = async e => {
    e.preventDefault();
    if (isChina()) return;
    pause(); st.transition = 'jump';
    await setYear(+a.dataset.year);
    st.selected = +a.dataset.jump; showPolity(st.selected); redraw();
  });
}
// ---------------------------------------------------------------- pin a country
// Pinning keeps the country's card on screen (cards opened later appear below it) and keeps its borders and
// capital of the pinned year on the map while the years go on, to compare a historical state with what came
// after. The map itself stays free to move.
const PIN_SVG = on => `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M9.5 3h5l-.8 5.6 3.8 3.9V14H13v6.2L12 22l-1-1.8V14H6.5v-1.5l3.8-3.9z" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>`;
const whenNow = () => REGIONS.includes(st.mode) ? st.cm : st.year;
function addPinButton() {
  const box = $('#info'), id = st.selected; if (box.hidden || id == null) return;
  box.querySelector('.pinbtn')?.remove();
  const s = t(st.lang), b = document.createElement('button');
  b.className = 'pinbtn'; b.title = s.pinOn; b.setAttribute('aria-label', s.pinOn); b.innerHTML = PIN_SVG(false);
  b.onclick = () => pinCurrent();
  box.prepend(b);
}
function pinCurrent() {
  const id = st.selected, box = $('#info'); if (id == null || box.hidden) return;
  const pinName = REGIONS.includes(st.mode) ? box.querySelector('h2')?.textContent?.trim() || '' : P.name(id, st.langInfo.col);
  const F = frame(st), s = t(st.lang);
  const feats = (F.feats || []).filter(f => f.properties.p === id);
  const q = !REGIONS.includes(st.mode) && P.row(id)?.[10], c = q && capitalOf(q, st.year);
  const color = feats.length ? F.color(id) : '#c2185b';
  app.pin = { id, mode: st.mode, when: whenNow(), yearText: $('#yearBig').textContent, key: [id, st.mode, whenNow()].join(':'), feats,
    marks: c ? [{ kind: 'cap', id, cap: c.c, img: c.img, lon: c.ll[0], lat: c.ll[1], text: c.n, color, big: true, pin: true, hi: true }] : [],
    html: box.innerHTML };
  st.selected = null; app.selectedProv = null; hideInfo();
  // the floating outline becomes the pinned country
  app.compare.useShape(feats, pinName);
  renderPin(); redraw();
}
function renderPin() {
  const pin = app.pin, card = $('#pinInfo'), s = t(st.lang);
  if (!pin) { card.hidden = true; card.innerHTML = ''; placeInfo(); return; }
  card.innerHTML = pin.html;
  card.querySelector('.pinbtn')?.remove(); card.querySelector('.fitbtn')?.remove();
  const b = document.createElement('button'); b.className = 'pinbtn on'; b.title = s.pinOff; b.setAttribute('aria-label', s.pinOff); b.innerHTML = PIN_SVG(true);
  b.onclick = unpin; card.prepend(b);
  card.querySelector('.x')?.addEventListener('click', e => { e.stopImmediatePropagation(); unpin(); }, { capture: true });
  const note = document.createElement('p'); note.className = 'pinwhen'; note.textContent = s.pinnedAt(pin.yearText);
  card.querySelector('h2')?.after(note);
  bindChips(card);
  card.hidden = false; placeInfo();
}
function unpin() { app.pin = null; app.compare.useShape(null); renderPin(); redraw(); }
// the current card goes below the pinned one (desktop); on phones the pinned card is a strip at the top
function placeInfo() {
  const card = $('#pinInfo'), box = $('#info');
  if (card.hidden || matchMedia('(max-width: 860px)').matches) { box.style.top = ''; box.style.maxHeight = ''; return; }
  const top = card.offsetTop + card.offsetHeight + 10;
  box.style.top = top + 'px'; box.style.maxHeight = `calc(100% - ${top + 14}px)`;
}
new ResizeObserver(() => placeInfo()).observe($('#pinInfo'));

// ---------------------------------------------------------------- people named in a card
// Any card (events, governments, factions, countries…) gets a row of portraits of the people its text names,
// from a list of historical figures (data-pipeline/people) and their Wikipedia lead pictures (Commons only).
let peopleList = null, peopleRe = null;
function loadPeople() {
  if (peopleList) return Promise.resolve(peopleList);
  return (loadPeople.p ||= fetch(import.meta.env.BASE_URL + 'data/people.json').then(r => r.json()).then(list => {
    peopleList = list;
    const names = [];
    list.forEach((p, i) => p.m.forEach(n => names.push([n, i])));
    names.sort((a, b) => b[0].length - a[0].length);              // longest first: 英迪拉·甘地 before 甘地
    loadPeople.who = new Map(names.map(([n, i]) => [n, i]));
    const escRe = x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    peopleRe = new RegExp(names.map(([n]) => /^[\x00-\x7f]+$/.test(n) ? `\\b${escRe(n)}\\b` : escRe(n)).join('|'), 'g');
    return list;
  }).catch(() => (peopleList = [])));
}
function peopleIn(text) {
  if (!peopleRe || !text) return [];
  const seen = new Set(), out = [];
  for (const m of text.matchAll(peopleRe)) { const i = loadPeople.who.get(m[0]); if (i != null && !seen.has(i)) { seen.add(i); out.push(peopleList[i]); } }
  return out.slice(0, 8);
}
async function addPeople(box) {
  if (!st.pics) { box.querySelector(':scope > .people')?.remove(); return; }
  await loadPeople();
  const text = [...box.childNodes].filter(n => !(n.classList?.contains('people'))).map(n => n.textContent).join(' ');
  const who = peopleIn(text), key = who.map(p => p.w).join('|');
  const old = box.querySelector(':scope > .people');
  if (old?.dataset.key === key) return;
  old?.remove();
  if (!who.length) return;
  const s = t(st.lang), col = st.langInfo.col, wl = wikiLang();
  const d = document.createElement('div'); d.className = 'people'; d.dataset.key = key;
  d.innerHTML = `<h3>${esc(s.peopleH)}</h3><div class="row">${who.map((p, i) => `<a class="who" data-i="${i}" href="${esc(wl === 'en' ? 'https://en.wikipedia.org/wiki/' + encodeURIComponent(p.w.replace(/ /g, '_')) : wikiLink(null, (p.n[col] || p.n[0])))}" target="_blank" rel="noopener"><span class="ph"></span><span class="nm">${esc(p.n[col] || p.n[0])}</span></a>`).join('')}</div><p class="src">${esc(s.peopleSrc)}</p>`;
  const src = box.querySelector(':scope > p.src:last-of-type');
  src ? src.before(d) : box.append(d);
  who.forEach((p, i) => pageImage(p.w, 'en').then(im => im || pageImage(p.n[1], 'zh')).then(im => {   // Chinese article when the English one has no picture
    const a = d.querySelector(`.who[data-i="${i}"]`); if (!a || !im) return;
    a.querySelector('.ph').innerHTML = `<img src="${esc(im.thumb)}" alt="">`;
    a.title = `${p.n[col] || p.n[0]} — ${s.artPhoto}：${im.credit || '—'} · Wikimedia Commons`;
  }));
}
for (const id of ['#info', '#pinInfo']) {
  const box = $(id); let tm = 0;
  new MutationObserver(muts => {
    if (muts.every(m => [...m.addedNodes, ...m.removedNodes].every(n => n.classList?.contains('people') || n.closest?.('.people')))) return;
    clearTimeout(tm); tm = setTimeout(() => { if (!box.hidden) addPeople(box); }, 60);
  }).observe(box, { childList: true, subtree: true });
}

// a picture of the place, building, bank or currency an info panel is about (Wikipedia's lead picture, Commons only)
// title may be one title, or a list of [title, wiki language] to try in turn (a Chinese article without a picture,
// then the English one)
function addPlacePic(box, title, wl, label) {
  if (!st.pics) return;
  const tag = box.dataset.pic = Math.random().toString(36).slice(2);
  const tries = Array.isArray(title) ? title.filter(x => x[0]) : [[title, wl]];
  const first = async () => { for (const [ti, l] of tries) { const i = await pageImage(ti, l).catch(() => null); if (i) return i; } return null; };
  first().then(i => {
    if (!i || box.dataset.pic !== tag || box.hidden) return;
    box.querySelector('.placepic')?.remove();
    const d = document.createElement('div'); d.className = 'placepic'; d.innerHTML = figureHtml(i, label || t(st.lang).artPhoto, esc);
    (box.querySelector('table.facts') || box.querySelector('h2')).after(d);
  });
}
const wikiLang = () => ({ 'zh-Hant': 'zh', 'zh-Hans': 'zh', en: 'en', ja: 'ja' }[st.lang] || 'en');

function showPolity(id) {
  const box = $('#info');
  delete box.dataset.disputed; delete box.dataset.sticky;
  box.innerHTML = `<button class="x" aria-label="close" data-polity>×</button>` + polityHtml(id);
  bindChips(box);
  box.hidden = false;
  // a photograph of the country (not its capital, whose photo is on the capital's card; not a map of its
  // territory, not its flag, which is in the heading)
  const q = P.row(id)?.[10];
  // the flag in the heading, in place of the colour square (the square stays where there is no flag)
  if (q) { const ftag = box.dataset.flag = id + ':' + q; flagOf(q).then(file => file && cityThumb(file).then(tn => {
    const sq = box.querySelector('h2 > i');
    if (!tn || box.dataset.flag !== ftag || box.hidden || !sq) return;
    const im = document.createElement('img'); im.className = 'flagicon'; im.src = tn.url; im.alt = t(st.lang).flagL;
    im.title = `${t(st.lang).flagL}：${tn.credit || ''} · Wikimedia Commons`; sq.replaceWith(im);
  })); }
  // the name in its own language under the title (online: Wikidata's native label or official name)
  if (q) { const ntag = box.dataset.nat = id + ':' + q; nativeName(q).then(nn => {
    const h = box.querySelector('h2'); if (!nn || box.dataset.nat !== ntag || box.hidden || !h || box.querySelector('.origname')) return;
    if (nn[0] === h.textContent.trim()) return;
    const p = document.createElement('p'); p.className = 'origname'; p.lang = nn[1]; p.textContent = nn[0]; h.after(p);
  }); }
  if (q && st.pics) { const tag = box.dataset.pic = id + ':photo'; countryPhoto(q).then(ph => {
    if (!ph || box.dataset.pic !== tag || box.hidden) return;
    box.querySelector('.placepic')?.remove();
    const d = document.createElement('div'); d.className = 'placepic';
    d.innerHTML = figureHtml(ph, esc(t(st.lang).artPhoto), esc);
    (box.querySelector('table.facts') || box.querySelector('h2')).after(d);
  }); }
  box.querySelector('.x').onclick = () => { st.selected = null; hideInfo(); redraw(); };
  addPinButton();
}
// a capital's own card: the city, whose capital it is and since when, its picture, and links (the country's card
// is one click away)
function showCapital(m) {
  const s = t(st.lang), col = st.langInfo.col, q = P.row(m.id)?.[10];
  const cap = (q && capitalOf(q, st.year)) || { c: m.cap, img: m.img, n: m.text, a: null, b: null };
  const name = cap.n?.[col] || cap.n?.[0] || '', country = P.name(m.id, col);
  const span = cap.a != null || cap.b != null ? `${cap.a != null ? formatYear(st.lang, cap.a) : ''} – ${cap.b != null ? formatYear(st.lang, cap.b) : ''}` : '';
  const wl = wikiLang();
  const box = $('#info'); delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><span class="star" style="color:${m.color || '#b45309'}">★</span>${esc(name)}</h2>
    <p class="kind">${esc(s.capKind(country))}</p>
    <table class="facts"><tr><th>${esc(s.capCountry)}</th><td><a href="#" class="capCountry">${esc(country)}</a></td></tr>
    ${span ? `<tr><th>${esc(s.capSpan)}</th><td>${esc(span)}</td></tr>` : ''}</table>
    <p class="more">${esc(s.capMore)}<a href="https://www.wikidata.org/wiki/Special:GoToLinkedPage/${wl}wiki/${esc(cap.c)}" target="_blank" rel="noopener">${esc(s.capWiki)}</a> · <a href="https://www.wikidata.org/wiki/${esc(cap.c)}" target="_blank" rel="noopener">Wikidata ${esc(cap.c)}</a></p>
    <p class="src">${esc(s.capSrc)}</p>`;
  box.hidden = false;
  box.querySelector('.capCountry').onclick = e => { e.preventDefault(); st.selected = m.id; showPolity(m.id); redraw(); };
  box.querySelector('.x').onclick = () => hideInfo();
  if (cap.img && st.pics) { const tag = box.dataset.pic = 'cap:' + cap.c; cityThumb(cap.img).then(tn => {
    if (!tn || box.dataset.pic !== tag || box.hidden) return;
    const d = document.createElement('div'); d.className = 'placepic';
    d.innerHTML = figureHtml({ thumb: tn.url, page: 'https://commons.wikimedia.org/wiki/File:' + encodeURIComponent(cap.img), credit: tn.credit }, `★ ${esc(name)}`, esc);
    box.querySelector('table.facts').after(d);
  }); }
}
function showDisputed(d, under) {
  const s = t(st.lang), q = d.properties;
  const nm = q.names?.[st.lang] || q.names?.en || q.name;
  const note = q.note || '';
  const m = note.match(/Admin\.? by ([^;]+);? ?(?:Claimed by (.+))?/i);
  const povOwner = st.pov !== 'defacto' ? q.pov?.[st.pov] : null;
  const box = $('#info');
  box.dataset.disputed = '1';
  box.innerHTML = `<button class="x" aria-label="close" data-polity>×</button>
    <h2><i class="hatch"></i>${esc(nm)}</h2>
    <p class="note">${s.disputed}</p>
    ${under != null ? `<p>${s.administeredBy}：${esc(P.name(under, st.langInfo.col))}</p>` : ''}
    ${m?.[2] ? `<p>${s.claimedBy}：${esc(m[2])}</p>` : ''}
    ${povOwner != null ? `<p>${s.viewOf}「${s.povs[st.pov]}」：${esc(P.name(povOwner, st.langInfo.col))}</p>` : ''}
    <p class="src">${esc(note)} · Natural Earth</p>
    ${under != null ? '<hr>' + polityHtml(under) : ''}`;
  bindChips(box);
  box.hidden = false;
  box.querySelector('.x').onclick = () => { st.selected = null; hideInfo(); redraw(); };
}
// regional modes: what a faction / division was, with a Wikipedia article for further reading
function factionHtml(id) {
  const c = reg(), s = t(st.lang), col = st.langInfo.col;
  const fac = c.factions[id - c.offset];
  const name = P.name(id, col);
  if (!fac) {                                        // an administrative division (Taiwan admin layer)
    return `<p class="links"><a href="${wikiLink(null, name.split(/[（(]/)[0])}" target="_blank" rel="noopener">${s.wiki}：${esc(name.split(/[（(]/)[0])}</a></p>`;
  }
  const info = fac.info, li = { 'zh-Hant': 0, 'zh-Hans': 0, en: 1, ja: 2 }[st.lang];
  const desc = info ? (info.d[col] || info.d[0]) : '';
  const title = info ? (info.w[li] || info.w[0]) : name;
  return `${desc ? `<p class="desc">${esc(desc)}</p>` : ''}<p class="links">${s.links}：<a href="${wikiLink(null, title)}" target="_blank" rel="noopener">${s.wiki}「${esc(title)}」</a></p>`;
}
// a government (★) of the regional modes: when, where, who, whether it claimed to be the ROC, sources
function showGov(id) {
  const c = reg(), s = t(st.lang), col = st.langInfo.col;
  const g = c.governments.find(x => x.id === id); if (!g) return;
  const [y0, m0] = regionYearMonth(c, g.a), [y1, m1] = regionYearMonth(c, g.b);
  const end = g.b >= c.months - 1 ? '' : s.ym(y1, m1);
  const name = g.n[col] || g.n[0], fid = c.offset + g.f;
  const box = $('#info');
  delete box.dataset.disputed; delete box.dataset.sticky;
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><span class="star" style="color:${g.roc ? '#1e40af' : P.color(fid)}">★</span>${esc(name)}</h2>
    ${g.roc ? `<p class="rocflag">${s.rocGovs}</p>` : ''}
    <table class="facts"><tr><th>${s.span}</th><td>${s.ym(y0, m0)} – ${end}</td></tr>
      <tr><th>${s.controller}</th><td><i class="sw" style="background:${P.color(fid)}"></i> ${esc(P.name(fid, col))}</td></tr></table>
    ${factionHtml(fid)}
    <p class="links"><a href="${wikiLink(null, name.split(/[（(]/)[0])}" target="_blank" rel="noopener">${s.wiki}：${esc(name.split(/[（(]/)[0])}</a></p>`;
  box.hidden = false;
  box.querySelector('.x').onclick = () => hideInfo();
  addPlacePic(box, name.split(/[（(、,]/)[0], wikiLang());
}
// an administrative seat (◆): period, division, note, Wikipedia articles in all three languages
function showArt(id) {
  const s = t(st.lang), col = st.langInfo.col, x = (store.art || []).find(q => q.id === id); if (!x) return;
  const L = [['zh', 'zh-Hant'], ['en', 'en'], ['ja', 'ja']];
  const links = L.map(([, lang], i) => x.w[i] ? `<a href="${wikiLink(null, x.w[i], lang)}" target="_blank" rel="noopener">${esc(x.w[i])}</a>` : '').concat(nativeLink(x.w), srcLink(x)).filter(Boolean).join(' · ');
  const box = $('#info');
  delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><span class="star" style="color:${ART_COLORS[x.t]}">${ART_SYM[x.k] || '✦'}</span>${esc(x.n[col] || x.n[0])}</h2>${origName(x.w, x.n[col] || x.n[0])}
    <table class="facts"><tr><th>${s.span}</th><td>${formatYear(st.lang, x.a)} – ${x.b >= 2026 ? '' : formatYear(st.lang, x.b)}</td></tr>
      <tr><th>${s.artTradRow}</th><td><i class="sw" style="background:${ART_COLORS[x.t]}"></i> ${s.artTrad[x.t]}</td></tr></table>
    <p class="desc">${esc(x.d[col] || x.d[0])}</p>
    <p class="links">${s.links}：${links}</p>
    <h3 class="worksH">${x.k === 'person' ? s.artPersonWorks : x.k === 'arch' ? s.artBuildings : x.k === 'sculpt' ? s.artSculptures : s.artWorks}</h3><div class="works">${worksHtml(id)}</div>
    <p class="src">${s.artSrc}<br>${s.artWorksSrc}</p>`;
  box.hidden = false;
  box.querySelector('.x').onclick = () => hideInfo();
  if (!worksFor(id).length) loadWorks().then(() => { const w = box.querySelector('.works'); if (w && box.dataset.art === id) w.innerHTML = worksHtml(id); });
  box.dataset.art = id;
}
// cards for a movement's representative works: picture (Commons), title (Wikipedia), artist, date, museum, sources
function worksHtml(id) {
  const s = t(st.lang), list = worksFor(id), wl = { 'zh-Hant': 'zh', 'zh-Hans': 'zh', en: 'en', ja: 'ja' }[st.lang] || 'en';
  if (!list.length) return `<p class="muted">${s.artWorksNone}</p>`;
  const a = (href, text) => href ? `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>` : esc(text);
  return list.map(w => {
    const title = workTitle(w, st.lang), wiki = workWiki(w, st.lang);
    const col = w.col[0], year = w.y != null ? formatYear(st.lang, w.y) : '';
    const museum = col ? a(col.site, col.name) + (w.url ? ` · ${a(w.url, s.artItemPage)}` : '') : w.url ? a(w.url, s.artItemPage) : '';
    const pic = w.thumb ? `<a class="pic" href="${esc(w.page)}" target="_blank" rel="noopener"><img src="${esc(w.thumb)}" alt="${esc(title)}" loading="lazy"></a>`
      : `<div class="pic none">${s.artNoPic}</div>`;
    return `<figure class="work">${pic}<figcaption><b>${a(wiki, title)}</b>
      ${[w.by, year].filter(Boolean).map(esc).join('，')}
      ${museum ? `<br>${s.artMuseum}：${museum}` : ''}
      <br><small>${w.thumb ? `${s.artPhoto}：${esc(w.author || '—')} · ${esc(w.lic)} · ${a(w.page, 'Commons')} · ` : ''}${a('https://www.wikidata.org/wiki/' + w.id, 'Wikidata')}</small></figcaption></figure>`;
  }).join('');
}
// the hidden mode's custom picture beside the original's portrait (public/fgo/custom)
function customPair(x, s) {
  if (!x.custom || st.fgoCustom === false) return '';
  const url = u => esc(u.startsWith('http') ? u : import.meta.env.BASE_URL + u);
  const w = x.img ? null : worksFor(x.id).find(a => a.thumb);
  const orig = x.img ? `<figure><img src="${url(x.img.url)}" alt=""><figcaption>${s.fgoOriginal} · ${esc(x.img.credit)}</figcaption></figure>`
    : w ? `<figure><img src="${esc(w.thumb)}" alt=""><figcaption>${s.fgoOriginal} · ${esc(w.author || '')} · ${esc(w.lic || '')}</figcaption></figure>` : '';
  const col = st.langInfo.col, mine = x.custom.map(c => `<figure><img src="${url(c.url)}" alt=""><figcaption>${s.fgoCustomPic}${x.custom.length > 1 ? ' · ' + esc(c.n[col] || c.n[0]) : ''}${c.credit ? ' · ' + esc(c.credit) : ''}</figcaption></figure>`).join('');
  return `<div class="pairpics" style="grid-template-columns:repeat(${(orig ? 1 : 0) + x.custom.length},1fr)">${orig}${mine}</div><p class="src">${s.fgoCustomNote}</p>`;
}
// the disasters mode: date, deaths, scale and what the drawn range is based on
function disasterRows(x, s, col) {
  const D = s.theme.disaster, k = x.k, [y, m, d] = k.date.split('-').map(Number);
  const date = d ? s.ymd(y, m, d) : m ? s.ym(y, m) : formatYear(st.lang, y);
  const num = v => v.replace(/\d+/g, n => (+n).toLocaleString(st.lang));
  const span = x.keep >= 2026 ? ` <small>${D.still}</small>` : x.keep ? ` <small>${D.until(x.keep)}</small>` : '';
  return `<tr><th>${D.dateL}</th><td>${esc(date)}${span}</td></tr>`
    + (k.dead ? `<tr><th>${D.deadL}</th><td>${esc(num(k.dead))}</td></tr>` : '')
    + (k.m[col] || k.m[0] ? `<tr><th>${D.scaleL}</th><td>${esc(k.m[col] || k.m[0])}</td></tr>` : '')
    + (k.r[col] || k.r[0] ? `<tr><th>${D.rangeL}</th><td><small>${esc(k.r[col] || k.r[0])}</small></td></tr>` : '');
}
function showLang(id) {
  const s = t(st.lang), col = st.langInfo.col, L = themeOf(st.mode); if (!L) return;
  const x = L.areas.find(q => q.id === id) || L.points.find(q => q.id === id); if (!x) return;
  const fam = L.fam[x.f], links = [['zh', 'zh-Hant', 0], ['en', 'en', 1], ['ja', 'ja', 2]].map(([, lang, i]) => x.w[i] ? `<a href="${wikiLink(null, x.w[i], lang)}" target="_blank" rel="noopener">${esc(x.w[i])}</a>` : '').concat(nativeLink(x.w), srcLink(x)).filter(Boolean).join(' · ');
  const box = $('#info');
  delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><span class="star" style="color:${x.pc || fam.color}">${fam.sym || '●'}</span>${esc(x.n[col] || x.n[0])}</h2>${origName(x.w, x.n[col] || x.n[0])}
    <table class="facts">${x.k ? disasterRows(x, s, col) : `<tr><th>${s.span}</th><td>${formatYear(st.lang, x.a)} – ${x.b >= 2026 ? '' : formatYear(st.lang, x.b)}</td></tr>`}
      <tr><th>${s.theme[st.mode].families}</th><td>${L.pointsAlways ? classIconSvg(x.f, fam.color, 18) : `<i class="sw" style="background:${fam.color}"></i>`} ${esc(fam.n[col] || fam.n[0])}</td></tr>${x.unk ? `<tr><th>${s.theme[st.mode].unkL || ''}</th><td><small>${esc(s.theme[st.mode].unk?.[x.unk] || '')}</small></td></tr>` : ''}${x.food ? `<tr><th>🍴 ${s.theme[st.mode].food}</th><td>${esc(x.food[col] || x.food[0])}</td></tr>` : ''}</table>
    <p class="desc">${esc(x.d[col] || x.d[0])}</p>
    ${x.series ? `<p class="series">◎ ${x.series.map(w => s.theme[st.mode].works[w]).join(' · ')}</p>` : ''}
    ${customPair(x, s)}
    ${x.img && typeof x.img === 'object' && !(x.custom && st.fgoCustom !== false) ? `<figure class="evpic"><img src="${esc(x.img.url.startsWith('http') ? x.img.url : import.meta.env.BASE_URL + x.img.url)}" alt=""><figcaption>${s.imgSource}：${esc(x.img.credit)}</figcaption></figure>` : ''}
    ${L.pictures ? `<div class="works">${worksHtml(id)}</div><p class="src">${s.imgSource}：${x.img ? esc(x.img.credit) + '；' : ''}${s.theme[st.mode].imgNote}</p>` : ''}
    <p class="links">${s.links}：${links}</p>
    <p class="src">${s.theme[st.mode].src}</p>`;
  box.hidden = false;
  box.querySelector('.x').onclick = () => hideInfo();
  // the colour mode: the chosen Commons picture of the pigment (a sample, a plant, a work painted with it)
  if (typeof x.img === 'string') {
    const tag = box.dataset.pic = Math.random().toString(36).slice(2);
    if (st.pics) commonsImage(x.img).then(i => { if (!i || box.dataset.pic !== tag || box.hidden) return; const d = document.createElement('div'); d.className = 'placepic'; d.innerHTML = figureHtml(i, s.artPhoto, esc); box.querySelector('table.facts').after(d); });
  } else if (!L.pictures && (x.w[1] || x.w[0])) addPlacePic(box, x.w[1] || x.w[0], x.w[1] ? 'en' : 'zh');
}
// a cable of the Internet mode: years, length, operators and landing points (TeleGeography), or a terrestrial line
// a route of a regional mode (flows.tsv: marches, fronts, migrations, trade routes)
function flowOf(id) { return REGIONS.includes(st.mode) ? (reg()?.flows || []).find(f => f.id === id) : null; }
function showFlow(id) {
  const x = flowOf(id); if (!x) return;
  const c = reg(), s = t(st.lang), col = st.langInfo.col;
  const [y0, m0] = regionYearMonth(c, x.a), [y1, m1] = regionYearMonth(c, x.b);
  const name = x.n[col] || x.n[0];
  const box = $('#info');
  delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><span class="star" style="color:${x.color}">➜</span>${esc(name)}</h2>
    <table class="facts"><tr><th>${s.span}</th><td>${s.ym(y0, m0)}${x.b > x.a ? ' – ' + s.ym(y1, m1) : ''}</td></tr></table>
    <p><a href="${wikiLink(null, name.split(/[（(]/)[0], st.lang)}" target="_blank" rel="noopener">${s.flowSearch}</a></p>
    <p class="src">${s.flowSrc}</p>`;
  box.hidden = false;
  box.querySelector('.x').onclick = () => hideInfo();
}
function showCable(id) {
  const s = t(st.lang), col = st.langInfo.col, L = themeOf(st.mode); if (!L) return;
  let x = (L.flows || []).find(q => q.id === id);
  // one of the other cables (thin lines): the archive's own English name and facts
  if (!x) { const o = (L.others || []).find(q => q.id === id); if (!o) return; x = { id, f: 'fibre', a: o.a, b: o.b, n: [o.n], info: { len: o.len, own: o.own, land: o.land } }; }
  const fam = L.fam[x.f], I = x.info || {}, T = s.theme[st.mode] || {};
  const sep = st.lang === 'en' ? ', ' : '、', more = (list, n) => list.join(sep) + (list.length >= n ? s.cableMore : '');
  const box = $('#info');
  delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><span class="star" style="color:${fam.color}">━</span>${esc(x.n[col] || x.n[0])}</h2>
    <table class="facts"><tr><th>${s.span}</th><td>${formatYear(st.lang, x.a)} – ${x.b >= 2026 ? s.cableInUse : formatYear(st.lang, x.b)}</td></tr>
      <tr><th>${T.families || ''}</th><td><i class="sw" style="background:${fam.color}"></i> ${esc(fam.n[col] || fam.n[0])}</td></tr>
      ${I.len ? `<tr><th>${s.cableLen}</th><td>${esc(I.len)}</td></tr>` : ''}
      ${I.own?.length ? `<tr><th>${s.cableOwn}</th><td>${esc(more(I.own, 5))}</td></tr>` : ''}
      ${I.land?.length ? `<tr><th>${s.cableLand}</th><td>${esc(more(I.land, 8))}</td></tr>` : ''}</table>
    <p class="src">${I.len || I.own?.length ? s.cableSrcTG : T.src || ''}</p>`;
  box.hidden = false;
  box.querySelector('.x').onclick = () => hideInfo();
}
function showSeat(id, kind = 'seat') {
  const c = reg(), s = t(st.lang), col = st.langInfo.col;
  const x = (kind === 'seat' ? c.seats || [] : c.local || []).find(q => q.id === id); if (!x) return;
  if (kind !== 'seat') x.d ??= -1;
  const [y0, m0] = regionYearMonth(c, x.a), [y1, m1] = regionYearMonth(c, x.b);
  const end = x.b >= c.months - 1 ? '' : s.ym(y1, m1);
  const name = x.n[col] || x.n[0], note = x.note[col] || x.note[0];
  const div = x.d >= 0 ? c.divisions[x.d] : null;
  const L = [['zh', 'zh-Hant'], ['en', 'en'], ['ja', 'ja']];
  const links = L.map(([k, lang], i) => x.w[i] ? `<a href="${wikiLink(null, x.w[i], lang)}" target="_blank" rel="noopener">${esc(x.w[i])}</a>` : '').concat(nativeLink(x.w), srcLink(x)).filter(Boolean).join(' · ');
  const box = $('#info');
  delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><span class="star" style="color:${LOCAL_COLOR[kind] || (div ? div.color : '#555')}">${{ seat: '◆', feud: '⚔', power: '◉', us: '✪' }[kind]}</span>${esc(name)}</h2>${origName(x.w, name)}
    ${kind !== 'seat' ? `<p class="kind">${localLabel(kind)}</p>` : ''}
    <table class="facts"><tr><th>${s.span}</th><td>${s.ym(y0, m0)} – ${end}</td></tr>
      ${div ? `<tr><th>${s.seatOf}</th><td><i class="sw" style="background:${div.color}"></i> ${esc(div.n?.[col] || div.name?.[col] || div.n?.[0] || '')}</td></tr>` : ''}</table>
    ${note ? `<p class="desc">${esc(note)}</p>` : ''}
    <p class="links">${s.links}：${links}</p>
    <p class="src">${kind === 'seat' ? s.seatSrc : s.localSrc}</p>`;
  box.hidden = false;
  box.querySelector('.x').onclick = () => hideInfo();
  addPlacePic(box, [[x.w[0], 'zh'], [x.w[1], 'en'], [x.w[0] ? '' : name.split(/[（(、,]/)[0], wikiLang()]]);
}
// where a work's place and route come from (shown under its description)
function workSource(x, s, y0) {
  if (!x.path && !x.ln) return s.workSrc;
  const net = x.net === 'rail' ? s.netRail : s.netRoad;
  const route = { ne: s.workSrcNe, mixed: s.workSrcMixed, sketch: s.workSrcSketch, osm: s.workSrcOsm, 'osm-mixed': s.workSrcOsmMixed }[x.src] || s.workSrcLine;
  const old = x.kind === 'road' && x.src && x.src !== 'sketch' && y0 < 1850 ? ' ' + s.workSrcOld : '';
  const a = (href, text) => ` <a href="${href}" target="_blank" rel="noopener">${text}</a>`;
  const links = x.src?.startsWith('osm')
    ? (x.osm || []).map((r, i) => a('https://www.openstreetmap.org/relation/' + r, s.osmRel + (x.osm.length > 1 ? ' ' + (i + 1) : ''))).join('') + a('https://www.openstreetmap.org/copyright', '© OpenStreetMap')
    : x.src && x.src !== 'sketch' ? a('https://www.naturalearthdata.com/downloads/10m-cultural-vectors/', 'naturalearthdata.com') : '';
  return s.workSrc + '<br>' + route.replace('{net}', net) + old + links;
}
// power plants and special zones (econ.js): loaded for the country mode the first time a switch is on
// the small power plants arrive when the map is zoomed in far enough to show them
onEconMore(region => { if (st.mode === region) { app.globe?.update(true); redraw(); } });
// The keys to the plants' symbols and the grid's lines (#mapKeys): inside the card at the map's lower left, the
// water and power panel in its mode and the legend elsewhere, above the panel's notes; put back whenever the card
// is rebuilt
// (the cards rebuild their content, which takes the keys out of the page: they are kept by reference and put back)
function keyHost() { return isWater(st.mode) ? $('#resPanel') : $('#legend'); }
function placeKeys() {
  const k = KEYS, h = keyHost(); if (!k || !h) return;
  k.hidden = [...k.children].every(c => c.hidden);
  const before = h.querySelector(':scope > .note');
  if (k.parentElement !== h || (before && k.nextElementSibling !== before)) h.insertBefore(k, before || null);
}
for (const id of ['#resPanel', '#legend']) { const h = $(id); if (h) new MutationObserver(() => { if (keyHost() === h && KEYS.parentElement !== h) placeKeys(); }).observe(h, { childList: true }); }
// the power plants' symbols, under their switch while it is on: the fuel's colour and pictogram with its name
function syncFuelLegend() {
  const box = keyEl('#fuelLegend'); if (!box) return;
  const on = isWater(st.mode) && st.plants && !$('#lc-plants').closest('label').hidden;
  box.hidden = !on; placeKeys(); if (!on) return;
  const col = st.langInfo.col, key = st.lang;
  if (box.dataset.lang === key) return;
  box.dataset.lang = key;
  box.innerHTML = hBar('f') + FUEL.slice(0, 15).map((f, i) => `<span data-h="f${i}" title="${esc(t(st.lang).fuelTip)}"><canvas data-f="${i}" width="36" height="36"></canvas>${esc(f[1 + col] || f[1])}</span>`).join('');
  for (const c of box.querySelectorAll('canvas')) { const x = c.getContext('2d'); x.scale(2, 2); drawPlant(x, 9, 9, 16, +c.dataset.f, 0.95); }
  syncHidden();
}
// the reservoir mode (reservoir.js): drawn when its outlines and readings are in; the panel shows when they are from
// the other countries' water and power modes: their divisions as they are now (adminlayer.js)
const ADM = new Map(), ADM_OF = { jpwater: 'japan', krwater: 'korea', cnwater: 'prc', uswater: 'usa', mxwater: 'mexico', brwater: 'brazil', arwater: 'argentina' };
function ensureAdmin() {
  const r = ADM_OF[st.mode]; if (!r || !st.admin || ADM.has(r)) return;
  ADM.set(r, null);
  latestAdmin(r).then(a => { ADM.set(r, a); app.globe?.update(true); redraw(); })
    .catch(e => { console.warn('divisions', r, e); if ((ADM_TRY[r] = (ADM_TRY[r] || 0) + 1) < 4) setTimeout(() => { ADM.delete(r); ensureAdmin(); }, 1500); });   // (at boot the world data may not be in yet)
}
const ADM_TRY = {};
app.admLayer = () => (ADM_OF[st.mode] && st.admin && ADM.get(ADM_OF[st.mode]) ? { adm: ADM.get(ADM_OF[st.mode]), col: st.langInfo.col, names: st.adminNames } : null);
app.waterMode = () => isWater(st.mode);
// the grid line under the pointer, drawn thick on its own canvas over the flat map (the map itself is not redrawn;
// after each redraw of the map the line is found again among its new hit boxes)
let hoverKey = null;
function hoverLay() {
  let c = document.getElementById('hoverLay');
  if (!c) { c = document.createElement('canvas'); c.id = 'hoverLay'; $('#flat').after(c); }
  const W = $('#flat').clientWidth, H = $('#flat').clientHeight, dpr = window.devicePixelRatio || 1;
  if (c.width !== Math.round(W * dpr) || c.height !== Math.round(H * dpr)) { c.width = Math.round(W * dpr); c.height = Math.round(H * dpr); }
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
  return g;
}
// the line under the pointer, with the other pieces OpenStreetMap split it into (grid.js chain)
let hoverSet = null;
function drawHoverGline(hits) {
  const hs = hoverSet ? (hits || []).filter(x => x.gline && hoverSet.has(x.gline.key) && x.pts) : [];
  const g = hoverLay(); if (!hs.length) return;
  const h = hs[0];
  g.lineJoin = 'round'; g.lineCap = 'round';
  g.beginPath(); for (const x of hs) x.pts.forEach((q, j) => (j ? g.lineTo(q[0], q[1]) : g.moveTo(q[0], q[1])));
  g.lineWidth = h.w * 2.4 + 4; g.strokeStyle = 'rgba(255,255,255,0.95)'; g.stroke();
  g.setLineDash(h.u ? [7, 4] : []); g.lineWidth = h.w * 2.4; g.strokeStyle = h.color; g.stroke(); g.setLineDash([]);
}
function hoverGline(key) {
  if (key === hoverKey) return;
  hoverKey = key;
  if (key) { const c = key.lastIndexOf(':'), region = key.slice(0, c); hoverSet = new Set(gridChain(region, +key.slice(c + 1)).map(j => region + ':' + j)); } else hoverSet = null;
  drawHoverGline(app.flat?.econHits);
}
app.onFlatDrawn = hits => { if (hoverKey || document.getElementById('hoverLay')) drawHoverGline(hits); };
onLandings(() => { if (st.mode === 'internet') renderYear(); redraw(); });
app.schematicOn = () => st.mode === 'internet' && st.projection === 'schematic';   // the cables as a transit diagram: no base map
app.resLayer = () => (st.mode === 'reservoir' ? { col: st.langInfo.col, zones: st.supply, links: st.links, plants: st.wplants, flood: st.flood, admin: st.admin, adminNames: st.adminNames, res: st.resOn } : null);
onReservoirs(() => { syncResPanel(); app.globe?.update(true); redraw(); });
function resRows(s) {
  const T = t(st.lang), r = reading(s), u = ' ' + T.resUnit;
  if (!r) return (s.osm && s.cap ? `<tr><th>${esc(T.resCap)}</th><td>${fmtN(s.cap, 0)}${u}</td></tr>` : '') + `<tr><td colspan="2">${esc(s.id ? T.resNoReading : s.osm ? T.resNoLive : T.resNotReported)}</td></tr>`;
  const d = r.d == null ? '—' : (r.d >= 0 ? '+' : '−') + fmtN(Math.abs(r.d)) + u + (r.dh && r.dh !== 24 ? `（${r.dh} h）` : '');
  return `<tr><th>${esc(T.resPct)}</th><td>${r.pct == null ? '—' : r.pct.toFixed(1) + '%'}</td></tr>
    <tr><th>${esc(T.resStore)}</th><td>${fmtN(r.v)}${u}</td></tr>
    <tr><th>${esc(T.resCap)}</th><td>${fmtN(r.cap)}${u}</td></tr>
    <tr><th>${esc(T.resDelta)}</th><td>${d}</td></tr>
    <tr><th>${esc(T.resLevel)}</th><td>${r.lv == null ? '—' : fmtN(r.lv) + ' m'}</td></tr>
    <tr><th>${esc(T.resTime)}</th><td>${fmtT(r.t)}</td></tr>`;
}
// a reservoir's Wikipedia article (introduction and lead picture), looked up like an event's
const resWiki = s => (s.w ? eventInfo({ n: [s.n], w: s.w, y: 'res' }, st.lang, st.langInfo.col, true) : Promise.resolve(null));
const resPics = new Map();                    // name → thumbnail, once fetched: the hover box shows it at once
const resTip = s => {
  const pic = st.pics !== false && resPics.get(s.n);
  if (s.w && !resPics.has(s.n)) {
    resPics.set(s.n, null);
    resWiki(s).then(i => {
      resPics.set(s.n, i?.thumb || null);
      const tip = $('#tip'); if (i?.thumb && st.pics !== false && !tip.hidden && tip.dataset.res === s.n && !tip.querySelector('img')) tip.querySelector('table')?.insertAdjacentHTML('beforebegin', `<img class="restipimg" src="${esc(i.thumb)}" alt="">`);
    });
  }
  return `<b>${esc(s.n)}</b>${pic ? `<img class="restipimg" src="${esc(pic)}" alt="">` : ''}<table class="restip">${resRows(s)}</table>`;
};
function showRes(s) {
  const T = t(st.lang), box = $('#info'); delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button><h2>${esc(s.n)}</h2><p class="kind">${esc(T.resKind)}</p>
    <table class="facts">${resRows(s)}</table><div class="evinfo"></div>
    <p class="src">${esc(T.resSrc)}：<a href="${RES_SOURCES.hourly}" target="_blank" rel="noopener">${esc(T.resSrcHourly)}</a> · <a href="${RES_SOURCES.daily}" target="_blank" rel="noopener">${esc(T.resSrcDaily)}</a> · <a href="${RES_SOURCES.shape}" target="_blank" rel="noopener">${esc(T.resSrcShape)}</a>（${esc(T.resLicence)}）</p>${s.osm ? `<p class="src">${esc(T.resOsm)}：<a href="https://www.openstreetmap.org/${esc(s.osm)}" target="_blank" rel="noopener">OpenStreetMap</a>（© OpenStreetMap contributors, ODbL）</p>` : ''}`;
  box.hidden = false; box.querySelector('.x').onclick = () => hideInfo();
  if (!s.w) return;
  box.dataset.ev = 'res:' + s.n;
  const order = { 'zh-Hant': [0, 1, 2], 'zh-Hans': [0, 1, 2], en: [1, 0, 2], ja: [2, 1, 0] }[st.lang] || [1, 0, 2];
  const arts = order.filter(i => s.w[i]).map(i => [['zh', 'en', 'ja'][i], s.w[i]]);
  const url = ([l, ti]) => `https://${l}.wikipedia.org/${l === 'zh' ? (st.lang === 'zh-Hans' ? 'zh-cn' : 'zh-tw') : 'wiki'}/${encodeURIComponent(ti.replace(/ /g, '_'))}`;
  box.querySelector('.evinfo').insertAdjacentHTML('afterend', `<p class="links">${esc(T.links)}：${arts.map(a => `<a href="${url(a)}" target="_blank" rel="noopener">${esc(a[1])}</a>`).join(' · ')}</p>`);
  resWiki(s).then(info => {
    const slot = box.querySelector('.evinfo'); if (!info || !slot || box.dataset.ev !== 'res:' + s.n) return;
    const a = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`;
    slot.innerHTML = (info.thumb && st.pics ? `<figure class="evpic"><a href="${esc(info.page)}" target="_blank" rel="noopener"><img src="${esc(info.thumb)}" alt=""></a>
        <figcaption>${T.artPhoto}：${esc(info.author || '—')} · ${esc(info.lic || '')} · ${a(info.page, 'Wikimedia Commons')}</figcaption></figure>` : '')
      + (info.extract ? `<p class="desc">${esc(info.extract)}</p><p class="src">${T.wikiExcerpt(a(info.url, info.title), wikiLangName(info.url))}</p>` : '');
  });
}
// supply areas, transfer mains and treatment plants: the same text for the tooltip (short) and the card
function supplyHtml(ec, short) {
  const T = t(st.lang), col = st.langInfo.col, D = supplyData();
  if (ec.town) {
    const p = ec.town, plants = (p.p || []).map(i => D?.plants[i]).filter(Boolean);
    const shown = short ? plants.slice(0, 6) : plants;
    return `<b>${esc(p.c + p.t)}</b><table class="restip"><tr><th>${esc(T.supRes)}</th><td>${p.r?.length ? p.r.map(esc).join('、') : esc(T.supNoRes)}</td></tr>
      <tr><th>${esc(T.supPlants)}</th><td>${shown.map(x => esc(x.n) + (short ? '' : `（${esc(x.src)}）`)).join(short ? '、' : '<br>')}${plants.length > shown.length ? ` …${plants.length}` : ''}</td></tr></table>`;
  }
  if (ec.link) {
    const L = ec.link, st0 = T.supStatus[L.status] || '';
    return `<b>${esc(L.n[col] || L.n[0])}</b><table class="restip"><tr><th>${esc(T.supKind)}</th><td>${esc(LINK[L.kind]?.[1 + col] || '')}</td></tr>
      <tr><th>${esc(T.supState)}</th><td>${esc(st0)}${L.y ? ` ${L.y}` : ''}</td></tr>${L.km ? `<tr><th>${esc(T.supLen)}</th><td>${L.km} km</td></tr>` : ''}</table><p class="restipnote">${esc(L.d[col === 0 ? 0 : 1] || '')}</p>${short || !L.r ? '' : `<p class="restipnote">${esc(L.r[col === 0 ? 0 : 1])}</p>`}${short ? '' : `<p class="src">${esc(L.acc === 'road' ? T.supRoad : L.acc === 'part' ? T.supPart : T.supSketch)}<br><a href="${esc(L.src)}" target="_blank" rel="noopener">${esc(T.supSrc)}</a>${L.rs ? `・<a href="${esc(L.rs)}" target="_blank" rel="noopener">${esc(T.supRouteSrc)}</a>` : ''}</p>`}`;
  }
  const P = ec.wplant;
  return `<b>${esc(P.n)}</b><table class="restip"><tr><th>${esc(T.supSource)}</th><td>${esc(P.src)}</td></tr>${short ? '' : `<tr><th>${esc(T.supArea)}</th><td>${esc(P.area || '—')}</td></tr>`}</table>`;
}
// a flood-control work (flood.tsv): kind, year, detention volume, note, Wikipedia articles and picture, source
const floodName = f => f.n[st.langInfo.col] || f.n[0];
// the Japan and Korea modes load their works when the switch is on
function ensureFlood() { const r = FLOOD_REGION[st.mode]; if (r && st.flood) loadFlood(r).then(() => { app.globe?.update(true); redraw(); syncResPanel(); }); }
function showFlood(f) {
  if (!f) return;
  const T = t(st.lang), col = st.langInfo.col, K = FLOOD[f.kind] || FLOOD.detain;
  const box = $('#info'); delete box.dataset.disputed; box.dataset.sticky = '1';
  const cap = f.cap ? (f.cap >= 10000 ? `${+(f.cap / 10000).toFixed(2)} ${T.resUnit}` : `${f.cap.toLocaleString()} m³`) : '';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><span class="star" style="color:${K[0]}">${K[1]}</span>${esc(floodName(f))}</h2>
    <p class="kind">${esc(K[2 + col] || K[2])}</p>
    <table class="facts">${f.y ? `<tr><th>${esc(T.floodYear)}</th><td>${f.y}</td></tr>` : ''}${cap ? `<tr><th>${esc(T.floodCap)}</th><td>${esc(cap)}</td></tr>` : ''}</table>
    <p class="restipnote">${esc(f.d[col === 0 ? 0 : 1] || f.d[1])}</p>
    ${f.page && !(f.img || f.photo) ? `<p class="links">${esc(T.floodPage)}：<a href="${esc(f.page)}" target="_blank" rel="noopener">${esc(new URL(f.page).hostname.replace(/^www\./, ''))}</a></p>` : ''}
    <p class="src">${esc(T.supSrc)}：<a href="${esc(f.src)}" target="_blank" rel="noopener">${esc(new URL(f.src).hostname.replace(/^www\./, ''))}</a>${f.p.length > 1 ? '・' + esc(T.floodOsm) : ''}</p>`;
  box.hidden = false; box.querySelector('.x').onclick = () => hideInfo();
  if (f.w.some(Boolean)) wikiLinksAndPicture(box, f.w, T, !!(f.img || f.photo));
  if (f.img || f.photo) (f.img ? commonsImage(f.img) : govImage(f.photo)).then(i => { if (!i || box.hidden || !box.querySelector('table.facts')) return; (box.querySelector('p.links') || box.querySelector('table.facts')).insertAdjacentHTML(box.querySelector('p.links') ? 'beforebegin' : 'afterend', figureHtml(i, T.imgSource || '圖片', esc)); });
}
function showSupply(ec) {
  const T = t(st.lang), box = $('#info'); delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button><div class="supcard">${supplyHtml(ec, false)}</div>
    <p class="src">${esc(T.supData)}：<a href="https://data.gov.tw/dataset/36602" target="_blank" rel="noopener">${esc(T.supDataName)}</a>（${esc(T.resLicence)}）</p>`;
  box.hidden = false; box.querySelector('.x').onclick = () => hideInfo();
}
// the panel of the reservoir mode: when the readings are from, the total, the scale (blues only), the sources
function syncResPanel() {
  const box = $('#resPanel'); if (!box) return;
  box.hidden = !isWater(st.mode); if (box.hidden) return;
  if (st.mode !== 'reservoir') {                      // another country's: its title and its power plants
    const T = t(st.lang);
    box.innerHTML = `<h3>${esc(T.modes[st.mode])}</h3>${floodTotalHtml(T)}${powerHtml(T)}<p class="note">${esc(T.waterNote)}</p>`;
    floatPanel(box, 'res'); placeKeys(); syncHidden(); return;
  }
  const T = t(st.lang), S = resState();
  let total = 0, cap = 0, n = 0, latest = 0;
  for (const s of S.shapes || []) { const r = reading(s); if (!r || r.cap == null) continue; total += r.v; cap += r.cap; n++; latest = Math.max(latest, r.t); }
  const scale = [0, 25, 50, 75, 100].map(p => `<i style="background:${waterColor(p)}"></i>`).join('');
  box.innerHTML = `<h3>${esc(T.modes.reservoir)}</h3>
    ${!st.resOn ? '' : S.error && !S.live ? `<p class="err">${esc(T.resFail)}</p>` : !S.live ? `<p>${esc(T.resLoading)}</p>` : `<p>${esc(T.resTotal)}：<b>${cap ? (total / cap * 100).toFixed(1) + '%' : '—'}</b>（${fmtN(total, 0)} / ${fmtN(cap, 0)} ${esc(T.resUnit)}，${n} ${esc(T.resCount)}）<br>${esc(T.resLatest)}：${fmtT(latest)}${S.error ? ` <span class="err">${esc(T.resStale)}</span>` : ''}</p>`}
    ${st.resOn ? `<div class="resscale"><span>0%</span>${scale}<span>100%</span></div>` : ''}
    ${floodTotalHtml(T)}
    ${st.links ? `<div class="reslinks">${Object.values(LINK).map(l => `<span><i style="background:${l[0]}"></i>${esc(l[1 + st.langInfo.col])}</span>`).join('')}<span><i class="dash"></i>${esc(T.supPlanned)}</span></div>` : ''}
    ${powerHtml(T)}
    ${st.resOn || st.supply ? `<p class="note">${st.resOn ? esc(T.resNote) : ''}${st.supply ? ' ' + esc(T.supNote) : ''}</p>` : ''}`;
  floatPanel(box, 'res'); placeKeys(); syncHidden();
}
// the flood-control works switch: the detention volume of the country's works in service, added up as an estimate (a group of
// basins with only a joint official figure counts that figure once; works with no published volume are left out and counted)
function floodTotalHtml(T) {
  if (!st.flood) return '';
  const fs = floodsOf(st.mode).filter(f => f.kind === 'detain');
  if (!fs.length) return '';
  const sum = list => { let v = 0; const g = new Map(); for (const f of list) { if (f.g) g.set(f.g.k, f.g.c); else v += f.cap || 0; } for (const c of g.values()) v += c; return v; };
  const known = f => f.cap || f.g, done = fs.filter(f => f.status !== 'build'), build = fs.filter(f => f.status === 'build');
  const tot = sum(done), bt = sum(build), miss = done.filter(f => !known(f)).length;
  const u = v => `${fmtN(v / 10000, 0)} ${T.resUnit}`;
  return `<p class="floodtot">${esc(T.floodTot)}：<b>${esc(T.floodAbout)} ${esc(u(tot))}</b>（${esc(T.floodTotN.replace('{n}', done.length).replace('{m}', done.length - miss))}）${bt ? `<br>${esc(T.floodTotBuild.replace('{n}', build.length).replace('{v}', u(bt)))}` : ''}<span class="note">${esc(T.floodTotNote)}</span></p>`;
}
// installed capacity by fuel, as one bar split by share and a list (the power plants switch)
function powerHtml(T) {
  if (!st.plants) return '';
  const od = st.mode !== 'reservoir' ? officialData(powerRegion()) : null;
  let by = od ? Object.entries(od.nat).map(([f, mw]) => [+f, mw]).sort((a, b) => b[1] - a[1]) : capacityByFuel(powerRegion(), new Date().getFullYear());
  if (!by?.length) return '';
  // solar and wind: the agency's national monthly figures (or the counties' sums) in place of the plant list's
  const rn = st.mode === 'reservoir' ? renewData() : null, nat = rn?.nat, swap = (f, mw) => { if (!(mw > 0)) return; by = by.filter(([g]) => g !== f); by.push([f, mw]); };
  if (rn) {
    const sum = kind => Object.values(rn.county?.[kind]?.v || {}).reduce((t, v) => t + (kind === 'wind' ? (v.on || 0) + (v.off || 0) : v.mw || 0), 0);
    swap(SOLAR, nat?.solar ?? sum('solar')); swap(WIND, nat?.wind ?? sum('wind'));
    by.sort((a, b) => b[1] - a[1]);
  }
  const total = by.reduce((t, [, mw]) => t + mw, 0), col = st.langInfo.col, name = f => FUEL[f][1 + col] || FUEL[f][1];
  const gw = mw => (mw >= 1000 ? (mw / 1000).toFixed(2) + ' GW' : Math.round(mw) + ' MW');
  return `<h4>${esc(T.powCap)}：${gw(total)}</h4>
    <div class="powbar">${by.map(([f, mw]) => `<i data-h="f${f}" style="background:${FUEL[f][0]};width:${(mw / total * 100).toFixed(2)}%" title="${esc(name(f))} ${gw(mw)}"></i>`).join('')}</div>
    <div class="powlist">${by.map(([f, mw]) => `<span data-h="f${f}" title="${esc(T.fuelTip)}"><i style="background:${FUEL[f][0]}"></i>${esc(name(f))} ${gw(mw)}（${(mw / total * 100).toFixed(1)}%）</span>`).join('')}</div>
    <p class="note">${rn ? esc(T.powNoteRn) + ' ' + esc(nat ? T.rnPanelNat.replace('{ym}', nat.ym) : T.rnPanelCounty) : od ? offNote(od, T) : esc(T.powNote)}</p>`;
}
// the agencies' figures (official.js): where they are from, and a region's card
const offLink = x => `<a href="${esc(x.u)}" target="_blank" rel="noopener">${esc(x.t)}</a>（${esc(x.d)}）`;
function offNote(od, T) {
  const kinds = od.regKinds.map(f => FUEL[f][1 + st.langInfo.col] || FUEL[f][1]).join(T.cmpSep);
  // (no regional figures: Mexico and Argentina publish theirs by technology only, so their plants stay one by one)
  const regional = kinds ? (od.regSrc ? `<br>${esc(T.offReg.replace('{k}', kinds))}：${offLink(od.regSrc)}` : '<br>' + esc(T.offRegSame.replace('{k}', kinds))) + `<br>${esc(T.offMap.replace('{k}', kinds))}` : '';
  const extra = T.offBy?.[st.mode];
  return `${esc(T.offNat)}：${offLink(od.src)}${regional}${st.mode === 'krwater' ? '<br>' + esc(T.offKorea) : ''}${st.mode === 'jpwater' ? '<br>' + esc(T.offJapan) : ''}${extra ? '<br>' + esc(extra) : ''}`;
}
function oregTip(o) { const d = officialData(o.region), r = d.reg[o.key]; return `${regionName(r, st.langInfo.col)} ${FUEL[o.f][1 + st.langInfo.col] || FUEL[o.f][1]} ${fmtMW(r.v[o.f])}`; }
function showOreg(o) {
  const T = t(st.lang), col = st.langInfo.col, d = officialData(o.region), r = d.reg[o.key], f = o.f, mw = r.v[f], name = g => FUEL[g][1 + col] || FUEL[g][1];
  const all = Object.values(d.reg).map(x => x.v[f] || 0), rank = all.filter(x => x > mw).length + 1, sum = all.reduce((a, b) => a + b, 0);
  const by = Object.entries(r.v).map(([g, x]) => [+g, x]).sort((a, b) => b[1] - a[1]), tot = by.reduce((a, [, x]) => a + x, 0);
  const box = $('#info'); delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><i class="fueldot" style="background:${FUEL[f][0]}"></i>${esc(regionName(r, col))}</h2>
    <p class="kind">${esc(name(f))}・${esc(T.offKind)}</p>
    <table class="facts"><tr><th>${esc(T.plantCap)}</th><td>${fmtMW(mw)}（${esc(T.offRank(rank, all.length, (mw / sum * 100).toFixed(1)))}）</td></tr>
    ${r.parts ? `<tr><th>${esc(T.offCentral)}</th><td>${fmtMW(r.parts.c)}</td></tr><tr><th>${esc(T.offDistrib)}</th><td>${fmtMW(r.parts.d)}</td></tr>` : ''}</table>
    ${by.length > 1 ? `<h4>${esc(T.offAll)}：${fmtMW(tot)}</h4><div class="powbar">${by.map(([g, x]) => `<i style="background:${FUEL[g][0]};width:${(x / tot * 100).toFixed(2)}%" title="${esc(name(g))} ${fmtMW(x)}"></i>`).join('')}</div>
      <div class="powlist">${by.map(([g, x]) => `<span><i style="background:${FUEL[g][0]}"></i>${esc(name(g))} ${fmtMW(x)}</span>`).join('')}</div>` : ''}
    <p class="src">${esc(T.rnSrc.split(/[：:]/)[0])}：${offLink(d.regSrc || d.src)}<br>${esc(T.offShape)}</p>`;
  box.hidden = false; box.querySelector('.x').onclick = () => hideInfo();
}
// solar and wind by county (renew.js): the hover text, and the card with the figures, the year before and the trend
const rnKind = (kind, T) => (kind === 'solar' ? T.rnSolar : T.rnWind);
const rnTotal = (kind, v) => (kind === 'wind' ? (v.on || 0) + (v.off || 0) : v.mw || 0);
const rnCounty = n => (st.lang === 'zh-Hans' ? n : n.replace(/^台/, '臺'));
function renewTip(c) { const T = t(st.lang); return `${rnCounty(c.n)} ${rnKind(c.kind, T)} ${fmtMW(rnTotal(c.kind, c.v))}`; }
function showRenew(c) {
  const T = t(st.lang), rn = renewData(), meta = rn.county[c.kind], v = c.v, mw = rnTotal(c.kind, v), f = FUEL[c.kind === 'solar' ? SOLAR : WIND];
  const box = $('#info'); delete box.dataset.disputed; box.dataset.sticky = '1';
  const prev = v.hist?.length > 1 ? v.hist[v.hist.length - 2] : null, d = prev ? mw - prev[1] : null;
  const max = Math.max(...(v.hist || []).map(h => h[1]), 1);
  const rank = Object.entries(meta.v).map(([n, x]) => [n, rnTotal(c.kind, x)]).sort((a, b) => b[1] - a[1]).findIndex(([n]) => n.replace(/臺/g, '台') === c.n) + 1;
  const all = Object.values(meta.v).reduce((t, x) => t + rnTotal(c.kind, x), 0);
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><i class="fueldot" style="background:${f[0]}"></i>${esc(rnCounty(c.n))}</h2>
    <p class="kind">${esc(rnKind(c.kind, T))}・${esc(T.rnUpTo.replace('{from}', meta.from).replace('{y}', meta.y))}</p>
    <table class="facts"><tr><th>${esc(T.rnCap[c.kind])}</th><td>${fmtMW(mw)}（${esc(T.rnRank(rank, (mw / all * 100).toFixed(1)))}）</td></tr>
    ${c.kind === 'wind' ? `<tr><th>${esc(T.rnOn)}</th><td>${fmtMW(v.on || 0)}</td></tr><tr><th>${esc(T.rnOff)}</th><td>${fmtMW(v.off || 0)}</td></tr>` : ''}
    ${v.n != null ? `<tr><th>${esc(T.rnCases)}</th><td>${v.n.toLocaleString()}</td></tr>` : ''}
    ${d != null ? `<tr><th>${esc(T.rnChange.replace('{y}', meta.y))}</th><td>${fmtMW(Math.max(0, d))}</td></tr>` : ''}</table>
    ${v.hist?.length > 2 ? `<div class="rnhist">${v.hist.map(([y, x]) => `<span title="${y}：${fmtMW(x)}"><i style="height:${(x / max * 100).toFixed(1)}%;background:${f[0]}"></i><b>${String(y).slice(2)}</b></span>`).join('')}</div>` : ''}
    ${c.kind === 'solar' && rn.nat ? `<p class="note">${esc(T.rnApproved.replace('{ym}', rn.nat.ym).replace('{mw}', fmtMW(rn.nat.solar)))}</p>` : ''}
    <p class="src">${esc(T.rnSrc)}：<a href="${esc(meta.u)}" target="_blank" rel="noopener">${esc(meta.t)}</a>（${esc(T.resLicence)}）<br>${esc(T.rnShape)}</p>`;
  box.hidden = false; box.querySelector('.x').onclick = () => hideInfo();
}
// a solar farm mapped as an area in OpenStreetMap
const farmName = fm => fm.n || t(st.lang).farmKind;
function showFarm(fm) {
  const T = t(st.lang), box = $('#info'); delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><i class="fueldot" style="background:${FUEL[SOLAR][0]}"></i>${esc(farmName(fm))}</h2>
    <p class="kind">${esc(T.farmKind)}${fm.c2 ? '・' + esc(rnCounty(fm.c2)) : ''}</p>
    <table class="facts">${fm.mw ? `<tr><th>${esc(T.plantCap)}</th><td>${fmtMW(fm.mw)}</td></tr>` : ''}
    <tr><th>${esc(T.farmArea)}</th><td>${fm.ha.toLocaleString()} ha</td></tr>
    ${fm.o ? `<tr><th>${esc(T.plantOwner)}</th><td>${esc(fm.o)}</td></tr>` : ''}
    ${fm.a ? `<tr><th>${esc(T.plantYear)}</th><td>${esc(fm.a)}</td></tr>` : ''}</table>
    <p class="src">${esc(T.farmSrc)}：<a href="https://www.openstreetmap.org/${esc(fm.u)}" target="_blank" rel="noopener">OpenStreetMap</a></p>`;
  box.hidden = false; box.querySelector('.x').onclick = () => hideInfo();
  if (fm.w) { wikiLinksAndPicture(box, fm.w, T); wikiIntro(box, fm.w, fm.u); }
}
// dams and the high-voltage grid (grid.js): loaded for the country mode the first time a switch is on
function ensureGrid() { if (gridMode() && (damsOn() || st.grid || st.subs)) loadGrid(powerRegion(), st.grid).then(() => { syncGridLegend(); app.globe?.update(true); redraw(); }); }
app.gridLayer = () => (gridMode() && (damsOn() || st.grid || st.subs) && gridData(powerRegion())
  ? { region: powerRegion(), dams: damsOn(), grid: st.grid, subs: st.subs, year: isChina() ? regionYearMonth(reg(), st.cm)[0] + (regionYearMonth(reg(), st.cm)[1] - 1) / 12 : st.year, col: st.langInfo.col } : null);
// the voltage classes of the lines, under the grid switch while it is on
function syncGridLegend() {
  const box = keyEl('#gridLegend'); if (!box) return;
  const on = gridMode() && ((st.grid && !$('#lc-grid').closest('label').hidden) || (st.subs && !$('#lc-subs').closest('label').hidden) || damsOn());
  box.hidden = !on; placeKeys(); if (!on) return;
  const s = t(st.lang), key = st.lang + (st.grid ? 'g' : '') + (st.subs ? 's' : '') + (damsOn() ? 'd' : '') + (gridData(powerRegion())?.kv || '');
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  const kv = gridData(powerRegion())?.kv;
  const cls = hBar('v') + KV_CLASS.map((c, i) => `<span data-h="v${i}" title="${esc(s.fuelTip)}"><i style="background:${c[1]};height:${Math.max(2, c[2])}px"></i>${i === KV_CLASS.length - 1 && kv ? `${kv}–299 kV` : c[3]}</span>`).join('');
  box.innerHTML = (damsOn() ? `<span><canvas data-k="dam" width="36" height="36"></canvas>${esc(s.damKind)}</span>` : '')
    + (st.subs ? `<span><canvas data-k="sub" width="36" height="36"></canvas>${esc(s.subKind)}</span>` : '') + (st.grid ? cls : '')
    + (st.grid || st.subs ? `<small>${esc(s.gridNote.replace('{y}', GRID_FROM))}</small>` : '');
  for (const c of box.querySelectorAll('canvas')) { const x = c.getContext('2d'); x.scale(2, 2); c.dataset.k === 'dam' ? drawDam(x, 9, 9, 14) : drawSub(x, 9, 9, 11, 345); }
  syncHidden();
}
function showDam(m) {
  const s = t(st.lang), col = st.langInfo.col, name = m.n[col] || m.n[0] || m.n[1] || m.n[3];
  const others = [...new Set(m.n.filter(x => x && x !== name))];
  const box = $('#info'); delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2>${esc(name)}</h2>${others.length ? `<p class="alt">${others.map(esc).join(' / ')}</p>` : ''}
    <p class="kind">${esc(s.damKind)}</p>
    <table class="facts"><tr><th>${esc(s.damYear)}</th><td>${m.a != null ? m.a : esc(s.damYearUnknown)}</td></tr>
    ${m.h ? `<tr><th>${esc(s.damHeight)}</th><td>${m.h} m</td></tr>` : ''}</table>
    <p class="src">${esc(s.damSrc)}：<a href="https://www.wikidata.org/wiki/${esc(m.q)}" target="_blank" rel="noopener">Wikidata ${esc(m.q)}</a></p>`;
  box.hidden = false; box.querySelector('.x').onclick = () => hideInfo();
  if (m.w) wikiLinksAndPicture(box, m.w, s);
}
function showSub(x) {
  const s = t(st.lang), col = st.langInfo.col, name = x.n[col] || x.n[0] || x.n[1] || x.n[3] || s.subKind;
  const box = $('#info'); delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2>${esc(name)}</h2>
    <p class="kind">${esc(x.dc ? s.subKindDc : s.subKind)}</p>
    <table class="facts"><tr><th>${esc(s.subVolt)}</th><td>${x.v} kV</td></tr>
    ${x.a ? `<tr><th>${esc(s.damYear)}</th><td>${x.a}</td></tr>` : ''}
    ${x.o ? `<tr><th>${esc(s.plantOwner)}</th><td>${esc(x.o)}</td></tr>` : ''}</table>
    <p class="src">${esc(s.gridSrc)}：<a href="https://www.openstreetmap.org/${esc(x.u)}" target="_blank" rel="noopener">OpenStreetMap</a></p>`;
  box.hidden = false; box.querySelector('.x').onclick = () => hideInfo();
}
// a transmission line (grid.js): its name where OpenStreetMap has one, its voltage, overhead or a cable
// u: 2 undersea, 1 underground (older data: 1 for either, hence the joint name when the kind is not known)
const glineCab = (s, l) => (l.u === 2 ? s.glineSea : l.u === 1 ? s.glineUnder : s.glineCable);
function glineTip(l) { const s = t(st.lang), col = st.langInfo.col, n = l.n && (l.n[col] || l.n[1] || l.n[0]); return `${n || s.glineKind}（${l.v} kV${l.u ? '・' + glineCab(s, l) : ''}）`; }
function showGline(l) {
  const s = t(st.lang), col = st.langInfo.col, n = l.n && (l.n[col] || l.n[1] || l.n[0]);
  const box = $('#info'); delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2>${esc(n || s.glineKind)}</h2>
    <p class="kind">${esc(l.u ? glineCab(s, l) : s.glineKind)}</p>
    <table class="facts"><tr><th>${esc(s.subVolt)}</th><td>${l.v} kV</td></tr></table>
    <p class="src">${esc(s.gridSrc)}：<a href="https://www.openstreetmap.org/" target="_blank" rel="noopener">OpenStreetMap</a></p>`;
  box.hidden = false; box.querySelector('.x').onclick = () => hideInfo();
}
function ensureEcon() {
  if ((REGIONS.includes(st.mode) || isWater(st.mode)) && (st.plants || st.zones)) loadEcon(powerRegion()).then(() => { app.globe?.update(true); redraw(); if (isWater(st.mode)) syncResPanel(); });
  if (st.mode === 'reservoir' && st.plants) loadRenew().then(d => { if (!d) return; app.globe?.update(true); redraw(); syncResPanel(); });
  ensureAdmin();
  if (isWater(st.mode) && st.mode !== 'reservoir' && st.plants) loadOfficial(powerRegion()).then(d => { if (!d) return; app.globe?.update(true); redraw(); syncResPanel(); });
}
// key terrain (geo.js): the country modes that have it, under its own switch
app.geoLayer = () => (st.geo && geoFor(st.mode).length ? { mode: st.mode, col: st.langInfo.col } : null);
function showGeo(p) {
  const s = t(st.lang), col = st.langInfo.col, K = GEO_KIND[p.k], box = $('#info');
  delete box.dataset.disputed; box.dataset.sticky = '1';
  const order = { 'zh-Hant': [0, 1, 2], 'zh-Hans': [0, 1, 2], en: [1, 0, 2], ja: [2, 1, 0] }[st.lang] || [1, 0, 2];
  const url = (l, ti) => `https://${l}.wikipedia.org/${l === 'zh' ? (st.lang === 'zh-Hans' ? 'zh-cn' : 'zh-tw') : 'wiki'}/${encodeURIComponent(ti.replace(/ /g, '_'))}`;
  const links = order.filter(i => p.w[i]).map(i => `<a href="${url(['zh', 'en', 'ja'][i], p.w[i])}" target="_blank" rel="noopener">${esc(p.w[i])}</a>`).join(' · ');
  // the events of this mode it bears on (in the table's order)
  const R = store.regions?.[st.mode], evs = R ? (R.allEvents || R.events || []).filter(e => p.ev.includes(e.n[1])) : [];
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><span class="star" style="color:${K[0]}">${K[1]}</span>${esc(p.n[col] || p.n[1])}</h2>
    <p class="kind">${esc(K[2 + col] || K[2])}</p>
    <p class="desc">${esc(p.d[col] || p.d[1])}</p>
    ${evs.length ? `<p class="kind">${esc(s.geoEvents)}</p><ul class="geoev">${evs.map((e, i) => { const [y, mo] = regionYearMonth(R, e.m); return `<li><button type="button" data-i="${i}">${esc(s.ym(y, mo))}　${esc(e.n[col] || e.n[1])}</button></li>`; }).join('')}</ul>` : ''}
    ${links ? `<p class="links">${esc(s.links)}：${links}</p>` : ''}
    <p class="src">${esc(s.geoSrc)}</p>`;
  box.hidden = false; box.querySelector('.x').onclick = () => hideInfo();
  for (const b of box.querySelectorAll('.geoev button')) b.onclick = () => {
    const e = evs[+b.dataset.i], [y, mo] = regionYearMonth(R, e.m);
    st.transition = 'jump'; setMonth(e.m, false); showEvent({ ...e, when: s.ym(y, mo), regional: true }); pulseEvent({ ...e, regional: true });
  };
}
app.econLayer = () => (isWater(st.mode)
  ? (st.plants && econData(powerRegion()) ? { region: powerRegion(), plants: true, zones: false, prop: true, retired: st.retired, year: new Date().getFullYear(), col: st.langInfo.col } : null)
  // the country modes: the special zones only (the plants, without the years most of them opened and closed, are
  // the water and power modes')
  : REGIONS.includes(st.mode) && st.zones && econData(st.mode)
  ? { region: st.mode, plants: false, zones: st.zones, year: isChina() ? regionYearMonth(reg(), st.cm)[0] + (regionYearMonth(reg(), st.cm)[1] - 1) / 12 : st.year, col: st.langInfo.col } : null);
// several plants on one site (the water and power mode draws them as one circle): their total, each fuel's share and
// each plant
function showSite(p) {
  const s = t(st.lang), col = st.langInfo.col, g = p.site, fuelName = f => FUEL[f][1 + col] || FUEL[f][1];
  const mw = v => (v >= 1000 ? (v / 1000).toFixed(2) + ' GW' : Math.round(v).toLocaleString() + ' MW');
  const box = $('#info'); delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2>${esc(plantName(g.parts.find(q => q.w) || g.main, col))}</h2>
    <p class="kind">${esc(s.plantKind)}・${g.fuels.map(([f]) => esc(fuelName(f))).join('、')}</p>
    <table class="facts"><tr><th>${s.plantCap}</th><td>${mw(g.mw)}</td></tr>
    ${g.fuels.map(([f, v]) => `<tr><th><i class="fueldot" style="background:${FUEL[f][0]}"></i>${esc(fuelName(f))}</th><td>${mw(v)}（${(v / g.mw * 100).toFixed(1)}%）</td></tr>`).join('')}</table>
    <p class="kind">${esc(s.siteParts)}</p>
    <ul class="siteparts">${g.parts.map(q => `<li><i class="fueldot" style="background:${FUEL[q.f][0]}"></i>${esc(plantName(q, col))}：${esc(fuelName(q.f))} ${mw(q.mw)}，${esc(s.plantYear)} ${q.k ? q.a : '—'}</li>`).join('')}</ul>
    <p class="src">${esc(g.parts.some(q => q.s === 'OpenStreetMap') ? s.plantSrcOsm : s.plantSrc)}</p>`;
  box.hidden = false; box.querySelector('.x').onclick = () => hideInfo();
  const w = g.parts.find(q => q.w)?.w; if (w) { wikiLinksAndPicture(box, w, s); wikiIntro(box, w, g.main.n); }
}
// the introduction of an item's Wikipedia article (in the reader's language where there is one), under its facts
function wikiIntro(box, w, key) {
  const tag = 'intro:' + key; box.dataset.ev = tag;
  eventInfo({ n: [key], w, y: 'wiki' }, st.lang, st.langInfo.col, true).then(info => {
    if (!info?.extract || box.dataset.ev !== tag || box.hidden) return;
    const a = (href, text) => `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(text)}</a>`, T = t(st.lang);
    box.querySelector('table.facts').insertAdjacentHTML('afterend', `<p class="desc">${esc(info.extract)}</p><p class="src">${T.wikiExcerpt(a(info.url, info.title), wikiLangName(info.url))}</p>`);
  });
}
function showPlant(p) {
  if (p.site) return showSite(p);
  const s = t(st.lang), col = st.langInfo.col, d = econData(powerRegion()), fuel = FUEL[p.f];
  const fuelName = f => FUEL[f][1 + col] || FUEL[f][1];
  const src = d?.sources?.[p.s];
  const box = $('#info'); delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><span class="plantbadge" data-f="${p.f}"></span>${esc(plantName(p, col))}</h2>${plantName(p, col) !== p.n ? `<p class="alt">${esc(p.n)}</p>` : ''}
    <p class="kind">${esc(s.plantKind)}・${esc(fuelName(p.f))}${p.of?.length ? '（' + p.of.map(fuelName).map(esc).join('、') + '）' : ''}</p>
    <table class="facts"><tr><th>${s.plantCap}</th><td>${p.mu ? esc(s.plantCapUnknown) : p.mw.toLocaleString() + ' MW'}</td></tr>
    <tr><th>${s.plantYear}</th><td>${p.k ? p.a : esc(s.plantYearUnknown.replace('{y}', p.a))}</td></tr>
    ${p.b != null ? `<tr><th>${s.plantClosed}</th><td>${Math.floor(p.b)}-${String(Math.round((p.b % 1) * 12) + 1).padStart(2, '0')}</td></tr>` : ''}
    ${p.o ? `<tr><th>${s.plantOwner}</th><td>${esc(p.o)}</td></tr>` : ''}</table>
    <p class="src">${esc(p.s === 'OpenStreetMap' ? s.plantSrcOsm : s.plantSrc)}${p.s ? '<br>' + esc(s.plantOrig) + '：' + (p.u || src ? `<a href="${esc(p.u || src)}" target="_blank" rel="noopener">${esc(p.s)}</a>` : esc(p.s)) : ''}</p>`;
  box.hidden = false; box.querySelector('.x').onclick = () => hideInfo();
  // the symbol as on the map
  { const b = box.querySelector('.plantbadge'); const c = document.createElement('canvas'); c.width = c.height = 40; b.append(c); const x = c.getContext('2d'); x.scale(2, 2); drawPlant(x, 10, 10, 17, p.f, 1); }
  // its Wikipedia articles (plant-wiki.mjs) and the picture of one of them
  if (p.w) { wikiLinksAndPicture(box, p.w, s); wikiIntro(box, p.w, p.n); }
}
// links to an item's articles w = [zh, en, ja, 'xx:Title'] (in the reader's language first) and the picture of one
function wikiLinksAndPicture(box, w, s, noPic = false) {
  const p = { w };
  {
    const order = { 'zh-Hant': [0, 1, 2], 'zh-Hans': [0, 1, 2], en: [1, 0, 2], ja: [2, 1, 0] }[st.lang] || [1, 0, 2];
    const wl = ['zh', 'en', 'ja'], arts = order.filter(i => p.w[i]).map(i => [wl[i], p.w[i]]);
    if (p.w[3]) { const k = p.w[3].indexOf(':'); arts.push([p.w[3].slice(0, k), p.w[3].slice(k + 1)]); }
    const url = ([l, t]) => `https://${l}.wikipedia.org/${l === 'zh' ? (st.lang === 'zh-Hans' ? 'zh-cn' : 'zh-tw') : 'wiki'}/${encodeURIComponent(t.replace(/ /g, '_'))}`;
    const links = document.createElement('p'); links.className = 'links';
    links.innerHTML = `${esc(s.links)}：` + arts.map(a => `<a href="${url(a)}" target="_blank" rel="noopener">${esc(a[1])}</a>`).join(' · ');
    box.querySelector('table.facts').after(links);
    const pic = [[1, 'en'], [0, 'zh'], [2, 'ja']].find(([i]) => p.w[i]) || (p.w[3] ? [3, p.w[3].slice(0, p.w[3].indexOf(':'))] : null);
    if (pic && !noPic) {
      const title = pic[0] === 3 ? p.w[3].slice(p.w[3].indexOf(':') + 1) : p.w[pic[0]];
      pageImage(title, pic[1]).then(i => { if (!i || box.hidden || !box.contains(links)) return; links.insertAdjacentHTML('beforebegin', figureHtml(i, s.imgSource || '圖片', esc)); });
    }
  }
}
function showZone(z) {
  const s = t(st.lang), col = st.langInfo.col, Z = ZONE[z.kind];
  const name = z.n[col] || z.n[0], note = z.d[col] || z.d[0];
  const links = [['zh-Hant', z.w[0]], ['en', z.w[1]]].filter(([, w]) => w).map(([lang, w]) => `<a href="${wikiLink(null, w, lang)}" target="_blank" rel="noopener">${esc(w)}</a>`).join(' · ');
  const yr = v => (v >= 9999 ? '' : String(Math.floor(v)));
  const box = $('#info'); delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><span class="star" style="color:${Z[0]}">${Z[1]}</span>${esc(name)}</h2>
    <p class="kind">${esc(Z[2 + col] || Z[2])}</p>
    <table class="facts"><tr><th>${s.zoneSpan}</th><td>${yr(z.a)} – ${yr(z.b)}</td></tr></table>
    ${note ? `<p class="desc">${esc(note)}</p>` : ''}
    ${links ? `<p class="links">${s.links}：${links}</p>` : ''}
    <p class="src">${esc(s.zoneSrc)}</p>`;
  box.hidden = false; box.querySelector('.x').onclick = () => hideInfo();
  addPlacePic(box, [[z.w[0], 'zh'], [z.w[1], 'en']]);
}
function showWork(id) {
  const c = reg(), s = t(st.lang), col = st.langInfo.col;
  const x = (c.works || []).find(q => q.id === id); if (!x) return;
  const [y0, m0] = regionYearMonth(c, x.a), [y1, m1] = regionYearMonth(c, x.b);
  const end = x.b >= c.months - 1 ? '' : s.ym(y1, m1);
  const name = x.n[col] || x.n[0], note = x.note[col] || x.note[0];
  const L = [['zh', 'zh-Hant'], ['en', 'en'], ['ja', 'ja']];
  const links = L.map(([k, lang], i) => x.w[i] ? `<a href="${wikiLink(null, x.w[i], lang)}" target="_blank" rel="noopener">${esc(x.w[i])}</a>` : '').concat(nativeLink(x.w), srcLink(x)).filter(Boolean).join(' · ');
  const box = $('#info');
  delete box.dataset.disputed; box.dataset.sticky = '1';
  box.innerHTML = `<button class="x" aria-label="close">×</button>
    <h2><span class="star" style="color:${WORK_COLOR[x.kind]}">${WORK_ICON[x.kind]}</span>${esc(name)}</h2>${origName(x.w, name)}
    <p class="kind">${s.workKinds[x.kind] || ''}</p>
    <table class="facts"><tr><th>${s.workSpan}</th><td>${s.ym(y0, m0)} – ${end}</td></tr></table>
    ${note ? `<p class="desc">${esc(note)}</p>` : ''}
    ${links ? `<p class="links">${s.links}：${links}</p>` : ''}
    <p class="src">${workSource(x, s, y0)}${x.kind === 'cable' && st.mode === 'taiwan' && x.id !== 'cb_tpc5' && x.id !== 'cb_tpkm' ? '<br>' + s.cableSrcSMC : ''}</p>`;
  box.hidden = false;
  box.querySelector('.x').onclick = () => hideInfo();
  addPlacePic(box, [[x.w[0], 'zh'], [x.w[1], 'en'], [x.w[0] ? '' : name.split(/[（(、,]/)[0], wikiLang()]]);
}
function showProvince(prov) {
  const s = t(st.lang), col = st.langInfo.col;
  const f = frame(st).feats.find(x => x.properties.prov?.id === prov.id);
  if (!f) { hideInfo(); return; }
  const { p, ctl, ctl2, fb } = f.properties;
  const admin = LAYERED.includes(st.mode) && st.layer === 'admin' && !fb;
  const c = reg();
  const govs = frame(st).govs.filter(g => c.offset + g.f === ctl);
  const box = $('#info');
  delete box.dataset.disputed; delete box.dataset.sticky;
  box.innerHTML = `<button class="x" aria-label="close" data-polity>×</button>
    <h2><i style="background:${P.color(p)}"></i>${esc(prov[st.lang] || prov.en || P.name(admin ? p : ctl, col))}</h2>
    ${admin ? `<h3>${s.division}：${esc(P.name(p, col))}</h3>${factionHtml(p)}` : ''}
    <h3><i class="sw" style="background:${P.color(ctl)}"></i>${s.controller}：${esc(P.name(ctl, col))}</h3>
    ${factionHtml(ctl)}
    ${govs.length ? `<p>${s.gov}：${govs.map(g => esc(g.n[col] || g.n[0])).join('、')}</p>` : ''}
    ${ctl2 != null ? `<h3><i class="sw" style="background:${P.color(ctl2)}"></i>${s.partly}：${esc(P.name(ctl2, col))}</h3>${factionHtml(ctl2)}` : ''}
`;
  box.hidden = false;
  box.querySelector('.x').onclick = () => { st.selected = null; app.selectedProv = null; hideInfo(); redraw(); };
}
function hideInfo() { const b = $('#info'); if (!b.hidden) b.hidden = true; for (const k of ['disputed', 'sticky', 'art']) if (k in b.dataset) delete b.dataset[k]; }
// change the page only when a value really changes: during playback these run every frame, and on phones (iOS
// Safari above all) a page that keeps changing under the finger swallows taps on the buttons and menus
function setText(el, v) { v = String(v); if (el.textContent !== v) el.textContent = v; }
function setHidden(el, v) { v = !!v; if (el.hidden !== v) el.hidden = v; }
function esc(x) { return String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

// ---------------------------------------------------------------- country-count sparkline
function drawSpark() {
  const c = $('#spark'), r = c.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1);
  if (!r.width) return;
  c.width = r.width * dpr; c.height = r.height * dpr;
  const g = c.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  g.clearRect(0, 0, r.width, r.height);
  g.beginPath(); g.moveTo(0, r.height);
  if (isChina()) {
    // number of governments claiming to be the ROC, month by month
    const c = reg();
    const n = st.mode === 'china'
      ? m => c.governments.filter(x => x.roc && x.a <= m && m <= x.b).length / 5
      : m => new Set(Object.values(c.control).map(l => { let cur = l[0]; for (const e of l) { if (e[0] <= m) cur = e; else break; } return cur[1]; })).size / 8;
    for (let x = 0; x <= r.width; x++) g.lineTo(x, r.height - Math.min(1, n(Math.round(x / r.width * (c.months - 1)))) * (r.height - 2));
  } else {
    const counts = store.meta.counts, max = Math.max(...counts);
    for (let x = 0; x <= r.width; x++) g.lineTo(x, r.height - countFor(posToYear(x / r.width)) / max * (r.height - 2));
  }
  g.lineTo(r.width, r.height); g.closePath();
  g.fillStyle = 'rgba(255,255,255,0.18)'; g.fill();
  app.sparkImg = g.getImageData(0, 0, c.width, c.height);
  drawSparkCursor();
}
function drawSparkCursor() {
  const c = $('#spark'); if (!app.sparkImg) return;
  const g = c.getContext('2d'); g.putImageData(app.sparkImg, 0, 0);
}

// ---------------------------------------------------------------- shareable URL (#y=1400&p=robinson…)
function readHash() {
  // ?m=taiwan&lang=en: the addresses search engines know (sitemap.xml); the #… state of a shared link wins over them
  const q = new URLSearchParams(location.search);
  if (MODES.includes(q.get('m')) && q.get('m') !== 'fgo') st.mode = q.get('m');
  if (LANGS.some(l => l.id === q.get('lang'))) { st.lang = q.get('lang'); st.langInfo = LANGS.find(l => l.id === st.lang); app.queryLang = true; }
  const h = new URLSearchParams(location.hash.slice(1));
  if (h.has('y')) st.year = +h.get('y');
  if (PROJECTIONS.includes(h.get('p'))) st.projection = h.get('p');
  if (st.projection === 'schematic' && (h.get('m') || st.mode) !== 'internet') st.projection = 'equirect';
  if (BASES.includes(h.get('b'))) { st.basemap = h.get('b'); app.baseChosen = true; }
  if (h.has('v')) st.pov = h.get('v');
  if (MODES.includes(h.get('m'))) st.mode = h.get('m');
  if (h.has('t')) { st.cm = +h.get('t') || 0; app.hashT = true; }
  st.layers = { control: h.get('L') !== 'admin', admin: ['admin', 'both'].includes(h.get('L')) };
  st.layer = st.layers.control ? 'control' : 'admin';
  st.overseas = h.get('o') === '1';
  if (BEARINGS[h.get('u')] != null) st.bearing = h.get('u');
  if (h.has('l') && LANGS.some(l => l.id === h.get('l'))) { st.lang = h.get('l'); st.langInfo = LANGS.find(l => l.id === st.lang); }
  const sp = +safeGet('speed'); if (SPEEDS.includes(sp)) st.speed = sp;
  const c = (h.get('c') || '').split(',').map(Number);
  if (c.length === 3 && c.every(isFinite)) app.initialView = { lon: c[0], lat: c[1], k: c[2] };
}
function writeHashSoon() { clearTimeout(hashT); hashT = setTimeout(writeHash, 400); }
function writeHash() {
  const v = currentView();
  const h = new URLSearchParams({ m: st.mode, t: st.cm, o: st.overseas ? 1 : 0, L: st.layers.control && st.layers.admin ? 'both' : st.layer, y: st.year, p: st.projection, b: st.basemap, v: st.pov, l: st.lang, c: [v.lon, v.lat, v.k].map(x => (isFinite(x) ? x : 0).toFixed(2)).join(',') });
  if (st.bearing && st.bearing !== 'n' && st.bearing !== 'free') h.set('u', st.bearing);
  history.replaceState(null, '', '#' + h.toString());
}

// ---- event system (hidden until ?events is in the URL) ----
if (eventsEnabled()) setupEvents();
async function setupEvents() {
  const L = app.eventLayer = new EventLayer(app);
  const idx = await L.loadIndex().catch(() => null); if (!idx) return;
  const box = document.createElement('label'); box.className = 'sel';
  box.innerHTML = '<span>Event</span><select id="evSel"><option value="">—</option></select>';
  $('#showMenu').append(box);
  const col = () => st.langInfo.col;
  const fill = () => { $('#evSel').innerHTML = '<option value="">—</option>' + Object.entries(idx.categories).map(([c, v]) =>
    `<optgroup label="${esc(v.name[col()] || v.name[0])}">` + idx.events.filter(e => e.category === c).map(e => `<option value="${e.id}">${esc(e.title[col()] || e.title[0])} (${e.start.slice(0, 4)})</option>`).join('') + '</optgroup>').join(''); };
  fill();
  const panel = document.createElement('div'); panel.id = 'evPlayer'; panel.hidden = true; document.body.append(panel);
  const show = () => {
    const ev = L.ev; if (!ev) { panel.hidden = true; redraw(); return; }
    const k = L.frame, c = col(), cat = idx.categories[ev.category];
    panel.hidden = false;
    panel.innerHTML = `<div class="evcat" style="background:${cat.color}">${esc(cat.name[c] || cat.name[0])}</div>
      <h3>${esc(ev.title[c] || ev.title[0])}</h3>
      <div class="evdate">${k.date} <span>(${L.i + 1}/${ev.keyframes.length})</span></div>
      <p>${esc(k.caption[c] || k.caption[0])}</p>
      <div class="evsides">${ev.sides.map(sd => `<span><i style="background:${sd.color}"></i>${esc(sd.name[c] || sd.name[0])}</span>`).join('')}</div>
      <div class="evnav"><button data-d="-1">◀</button><button data-d="1">▶</button><button data-d="x">✕</button></div>
      <div class="evsrc">${k.src.map(j => `<a href="${esc(ev.sources[j].url)}" target="_blank" rel="noopener">${esc(ev.sources[j].title)}</a>`).join('<br>')}</div>`;
    const y = +k.date.slice(0, k.date.indexOf('-', 1) > 0 ? k.date.indexOf('-', 1) : undefined);
    if (st.year !== y) setYear(y); else redraw();
  };
  panel.addEventListener('click', e => {
    const d = e.target.dataset?.d; if (!d) return;
    if (d === 'x') { L.close(); $('#evSel').value = ''; } else L.step(+d);
    show();
  });
  $('#evSel').addEventListener('change', async e => {
    if (!e.target.value) { L.close(); show(); return; }
    const ev = await L.open(e.target.value);
    if (st.mode !== 'world') await setMode('world');
    if (st.projection === 'globe') app.globe?.setCenter({ ...ev.view, k: ev.view.k * 0.7 }); else app.flat.setCenter(ev.view);
    show();
  });
}
