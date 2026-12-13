// בדיקת שכבת הגבהים האזוריים (13.12.2026): data/overrides/area-heights-v1.json.gz + 54-data-overlays + 54b-area-typology
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const W = path.join(__dirname, '..', 'world');
let fail = 0; const ok = (c, m) => { console.log((c ? '✓ ' : '✗ ') + m); if (!c) fail++; };
const d = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(W, 'data/overrides/area-heights-v1.json.gz'))).toString());
ok(d.v === 1 && Array.isArray(d.buildings) && d.buildings.length > 1000, 'קובץ תקין, ' + d.buildings.length + ' רשומות');
const ids = new Set(); let bad = 0;
for (const e of d.buildings) { if (ids.has(e.id)) bad++; ids.add(e.id);
  if (e.k !== 'villa' || e.f !== 2 || !(e.h > 5 && e.h < 9) || !['villa', 'flat'].includes(e.ty)) bad++; }
ok(bad === 0, 'רק וילות (2 קומות, 5–9 מ\') – בלי מגדל/גוש/בינוני (צוות אדום 13.12: נופחו פי 2–5)');
// כל מזהה הוא בניין באריחים עם src R (לא נוגעים במדוד)
const src = {}; for (const f of fs.readdirSync(path.join(W, 'data/tiles/v'))) { const t = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(W, 'data/tiles/v', f)))); for (const b of t.b || []) src[b.i] = b.src; }
ok(d.buildings.every(e => src[e.id] === 'R'), 'כל הרשומות על בניינים עם כלל אצבע (src R)');
const villas = d.buildings.filter(e => e.k === 'villa'), tile = villas.filter(e => e.ty === 'villa').length / villas.length;
ok(tile > 0.45 && tile < 0.65, 'וילות: רעפים ' + Math.round(tile * 100) + '%');
const s54_ = fs.readFileSync(path.join(W, 'adapters/54-data-overlays.js'), 'utf8');
ok(/s: 1\.5, src: 'N'/.test(s54_) && /YZ_LIVESTREET/.test(s54_), '54: הערכה עם σ ומקור "בניינים שכנים"; רחוב חי גובר');
ok(/basis: 'shape'/.test(fs.readFileSync(path.join(W, 'adapters/54b-area-typology.js'), 'utf8')) && /hint\.basis === 'shape'/.test(fs.readFileSync(path.join(W, 'mods/plugins/buildings/plugin.js'), 'utf8')), 'כרטיס: רמז משוער מוצג "נגזר מהצורה", לא "נתון"');
const s54 = fs.readFileSync(path.join(W, 'adapters/54-data-overlays.js'), 'utf8');
ok(/domReady/.test(s54) && /hasOwnProperty\.call\(ov, e\.id\)/.test(s54) && /h <= 10\.5/.test(s54), '54: ממתין לסקריפטי defer, לא דורס עקיפה, טיפוס רק למדוד נמוך');
const s54b = fs.readFileSync(path.join(W, 'adapters/54b-area-typology.js'), 'utf8');
ok(!/\bh:\s*m\.|floors:\s*m\./.test(s54b) && /base\.ty != null/.test(s54b), '54b: רמז בלי גובה, רמז קיים גובר');
const idx = fs.readFileSync(path.join(W, 'index.html'), 'utf8');
ok(idx.indexOf('54-data-overlays.js') < idx.indexOf('54b-area-typology.js') && idx.indexOf('54b-area-typology.js') < idx.indexOf('lab/19-sean-heights.js'), 'index: סדר טעינה');
// הסקריפט דטרמיניסטי ומשחזר את הקובץ
const { execFileSync } = require('child_process'); const f0 = fs.readFileSync(path.join(W, 'data/overrides/area-heights-v1.json.gz'));
const tmp = path.join(require('os').tmpdir(), 'area-heights-check-' + process.pid + '.json.gz');   // לא כותבים על הקובץ שבמעקב
try { execFileSync('python3', [path.join(__dirname, 'area-heights.py'), tmp], { stdio: 'pipe' }); ok(Buffer.compare(f0, fs.readFileSync(tmp)) === 0, 'area-heights.py משחזר את הקובץ בית-בבית'); fs.unlinkSync(tmp); }
catch (e) { ok(false, 'area-heights.py רץ: ' + e.message); }
if (fail) { console.error(fail + ' כשלים'); process.exit(1); } console.log('גבהים אזוריים: הכול עבר');
