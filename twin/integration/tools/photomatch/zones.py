#!/usr/bin/env python3
"""zones.py – אזורי המיקוד (zones.json): zone_of(lat, lon) → רשימת מזהי אזורים. python3 -I zones.py <lat> <lon>"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); Z = json.load(open(os.path.join(HERE, 'zones.json'), encoding='utf-8'))['zones']
COAST_A, COAST_B = -125006.9, 0.45566   # js/world.js – קו החוף במסגרת הדגימה
def _pip(ring, x, y):
    c = False
    for i in range(len(ring)):
        x1, y1 = ring[i - 1]; x2, y2 = ring[i]
        if (y2 > y) != (y1 > y) and x < (x1 - x2) * (y - y2) / (y1 - y2) + x2: c = not c
    return c
def zone_of(lat, lon, itm_sample=None):
    out = []
    for k, z in Z.items():
        if z['type'] == 'bbox' and z['bbox'][0] <= lon <= z['bbox'][2] and z['bbox'][1] <= lat <= z['bbox'][3]: out.append(k)
        elif z['type'] == 'polygons' and any(_pip(r, lon, lat) for r in z['polygons']): out.append(k)
        elif z['type'] == 'coast_band' and itm_sample and z['lat'][0] <= lat <= z['lat'][1]:
            d = itm_sample[0] - (COAST_A + COAST_B * itm_sample[1])
            if z['band_m'][0] <= d <= z['band_m'][1]: out.append(k)
    return out
if __name__ == '__main__':
    print(zone_of(float(sys.argv[1]), float(sys.argv[2])))
