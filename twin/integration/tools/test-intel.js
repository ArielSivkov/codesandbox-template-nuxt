#!/usr/bin/env node
// בדיקות שכבת המודיעין (47-intel.js + data/intel/ashdod.json): נתונים, מיקומים, קוהרנטיות, אבטחת HTML.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const W = path.join(__dirname, '..', 'world');
let n = 0; const fail = [];
const ok = (c, m) => { n++; if (!c) fail.push(m); };
const D = JSON.parse(fs.readFileSync(path.join(W, 'data/intel/ashdod.json'), 'utf8'));
const KINDS = ['spots', 'construction', 'planning', 'land', 'renewal', 'muni', 'gis'];
// גבולות אריחי אשדוד (מסגרת הדגימה)
let bb = [1e18, 1e18, -1e18, -1e18];
for (const f of fs.readdirSync(path.join(W, 'data/tiles/v'))) { const [e, nn] = f.replace('.json.gz', '').split('_').map(Number); bb = [Math.min(bb[0], e * 1000), Math.min(bb[1], nn * 1000), Math.max(bb[2], e * 1000 + 1000), Math.max(bb[3], nn * 1000 + 1000)]; }
ok(D.v === 1 && D.frame === 'sample' && Array.isArray(D.items), 'מבנה הקובץ');
ok(D.items.length >= 100, 'לפחות 100 פריטים: ' + D.items.length);
const ids = new Set(), raw = JSON.parse(fs.readFileSync(path.join(W, '../../research/ashdod-intel/raw-research.json'), 'utf8'));
const dropped = new Set(raw.red.flatMap(r => r.drop_ids));
for (const i of D.items) {
  ok(!ids.has(i.id), 'מזהה כפול ' + i.id); ids.add(i.id);
  ok(KINDS.includes(i.k), 'סוג לא מוכר ' + i.id);
  ok(typeof i.n === 'string' && i.n.trim(), 'שם ריק ' + i.id);
  ok(Array.isArray(i.src) && i.src.length && /^https?:\/\//.test(i.src[0]), 'אין מקור ' + i.id);
  ok(['src', 'osm', 'st', 'none'].includes(i.loc), 'loc ' + i.id);
  ok(!dropped.has(i.id), 'פריט שהצוות האדום הוציא חזר ' + i.id);
  ok(i.ver === false || i.ver === true, 'ver ' + i.id);
  if (i.loc !== 'none') ok(Number.isFinite(i.x) && Number.isFinite(i.y) && i.x >= bb[0] && i.x <= bb[2] && i.y >= bb[1] && i.y <= bb[3], 'מיקום מחוץ לאשדוד ' + i.id);
  else ok(i.x === undefined && i.y === undefined, 'קואורדינטה בלי מקור ' + i.id);
  if (i.k === 'gis') ok(i.loc === 'none', 'מקור GIS עם סיכה ' + i.id);
}
// קוהרנטיות מול המחקר הגולמי: כל פריט קיים במחקר, ואף קואורדינטת "src" לא נוצרה בלי lat/lon במחקר
const rawById = {}; for (const b of raw.battalions) for (const it of b.items) rawById[it.id] = it;
for (const i of D.items) { const r = rawById[i.id]; ok(!!r, 'פריט לא מהמחקר ' + i.id); if (r && i.loc === 'src') ok(r.lat != null && r.lon != null, 'src בלי קואורדינטה במחקר ' + i.id); if (r) ok(r.name_he === i.n, 'שם שונה מהמחקר ' + i.id); }
// פונקציות טהורות מהמתאם
global.window = { location: { search: '' }, YZW: { register: () => {} } };
eval(fs.readFileSync(path.join(W, 'adapters/47-intel.js'), 'utf8').replace(/\}\)\(typeof window[^;]*;\s*$/, '})(window);'));
const P = window.YZIntel.PURE;
ok(P.esc('<img src=x onerror=1>"\'&') === '&lt;img src=x onerror=1&gt;&quot;&#39;&amp;', 'esc');
ok(P.safeUrl('javascript:alert(1)') === null && P.safeUrl('https://a.b/c') === 'https://a.b/c' && P.safeUrl('https://a"b') === null, 'safeUrl');
ok(P.filter(D.items, 'construction', '').every(i => i.k === 'construction'), 'filter kind');
ok(P.filter(D.items, 'all', 'דמרי').length >= 1, 'filter search');
const c = P.counts(D.items); ok(Object.values(c).reduce((a, b) => a + b, 0) === D.items.length, 'counts');
ok(fs.readFileSync(path.join(W, 'index.html'), 'utf8').includes('<script defer src="adapters/47-intel.js"></script>'), 'תגית סקריפט');
if (fail.length) { console.error('✗ test-intel: ' + fail.length + '/' + n + '\n  ' + fail.slice(0, 30).join('\n  ')); process.exit(1); }
console.log('✓ test-intel: ' + n + ' בדיקות');
