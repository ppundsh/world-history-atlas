# Solar and wind for the water and power mode → public/data/econ/renew_tw.json (src/renew.js).
# Reads what fetch-energy.ps1 downloaded into data-pipeline/sources/energy/:
#   solar_0.dat       a zip of PDFs, one per year from 2015 (民國 104): approved solar installations (同意備案) by county
#                     and month, with the year's total; parsed with pdftotext (Poppler) or, failing that, pdfplumber
#   renew_monthly.csv the national installed renewable capacity by month (千瓩 = MW)
#   osm_solar.json    the solar farms mapped as areas in OpenStreetMap (ODbL)
#   python data-pipeline/energy/build-renew.py
# The county figures are the approvals summed year by year, not what has been built: the agency notes that the two
# differ. The wind table (wind_county.csv) is approvals as well, and for offshore wind they run far ahead of what
# is built (some 11 GW approved against 5 GW in service), so wind is not drawn by county; its national total comes
# from the monthly figures and its plants stay on the map.
import csv, io, json, math, os, re, shutil, subprocess, sys, zipfile

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
SRC = os.path.join(ROOT, 'data-pipeline', 'sources', 'energy')
OUT = os.path.join(ROOT, 'public', 'data', 'econ', 'renew_tw.json')
COUNTIES = ['基隆市', '臺北市', '新北市', '桃園市', '新竹縣', '新竹市', '宜蘭縣', '苗栗縣', '臺中市', '彰化縣', '雲林縣', '南投縣',
            '嘉義縣', '嘉義市', '臺南市', '高雄市', '屏東縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣']
TOK = re.compile(r'[\d,]+(?:\.\d+)?|-')
num = lambda x: 0.0 if x in ('-', '') else float(x.replace(',', ''))


def pdf_text(data):
    if shutil.which('pdftotext'):
        p = subprocess.run(['pdftotext', '-layout', '-', '-'], input=data, capture_output=True)
        if p.returncode == 0 and p.stdout: return p.stdout.decode('utf-8', 'replace')
    import pdfplumber
    with pdfplumber.open(io.BytesIO(data)) as pdf:
        return '\n'.join(pg.extract_text(layout=True) or '' for pg in pdf.pages)


def solar_years():
    years = {}
    with zipfile.ZipFile(os.path.join(SRC, 'solar_0.dat')) as z:
        for name in z.namelist():
            if not name.lower().endswith('.pdf'): continue
            t = pdf_text(z.read(name))
            m = re.search(r'(\d{3})\s*年', t)
            if not m: sys.exit('no year in ' + repr(name))
            y, lines, out = int(m.group(1)) + 1911, t.splitlines(), {}
            for c in COUNTIES:
                rows = [l for l in lines if l.strip().startswith(c)]
                if not rows: sys.exit(f'{y}: no row for {c}')
                v = TOK.findall(rows[-1].strip()[len(c):])      # the second half-year's row ends with the year's total
                out[c] = (int(num(v[-2])), num(v[-1]) / 1000)
            total = TOK.findall([l for l in lines if '總計' in l][-1])
            s = sum(v[1] for v in out.values())
            if abs(s - num(total[-1]) / 1000) > 0.01: sys.exit(f'{y}: counties sum to {s:.3f} MW, the table says {total[-1]} kW')
            years[y] = out
            print(f'  {y}: {s:,.1f} MW approved')
    return years


def monthly():
    with open(os.path.join(SRC, 'renew_monthly.csv'), encoding='utf-8-sig') as f:
        rows = [r for r in csv.DictReader(f) if (r.get('日期(年/月)') or '').strip().isdigit()]
    r = max(rows, key=lambda r: r['日期(年/月)'])
    col = lambda k: next(float(v) for n, v in r.items() if n and k in n)
    ym = r['日期(年/月)']
    return {'ym': f'{ym[:4]}-{ym[4:6]}', 'solar': round(col('太陽光電'), 1), 'wind': round(col('風力_小計'), 1),
            'windOn': round(col('風力_陸域'), 1), 'windOff': round(col('風力_離岸'), 1)}


R = 6371008.8
def ring_ha(r):
    a = 0
    for i in range(len(r)):
        (x1, y1), (x2, y2) = r[i - 1], r[i]
        a += math.radians(x1 - x2) * (2 + math.sin(math.radians(y1)) + math.sin(math.radians(y2)))
    return abs(a * R * R / 2) / 1e4


def simplify(r, t=0.00015):
    s = [r[0]]
    for p in r:
        if abs(p[0] - s[-1][0]) + abs(p[1] - s[-1][1]) > t: s.append(p)
    s.append(r[-1])
    return [[round(x, 5), round(y, 5)] for x, y in s]


def mw_of(v):
    m = re.match(r'\s*([\d.,]+)\s*(GW|MW|kW|W)?', v or '', re.I)
    if not m: return None
    x, u = float(m.group(1).replace(',', '')), (m.group(2) or 'MW').upper()
    return round(x * {'GW': 1000, 'MW': 1, 'KW': 1e-3, 'W': 1e-6}[u], 2)


def farms():
    p = os.path.join(SRC, 'osm_solar.json')
    if not os.path.exists(p): return []
    out = []
    for e in json.load(open(p, encoding='utf-8'))['elements']:
        if e['type'] == 'way': rings = [e.get('geometry') or []]
        else: rings = [m.get('geometry') or [] for m in e.get('members', []) if m.get('role') != 'inner']
        rings = [[[q['lon'], q['lat']] for q in r] for r in rings]
        rings = [r for r in rings if len(r) > 3 and r[0] == r[-1]]
        if not rings: continue
        ha, t = sum(map(ring_ha, rings)), e.get('tags', {})
        mw = mw_of(t.get('plant:output:electricity'))
        if mw and mw / ha > 3: mw = None                     # far beyond ~1 MW a hectare: a mistagged figure
        if ha < 2 and (mw or 0) < 2: continue
        xs = [q[0] for r in rings for q in r]; ys = [q[1] for r in rings for q in r]
        f = {'u': f"{e['type']}/{e['id']}", 'n': t.get('name:zh') or t.get('name') or t.get('name:en') or '', 'ha': round(ha, 1),
             'c': [round((min(xs) + max(xs)) / 2, 5), round((min(ys) + max(ys)) / 2, 5)], 'r': [simplify(r) for r in rings]}
        if mw: f['mw'] = mw
        if t.get('operator'): f['o'] = t['operator']
        if t.get('start_date', '')[:4].isdigit(): f['a'] = t['start_date'][:4]
        wp = t.get('wikipedia', '')
        if ':' in wp:
            l, ti = wp.split(':', 1); w = ['', '', '', '']
            if l in ('zh', 'en', 'ja'): w[['zh', 'en', 'ja'].index(l)] = ti
            else: w[3] = wp
            f['w'] = w
        out.append(f)
    out.sort(key=lambda f: -f['ha'])
    print(f'  {len(out)} solar farms of 2 ha or 2 MW and more from OpenStreetMap')
    return out


print('solar approvals by county:')
ys = solar_years()
first, last = min(ys), max(ys)
v = {}
for c in COUNTIES:
    cum, hist = 0, []
    for y in sorted(ys): cum += ys[y][c][1]; hist.append([y, round(cum, 2)])
    v[c] = {'mw': round(cum, 2), 'n': sum(ys[y][c][0] for y in ys), 'hist': hist}
nat = monthly()
print(f"national installed {nat['ym']}: solar {nat['solar']:,} MW, wind {nat['wind']:,} MW")
d = {'made': __import__('datetime').date.today().isoformat(),
     'county': {'solar': {'y': last, 'from': first, 't': '各年度各縣市太陽光電發電設備同意備案核准情形', 'u': 'https://data.gov.tw/dataset/16423', 'v': v}},
     'nat': {**nat, 't': '再生能源裝(設)置容量月資料', 'u': 'https://data.gov.tw/dataset/160061'},
     'farms': farms()}
tmp = OUT + '.tmp'
with open(tmp, 'w', encoding='utf-8') as f: json.dump(d, f, ensure_ascii=False, separators=(',', ':'))
os.replace(tmp, OUT)
print(f'{OUT}: {os.path.getsize(OUT):,} bytes')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import asof; asof.build()
