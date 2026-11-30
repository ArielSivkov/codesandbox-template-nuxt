// בדיקת גבהי שון (adapters/lab/19-sean-heights.js) מול המקור (twin/data/ashdod_gis_layer13_fused_v051_b33.json):
// כל גובה במתאם הוא רשומת דרגה 2 מהמקור, אין כפילויות, דריסות קיימות לא נדרסות, ו-?seanh=0 מכבה.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const T = path.join(__dirname, '..', '..');
const src = fs.readFileSync(path.join(T, 'integration/world/adapters/lab/19-sean-heights.js'), 'utf8');
const fused = JSON.parse(fs.readFileSync(path.join(T, 'data/ashdod_gis_layer13_fused_v051_b33.json'), 'utf8'));
const run = (search, pre) => { const w = { YZ_BOVR: pre }; vm.runInNewContext(src, { window: w, location: { search }, URLSearchParams }); return w; };
const w = run('', { w_existing: { h: 4.6, note: 'קיים' } });
const ids = Object.keys(w.YZ_BOVR).filter(k => k !== 'w_existing');
assert.strictEqual(ids.length, w.YZ_SEAN_HEIGHTS.count); assert.ok(ids.length > 4000, 'מעל 4000 בניינים');
assert.strictEqual(w.YZ_BOVR.w_existing.h, 4.6, 'דריסה קיימת נשמרת');
const t2 = new Set(fused.buildings.filter(r => r[6] === 2).map(r => +r[2].toFixed(2)));
for (const id of ids) { const o = w.YZ_BOVR[id]; assert.ok(/^[wr]\d+$/.test(id), id); assert.ok(o.h >= 2 && o.h <= 80, id + ' ' + o.h); assert.ok(t2.has(o.h), 'גובה שלא במקור: ' + id + ' ' + o.h); assert.ok(o.note.includes('מקור אחד')); }
const some = Object.keys(w.YZ_BOVR).find(k => k !== 'w_existing'); const w2 = run('', { [some]: { h: 99, note: 'ידני' } }); assert.strictEqual(w2.YZ_BOVR[some].h, 99, 'דריסה ידנית גוברת');
assert.strictEqual(Object.keys(run('?seanh=0', {}).YZ_BOVR).length, 0, 'מתג כיבוי');
console.log('גבהי שון: ' + ids.length + ' בניינים, כולם מהמקור המדוד (דרגה 2). עבר.');
