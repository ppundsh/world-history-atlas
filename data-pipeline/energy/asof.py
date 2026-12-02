# The date shown after each water and power mode's name in the mode menu (src/asof.gen.js): the newest month (or
# day) that the mode's statistics describe, not the day the scripts ran.
#   Korea, the PRC, Japan and the Americas: the newer of official_<region>.json's national and regional tables
#   Taiwan: the national monthly renewable figures (renew_tw.json nat.ym) and the county approvals (their last year);
#           the reservoirs are read live from the Water Resources Agency, so they have no date here
# Rewritten at the end of build-official.py and build-renew.py; also runnable alone:
#   python data-pipeline/energy/asof.py
import json, os

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
ECON = os.path.join(ROOT, 'public', 'data', 'econ')
OUT = os.path.join(ROOT, 'src', 'asof.gen.js')
MODES = {'korea': 'krwater', 'prc': 'cnwater', 'japan': 'jpwater', 'usa': 'uswater', 'mexico': 'mxwater',
         'brazil': 'brwater', 'argentina': 'arwater'}


def load(name):
    p = os.path.join(ECON, name)
    return json.load(open(p, encoding='utf-8')) if os.path.exists(p) else None


def build():
    out = {}
    for region, mode in MODES.items():
        d = load(f'official_{region}.json')
        if d: out[mode] = max(x['d'] for x in (d.get('src'), d.get('regSrc')) if x and x.get('d'))
    rn = load('renew_tw.json')
    if rn:
        ds = [rn['nat']['ym']] if rn.get('nat', {}).get('ym') else []
        ds += [str(c['y']) for c in rn.get('county', {}).values() if c.get('y')]
        if ds: out['reservoir'] = max(ds)
    body = json.dumps(dict(sorted(out.items())), ensure_ascii=False, indent=0).replace('\n', '')
    with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
        f.write('// Made by data-pipeline/energy/asof.py: the newest month each water and power mode\'s statistics describe.\n'
                f'export const ASOF = {body};\n')
    print('asof', out, '→', OUT)


if __name__ == '__main__':
    build()
