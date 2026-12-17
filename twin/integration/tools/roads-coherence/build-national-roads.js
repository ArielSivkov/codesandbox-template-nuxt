#!/usr/bin/env node
/* בונה data/national/israel_roads_v1.json מקובץ ה-GeoJSON של OSM (חילוץ מ-Geofabrik, ODbL): כבישים ראשיים לכל ישראל,
 * ITM אמיתי (לא מסגרת דגימה), מפושטים (דאגלס־פויקר 12 מ'), מקודדים דלתאות במטרים.
 *   node build-national-roads.js <israel_major_roads.geojson> */
'use strict';
const fs = require('fs'), path = require('path'), ITM = require('../../world/js/itm.js'), CORE = require('../../world/adapters/47-national-roads.js').core;
const src = process.argv[2]; if (!src) { console.error('usage: build-national-roads.js <geojson>'); process.exit(2); }
const g = JSON.parse(fs.readFileSync(src, 'utf8')), roads = [];
for (const f of g.features) { const k = CORE.CLASSES[f.properties.class]; if (k == null) continue;   // רק motorway/trunk/primary (+ links)
  const p = f.geometry.coordinates.map(([lo, la]) => { const t = ITM.wgs84ToItm(la, lo); return [t.E, t.N]; });
  const s = CORE.simplify(p, 12); if (s.length >= 2) roads.push({ c: k, ref: f.properties.ref || '', r: CORE.encode(s) }); }
const out = { v: 1, crs: 'EPSG:2039', frame: 'real', src: 'OpenStreetMap contributors (ODbL), Geofabrik israel-and-palestine', roads };
const file = path.join(__dirname, '..', '..', 'world', 'data', 'national', 'israel_roads_v1.json');
fs.writeFileSync(file, JSON.stringify(out)); console.log(roads.length, 'roads', (fs.statSync(file).size / 1e6).toFixed(2), 'MB');
