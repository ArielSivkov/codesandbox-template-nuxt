// בדיקות יחידה מהירות למילוי הפערים: node twin/integration/tools/gapfill/tests/test_gapfill.mjs
import assert from 'assert'; import fs from 'fs'; import zlib from 'zlib'; import path from 'path'; import { fileURLToPath } from 'url';
import { area, pip, centroid, overlapFrac, encodeRing } from '../build_fill.mjs';
const HERE = path.dirname(fileURLToPath(import.meta.url)), WORLD = path.resolve(HERE, '../../../world');
let n = 0; const t = (name, f) => { f(); n++; console.log('ok', name); };
const sq = (x, y, s) => [x, y, x + s, y, x + s, y + s, x, y + s];
t('area/pip/centroid', () => { assert.strictEqual(Math.abs(area(sq(0, 0, 10))), 100); assert(pip(sq(0, 0, 10), 5, 5)); assert(!pip(sq(0, 0, 10), 15, 5)); assert.deepStrictEqual(centroid(sq(0, 0, 10)).map(Math.round), [5, 5]); });
t('overlapFrac', () => { assert.strictEqual(overlapFrac(sq(0, 0, 10), [sq(0, 0, 10)]), 1); assert.strictEqual(overlapFrac(sq(0, 0, 10), [sq(50, 50, 10)]), 0); const f = overlapFrac(sq(0, 0, 10), [sq(5, 0, 10)]); assert(f > 0.4 && f < 0.6, f); });
t('encodeRing roundtrip (decimetres, tile origin)', () => { const p = [164123.4, 632456.7, 164133.4, 632456.7, 164133.4, 632470.1]; const r = encodeRing(p, 164000, 632000); let x = 164000, y = 632000; const q = []; for (let i = 0; i < r.length; i += 2) { x += r[i] / 10; y += r[i + 1] / 10; q.push(+x.toFixed(1), +y.toFixed(1)); } assert.deepStrictEqual(q, p); });
// קובץ המילוי שנבנה: רשומות בפורמט האריח, רק מקורות משוערים, בלי התנגשות עם מזהי האריחים, ואף רשומה לא מכסה נקודה מדודה
t('fill file invariants', () => {
  const F = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(WORLD, 'data/gapfill/ashdod-fill-v1.json.gz'))));
  const ids = new Set(); for (const f of fs.readdirSync(path.join(WORLD, 'data/tiles/v'))) for (const b of JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(WORLD, 'data/tiles/v', f)))).b) ids.add(b.i);
  let k = 0; for (const [key, recs] of Object.entries(F.tiles)) { assert(fs.existsSync(path.join(WORLD, 'data/tiles/v', key + '.json.gz')), key);
    for (const r of recs) { k++; assert(/^(ovt|proc):/.test(r.i)); assert(!ids.has(r.i)); assert(['V', 'N', 'R'].includes(r.src), r.src); assert.strictEqual(r.c, 3); assert(r.h >= 30 && r.h <= 2000); assert(Array.isArray(r.r[0]) && r.r[0].length >= 6); assert(/משוער/.test(r.note)); } }
  assert.strictEqual(k, F.stats.filled + F.stats.procgen);
});
// 12.12 (צילומי החוף ליד הנמל): בנייני מילוי ברצועת החוף – קומה אחת לכל היותר
t('beach band: fill buildings within 180 m of sea are ≤ 4 m', () => {
  const F = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(WORLD, 'data/gapfill/ashdod-fill-v1.json.gz'))));
  const want = ['ovt:a3cd1928bf6942b5', 'ovt:c14ad5c1ad494668']; const got = {};
  for (const rs of Object.values(F.tiles)) for (const r of rs) { if (want.includes(r.i)) got[r.i] = r.h; if (/מבנה חוף/.test(r.note)) assert(r.h <= 40 && r.f === 1, r.i); }
  for (const i of want) assert(got[i] <= 40, i + ' ' + got[i]);
  assert(F.stats.beach_capped > 0);
});
console.log(n, 'passed');
