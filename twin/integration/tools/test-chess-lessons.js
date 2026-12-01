// מסלול האימון של עמדת השחמט: כל פתרון נבדק מול המנוע (לא סומכים על מי שכתב את התרגיל).
//   mate  – כל פתרון ברשימה מאושר ע"י בודק התשובות; המנוע מוצא מט בדיוק ב-n; מהלך "wrong" נדחה
//   rule  – הפתרון חוקי ויש לו הדגל הנכון (הצרחה / דרך הילוכו / הכתרה)
//   best  – בחירת המנוע בעומק BEST_DEPTH נמצאת ברשימה, והניקוד ≥ minScore
//   sound – כל פתרון מפסיד ≤ SOUND_LOSS מול בחירת המנוע; מהלך "trap" באמת מקבל מט
'use strict';
const path = require('path');
const dir = path.join(__dirname, '..', 'world', 'mods', 'chess');
const { ENGINE } = require(path.join(dir, 'engine.js')), M = require(path.join(dir, 'mentor.js')), L = require(path.join(dir, 'lessons.js'));
const E = ENGINE({ ttBits: 16 });
let failed = 0, n = 0;
const ok = (c, m) => { if (!c) { console.log('FAIL ' + m); failed++; } };
const ids = new Set();
for (const lv of L.PATH) {
  if (lv.ex.length < 4) ok(false, `רמה ${lv.id}: פחות מ-4 תרגילים`);
  for (const ex of lv.ex) {
    n++; const tag = `${lv.id}/${ex.id}`, f0 = failed;
    ok(!ids.has(ex.id), tag + ': מזהה כפול'); ids.add(ex.id);
    ok(ex.task && ex.why && ex.title && ex.solutions.length, tag + ': חסר טקסט/פתרון');
    for (const s of ex.solutions) { const c = L.check(E, ex, s, true); ok(c.legal, `${tag}: ${s} לא חוקי`); ok(c.ok, `${tag}: ${s} לא מתקבל ע"י הבודק`); }
    E.setFen(ex.fen); E.ttClear();
    if (ex.type === 'mate') {
      const r = E.think({ maxDepth: 2 * ex.n + 1, time: 1e9, analyse: true });
      ok(r.score >= E.MATE_BOUND && M.mateIn(r.score) === ex.n, `${tag}: המנוע לא מוצא מט ב-${ex.n} (ניקוד ${r.score})`);
      ok(ex.solutions.includes(E.moveToUci(r.move)) || L.check(E, ex, E.moveToUci(r.move), true).ok, `${tag}: מהלך המט של המנוע נדחה`);
      // מהלך שאינו מט חייב להידחות
      E.setFen(ex.fen); const bad = E.legalMoves().map(E.moveToUci).filter(u => !L.check(E, ex, u, true).ok);
      ok(bad.length > 0, `${tag}: הבודק מקבל כל מהלך`);
      if (ex.wrong) { const c = L.check(E, ex, ex.wrong); ok(c.legal && !c.ok, `${tag}: המהלך השגוי ${ex.wrong} התקבל`); if (ex.id === 'r5') ok(c.stalemate, `${tag}: ${ex.wrong} אמור להיות פט`); }
    } else if (ex.type === 'rule') {
      const m = E.uciToMove(ex.solutions[0]);
      const flag = ex.flag === 'castle' ? E.mFlag(m) === 2 : ex.flag === 'ep' ? E.mFlag(m) === 1 : ex.flag === 'promo' ? E.mPro(m) === 5 : false;
      ok(flag, `${tag}: לפתרון אין הדגל ${ex.flag}`);
      ok(!L.check(E, ex, E.moveToUci(E.legalMoves().find(x => E.moveToUci(x) !== ex.solutions[0]))).ok, `${tag}: מהלך אחר התקבל`);
    } else if (ex.type === 'best') {
      const r = E.think({ maxDepth: L.BEST_DEPTH, time: 1e9, analyse: true }), u = E.moveToUci(r.move);
      ok(ex.solutions.includes(u), `${tag}: המנוע בוחר ${u}, לא ${ex.solutions}`);
      ok(r.score >= (ex.minScore || 0), `${tag}: ניקוד ${r.score} < ${ex.minScore}`);
      // המהלך השני בטיבו חייב להיות גרוע בבירור (אחרת התרגיל לא חד-משמעי)
      let second = -1e9; for (const m of E.legalMoves()) { const mu = E.moveToUci(m); if (ex.solutions.includes(mu)) continue; E.setFen(ex.fen); const a = M.ANALYSE(E, mu, L.BEST_DEPTH); second = Math.max(second, a.playedScore); }
      ok(r.score - second >= 100, `${tag}: המהלך השני בטיבו קרוב מדי (${r.score} מול ${second})`);
    } else if (ex.type === 'sound') {
      for (const s of ex.solutions) { E.setFen(ex.fen); const a = M.ANALYSE(E, s, L.BEST_DEPTH), c = M.classify(a); ok(c.loss <= L.SOUND_LOSS, `${tag}: ${s} מפסיד ${c.loss} (מותר ${L.SOUND_LOSS})`); }
      if (ex.trap) { E.setFen(ex.fen); const a = M.ANALYSE(E, ex.trap, L.BEST_DEPTH); ok(!ex.solutions.includes(ex.trap) && (!ex.trapMate || a.playedScore <= -E.MATE_BOUND), `${tag}: המלכודת ${ex.trap} לא מקבלת מט (${a.playedScore})`); }
    } else ok(false, tag + ': סוג לא מוכר ' + ex.type);
    console.log((failed === f0 ? 'ok   ' : 'FAIL ') + tag + ' ' + ex.type + ' ' + ex.solutions.join(','));
  }
}
ok(L.PATH.length >= 5, 'פחות מ-5 רמות');
ok(L.TEACHING.sections.length >= 4 && /קבוע/.test(L.TEACHING.note), 'מצב הוראה: חסר תוכן או סימון "קבוע"');
console.log(`תרגילים: ${n - 0} · נכשלו בדיקות: ${failed}`);
process.exit(failed ? 1 : 0);
