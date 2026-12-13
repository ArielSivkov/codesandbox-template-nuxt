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
  ok(['src', 'osm', 'st', 'approx', 'none'].includes(i.loc), 'loc ' + i.id);
  if (i.loc === 'st') ok(i.street && i.addr && (' ' + i.addr.replace(/["'׳״()\-–,.:]/g, ' ').replace(/\s+/g, ' ') + ' ').includes(i.street.replace(/^(שדרות|שד|רחוב|רח) /, '')), 'רחוב לא מהכתובת ' + i.id);
  ok(!dropped.has(i.id), 'פריט שהצוות האדום הוציא חזר ' + i.id);
  ok(i.ver === false || i.ver === true, 'ver ' + i.id);
  if (i.loc !== 'none') ok(Number.isFinite(i.x) && Number.isFinite(i.y) && i.x >= bb[0] && i.x <= bb[2] && i.y >= bb[1] && i.y <= bb[3], 'מיקום מחוץ לאשדוד ' + i.id);
  else ok(i.x === undefined && i.y === undefined, 'קואורדינטה בלי מקור ' + i.id);
  if (i.k === 'gis') ok(i.loc === 'none', 'מקור GIS עם סיכה ' + i.id);
}
// קוהרנטיות מול המחקר הגולמי: כל פריט קיים במחקר, ואף קואורדינטת "src" לא נוצרה בלי lat/lon במחקר
const rawById = {}; for (const b of raw.battalions) for (const it of b.items) rawById[it.id] = it;
for (const i of D.items) { const r = rawById[i.id]; ok(!!r, 'פריט לא מהמחקר ' + i.id); if (r && i.loc === 'src') ok(r.lat != null && r.lon != null, 'src בלי קואורדינטה במחקר ' + i.id); if (r) ok(r.name_he === i.n, 'שם שונה מהמחקר ' + i.id); }
// צוות אדום: קואורדינטה שנפסלה בחומרה גבוהה לא מוצגת; ממצא קל → approx
for (const r of raw.red) for (const f of r.findings) { const it = D.items.find(i => i.id === f.item_id); if (!it || !rawById[it.id] || rawById[it.id].lat == null) continue;
  if (/קואורדינ|lat|lon|נקוד|מיקום|דיוק|ביבשה|עגול/.test((f.problem || '') + ' ' + (f.fix || ''))) ok(it.loc !== 'src' && (!['קריטי', 'גבוה'].includes(f.severity) || it.loc === 'none'), 'ממצא קואורדינטה של הצוות האדום לא טופל ' + it.id); }
ok(D.items.find(i => i.id === 'spot-009').loc === 'none', 'spot-009 (נקודה ביבשה) הוסר מהמפה');
// אין שתי סיכות באותה נקודה בדיוק (כל סיכה לחיצה)
const seen = new Set(); for (const i of D.items) if (i.x !== undefined) { const k = i.x + ',' + i.y; ok(!seen.has(k), 'סיכות חופפות ' + i.id); seen.add(k); }
// כפילויות שהצוות האדום סימן – מאוחדות בכל סדר
for (const r of raw.red) for (const g of r.duplicates) { const left = g.filter(x => !dropped.has(x)).map(x => D.items.find(i => i.id === x)).filter(Boolean);
  for (const a of left) for (const b of left) if (a !== b) ok(a.k === b.k && (a.rel || []).some(q => q.id === b.id), 'כפילות בין רשימות לא אוחדה / קשר חסר ' + a.id + ',' + b.id); }
// כיסוי: כל פריט מהמחקר שלא הוצא מופיע בפלט – כפריט או ב-dups של פריט אחר (בלי איבוד שקט)
const outIds = new Set(D.items.flatMap(i => [i.id, ...(i.dups || []).map(d => d.id)]));
for (const id of Object.keys(rawById)) if (!dropped.has(id)) ok(outIds.has(id), 'פריט נעלם בשקט ' + id);
// ממצאי צוות אדום עם מזהה מורכב ("spot-002 / spot-003") מוצמדים לכל פריט שבו
for (const r of raw.red) for (const f of r.findings) for (const id of (f.item_id.match(/[a-z]+-\d{3}/g) || [])) {
  const host = D.items.find(i => i.id === id) || D.items.find(i => (i.dups || []).some(d => d.id === id));
  if (host) ok((host.red || []).some(x => x.problem === f.problem), 'ממצא לא הוצמד ' + id); }
// מקור שאומר "מקורב" לא מוצג כ"מהמקור"
for (const i of D.items) { const r = rawById[i.id]; if (r && /מקורב|משוער|קירוב|בערך/.test(r.coord_source || '')) ok(i.loc !== 'src', 'קואורדינטה מקורבת מוצגת כמקור ' + i.id); }
// איחוד רק בין רשימות שונות
for (const i of D.items) for (const d of i.dups || []) ok(d.k !== i.k, 'איחוד בתוך אותה רשימה ' + i.id + '←' + d.id);
// פונקציות טהורות מהמתאם
global.window = { location: { search: '' }, YZW: { register: () => {} } };
eval(fs.readFileSync(path.join(W, 'adapters/47-intel.js'), 'utf8').replace(/\}\)\(typeof window[^;]*;\s*$/, '})(window);'));
const P = window.YZIntel.PURE;
ok(P.esc('<img src=x onerror=1>"\'&') === '&lt;img src=x onerror=1&gt;&quot;&#39;&amp;', 'esc');
ok(P.safeUrl('javascript:alert(1)') === null && P.safeUrl('https://a.b/c') === 'https://a.b/c' && P.safeUrl('https://a"b') === null, 'safeUrl');
ok(P.filter(D.items, 'construction', '').every(i => i.k === 'construction'), 'filter kind');
ok(P.filter(D.items, 'all', 'דמרי').length >= 1, 'filter search');
// XSS: כל שדה בנתונים עם HTML עוין – אין תגית לא מוסלשת בפלט; אין פרמטר כתובת נתונים
const SRC = fs.readFileSync(path.join(W, 'adapters/47-intel.js'), 'utf8');
ok(!/intelbase/.test(SRC.replace(/\/\/.*$|\/\*[\s\S]*?\*\/|\* .*$/gm, '')) && /const DATA_URL = 'data\/intel\/ashdod\.json'/.test(SRC), 'אין כתובת נתונים מה-URL');
const X = '<img src=x onerror=alert(1)>', evil = { id: X, k: 'spots', n: X, cat: X, nb: X, addr: X, st: X, dev: X, units: X, date: X, note: X, src: ['javascript:alert(1)', 'https://ok.example/' + X, 'https://ok.example/a'], lic: X, ver: 'yes', loc: X, street: X, osm_name: X, red: [{ severity: X, problem: X, fix: X }], dups: [{ k: X, status: X }] };
window.YZIntel.S.data = { items: [evil], stats: { loc: { src: X, osm: X, st: X, none: X, approx: X }, dropped: X, merged: X }, red: [{ verdict: X, coherence_he: X }], summaries: { spots: X } };
const H1 = window.YZIntel._html.card(evil), H2 = window.YZIntel._html.about();
ok(!/<img/i.test(H1) && !/<img/i.test(H2) && !/<svg/i.test(H2), 'XSS בכרטיס/על הנתונים');
ok(!/href="javascript/i.test(H1) && (H1.match(/<a /g) || []).length === 1, 'רק קישור http תקין אחד');
ok(!/✔ אומת/.test(H1), 'ver לא-בוליאני לא מוצג כמאומת');
const c = P.counts(D.items); ok(Object.values(c).reduce((a, b) => a + b, 0) === D.items.length, 'counts');
ok(fs.readFileSync(path.join(W, 'index.html'), 'utf8').includes('<script defer src="adapters/47-intel.js"></script>'), 'תגית סקריפט');
if (fail.length) { console.error('✗ test-intel: ' + fail.length + '/' + n + '\n  ' + fail.slice(0, 30).join('\n  ')); process.exit(1); }
console.log('✓ test-intel: ' + n + ' בדיקות');
