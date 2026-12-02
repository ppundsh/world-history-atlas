# Official generating capacity for the water and power modes of Japan, Korea, the PRC and the Americas (the United
# States, Mexico, Brazil, Argentina: see the tables' own comment lines in official/)
# → public/data/econ/official_<region>.json (src/official.js).
# Each file has the national capacity by fuel (the panel) and, where the agency publishes it, each region's
# capacity by fuel (circles at the region's middle, like Taiwan's counties).
#   Korea  data-pipeline/energy/official/kr_epsis.json        전력거래소 EPSIS 발전기 현황 (every generator, summed
#          by 지역 and 발전원; fetch-official.ps1 -Only kr refreshes it)
#   PRC    data-pipeline/energy/official/cn_nea_national.tsv  国家能源局 全国电力统计 (national, by type)
#          data-pipeline/energy/official/cn_nea_solar_*.tsv   国家能源局 光伏发电建设情况 (solar by province)
#          The agency publishes both tables as pictures; they are copied by hand, so this script checks them against
#          their own totals and stops when they differ.
#   Japan  data-pipeline/sources/energy/jp_1-2.xlsx           資源エネルギー庁 電力調査統計 1-(2) 都道府県別発電所数、出力
#          (fetch-official.ps1 downloads it: the agency's site does not answer requests from the cloud)
# The regions' middles come from the modes' own outlines (public/data/<mode>_units.json).
#   python data-pipeline/energy/build-official.py
import glob, json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
HERE = os.path.join(ROOT, 'data-pipeline', 'energy', 'official')
SRC = os.path.join(ROOT, 'data-pipeline', 'sources', 'energy')
OUT = os.path.join(ROOT, 'public', 'data', 'econ')
DATA = os.path.join(ROOT, 'public', 'data')

# the fuels of src/econ.js FUEL
COAL, GAS, OIL, NUCLEAR, HYDRO, WIND, SOLAR, BIO, GEO, WASTE, STORAGE, COGEN, PETCOKE, TIDE, OTHER, THERMAL = range(16)


def rows(path):
    return [l.rstrip('\n').split('\t') for l in open(path, encoding='utf-8') if l.strip() and not l.startswith('#')][1:]


# ---- the regions' middles: the area-weighted middle of all their outer rings -----------------------------------
def middles(mode, key):
    t = json.load(open(os.path.join(DATA, mode + '_units.json'), encoding='utf-8'))
    sx, sy = t['transform']['scale'], t['transform']['translate']
    arcs = []
    for a in t['arcs']:
        x = y = 0; pts = []
        for dx, dy in a: x += dx; y += dy; pts.append((x * sx[0] + sy[0], y * sx[1] + sy[1]))
        arcs.append(pts)
    def ring(ix):
        out = []
        for i in ix:
            p = arcs[i] if i >= 0 else arcs[~i][::-1]
            out.extend(p if not out else p[1:])
        return out
    from shapely.geometry import Polygon
    from shapely.ops import unary_union, polylabel
    acc = {}
    for g in next(iter(t['objects'].values()))['geometries']:
        k = key(g['properties'])
        if not k: continue
        polys = g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']] if g['type'] == 'Polygon' else []
        for poly in polys:
            q = Polygon(ring(poly[0]), [ring(h) for h in poly[1:]])
            if q.is_valid and q.area > 0: acc.setdefault(k, []).append(q)
    # the middle of the largest piece; when that falls outside it (Gyeonggi round Seoul, Hebei round Beijing and
    # Tianjin), the point farthest inside it instead
    out = {}
    for k, ps in acc.items():
        u = unary_union(ps); big = max(getattr(u, 'geoms', [u]), key=lambda x: x.area)
        c = big.centroid
        if not big.contains(c): c = polylabel(big, tolerance=0.01)
        out[k] = [round(c.x, 3), round(c.y, 3)]
    return out


def add(d, f, mw):
    if mw: d[f] = round(d.get(f, 0) + mw, 1)


def write(region, out):
    os.makedirs(OUT, exist_ok=True)
    p = os.path.join(OUT, 'official_' + region + '.json')
    json.dump(out, open(p, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
    print(region, 'national', round(sum(out['nat'].values())), 'MW;', len(out.get('reg', {})), 'regions →', p)


# ---- Korea -----------------------------------------------------------------------------------------------------
KR_FUEL = {'태양에너지': SOLAR, '풍력에너지': WIND, '가스': GAS, '석탄': COAL, '석탄가스화에너지': COAL, '원자력': NUCLEAR,
           '수력에너지': HYDRO, '양수': STORAGE, '바이오에너지': BIO, '석유': OIL, '해양에너지': TIDE, '연료전지': OTHER,
           '폐기물에너지': WASTE}
KR_ISO = {'서울': 'KR-11', '부산': 'KR-26', '대구': 'KR-27', '인천': 'KR-28', '광주': 'KR-29', '대전': 'KR-30', '울산': 'KR-31',
          '세종': 'KR-50', '경기': 'KR-41', '강원': 'KR-42', '충북': 'KR-43', '충남': 'KR-44', '전북': 'KR-45', '전남': 'KR-46',
          '경북': 'KR-47', '경남': 'KR-48', '제주': 'KR-49'}
KR_NAME = {'서울': ['Seoul', '首爾', '首尔', 'ソウル'], '부산': ['Busan', '釜山', '釜山', '釜山'], '대구': ['Daegu', '大邱', '大邱', '大邱'],
           '인천': ['Incheon', '仁川', '仁川', '仁川'], '광주': ['Gwangju', '光州', '光州', '光州'], '대전': ['Daejeon', '大田', '大田', '大田'],
           '울산': ['Ulsan', '蔚山', '蔚山', '蔚山'], '세종': ['Sejong', '世宗', '世宗', '世宗'], '경기': ['Gyeonggi', '京畿道', '京畿道', '京畿道'],
           '강원': ['Gangwon', '江原', '江原', '江原'], '충북': ['North Chungcheong', '忠清北道', '忠清北道', '忠清北道'],
           '충남': ['South Chungcheong', '忠清南道', '忠清南道', '忠清南道'], '전북': ['North Jeolla', '全羅北道', '全罗北道', '全羅北道'],
           '전남': ['South Jeolla', '全羅南道', '全罗南道', '全羅南道'], '경북': ['North Gyeongsang', '慶尚北道', '庆尚北道', '慶尚北道'],
           '경남': ['South Gyeongsang', '慶尚南道', '庆尚南道', '慶尚南道'], '제주': ['Jeju', '濟州', '济州', '済州']}


def korea_refresh():
    """fetch-official.ps1 -Only kr: sum the generator list again into official/kr_epsis.json"""
    raw, page = os.path.join(SRC, 'kr_epsis_raw.js'), os.path.join(SRC, 'kr_epsis_page.html')
    if not os.path.exists(raw): return
    import re
    t = open(raw, encoding='utf-8', errors='replace').read()
    g = lambda blk, k: (re.search('"' + k + r'"\s*:\s*"([^"]*)"', blk) or [None, None])[1]
    agg, n = {}, 0
    for blk in t.split('gridData.push(')[1:]:
        blk = blk.split('});')[0]
        mw, f, r = g(blk, 'c4'), g(blk, 'c7'), g(blk, 'c10')
        if not f or mw is None: continue
        n += 1; d = agg.setdefault(r or '?', {}); d[f] = d.get(f, 0) + float(mw)
    if n < 1000: sys.exit(f'Korea: only {n} generators in {raw}')
    m = re.search(r'기준일자\s*:\s*(\d{4}-\d{2}-\d{2})', open(page, encoding='utf-8', errors='replace').read()) if os.path.exists(page) else None
    old = json.load(open(os.path.join(HERE, 'kr_epsis.json'), encoding='utf-8'))
    old['region'] = {r: {f: round(v, 1) for f, v in d.items()} for r, d in agg.items() if r != '?'}
    import datetime   # the page's 기준일자, else the day the list was fetched
    old['date'] = m.group(1) if m else datetime.date.fromtimestamp(os.path.getmtime(raw)).isoformat()
    json.dump(old, open(os.path.join(HERE, 'kr_epsis.json'), 'w', encoding='utf-8'), ensure_ascii=False)
    print('Korea:', n, 'generators summed, as of', old['date'])


def korea():
    korea_refresh()
    src = json.load(open(os.path.join(HERE, 'kr_epsis.json'), encoding='utf-8'))
    mid = middles('korea', lambda p: p.get('id') if str(p.get('id', '')).startswith('KR-') else None)
    nat, reg = {}, {}
    for name, by in src['region'].items():
        iso = KR_ISO.get(name)
        if not iso or iso not in mid: sys.exit('Korea: no outline for ' + name)
        r = {}
        for k, mw in by.items():
            if k not in KR_FUEL: sys.exit('Korea: unknown 발전원 ' + k)
            add(r, KR_FUEL[k], mw); add(nat, KR_FUEL[k], mw)
        reg[name] = {'n': KR_NAME[name], 'c': mid[iso], 'v': r}
    write('korea', {'src': {'t': '전력거래소 EPSIS 발전기 현황', 'u': src['url'], 'd': src['date'], 'org': '한국전력거래소'},
                    'nat': nat, 'reg': reg, 'regKinds': [SOLAR, WIND]})


# ---- PRC -------------------------------------------------------------------------------------------------------
CN_ISO = {'北京': 'BJ', '天津': 'TJ', '河北': 'HE', '山西': 'SX', '内蒙古': 'NM', '辽宁': 'LN', '吉林': 'JL', '黑龙江': 'HL', '上海': 'SH',
          '江苏': 'JS', '浙江': 'ZJ', '安徽': 'AH', '福建': 'FJ', '江西': 'JX', '山东': 'SD', '河南': 'HA', '湖北': 'HB', '湖南': 'HN',
          '广东': 'GD', '广西': 'GX', '海南': 'HI', '重庆': 'CQ', '四川': 'SC', '贵州': 'GZ', '云南': 'YN', '西藏': 'XZ', '陕西': 'SN',
          '甘肃': 'GS', '青海': 'QH', '宁夏': 'NX', '新疆': 'XJ'}
CN_PIECE = {'chamdo': 'XZ', 'sc_w': 'SC', 'zhoushan': 'ZJ'}     # parts of a province drawn apart in the PRC mode
CN_T2S = str.maketrans('东龙苏庆贵陕肃宁辽广内', '東龍蘇慶貴陝肅寧遼廣內')
CN_EN = {'北京': 'Beijing', '天津': 'Tianjin', '河北': 'Hebei', '山西': 'Shanxi', '内蒙古': 'Inner Mongolia', '辽宁': 'Liaoning', '吉林': 'Jilin',
         '黑龙江': 'Heilongjiang', '上海': 'Shanghai', '江苏': 'Jiangsu', '浙江': 'Zhejiang', '安徽': 'Anhui', '福建': 'Fujian', '江西': 'Jiangxi',
         '山东': 'Shandong', '河南': 'Henan', '湖北': 'Hubei', '湖南': 'Hunan', '广东': 'Guangdong', '广西': 'Guangxi', '海南': 'Hainan',
         '重庆': 'Chongqing', '四川': 'Sichuan', '贵州': 'Guizhou', '云南': 'Yunnan', '西藏': 'Tibet', '陕西': 'Shaanxi', '甘肃': 'Gansu',
         '青海': 'Qinghai', '宁夏': 'Ningxia', '新疆': 'Xinjiang'}
CN_TYPE = {'水电': HYDRO, '火电': THERMAL, '核电': NUCLEAR, '风电': WIND, '太阳能发电': SOLAR}


def check(label, total, parts):
    if abs(total - sum(parts)) > max(2, total * 0.0002): sys.exit(f'{label}: the parts add to {sum(parts):.1f}, the table says {total}')


def prc():
    nat_rows = rows(os.path.join(HERE, 'cn_nea_national.tsv'))
    total = float(nat_rows[0][1]); nat = {}
    check('PRC national', total, [float(r[1]) for r in nat_rows[1:]])
    for k, v in nat_rows[1:]: add(nat, CN_TYPE[k], float(v) * 10)            # 万千瓦 → MW
    solar_file = sorted(glob.glob(os.path.join(HERE, 'cn_nea_solar_*.tsv')))[-1]
    head = open(solar_file, encoding='utf-8').readline()
    sr = rows(solar_file); tot = sr[0]
    for i in (1, 2, 3): check('PRC solar column %d' % i, float(tot[i]), [float(r[i]) for r in sr[1:]])
    for r in sr[1:]: check('PRC solar ' + r[0], float(r[1]), [float(r[2]), float(r[3])])
    mid = middles('prc', lambda p: CN_PIECE.get(p.get('id')) or (p['id'][3:] if str(p.get('id', '')).startswith('CN-') else None))
    reg = {}
    for r in sr[1:]:
        iso = CN_ISO[r[0]]
        if iso not in mid: sys.exit('PRC: no outline for ' + r[0])
        reg[r[0]] = {'n': [CN_EN[r[0]], r[0].translate(CN_T2S), r[0], r[0]], 'c': mid[iso], 'v': {SOLAR: round(float(r[1]) * 10, 1)},
                     'parts': {'c': round(float(r[2]) * 10, 1), 'd': round(float(r[3]) * 10, 1)}}
    import re
    u = lambda s: re.search(r'https?://\S+', s).group(0)
    nat_head = open(os.path.join(HERE, 'cn_nea_national.tsv'), encoding='utf-8').readline()
    write('prc', {'src': {'t': '国家能源局 全国电力统计数据（2026年1-10月）', 'u': u(nat_head), 'd': '2026-10', 'org': '国家能源局'},
                  'regSrc': {'t': '国家能源局 2026年前三季度光伏发电建设情况', 'u': u(head), 'd': '2026-09', 'org': '国家能源局'},
                  'nat': nat, 'reg': reg, 'regKinds': [SOLAR]})


# ---- Japan -----------------------------------------------------------------------------------------------------
def japan():
    p = os.path.join(SRC, 'jp_1-2.xlsx')
    if not os.path.exists(p): print('Japan: no', p, '(run fetch-official.ps1 first); skipped'); return
    import jp_meti
    write('japan', jp_meti.build(p, middles('japan', lambda q: q.get('pref'))))


# ---- the Americas ------------------------------------------------------------------------------------------------
FUEL_IX = {'Coal': COAL, 'Gas': GAS, 'Oil': OIL, 'Nuclear': NUCLEAR, 'Hydro': HYDRO, 'Wind': WIND, 'Solar': SOLAR, 'Biomass': BIO,
           'Geothermal': GEO, 'Waste': WASTE, 'Storage': STORAGE, 'Cogeneration': COGEN, 'Petcoke': PETCOKE, 'Other': OTHER, 'Thermal': THERMAL}


def table(name):
    """a TSV of official/ with its source in the comment lines (the line with the http address) and a header row"""
    lines = open(os.path.join(HERE, name), encoding='utf-8').read().splitlines()
    import re
    url = next((re.search(r'https?://\S+', l).group(0) for l in lines if l.startswith('#') and 'http' in l), '')
    body = [l.split('\t') for l in lines if l.strip() and not l.startswith('#')]
    return url, body[0], body[1:]


def national(name):
    """a national table: (label, MW, fuel) rows after a 'total' row, checked against it"""
    url, head, rows_ = table(name)
    total = float(rows_[0][1]); parts = rows_[1:]
    check(name, total, [float(r[1]) for r in parts])
    nat = {}
    for r in parts: add(nat, FUEL_IX[r[2]], float(r[1]))
    return url, nat


def division_names(mode):
    """the country mode's own names of its divisions (region json: divisions, by unit id)"""
    d = json.load(open(os.path.join(DATA, mode + '.json'), encoding='utf-8'))
    divs = d.get('divisions', [])
    # each unit's division now: the last entry of its history in admin ([month, division index, …])
    return {u: divs[h[-1][1]]['n'] for u, h in d.get('admin', {}).items() if h and 0 <= h[-1][1] < len(divs)}


def usa():
    url, head, rows_ = table('us_eia860m_state.tsv')
    surl, _, small = table('us_eia_smallpv.tsv')
    sm = {r[0]: float(r[1]) for r in small if r[0] != 'total'}
    stot = next(float(r[1]) for r in small if r[0] == 'total')
    mid = middles('usa', lambda p: p.get('id') if len(str(p.get('id', ''))) == 2 else None)
    names = division_names('usa')
    nat, reg = {}, {}
    for r in rows_:
        st, v = r[0], {}
        for f, x in zip(head[1:], r[1:]): add(v, FUEL_IX[f], float(x))
        add(v, SOLAR, sm.get(st, 0))                       # rooftops and other small systems
        for f, x in v.items(): add(nat, f, x)
        if st not in mid: sys.exit('USA: no outline for ' + st)
        reg[st] = {'n': names.get(st, [st] * 4), 'c': mid[st], 'v': v}
    add(nat, SOLAR, stot - sum(sm.values()))              # small-scale solar of states the table gives no figure for
    write('usa', {'src': {'t': 'U.S. EIA-860M Monthly Generator Inventory', 'u': url, 'd': '2026-10', 'org': 'U.S. Energy Information Administration'},
                  'regSrc': {'t': 'EIA Electric Power Monthly, Table 6.2.B (small-scale solar)', 'u': surl, 'd': '2026-09', 'org': 'U.S. Energy Information Administration'},
                  'nat': nat, 'reg': reg, 'regKinds': [SOLAR, WIND]})


def brazil():
    nurl, nat = national('br_mme_boletim.tsv')
    url, head, rows_ = table('br_ons_state.tsv')
    mid = middles('brazil', lambda p: p.get('id') if str(p.get('id', '')).startswith('br_') else None)
    names = division_names('brazil')
    reg = {}
    for r in rows_:
        uf = r[0]
        if uf == 'PY': continue                              # Itaipu's Paraguayan half
        key = 'br_' + uf.lower()
        if key not in mid: sys.exit('Brazil: no outline for ' + uf)
        v = {}
        for f, x in zip(head[1:], r[1:]): add(v, FUEL_IX[f], float(x))
        reg[uf] = {'n': names.get(key, [uf] * 4), 'c': mid[key], 'v': v}
    write('brazil', {'src': {'t': 'MME/SNEE Boletim Mensal de Monitoramento do Sistema Elétrico (ANEEL SIGA + MMGD)', 'u': nurl, 'd': '2026-08', 'org': 'Ministério de Minas e Energia'},
                     'regSrc': {'t': 'ONS Dados Abertos — Capacidade Instalada de Geração (usinas despachadas)', 'u': url, 'd': '2026-12', 'org': 'Operador Nacional do Sistema Elétrico'},
                     'nat': nat, 'reg': reg, 'regKinds': [SOLAR, WIND]})


def mexico():
    url, nat = national('mx_sener_pdse.tsv')
    write('mexico', {'src': {'t': 'SENER, Plan de Desarrollo del Sector Eléctrico 2025–2039 (Tabla 2.1 y Generación Distribuida)', 'u': url, 'd': '2024-12', 'org': 'Secretaría de Energía'},
                     'nat': nat, 'regKinds': []})


def argentina():
    url, nat = national('ar_se_trimestral.tsv')
    write('argentina', {'src': {'t': 'Secretaría de Energía, Informe Trimestral de Coyuntura Energética (3T 2025)', 'u': url, 'd': '2025-09', 'org': 'Secretaría de Energía'},
                        'nat': nat, 'regKinds': []})


if __name__ == '__main__':
    sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
    korea(); prc(); japan(); usa(); brazil(); mexico(); argentina()
    import asof; asof.build()
