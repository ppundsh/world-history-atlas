#!/usr/bin/env python3
"""
Qing-mode units (1636–1912): China mode's approximate provinces (data-pipeline/build/china_provinces.geojson) with
Xinjiang split along the Tianshan into Dzungaria (north) and the Tarim basin (south), Inner Mongolia's Rehe, Chahar
and Suiyuan joined, and the lands the Qing later lost added from Natural Earth admin-1: north of the Amur (Aigun
1858), east of the Ussuri (Peking 1860), Sakhalin, and the Balkhash / Issyk-Kul lands (Tarbagatai 1864, Ili 1881).
The Tianshan line and the cuts through Khabarovsk are rough sketches, not survey boundaries.
  python3 units.py <NE geojson dir> <china_provinces.geojson> <out.geojson>
"""
import sys, os, json
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..'))
from regionkit import Units
from shapely.geometry import shape, Polygon, box
from shapely.ops import unary_union
NE, CN, OUT = sys.argv[1:4]
U = Units(NE)
P = {f['properties']['id']: shape(f['geometry']).buffer(0) for f in json.load(open(CN, encoding='utf-8'))['features']}
same = ['zhili', 'shanxi', 'shandong', 'henan', 'anhui', 'zhejiang', 'jiangxi', 'hubei', 'hunan', 'fujian', 'guangxi',
        'yunnan', 'guizhou', 'sichuan', 'xikang', 'shaanxi', 'qinghai', 'tibet', 'liaoning', 'jilin', 'taiwan',
        'waimeng', 'tuva', 'hongkong', 'macau']
for k in same: U.put(k, P[k])
U.put('jiangsu', P['jiangsu'].union(P['shanghai']))
U.put('guangdong', P['guangdong'].union(P['hainan']))
U.put('gansu', P['gansu'].union(P['ningxia']))                       # Qing Gansu included Ningxia and Alxa's edge
U.put('heilongjiang', P['heilongjiang'].union(P['xingan']))
U.put('neimeng', unary_union([P['rehe'], P['chahar'], P['suiyuan']]))
# the Tianshan crest, roughly: north of it Dzungaria and Ili, south of it the Tarim basin (Altishahr)
TIANSHAN = Polygon([(70, 39.6), (73.5, 40.3), (76, 41.0), (78.5, 41.9), (81, 42.4), (84, 43.0), (87, 43.2), (89.5, 43.3),
                    (92, 43.2), (94, 43.0), (97, 42.6), (100, 42.6), (100, 56), (70, 56)])
U.put('dzungaria', P['xinjiang'].intersection(TIANSHAN))
U.put('altishahr', P['xinjiang'].difference(TIANSHAN))
kha = U.a1('RU-KHA').intersection(box(120, 40, 145, 55.5))
U.put('jiangbei', unary_union([U.a1('RU-AMU', 'RU-YEV'), kha.intersection(box(120, 40, 136.5, 56))]))
U.put('ussuri', unary_union([U.a1('RU-PRI'), kha.difference(box(120, 40, 136.5, 56))]))
U.put('kuye', U.a1('RU-SAK').intersection(box(141, 45.5, 145, 54.5)))   # Sakhalin island, not the Kurils
U.put('balkhash', U.a1('KZ-ALA', 'KZ-VOS', 'KG-Y'))
U.write(OUT)
