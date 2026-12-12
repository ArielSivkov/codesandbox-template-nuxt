#!/usr/bin/env node
// בדיקה למשימה 2 בתור (QUEUE.md): 17 מגדלי אשדוד (טבלת ג'מיני twin_ashdod_towers_geoint_v1 /
// twin/data/ashdod_17_towers_v041_rc2.json) באריחי integration/world/data/tiles/v/*.json.gz
// עם גובה AGL, אי-ודאות (±σ), מקור, קישור מאומת לטביעות OSM ללא דריסת שכנים, ועקביות בין 4 העותקים.
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');
const crypto = require('crypto');
const assert = require('assert');

const T = path.resolve(__dirname, '../..');   // twin/
const WD = path.join(T, 'integration/world');
const COPIES = ['game/data', 'engine/map/data', 'integration/world/data', 'preview/world/data'];

// מקור יחיד להיסט מסגרת הדגימה (itm.js) ולרשימת קודי המקור (game.js)
const itmSrc = fs.readFileSync(path.join(WD, 'js/itm.js'), 'utf8');
const offM = itmSrc.match(/SAMPLE_OFFSET:\s*(?:Object\.freeze\(\s*)?\{\s*dE:\s*([\d.]+),\s*dN:\s*([\d.]+)/);
assert.ok(offM, 'SAMPLE_OFFSET חסר ב-itm.js');
const DE = parseFloat(offM[1]), DN = parseFloat(offM[2]);

const gameSrc = fs.readFileSync(path.join(WD, 'js/game.js'), 'utf8');
const srcHeM = gameSrc.match(/const SRC_HE = (\{[^}]+\});/);
assert.ok(srcHeM, 'SRC_HE חסר ב-game.js');
const SRC_HE = vm.runInNewContext('(' + srcHeM[1] + ')');

// מפענח הבניינים האמיתי מתוך world.js (אותו דפוס כמו test-override-sigma.js)
const wsrc = fs.readFileSync(path.join(WD, 'js/world.js'), 'utf8');
const grab = name => {
  const i = wsrc.indexOf('function ' + name + '(');
  assert.ok(i >= 0, 'פונקציה חסרה ב-world.js: ' + name);
  let d = 0, j = wsrc.indexOf('{', i);
  for (; j < wsrc.length; j++) {
    if (wsrc[j] === '{') d++;
    else if (wsrc[j] === '}' && --d === 0) break;
  }
  return wsrc.slice(i, j + 1);
};
const decodeCode = ['polyArea', 'decodeRingEN', 'decodeBuildings'].map(grab).join('\n') + '\nthis.decodeBuildings = decodeBuildings;';
function decodeTile(tileKey, v) {
  const ctx = { window: {}, W: { OX: 164751, OY: 634164 }, Math, Float32Array, Float64Array };
  vm.runInNewContext(decodeCode, ctx);
  const out = ctx.decodeBuildings({ key: tileKey }, v);
  assert.strictEqual(ctx.W.badRecords || 0, 0, 'רשומות בניין פגומות באריח ' + tileKey);
  return new Map(out.map(b => [b.id, b]));
}

// 1) קריאת הטבלה המקורית (17 מגדלים)
const table = JSON.parse(fs.readFileSync(path.join(T, 'data/ashdod_17_towers_v041_rc2.json'), 'utf8'));
assert.strictEqual(table.towers.length, 17, 'צפויים בדיוק 17 מגדלים בטבלה');
const tableById = new Map(table.towers.map(tw => [tw.tower_id, tw]));

// 2) סריקת כל אריחי integration
const vDir = path.join(WD, 'data/tiles/v');
const found = new Map();
const tileData = new Map();
const towerTiles = new Set();

for (const fn of fs.readdirSync(vDir).filter(f => f.endsWith('.json.gz')).sort()) {
  const key = fn.slice(0, -8);
  const v = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(vDir, fn))).toString('utf8'));
  if (Array.isArray(v.tw) && v.tw.length > 0) {
    towerTiles.add(key);
    tileData.set(key, v);
    for (const entry of v.tw) {
      assert.ok(!found.has(entry.id), 'מגדל כפול באריחים: ' + entry.id);
      found.set(entry.id, { tileKey: key, entry });
    }
  }
}

assert.strictEqual(found.size, 17, `נמצאו ${found.size}/17 מגדלים באריחי integration`);

// 3) השוואת כל אחד מ-17 המגדלים לשורה שלו בטבלה
let osmLinked = 0, labLinked = 0, unmatched = 0;
const decodedCache = new Map();

for (const tw of table.towers) {
  const tid = tw.tower_id;
  const hit = found.get(tid);
  assert.ok(hit, 'מגדל חסר באריחי integration: ' + tid);
  const { tileKey, entry } = hit;

  const expE = +(tw.itm_e - DE).toFixed(2);
  const expN = +(tw.itm_n - DN).toFixed(2);
  const expTile = `${Math.floor(expE / 1000)}_${Math.floor(expN / 1000)}`;
  assert.strictEqual(tileKey, expTile, `${tid}: אריח ${tileKey} שונה מהצפוי ${expTile}`);
  assert.ok(Math.abs(entry.e - expE) <= 0.02 && Math.abs(entry.nn - expN) <= 0.02, `${tid}: קואורדינטות מסגרת סוטות`);

  // גובה AGL בלבד (לעולם לא ASL), σ חיובי, מקור מתועד
  assert.strictEqual(entry.datum, 'AGL', `${tid}: datum חייב להיות AGL`);
  assert.strictEqual(entry.h, Math.round(tw.height_agl_m * 10), `${tid}: גובה באריח שונה מהטבלה`);
  assert.notStrictEqual(entry.h, Math.round(tw.roof_asl_m * 10), `${tid}: הוזרק ASL במקום AGL!`);
  assert.strictEqual(entry.s, Math.round(tw.sigma_height_m * 10), `${tid}: σ גובה שונה מהטבלה`);
  assert.ok(entry.s > 0 && entry.ps > 0, `${tid}: אי-ודאות חייבת להיות חיובית`);
  assert.strictEqual(entry.ps, Math.round(tw.sigma_pos_m * 10), `${tid}: σ מיקום שונה מהטבלה`);
  assert.strictEqual(entry.f, tw.floors, `${tid}: קומות שונות מהטבלה`);
  assert.ok(Object.prototype.hasOwnProperty.call(SRC_HE, entry.src), `${tid}: קוד מקור לא חוקי ${entry.src}`);
  assert.strictEqual(entry.src_t, tw.source_title, `${tid}: כותרת מקור שונה`);
  assert.strictEqual(entry.src_u, tw.source_url, `${tid}: קישור מקור שונה`);
  assert.ok(/^https:\/\//.test(entry.src_u), `${tid}: מקור ללא https`);
  assert.strictEqual(entry.est, String(tw.height_status || '').includes('משוער'), `${tid}: דגל משוער לא תואם`);

  // אימות קישור לטביעת OSM או למתאם 3D
  if (entry.link === 'osm_footprint') {
    osmLinked++;
    assert.ok(Array.isArray(entry.b_ids) && entry.b_ids.length >= 1, `${tid}: osm_footprint בלי b_ids`);
    if (!decodedCache.has(tileKey)) decodedCache.set(tileKey, decodeTile(tileKey, tileData.get(tileKey)));
    const bMap = decodedCache.get(tileKey);
    for (const bid of entry.b_ids) {
      const b = bMap.get(bid);
      assert.ok(b, `${tid}: טביעה מקושרת ${bid} לא נמצאה באריח ${tileKey}`);
      assert.ok(b.h > 0 && b.sigma > 0, `${tid}/${bid}: גובה או σ לא תקינים`);
      assert.ok(b.src === 'Q' || b.src === 'P', `${tid}/${bid}: מקור צפוי Q/P, התקבל ${b.src}`);
      assert.ok(b.fl <= b.floors && b.floors <= b.fh, `${tid}/${bid}: קומות ${b.floors} מחוץ ל-[${b.fl},${b.fh}]`);
    }
  } else if (entry.link === 'lab_adapter') {
    labLinked++;
    assert.ok(entry.adapter && fs.existsSync(path.join(WD, entry.adapter)), `${tid}: מתאם חסר ${entry.adapter}`);
    assert.strictEqual(entry.b_ids.length, 0, `${tid}: lab_adapter לא אמור לדרוס טביעת בניין`);
  } else if (entry.link === 'unmatched_footprint') {
    unmatched++;
    assert.strictEqual(entry.b_ids.length, 0, `${tid}: unmatched_footprint לא אמור לדרוס בניין שכן`);
  } else {
    assert.fail(`${tid}: סוג קישור לא מוכר ${entry.link}`);
  }
}

// 4) בדיקות ממוקדות על טביעות ה-OSM המקושרות
const b164_632 = decodedCache.get('164_632');
const b164_634 = decodedCache.get('164_634');
// ASH-T04 יוניטרייד (way/98483002) עודכן מ-8 מ' ל-32.0±2.5 מ'
const unitrade = b164_632.get('w98483002');
assert.strictEqual(unitrade.h, 32.0, 'יוניטרייד גובה 32.0 מ\'');
assert.strictEqual(unitrade.sigma, 2.5, 'יוניטרייד σ 2.5 מ\'');
assert.strictEqual(unitrade.floors, 8, 'יוניטרייד 8 קומות');
assert.strictEqual(unitrade.src, 'Q', 'יוניטרייד מקור Q');
// ASH-T01/T02 מגדלי K מכסים 148 מ' (טבלת ג'מיני) בתוך 1σ וגם תואמים ל-ashdod_reference.csv
const k2 = b164_632.get('w358974559'), k1 = b164_632.get('w358974561'), dimri = b164_632.get('w189733330');
assert.ok(Math.abs(k2.h - 148) <= k2.sigma, `K2 (${k2.h}±${k2.sigma}) חייב לכסות 148 מ'`);
assert.ok(Math.abs(k1.h - 148) <= k1.sigma, `K1 (${k1.h}±${k1.sigma}) חייב לכסות 148 מ'`);
assert.strictEqual(dimri.h, 157, 'דמרי נשאר 157±6 (CTBUH/ויקיפדיה, תואם ashdod_reference.csv)');
assert.strictEqual(dimri.sigma, 6, 'דמרי σ=6');
// ASH-T05 מגדלי הדקל 100±8 מ', 26–31 קומות
for (const did of ['w1013192689', 'w1280878706']) {
  const dk = b164_634.get(did);
  assert.strictEqual(dk.h, 100, did + ' גובה 100 מ\'');
  assert.strictEqual(dk.fl, 26, did + ' fl=26');
  assert.strictEqual(dk.fh, 31, did + ' fh=31');
}

// 5) הגנה מפני דריסת שכנים לא קשורים (למשל בנייני 4 קומות ליד יחד/הדקל/לב אשדוד)
for (const [tk, bid] of [['164_633', 'w238564726'], ['164_634', 'w543568876'], ['164_634', 'w543568863'], ['165_633', 'w547505376']]) {
  const v = tileData.get(tk);
  const b = v.b.find(x => x.i === bid);
  assert.ok(b && b.h < 200, `בניין שכן ${bid} באריח ${tk} נדרס לגובה שגוי (${b && b.h / 10} מ')`);
}

// 6) זהות מוחלטת בין 4 עותקי האריחים בכל 9 אריחי המגדלים
for (const tk of towerTiles) {
  const hashes = new Set();
  for (const c of COPIES) {
    const raw = zlib.gunzipSync(fs.readFileSync(path.join(T, c, 'tiles/v', tk + '.json.gz')));
    hashes.add(crypto.createHash('md5').update(raw).digest('hex'));
  }
  assert.strictEqual(hashes.size, 1, `אריח ${tk} אינו זהה בין 4 העותקים`);
}

console.log(`17 מגדלי אשדוד באריחי integration: 17/17 תואמים לטבלה (AGL + σ + מקור) ב-${towerTiles.size} אריחים × 4 עותקים (OSM: ${osmLinked}, מתאם 3D: ${labLinked}, ללא טביעה בצילום: ${unmatched}). עבר.`);
