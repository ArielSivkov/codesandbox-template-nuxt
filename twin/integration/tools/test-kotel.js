// בדיקת סצנת הכותל (לוגיקה טהורה): node integration/tools/test-kotel.js
const K = require('../world/adapters/jlm/01-kotel.js');
const ITM = require('../world/js/itm.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const sum = a => a.reduce((x, y) => x + y, 0), near = (a, b, e) => Math.abs(a - b) <= e;

// טביעת הרגל של "הכותל המערבי" כפי שהיא באריח 220_630 של הכיסוי הארצי (OSM way 817206833, © תורמי OpenStreetMap, ODbL)
const RING_LL = [[31.777222, 35.234306], [31.777192, 35.234307], [31.776946, 35.234364], [31.776614, 35.234425], [31.77642, 35.234473], [31.776433, 35.23456], [31.776879, 35.234469], [31.776993, 35.234448],
  [31.776996, 35.23447], [31.777014, 35.234466], [31.777012, 35.234447], [31.777031, 35.234442], [31.777034, 35.234461], [31.777051, 35.234457], [31.777049, 35.234439], [31.777067, 35.234435],
  [31.777069, 35.234455], [31.777087, 35.234451], [31.777085, 35.234434], [31.777143, 35.234421], [31.777144, 35.234429], [31.777169, 35.234424], [31.777168, 35.23441], [31.777236, 35.234397]];
const RING = RING_LL.map(([lat, lon]) => { const r = ITM.wgs84ToItm(lat, lon); return [r.E, -r.N]; });   // כמו בסצנה: x מזרח, z דרום

// 1) הנדבכים: 28 = 7 הרודיאניים + 4 אומיים + 17 מאוחרים; הסכום = גובה הקיר בדיוק
{ const c = K.courses(18.6), n = k => c.filter(x => x.kind === k).length;
  ok(c.length === 28 && n('herod') === 7 && n('umayyad') === 4 && n('late') === 17, '28 נדבכים: 7 + 4 + 17');
  ok(near(sum(c.map(x => x.h)), 18.6, 1e-9), `סכום הנדבכים = 18.6 מ' (${sum(c.map(x => x.h)).toFixed(6)})`);
  const mh = sum(c.filter(x => x.kind === 'herod').map(x => x.h)) / 7; ok(mh > 0.9 && mh < 1.2, `נדבך הרודיאני ממוצע ${mh.toFixed(2)} מ' (מתפרסם: כ-1 מ')`);
  ok(c[0].kind === 'herod' && c[27].kind === 'late' && c.every((x, i) => i === 0 || !(x.kind === 'herod' && c[i - 1].kind !== 'herod')), 'הסדר מלמטה למעלה: הרודיאני, אומי, מאוחר');
  ok(near(sum(K.courses(19).map(x => x.h)), 19, 1e-9) && K.courses(19).length === 28, 'גובה אחר (19 מ\') → עדיין 28 נדבכים שסכומם הגובה'); }

// 2) אבנים בנדבך: הסכום = אורך המרקם בדיוק (בלי תפר), והרודיאני ממוצע סביב 3.3 מ'
{ let all = true, tot = 0, cnt = 0; for (let s = 1; s <= 200; s++) { const r = K.rng(s); for (const kd of ['herod', 'umayyad', 'late']) { const b = K.blocks(kd, K.PERIOD_M, r);
      if (!near(sum(b), K.PERIOD_M, 1e-9) || b.some(x => !(x > 0.2))) all = false; if (kd === 'herod') { tot += sum(b); cnt += b.length; } } }
  ok(all, '600 נדבכים אקראיים: סכום האבנים = אורך המרקם, ואין אבן קצרה מ-20 ס"מ');
  ok(tot / cnt > 2.8 && tot / cnt < 3.8, `אבן הרודיאנית ממוצעת ${(tot / cnt).toFixed(2)} מ' (מתפרסם: כ-3.3 מ')`); }

// 3) הפאה המערבית של הטביעה האמיתית
{ const ch = K.westChain(RING);
  ok(ch.length >= 3 && ch.every(e => e.nx < -0.6), `הפאה המערבית: ${ch.length} צלעות, כולן פונות מערבה`);
  ok(ch.total > 86 && ch.total < 96, `אורך הפאה המערבית בנתונים: ${ch.total.toFixed(1)} מ'`);
  const a = K.along(ch, 0), b = K.along(ch, K.OPEN_M), maxZ = Math.max(...RING.map(p => p[1]));
  ok(near(a.z, maxZ, 9), 'מרחק 0 = הקצה הדרומי של הקיר'); ok(b.z < a.z && near(Math.hypot(b.x - a.x, b.z - a.z), K.OPEN_M, 1.5), `57 מ' צפונה לאורך הקיר (קו ישר ${Math.hypot(b.x - a.x, b.z - a.z).toFixed(1)} מ')`);
  ok(K.OPEN_M === 57 && K.OPEN_M < ch.total, 'קטע התפילה הפתוח (57 מ\') קצר מהפאה כולה'); }

// 4) המעטפת: הרחבה החוצה מגדילה את השטח, שומרת על מספר הקודקודים, ואף קודקוד לא בורח
{ const o = K.offsetRing(RING, 0.3), a0 = Math.abs(K.area2(RING)) / 2, a1 = Math.abs(K.area2(o)) / 2;
  ok(o.length === RING.length && a1 > a0 && a1 < a0 + 0.3 * 260, `שטח ${a0.toFixed(0)} → ${a1.toFixed(0)} מ"ר (הנתון באריח: 825)`);
  ok(o.every((p, i) => { const d = Math.hypot(p[0] - RING[i][0], p[1] - RING[i][1]); return d >= 0.29 && d <= 0.91; }), 'כל קודקוד זז 0.3–0.9 מ\' (חידוד מוגבל)');
  const sq = [[0, 0], [10, 0], [10, 10], [0, 10]], so = K.offsetRing(sq, 1), sr = K.offsetRing(sq.slice().reverse(), 1);
  ok(near(Math.abs(K.area2(so)) / 2, 144, 1e-6) && near(Math.abs(K.area2(sr)) / 2, 144, 1e-6), 'ריבוע 10×10 → 12×12, בשני כיווני הסיבוב'); }

// 5) נדבכים קבורים שמוצגים כשהקרקע בנתונים נמוכה מבסיס הקיר
ok(K.buried(0) === 0 && K.buried(-3) === 0 && K.buried(2.3) === 3 && K.buried(100) === 8, 'נדבכים קבורים: 0 → 0, 2.3 מ\' → 3, תקרה 8');

// 6) נקודת העוגן בתוך הטביעה, ולכל עובדה יש מקור
{ const r = ITM.wgs84ToItm(K.ANCHOR.lat, K.ANCHOR.lon), p = [r.E, -r.N]; let c = false;
  for (let i = 0, j = RING.length - 1; i < RING.length; j = i++) { const a = RING[i], b = RING[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c; }
  ok(c, 'נקודת העוגן בתוך טביעת הרגל של הקיר'); ok(K.FACTS.length >= 5 && K.FACTS.every(f => f.what && f.src), `${K.FACTS.length} עובדות, לכל אחת מקור`); }

console.log(fail ? `\n${fail} בדיקות נכשלו` : '\nכל בדיקות הכותל עברו'); process.exit(fail ? 1 : 0);
