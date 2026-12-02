# Japan's official generating capacity: 資源エネルギー庁 電力調査統計 1-(2) 都道府県別発電所数、出力 (the newest month's sheet
# of data-pipeline/sources/energy/jp_1-2.xlsx, fetched by fetch-official.ps1 -Only jp). Used by build-official.py.
# The table covers the power stations of 電気事業者 only: self-generation and small rooftop solar are not in it.
# Solar and wind: where data-pipeline/sources/energy/jp_fit_a.xlsx is there (FIT／FIP 情報公表用ウェブサイト「A表 都道府県別
# 認定・導入量」, fetched by the same script), its 導入量 take their place, nationally and by prefecture: they include the
# rooftop solar of homes and factories that the utilities' table leaves out.
# Its thermal column includes the biomass and waste plants, which it lists again apart (再掲): they are taken out of
# thermal here and shown as their own fuels. Checked against the table's own 合計 row and each prefecture's 計.
import os, re, sys

COAL, GAS, OIL, NUCLEAR, HYDRO, WIND, SOLAR, BIO, GEO, WASTE, STORAGE, COGEN, PETCOKE, TIDE, OTHER, THERMAL = range(16)
# columns (0-based) of the kW figures
COL = {'hydro': 5, 'thermal': 7, 'nuclear': 9, 'wind': 11, 'solar': 13, 'geo': 15, 'bio': 17, 'waste': 19, 'storage': 21, 'sub': 23, 'other': 25, 'total': 27}
PREF_EN = ['Hokkaido', 'Aomori', 'Iwate', 'Miyagi', 'Akita', 'Yamagata', 'Fukushima', 'Ibaraki', 'Tochigi', 'Gunma', 'Saitama', 'Chiba',
           'Tokyo', 'Kanagawa', 'Niigata', 'Toyama', 'Ishikawa', 'Fukui', 'Yamanashi', 'Nagano', 'Gifu', 'Shizuoka', 'Aichi', 'Mie',
           'Shiga', 'Kyoto', 'Osaka', 'Hyogo', 'Nara', 'Wakayama', 'Tottori', 'Shimane', 'Okayama', 'Hiroshima', 'Yamaguchi',
           'Tokushima', 'Kagawa', 'Ehime', 'Kochi', 'Fukuoka', 'Saga', 'Nagasaki', 'Kumamoto', 'Oita', 'Miyazaki', 'Kagoshima', 'Okinawa']
# 繁體 / 简体 forms where they differ from the Japanese (the rest are written alike)
HANT = str.maketrans({'県': '縣', '児': '兒', '広': '廣', '徳': '德', '縄': '繩', '栃': '櫪'})
HANS = str.maketrans({'県': '县', '児': '儿', '広': '广', '島': '岛', '岡': '冈', '縄': '绳', '賀': '贺', '愛': '爱', '東': '东', '長': '长',
                      '庫': '库', '葉': '叶', '栃': '枥', '沖': '冲', '馬': '马', '徳': '德'})


def build(path, mid):
    import openpyxl
    wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    ws = wb.worksheets[-1]                                  # the newest month
    rows = [list(r) for r in ws.iter_rows(values_only=True)]
    title = str(rows[0][0] or '')
    m = re.search(r'（([０-９\d]+)年([０-９\d]+)月分）', title)
    if not m: sys.exit('Japan: no month in the sheet title ' + title)
    z2h = str.maketrans('０１２３４５６７８９', '0123456789')
    ym = f"{int(m.group(1).translate(z2h))}-{int(m.group(2).translate(z2h)):02d}"
    kw = lambda r, k: float(r[COL[k]] or 0)

    def fuels(r):
        bio, waste = kw(r, 'bio'), kw(r, 'waste')
        th = kw(r, 'thermal') - bio - waste
        if th < -1: sys.exit(f'Japan {r[3]}: biomass and waste exceed thermal')
        v = {HYDRO: kw(r, 'hydro'), THERMAL: th, NUCLEAR: kw(r, 'nuclear'), WIND: kw(r, 'wind'), SOLAR: kw(r, 'solar'), GEO: kw(r, 'geo'),
             BIO: bio, WASTE: waste, STORAGE: kw(r, 'storage'), OTHER: kw(r, 'other')}
        # the table's own sums: new energy subtotal and the prefecture's total
        if abs(kw(r, 'wind') + kw(r, 'solar') + kw(r, 'geo') + kw(r, 'storage') - kw(r, 'sub')) > 2: sys.exit(f'Japan {r[3]}: 小計 differs')
        if abs(sum(v.values()) - kw(r, 'total')) > 2: sys.exit(f'Japan {r[3]}: 計 differs ({sum(v.values())} / {kw(r, "total")})')
        return {f: round(x / 1000, 1) for f, x in v.items() if x > 0}            # kW → MW

    nat, reg, total_row = {}, {}, None
    for r in rows:
        if r[3] == '合計': total_row = r; continue
        if not (r[2] and re.fullmatch(r'\d\d', str(r[2]))): continue
        i, name = int(r[2]) - 1, str(r[3]).strip()
        if name not in mid: sys.exit('Japan: no outline for ' + name)
        v = fuels(r)
        for f, x in v.items(): nat[f] = round(nat.get(f, 0) + x, 1)
        reg[name] = {'n': [PREF_EN[i], name.translate(HANT), name.translate(HANS), name], 'c': mid[name], 'v': v}
    if len(reg) != 47: sys.exit(f'Japan: {len(reg)} prefectures')
    if not total_row: sys.exit('Japan: no 合計 row')
    tot = fuels(total_row)
    for f, x in tot.items():
        if abs(nat.get(f, 0) - x) > 1: sys.exit(f'Japan: the prefectures add to {nat.get(f, 0)} MW of fuel {f}, 合計 says {x}')
    fsrc = None
    fp = os.path.join(os.path.dirname(path), 'jp_fit_a.xlsx')
    if os.path.exists(fp):
        F, when = fit(fp)
        if set(F) != set(reg): sys.exit('Japan FIT: prefectures differ from the utilities table')
        for name, (sol, wind) in F.items():
            for f, x in ((SOLAR, sol), (WIND, wind)):
                if x > 0: reg[name]['v'][f] = round(x / 1000, 1)
                else: reg[name]['v'].pop(f, None)
        for f, i in ((SOLAR, 0), (WIND, 1)): nat[f] = round(sum(v[i] for v in F.values()) / 1000, 1)
        fu = os.path.join(os.path.dirname(fp), 'jp_fit_a.url')
        parts = open(fu, encoding='utf-8-sig').read().strip().split('\t') if os.path.exists(fu) else []
        fsrc = {'t': 'FIT／FIP 情報公表用ウェブサイト A表 都道府県別認定・導入量', 'u': parts[2] if len(parts) > 2 else 'https://www.fit-portal.go.jp/PublicInfoSummary',
                'd': when, 'org': '資源エネルギー庁'}
        print('Japan FIT/FIP:', when, 'solar', round(nat[SOLAR]), 'MW, wind', round(nat[WIND]), 'MW')
    url = ''
    u = os.path.join(os.path.dirname(path), 'jp_1-2.url')
    if os.path.exists(u): url = open(u, encoding='utf-8-sig').read().strip()
    print('Japan:', ym, len(reg), 'prefectures, solar', round(nat.get(SOLAR, 0)), 'MW, wind', round(nat.get(WIND, 0)), 'MW')
    return {'src': {'t': '資源エネルギー庁 電力調査統計 1-(2) 都道府県別発電所数、出力', 'u': url or 'https://www.enecho.meti.go.jp/statistics/electric_power/ep002/results.html',
                    'd': ym, 'org': '資源エネルギー庁'},
            **({'regSrc': fsrc, 'natFit': [SOLAR, WIND]} if fsrc else {}),
            'nat': nat, 'reg': reg, 'regKinds': [SOLAR, WIND], 'scope': 'utility'}


def fit(path):
    """FIT/FIP A表: each prefecture's solar and wind in operation (導入量, kW), the newly certified (新規認定分) and those
    carried over from the earlier schemes (移行認定分) together. The columns are found by their headings: under 太陽光
    the 10kW未満 and 10kW以上 columns (the うち… columns beside them are parts of these), under 風力 20kW未満 and 20kW以上.
    Each sheet's prefectures are checked against its 合計 row. Returns ({prefecture: [solar, wind]}, 'YYYY-MM')."""
    import openpyxl
    wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    out = {}
    for kind in ('導入容量（新規認定分）', '導入容量（移行認定分）'):
        ws = next((w for w in wb.worksheets if kind in str(w.cell(1, 1).value or '')), None)
        if ws is None: sys.exit('Japan FIT: no sheet ' + kind)
        rows = [list(r) for r in ws.iter_rows(values_only=True)]
        g, h = rows[2], rows[3]                              # group headings, size headings

        def cols(group, sizes):
            start = next(i for i, x in enumerate(g) if x and group in str(x))
            end = next((i for i in range(start + 1, len(g)) if g[i]), len(g))
            c = [i for i in range(start, end) if h[i] and str(h[i]).replace('\n', '') in sizes]
            if len(c) != 2: sys.exit(f'Japan FIT {kind}: {group} columns {c}')
            return c
        sc, wc = cols('太陽光', ('10kW未満', '10kW以上')), cols('風力', ('20kW未満', '20kW以上'))
        num = lambda r, c: sum(float(r[i] or 0) for i in c)
        part, total = {}, None
        for r in rows[4:]:
            name = re.sub(r'\s', '', str(r[0] or ''))
            if not name or not any(isinstance(x, (int, float)) for x in r[1:]): continue
            if name == '合計': total = (num(r, sc), num(r, wc)); continue
            part[name] = (num(r, sc), num(r, wc))
        if total is None: sys.exit(f'Japan FIT {kind}: no 合計 row')
        for j, label in ((0, 'solar'), (1, 'wind')):
            got = sum(v[j] for v in part.values())
            if abs(got - total[j]) > max(10, total[j] * 1e-5): sys.exit(f'Japan FIT {kind} {label}: prefectures add to {got:.0f} kW, 合計 says {total[j]:.0f}')
        for name, (a, b) in part.items():
            o = out.setdefault(name, [0.0, 0.0]); o[0] += a; o[1] += b
    if len(out) != 47: sys.exit(f'Japan FIT: {len(out)} prefectures')
    when = ''
    u = os.path.join(os.path.dirname(path), 'jp_fit_a.url')
    if os.path.exists(u):
        parts = open(u, encoding='utf-8-sig').read().strip().split('\t')
        m = re.search(r'(\d{4})年(\d{1,2})月', (parts[1] if len(parts) > 1 else '').translate(str.maketrans('０１２３４５６７８９', '0123456789')))
        if m: when = f'{m.group(1)}-{int(m.group(2)):02d}'
    return out, when or '?'
