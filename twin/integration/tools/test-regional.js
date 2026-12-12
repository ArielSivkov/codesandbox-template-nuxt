#!/usr/bin/env node
/* מצב אזורי (46-regional + pipeline/build_region.py): בדיקה בלי דפדפן.
 *   node twin/integration/tools/test-regional.js
 * 1. הפענוח הטהור של YZR1 (parseOverview / decM / short / pitch) על קובץ סינתטי.
 * 2. נתוני האזור שבריפו: index.json → regions.<slug> → manifest → overview; ספירות תואמות, כל אריח ברשימה קיים בשני הפורמטים
 *    (YZT1 בינארי + JSON וקטורי כמו של אשדוד), קואורדינטות הבניינים והתוויות בתוך התחום, ערים במקום (±1.5 ק"מ ממרכז הבינוי).
 * 3. אשדוד לא נגעו בה: cities.ashdod ב-index.json זהה לגרסה ב-git HEAD של הענף הבסיסי, והאזור לא כותב ל-data/tiles.
 */
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), assert = require('assert');
const W = path.join(__dirname, '..', 'world'), D = path.join(W, 'data');
const PURE = require(path.join(W, 'adapters', '46-regional.js'));
let n = 0; const ok = (c, m) => { assert.ok(c, m); n++; };

// ---------- 1. פענוח סינתטי
{
  const gw = 3, gh = 2, nb = 2, buf = Buffer.alloc(24 + gw * gh * 2 + nb * 14);
  buf.write('YZR1', 0, 'ascii'); buf.writeUInt16LE(1, 4); buf.writeInt32LE(150000, 6); buf.writeInt32LE(600000, 10);
  buf.writeUInt16LE(gw, 14); buf.writeUInt16LE(gh, 16); buf.writeUInt16LE(100, 18); buf.writeUInt32LE(nb, 20);
  [-32768, 15, 120, -32767, 0, 300].forEach((v, i) => buf.writeInt16LE(v, 24 + i * 2));
  const b0 = 24 + gw * gh * 2;
  buf.writeUInt16LE(2001, b0); buf.writeUInt16LE(41, b0 + 2); buf.writeUInt16LE(125, b0 + 4); buf.writeUInt16LE(80, b0 + 6); buf.writeUInt16LE(183, b0 + 8); buf.writeInt16LE(-5, b0 + 10); buf.writeUInt8(255, b0 + 12); buf.writeUInt8(1, b0 + 13);
  const P = PURE.parseOverview(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  ok(P.gw === 3 && P.gh === 2 && P.step === 100 && P.nb === 2 && P.ox === 150000 && P.oy === 600000, 'כותרת');
  ok(P.grid[0] === -32768 && P.grid[5] === 300, 'רשת');
  ok(Math.abs(P.b.cx[0] - 151000.5) < 1e-6 && Math.abs(P.b.cy[0] - 600020.5) < 1e-6, 'מרכז בניין בחצאי מטר');
  ok(Math.abs(P.b.w[0] - 12.5) < 1e-6 && Math.abs(P.b.l[0] - 8) < 1e-6 && Math.abs(P.b.h[0] - 18.3) < 1e-5 && Math.abs(P.b.z[0] + 0.5) < 1e-6, 'מידות בדצימטרים');
  ok(Math.abs(P.b.ang[0] - Math.PI) < 1e-6 && P.b.cls[0] === 1, 'זווית ומחלקה');
  assert.throws(() => PURE.parseOverview(new ArrayBuffer(10))); assert.throws(() => PURE.parseOverview(buf.buffer.slice(buf.byteOffset, buf.byteOffset + 40))); n += 2;
  ok(JSON.stringify(PURE.decM([10, 20, 5, -5], 100, 200)) === '[[110,220],[115,215]]', 'decM');
  ok(PURE.short('מגדלי מרינה אשקלון (פרויקט דמרי על הים)') === 'מגדלי מרינה אשקלון', 'שם קצר');
  ok(PURE.pitch(PURE.MIN_D) < PURE.pitch(PURE.MAX_D) && PURE.pitch(1) === PURE.pitch(PURE.MIN_D), 'זווית מבט עולה עם המרחק');
  ok(PURE.gridY(-32768) < 0 && PURE.gridY(-32767) > 0 && PURE.gridY(100) === 10 * PURE.VEX, 'גובה תצוגה');
}

// ---------- 2. הנתונים שבריפו
const gz = p => zlib.gunzipSync(fs.readFileSync(p));
const idx = JSON.parse(fs.readFileSync(path.join(D, 'index.json'), 'utf8'));
ok(idx.regions && Object.keys(idx.regions).length >= 1, 'יש אזור ב-index.json');
ok(Object.keys(idx.cities)[0] === 'ashdod', 'אשדוד נשארה העיר הראשונה (world.js טוען את הראשונה)');
let total = 0;
for (const [slug, e] of Object.entries(idx.regions)) {
  const mp = path.join(D, e.manifest), dir = path.dirname(mp), m = JSON.parse(fs.readFileSync(mp, 'utf8'));
  ok(m.slug === slug && m.kind === 'region' && m.frame === 'sample' && m.crs === 'EPSG:2039', slug + ': מניפסט');
  ok(m.tiles.length === e.tiles && m.stats.buildings === e.buildings, slug + ': ספירות index ⇄ מניפסט');
  const [x0, y0, x1, y1] = m.bbox_itm, [E0, N0] = m.bbox_itm_true;
  ok(Math.abs(E0 - x0 - m.sample_offset.dE) < 1 && Math.abs(N0 - y0 - m.sample_offset.dN) < 1, slug + ': מסגרת הדגימה = ITM אמיתי פחות ההיסט');
  let nb = 0;
  for (const k of m.tiles) {
    const v = JSON.parse(gz(path.join(dir, 'tiles/v', k + '.json.gz'))), t = gz(path.join(dir, 'tiles/t', k + '.bin.gz'));
    assert.strictEqual(t.slice(0, 4).toString(), 'YZT1', k); const nt = t.readUInt16LE(14), nm = t.readUInt16LE(16);
    assert.ok(t.length === 20 + nt * nt * 2 || t.length === 20 + nt * nt * 2 + Math.ceil(nm * nm / 8), k + ' אורך YZT1 (באריחי כל הארץ אין מסכת 10 מ\' – כמו במקור)');
    assert.ok(v.k === k && Array.isArray(v.b) && Array.isArray(v.rd) && Array.isArray(v.sea) && Array.isArray(v.lu), k + ' JSON');
    for (const b of v.b) assert.ok(b.r[0].length === 8 && Number.isFinite(b.h) && b.i, k + ' בניין = מלבן של 4 קודקודים');
    nb += v.b.length;
  }
  n += m.tiles.length;
  ok(nb === m.stats.buildings, `${slug}: ${nb} בניינים באריחים = ${m.stats.buildings} במניפסט`);
  const P = PURE.parseOverview(new Uint8Array(gz(path.join(dir, m.overview.bin))).buffer);
  ok(P.nb === m.stats.buildings && P.gw === m.overview.grid[0] && P.gh === m.overview.grid[1], slug + ': overview תואם');
  let out = 0; for (let i = 0; i < P.nb; i++) if (P.b.cx[i] < x0 - 1000 || P.b.cx[i] > x1 + 1000 || P.b.cy[i] < y0 - 1000 || P.b.cy[i] > y1 + 1000) out++;
  ok(out === 0, slug + ': כל הבניינים בתוך התחום');
  let sea = 0; for (const v of P.grid) if (v === -32768) sea++;
  ok(sea / P.grid.length > 0.1 && sea / P.grid.length < 0.6, slug + ': יש ים ויש יבשה');
  const ov = JSON.parse(gz(path.join(dir, m.overview.json)));
  ok(ov.roads.length > 100 && ov.roads.every(r => r[0] >= 1 && r[0] <= 3 && r.length >= 5), slug + ': כבישים');
  for (const l of m.labels) assert.ok(l.x >= x0 && l.x <= x1 && l.y >= y0 && l.y <= y1 && l.name, 'תווית בתחום: ' + l.name);
  const cities = m.labels.filter(l => l.kind === 'city');
  ok(cities.length >= 2, slug + ': ערים');
  for (const c of cities) {   // עיר = מרכז מסת בינוי: לפחות 400 בניינים ברדיוס 1.5 ק"מ
    let k = 0; for (let i = 0; i < P.nb; i++) if (Math.hypot(P.b.cx[i] - c.x, P.b.cy[i] - c.y) < 1500) k++;
    ok(k >= 400, `${c.name}: ${k} בניינים סביב התווית`);
  }
  const ash = cities.find(c => c.name === 'אשדוד');
  if (ash) { const [a0, b0, a1, b1] = idx.cities.ashdod.bbox_itm; ok(ash.x > a0 && ash.x < a1 && ash.y > b0 && ash.y < b1, 'תווית אשדוד בתוך תחום העיר (אותה מסגרת)'); }
  const bytes = Object.values(m.stats.bytes).reduce((a, b) => a + b, 0); total += bytes;
  ok(bytes < 40e6, `${slug}: ${(bytes / 1e6).toFixed(2)} MB < 40 MB`);
}

// ---------- 3. אשדוד לא השתנתה
{
  const { execSync } = require('child_process');
  let base = null; try { base = JSON.parse(execSync('git show HEAD:twin/integration/world/data/index.json', { cwd: W, stdio: ['ignore', 'pipe', 'ignore'] }).toString()); } catch (_) {}
  if (base) ok(JSON.stringify(base.cities) === JSON.stringify(idx.cities), 'cities ב-index.json זהה ל-HEAD');
  let dirty = ''; try { dirty = execSync('git status --porcelain -- data/tiles data/cities', { cwd: W }).toString().trim(); } catch (_) {}
  ok(dirty === '', 'data/tiles ו-data/cities לא שונו');
}
console.log(`✓ test-regional: ${n} בדיקות עברו (נתוני אזור ${(total / 1e6).toFixed(2)} MB)`);
