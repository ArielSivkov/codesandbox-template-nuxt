// בדיקה: גובה שהוחלף בעקיפה (גבהי שון) מגיע לכרטיס הבניין ולחישובי הצל עם ה-σ, טווח הקומות, המקור והביטחון שלו –
// לא עם אלה של גובה האריח שהוחלף. לפני התיקון (30.11.2026): בניין עם גובה מדוד 9.36 מ' הוצג "± 6.0 · משוער, לא נמדד · כלל אצבע".
// רץ על אריחי שכונת הארז האמיתיים (integration/world/data), דרך decodeBuildings של world.js עצמו (בלי דפדפן).
const fs = require('fs'), path = require('path'), vm = require('vm'), zlib = require('zlib'), assert = require('assert');
const T = path.join(__dirname, '..', '..'), WD = path.join(T, 'integration/world');
const wsrc = fs.readFileSync(path.join(WD, 'js/world.js'), 'utf8');
const grab = name => { const i = wsrc.indexOf('function ' + name + '('); assert.ok(i >= 0, name); let d = 0, j = wsrc.indexOf('{', i);
  for (; j < wsrc.length; j++) { if (wsrc[j] === '{') d++; else if (wsrc[j] === '}' && --d === 0) break; } return wsrc.slice(i, j + 1); };
const code = ['polyArea', 'decodeRingEN', 'decodeBuildings'].map(grab).join('\n') + '\nthis.decodeBuildings = decodeBuildings;';
const sean = fs.readFileSync(path.join(WD, 'adapters/lab/19-sean-heights.js'), 'utf8');
function decode(search, tileKey) {
  const window = {}; vm.runInNewContext(sean, { window, location: { search }, URLSearchParams });
  const ctx = { window, W: { OX: 164751, OY: 634164 }, Math, Float32Array, Float64Array }; vm.runInNewContext(code, ctx);
  const v = JSON.parse(zlib.gunzipSync(fs.readFileSync(path.join(WD, 'data/tiles/v', tileKey + '.json.gz'))));
  return { out: ctx.decodeBuildings({ key: tileKey }, v), raw: new Map(v.b.map(b => [b.i, b])), D: window.YZ_BOVR };
}
// heights.py m_to_floors(h, 'res') – ערכים מחושבים בפייתון (pipeline/yazam/heights.py, 30.11.2026)
// מקור שון הגולמי (כדי לספור רשומות שנדחו כ'לא הוכרע' — תומך גם בפורמט הדחוס var P)
const SEAN = (() => {
  const mD = sean.match(/var D = (\{.*?\});/s);
  if (mD) return JSON.parse(mD[1]);
  const mP = sean.match(/var P = ("[^"]+");/);
  assert.ok(mP, '19-sean-heights: missing var D or var P');
  const out = {};
  for (const grp of JSON.parse(mP[1]).split('|')) {
    const ci = grp.indexOf(':'); if (ci < 1) continue;
    const pref = grp.slice(0, ci); let acc = 0;
    for (const rec of grp.slice(ci + 1).split(';')) {
      const [ds, hs, fs] = rec.split(',');
      acc += parseInt(ds, 36);
      out[pref + acc] = [parseInt(hs, 36) / 100, parseInt(fs, 36)];
    }
  }
  return out;
})();
const M2F = [[2.5, 1], [3.9, 1], [9.36, 3], [10.5, 3], [46, 13], [47, 13], [48, 14], [52.4, 15], [160, 46]];
const cases = []; let nOv = 0, nPlain = 0, sigOld = [], fewer = 0, clash = 0;
const m2f = x => Math.max(1, Math.round((x - 1.0) / ((x - 1.0) / 3.0 >= 15 ? 3.45 : 3.0)));   // heights.py m_to_floors('res')
for (const key of ['164_633', '164_634', '165_633', '165_634']) {
  const on = decode('', key), off = decode('?seanh=0', key);
  const offById = new Map(off.out.map(b => [b.id, b]));
  for (const b of on.out) {
    const r = on.raw.get(b.id), o = on.D[b.id];
    if (o && o.s) {
      nOv++;
      assert.strictEqual(b.h, o.h, b.id + ' גובה');
      assert.strictEqual(b.sigma, 0.55, b.id + ' σ של המקור המדוד, לא של האריח (' + r.s / 10 + ')');
      assert.strictEqual(b.src, 'O', b.id + ' מקור'); assert.strictEqual(b.conf, 1, b.id + ' ביטחון גבוה (n=1), לא מאומת');
      assert.ok(b.fl <= b.floors && b.floors <= b.fh, b.id + ' הקומות בתוך הטווח');
      // כשהקומות במקור לא מתיישבות עם הגובה שלו (למשל 36 מ' ו-22 קומות) – הטווח מכסה את שניהם, ולא מסתיר את הסתירה
      assert.ok(Math.abs(m2f(o.h) - o.f) < 2, b.id + ' רשומה שקומותיה סותרות את גובהה לא נכנסת');
      cases.push([b.id, o.h, o.s, o.f, r.t || '', b.fl, b.fh]);   // הטווח נבדק מול groundtruth/haerez_scorecard.py (למטה)
      sigOld.push(r.s / 10); if (b.fh - b.fl < r.fh - r.fl) fewer++;
    } else {
      nPlain++; if (SEAN[b.id]) clash++; const p = offById.get(b.id);
      assert.deepStrictEqual([b.sigma, b.fl, b.fh, b.src, b.conf], [r.s / 10, r.fl, r.fh, r.src, r.c], b.id + ' בלי עקיפה – ערכי האריח');
      if (p) assert.strictEqual(b.h, p.h);
    }
  }
}
// עקיפה בלי σ (62-beautyday: מועדון השחמט h 4.6, קומה 1) – הקומות המוצגות תמיד בתוך הטווח (לפני: 1 מול טווח 2–6)
{ const window = { YZ_BOVR: { c: { h: 4.6, f: 1 } } }; const ctx = { window, W: { OX: 0, OY: 0 }, Math, Float32Array, Float64Array }; vm.runInNewContext(code, ctx);
  const b = ctx.decodeBuildings({ key: 't' }, { o: [0, 0], b: [{ i: 'c', r: [[0, 0, 100, 0, 0, 100, -100, 0]], z: 0, h: 130, s: 60, f: 4, fl: 2, fh: 6, src: 'R', c: 3, a: 100 }] })[0];
  assert.ok(b.fl <= b.floors && b.floors <= b.fh, 'מועדון: ' + b.floors + ' בטווח ' + b.fl + '–' + b.fh); assert.strictEqual(b.sigma, 6); }
// ההמרה מטר→קומות בטווח זהה ל-heights.py: עקיפה סינתטית עם σ זעיר על בניין אחד
{ const window = { YZ_BOVR: {} }; const ctx = { window, W: { OX: 0, OY: 0 }, Math, Float32Array, Float64Array }; vm.runInNewContext(code, ctx);
  for (const [h, f] of M2F) { window.YZ_BOVR.x = { h, f: 1, s: 1e-6 };   // fh = max(f=1, m_to_floors(h+σ))
    const b = ctx.decodeBuildings({ key: 't' }, { o: [0, 0], b: [{ i: 'x', r: [[0, 0, 100, 0, 0, 100, -100, 0]], z: 0, h: 30, s: 60, f: 9, fl: 5, fh: 12, src: 'R', c: 3, a: 100 }] })[0];
    assert.strictEqual(b.fh, f, 'm_to_floors(' + h + ') = ' + f + ' (קיבלנו ' + b.fh + ')'); } }
const sea = decode('', '164_633').out.find(b => b.id === 'w238846044'); if (sea) assert.notStrictEqual(sea.h, 36.69, 'Sea View לא יורד ל-36.7 מ\'');
// 02.12.2026: טווח הקומות של שון = אותו כלל בעולם ובכרטיס הציון (sean_floor_range: גובה הקומה לפי השימוש; לא ידוע → 4.0 עד 3.0/3.45)
{ const cp = require('child_process');
  const pyCode = 'import sys,json; sys.path.insert(0, sys.argv[1]); from haerez_scorecard import sean_floor_range as F; ' +
    'print(json.dumps([list(F(c[1], c[2], c[3], c[4])) for c in json.load(sys.stdin)]))';
  const pyArgs = ['-c', pyCode, path.join(T, 'groundtruth')];
  const pyOpts = { input: JSON.stringify(cases), encoding: 'utf8' };
  let py = cp.spawnSync(process.platform === 'win32' ? 'py' : 'python3', process.platform === 'win32' ? ['-I', '-X', 'utf8', ...pyArgs] : pyArgs, pyOpts);
  if (py.error || py.status !== 0) {
    for (const cmd of (process.platform === 'win32' ? ['python', 'python3'] : ['python'])) {
      const alt = cp.spawnSync(cmd, pyArgs, pyOpts);
      if (!alt.error && alt.status === 0) { py = alt; break; }
    }
  }
  assert.strictEqual(py.status, 0, py.stderr); const exp = JSON.parse(py.stdout); let diff = 0;
  cases.forEach((c, i) => { if (c[5] !== exp[i][0] || c[6] !== exp[i][1]) { diff++; if (diff < 4) console.log('‼ ' + c[0] + ' עולם ' + c[5] + '–' + c[6] + ' מול פייתון ' + exp[i]); } });
  assert.strictEqual(diff, 0, 'טווח הקומות בעולם שונה מכרטיס הציון ב-' + diff + ' בניינים'); }
// אמת שטח (ashdod_reference.csv): לאונרדו פלאזה 13 קומות (גדיש), נועה מדיקל סנטר 5 קומות (ashdodi) – הטווח בכרטיס מכיל אותן.
// לפני 02.12.2026: 14–14 ו-7–8 (גובה קומת מגורים על בניין לא מגורים).
for (const [key, id, fl] of [['162_630', 'w238281900', 13], ['165_631', 'w247265402', 5]]) {
  const b = decode('', key).out.find(x => x.id === id); assert.ok(b, id);
  assert.ok(b.fl <= fl && fl <= b.fh, id + ': ' + fl + ' קומות במקור מחוץ לטווח המוצג ' + b.fl + '–' + b.fh);
  console.log('אמת שטח ' + id + ': ' + fl + ' קומות בתוך ' + b.fl + '–' + b.fh + ' (גובה ' + b.h + '±' + b.sigma + ')'); }
assert.ok(clash > 0 && clash < 20, 'רשומות סותרות בשכונה: ' + clash);
assert.ok(nOv > 200, 'בשכונה יש מאות בניינים עם גובה מדוד (' + nOv + ')');
sigOld.sort((a, b) => a - b);
console.log('עקיפות עם σ בשכונת הארז: ' + nOv + ' בניינים (σ האריח שהוצג קודם: חציון ' + sigOld[sigOld.length >> 1] + ' מ\' → 0.55), טווח קומות צר יותר ב-' + fewer + ', רשומות שון שנדחו (קומות סותרות גובה ≥2, נשאר האריח): ' + clash + '; בלי עקיפה ללא שינוי: ' + nPlain + '. עבר.');
