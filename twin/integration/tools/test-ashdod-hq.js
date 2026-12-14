#!/usr/bin/env node
/* test-ashdod-hq.js — בדיקת Node למצב "מטה אשדוד" (adapters/49-ashdod-hq.js + data/intel/ashdod-hq.json).
 * הרצה: node twin/integration/tools/test-ashdod-hq.js (יציאה 1 בכישלון)
 */
'use strict';
const fs = require('fs'), path = require('path');
const WORLD = path.join(__dirname, '..', 'world');
const M = require(path.join(WORLD, 'adapters', '49-ashdod-hq.js')).YZAshdodHQ;
const ITM = require(path.join(WORLD, 'js', 'itm.js'));
const D = JSON.parse(fs.readFileSync(path.join(WORLD, 'data', 'intel', 'ashdod-hq.json'), 'utf8'));
let fails = 0; const ok = (c, m) => { console.log((c ? '✔ ' : '✘ ') + m); if (!c) fails++; };
const P = M.PURE;

// 1) המתאם לא פעיל בלי ?scene=ashdod-hq, ו-index.html טוען אותו
ok(M && M.ACTIVE === false, 'בלי ?scene=ashdod-hq המתאם לא פעיל (ACTIVE=false)');
ok(/adapters\/49-ashdod-hq\.js/.test(fs.readFileSync(path.join(WORLD, 'index.html'), 'utf8')), 'index.html טוען את 49-ashdod-hq.js');

// 1א) השכבה נראית גם מלמעלה: 40-dev מסתיר כל אובייקט בסצנה מעל 700 מ', חוץ ממה שמסומן aerialKeep
ok(/userData\.aerialKeep/.test(fs.readFileSync(path.join(WORLD, 'adapters', '40-dev.js'), 'utf8')), '40-dev.js משאיר גלויים במבט אווירי אובייקטים עם userData.aerialKeep');
ok(/grp\.userData\.aerialKeep = true/.test(fs.readFileSync(path.join(WORLD, 'adapters', '49-ashdod-hq.js'), 'utf8')), 'קבוצת מטה אשדוד מסומנת aerialKeep');

// 2) הנתונים: מקור iPlan, ליבת מטרופול, שלוש קטגוריות
ok(/ags\.iplan\.gov\.il\/.*Xplan\/MapServer\/1/.test(D.source), 'מקור הנתונים הוא שירות Xplan של iPlan');
const core = D.plans.filter(p => p.core);
ok(core.length === 1 && core[0].num === '603-1498948' && core[0].cats.includes('metropol'), 'ליבת מטרופול = 603-1498948 (הכניסה הדרומית)');
for (const k of ['metropol', 'renewal', 'industry']) ok(P.plansOf(D.plans, k).length >= 3, `לפחות 3 תוכניות בקטגוריה ${k} (${P.plansOf(D.plans, k).length})`);
ok(D.plans.every(p => /^https:\/\/mavat\.iplan\.gov\.il\//.test(p.url) || !p.url), 'כל קישור תוכנית מוביל למבא"ת');
ok(new Set(D.plans.map(p => p.oid)).size === D.plans.length, 'מזהי התוכניות ייחודיים');

// 3) גאומטריה: ITM אמיתי בתחום אשדוד, טבעות תקינות, שטח קרוב לשטח הרשום
let badGeo = [], badArea = [];
for (const p of D.plans) {
  for (const r of p.rings) if (r.length < 3 || r.some(([E, N]) => !(E > 158000 && E < 175000 && N > 625000 && N < 645000))) badGeo.push(p.num);
  const a = P.area(p.rings[0].map(([x, z]) => ({ x, z }))) / 1000;
  if (p.dunam > 5 && (a < p.dunam * 0.5 || a > p.dunam * 1.6)) badArea.push(`${p.num} ${a.toFixed(1)}/${p.dunam}`);
}
ok(!badGeo.length, 'כל הפוליגונים ב-ITM אמיתי בתחום אשדוד ' + badGeo.slice(0, 3).join(','));
ok(badArea.length <= 2, 'שטח הפוליגון קרוב לשטח הרשום ב-iPlan (חריגות: ' + badArea.join('; ') + ')');
// עקביות מול OSM: תחנת עד הלום–מטרופול צמודה לגבול המזרחי של פוליגון ההודעה (מעבר למסילה)
const rail = D.hubs.find(h => h.id === 'hub-rail'), it = ITM.wgs84ToItm(rail.lat, rail.lon);
const segD = (px, py, [ax, ay], [bx, by]) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1))); return Math.hypot(px - ax - t * dx, py - ay - t * dy); };
const rr = core[0].rings[0]; let dmin = Infinity; for (let i = 0; i < rr.length; i++) dmin = Math.min(dmin, segD(it.E, it.N, rr[i], rr[(i + 1) % rr.length]));
ok(dmin < 150, `תחנת הרכבת עד הלום–מטרופול במרחק ${dmin.toFixed(0)} מ׳ מגבול פוליגון מטרופול (עקביות iPlan מול OSM)`);
ok(D.plans.some(p => p.cats.includes('metropol') && /הרובע המיוחד/.test(p.n)), 'תוכניות "הרובע המיוחד" בשכבת מטרופול');
ok(D.plans.some(p => p.num === '603-0154625' && p.cats.includes('metropol')), 'תא ההצללה (שער רכבת אשדוד) בשכבת מטרופול');

// 4) מוקדים: מקור או "לא מאומת", בלי אתרים ביטחוניים, כל הששה מהמכתב
ok(D.hubs.length === 6, 'שישה מוקדי חדשנות ותעסוקה');
ok(D.hubs.every(h => (h.ver === true && (h.src || []).length > 0) || h.ver === false), 'כל מוקד "מאומת" עם מקור, או "לא מאומת"');
ok(D.hubs.every(h => !P.isSecurity(h.n + ' ' + h.type + ' ' + h.note)), 'אין אתר ביטחוני בין המוקדים');
ok(D.hubs.every(h => (h.src || []).every(u => P.safeUrl(u))), 'כל קישורי המקור הם http(s) תקינים');
ok(!D.hubs.find(h => h.id === 'hub-port').lat, 'החממה הימית (בתוך נמל פעיל) בלי סיכה במפה');
ok(!/050-|05\d-\d{7}|@/.test(JSON.stringify(D)), 'אין טלפונים או כתובות דוא"ל בנתונים');

// 5) פונקציות טהורות
ok(Math.abs(P.area([{ x: 0, z: 0 }, { x: 100, z: 0 }, { x: 100, z: 50 }, { x: 0, z: 50 }]) - 5000) < 1e-6, 'שטח מלבן 100×50 = 5,000 מ"ר');
ok(Math.abs(P.pathLen([{ x: 0, z: 0 }, { x: 30, z: 40 }, { x: 30, z: 140 }]) - 150) < 1e-9, 'אורך מסלול 50+100 = 150 מ׳');
ok(P.fmtLen(1234) === '1.23 ק״מ' && P.fmtLen(87.4) === '87 מ׳', 'עיצוב מרחק');
ok(/5\.0 דונם/.test(P.fmtArea(5000)), 'עיצוב שטח בדונם');
ok(Math.abs(P.shadowLen(30, 45) - 30) < 1e-9 && P.shadowLen(30, -3) === Infinity, 'אורך צל: 45° = גובה הבניין; שמש מתחת לאופק = אין שמש');
ok(P.sunPreset('winter', 9).ymd === '2026-12-21' && P.sunPreset('summer', 15).min === 900, 'קביעות שמש חורף/קיץ');
ok(P.esc('<img onerror=x>') === '&lt;img onerror=x&gt;' && P.safeUrl('javascript:alert(1)') === null, 'בריחת HTML וחסימת javascript:');
ok(P.quant({ emp: -86864, com: 39500 }).length === 2 && P.quant({}).length === 0, 'תיאור כמויות iPlan');

// 6) שמש בחורף מול קיץ (מודל השמש של העולם): צל של צהריים ארוך בחורף
const SIM = require(path.join(WORLD, 'js', 'sim.js'));
const sp = SIM.sunPosition || (SIM.SIM && SIM.SIM.sunPosition);
if (typeof sp === 'function') {
  const w = sp(new Date('2026-12-21T10:00:00Z'), 31.79, 34.65).elevation, s = sp(new Date('2026-06-21T09:00:00Z'), 31.79, 34.65).elevation;
  ok(w > 30 && w < 38 && s > 75 && s < 84, `גובה שמש בצהריים: חורף ${w.toFixed(1)}°, קיץ ${s.toFixed(1)}°`);
  ok(P.shadowLen(30, w) > 3 * P.shadowLen(30, s), 'צל חורף של בניין 30 מ׳ ארוך פי 3 לפחות מצל קיץ');
} else ok(true, 'sim.js בלי sunPosition בייצוא (דילוג)');

console.log(fails ? `\n${fails} כישלונות` : '\nהכול עבר');
process.exit(fails ? 1 : 0);
