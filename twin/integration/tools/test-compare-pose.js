// מתמטיקת התנוחה של מצב ההשוואה למציאות: node integration/tools/test-compare-pose.js
// כל המקרים חושבו ביד מהמטריצה של W3C (R = Rz(α)Rx(β)Ry(γ); המצלמה האחורית מביטה ל-−Z של המכשיר). קוד יציאה 1 בכישלון.
// שבירה מכוונת שנתפסת: היפוך סימן הכיוון (360−α ↔ α), התעלמות מזווית המסך, מיצוע רגיל במקום מעגלי, היפוך סימן העלרוד.
'use strict';
const P = require('../world/js/comparepose.js'), ITM = require('../world/js/itm.js');
let fail = 0; const ok = (c, m) => { console.log((c ? 'ok   ' : 'FAIL ') + m); if (!c) fail++; };
const near = (a, b, tol) => Math.abs(a - b) <= (tol == null ? 1e-6 : tol);
const hNear = (a, b, tol) => Math.abs(P.angDiff(a, b)) <= (tol == null ? 1e-6 : tol);

// ① לאורך, זקוף (β=90, γ=0): α=0 → מביטים צפונה; α=90 (סיבוב נגד השעון) → מערבה = 270°
{ const a = P.pose(0, 90, 0, 0), b = P.pose(90, 90, 0, 0), c = P.pose(270, 90, 0, 0);
  ok(hNear(a.heading, 0) && near(a.pitch, 0) && near(a.roll, 0), `לאורך זקוף α=0 → צפון, אופק, בלי גלגול (${a.heading.toFixed(2)}°, ${a.pitch.toFixed(2)}°, ${a.roll.toFixed(2)}°)`);
  ok(hNear(b.heading, 270) && hNear(c.heading, 90), `α=90 → מערב 270°, α=270 → מזרח 90° (${b.heading.toFixed(1)}°, ${c.heading.toFixed(1)}°)`); }
// ② מביטים למעלה/למטה: β=120 → F=(0, sin120, −cos120) = (0, .866, .5) → +30°; β=60 → −30°; הכיוון לא משתנה
{ const up = P.pose(0, 120, 0, 0), dn = P.pose(0, 60, 0, 0);
  ok(near(up.pitch, 30, 1e-9) && near(dn.pitch, -30, 1e-9) && hNear(up.heading, 0) && hNear(dn.heading, 0), `β=120 → +30° למעלה, β=60 → −30° למטה, הכיוון נשאר צפון (${up.pitch.toFixed(2)}°, ${dn.pitch.toFixed(2)}°)`); }
// ③ לרוחב (זווית מסך 90: ראש הטלפון שמאלה, הקצה הימני למעלה): β=0, γ=−90, α=0 → המסך פונה מערבה, המצלמה מזרחה; בלי גלגול
{ const l = P.pose(0, 0, -90, 90), wrong = P.pose(0, 0, -90, 0);
  ok(hNear(l.heading, 90, 1e-6) && near(l.pitch, 0, 1e-6) && near(l.roll, 0, 1e-6), `לרוחב (מסך 90°): מזרח, אופק, גלגול 0 (${l.heading.toFixed(2)}°, ${l.pitch.toFixed(2)}°, ${l.roll.toFixed(2)}°)`);
  ok(Math.abs(Math.abs(wrong.roll) - 90) < 1e-6, `אותה תנוחה בלי תיקון זווית המסך הייתה נותנת גלגול ±90° (${wrong.roll.toFixed(1)}°) – התיקון נחוץ`);
  const r = P.pose(0, 0, 90, 270);   // לרוחב הפוך: הקצה השמאלי למעלה → המסך פונה מזרחה, המצלמה מערבה
  ok(hNear(r.heading, 270, 1e-6) && near(r.roll, 0, 1e-6), `לרוחב הפוך (מסך 270°): מערב, גלגול 0 (${r.heading.toFixed(2)}°, ${r.roll.toFixed(2)}°)`); }
// ④ גלגול 20° עם השעון כשמביטים צפונה באופק: רוצים X=(cos20,0,−sin20), Y=(sin20,0,cos20), Z=(0,−1,0).
//    מ-Y=(−sinα·cosβ, cosα·cosβ, sinβ): sinβ=cos20 → β=70, sinα=−1 → α=270; מ-X.z=−cosβ·sinγ=−sin20 → γ=90. (ב-β=90 דווקא γ הוא סיבוב סביב האנך: γ=20 → כיוון 340°)
{ const g = P.pose(270, 70, 90, 0), y = P.pose(0, 90, 20, 0), q = P.pose(0, 0, 90, 0);
  ok(near(g.roll, 20, 1e-6) && near(g.pitch, 0, 1e-6) && hNear(g.heading, 0, 1e-6), `(α=270, β=70, γ=90) → גלגול +20° (הקצה הימני יורד), צפון, אופק (${g.roll.toFixed(2)}°, ${g.heading.toFixed(2)}°, ${g.pitch.toFixed(2)}°)`);
  ok(hNear(y.heading, 340, 1e-6) && near(y.roll, 0, 1e-6), `זקוף עם γ=20 הוא סיבוב סביב האנך: כיוון 340°, גלגול 0 (${y.heading.toFixed(2)}°)`);
  ok(near(q.roll, 90, 1e-6), `טלפון על הצד עם מסך נעול לאורך (β=0, γ=90, מסך 0°) → גלגול +90° (${q.roll.toFixed(1)}°)`); }
// ⑤ שכוב על שולחן, מסך למעלה: המצלמה מביטה ישר למטה (−90°), הכיוון = לאן שראש המסך מצביע (α=90 → מערב)
{ const f = P.pose(90, 0, 0, 0); ok(near(f.pitch, -90, 1e-6) && f.gimbal && hNear(f.heading, 270, 1e-6), `שכוב: עלרוד −90°, כיוון מראש המסך (${f.heading.toFixed(1)}°), מסומן gimbal`); }
// ⑥ מעבר 0/360: מסנן מעגלי הולך בדרך הקצרה ולא עובר דרך 180
{ let h = 350; const seen = []; for (let i = 0; i < 40; i++) { h = P.smoothAngle(h, 10, 0.016); seen.push(h); }
  ok(seen.every(v => v >= 350 || v <= 10.0001) && hNear(h, 10, 1.5), `350°→10°: כל הצעדים בתוך [350,360)∪[0,10], אחרי 0.64 ש' ${h.toFixed(2)}° (מיצוע רגיל היה עובר דרך 180°)`);
  ok(P.angDiff(350, 10) === 20 && P.angDiff(10, 350) === -20 && P.angDiff(0, 180) === 180, 'angDiff: 350→10 = +20, 10→350 = −20, 0→180 = 180');
  // בלי חריגה מעבר ליעד, וסיבוב גדול לא נגרר: 90° ב-0.25 ש' מגיע לפחות ל-85°
  let a = 0; let over = false; for (let i = 0; i < 15; i++) { a = P.smoothAngle(a, 90, 1 / 60); if (a > 90.0001) over = true; }
  ok(!over && a > 80, `סיבוב של 90°: אחרי 0.25 ש' ${a.toFixed(1)}° בלי לעבור את היעד`);
  // רעד של ±1° סביב 359.5 מוחלק ולא קופץ ל-0..360
  let j = 359.5, mn = 1e9, mx = -1e9; for (let i = 0; i < 120; i++) { j = P.smoothAngle(j, 359.5 + (i % 2 ? 1 : -1), 1 / 60); const d = P.angDiff(359.5, j); mn = Math.min(mn, d); mx = Math.max(mx, d); }
  ok(mx - mn < 0.25, `רעד ±1° סביב 359.5°: התנודה אחרי הסינון ${(mx - mn).toFixed(3)}° (פחות מרבע מעלה), בלי קפיצה במעבר 0/360`); }
// ⑦ אירועי דפדפן
{ const and = P.fromEvent({ alpha: 300, beta: 90, gamma: 0, absolute: true }, 0), ios = P.fromEvent({ alpha: 12, beta: 90, gamma: 0, webkitCompassHeading: 60, webkitCompassAccuracy: 15 }, 0);
  const rel = P.fromEvent({ alpha: 300, beta: 90, gamma: 0, absolute: false }, 0), none = P.fromEvent({ alpha: null, beta: null, gamma: null }, 0), unc = P.fromEvent({ alpha: 1, beta: 90, gamma: 0, webkitCompassHeading: 60, webkitCompassAccuracy: -1 }, 0);
  ok(and.source === 'absolute' && hNear(and.heading, 60) && and.accuracy === null, `אנדרואיד (absolute, α=300) → 60°, דיוק לא מדווח`);
  ok(ios.source === 'webkit' && hNear(ios.heading, 60) && ios.accuracy === 15, `iOS (webkitCompassHeading=60, ±15) → 60°, ±15 (ה-α היחסי של iOS לא בשימוש)`);
  ok(rel.source === 'relative' && none === null, 'אירוע יחסי מסומן relative; אירוע ריק (מחשב) → null');
  ok(P.compassState(and).state === 'unknown' && P.compassState(ios).state === 'ok' && /±15°/.test(P.compassState(ios).text) && P.compassState(rel).state === 'uncal' && P.compassState(unc).state === 'uncal' && P.compassState(rel).text === 'המצפן לא מכויל' && P.compassState(null).state === 'none',
    `מצב המצפן: iOS "${P.compassState(ios).text}" · אנדרואיד "${P.compassState(and).text}" · יחסי/‏−1 "${P.compassState(rel).text}"`); }
// ⑧ מהתנוחה למצלמת העולם: כיוון 90° (מזרח) → וקטור (1,0,0) בסצנה; צפון → (0,0,−1); עלרוד 30 → y = 0.5
{ const e = P.forward(90, 0), n = P.forward(0, 0), u = P.forward(0, 30), eu = P.euler(90, 10, 5);
  ok(near(e.x, 1) && near(e.z, 0, 1e-9) && near(n.z, -1) && near(n.x, 0, 1e-9) && near(u.y, 0.5, 1e-9), 'וקטור המבט בסצנה: מזרח = +x, צפון = −z, עלרוד 30° → y=0.5');
  ok(near(eu.y, -Math.PI / 2) && near(eu.x, 10 * Math.PI / 180) && near(eu.z, -5 * Math.PI / 180), 'אוילר למצלמת three (YXZ): y = −כיוון, x = עלרוד, z = −גלגול');
  ok(near(P.headingFromGameYaw(P.gameYaw(123)), 123, 1e-9) && near(P.gameYaw(180), 0, 1e-12), 'כיוון ↔ yaw של המשחק הולך וחוזר (דרום = yaw 0)'); }
// ⑨ התכנסות הרשת באשדוד: (λ−λ0)·sin φ = (34.6435−35.2045)·sin(31.8014°) = −0.2957° ⇒ כיוון רשת = כיוון אמיתי + 0.296°
{ const c = P.gridConvergence(ITM.wgs84ToItm, 31.8014, 34.6435); ok(near(c, 0.2957, 0.005), `התכנסות הרשת באשדוד ${c.toFixed(4)}° (חישוב יד: 0.2957°)`); }
// ⑩ שדה ראייה: וידאו 1280×720, צלע ארוכה 90° → f=640 פיקס'. חלון 640×360 (אותו יחס) → אנכי 2·atan(360/640)=58.72°, אופקי 90°.
//    וידאו לאורך 720×1280, 67.3° → f=640/tan(33.65°)=961.5; חלון 360×400 → חיתוך 720×800 → אנכי 2·atan(400/961.5)=45.18°, אופקי 2·atan(360/961.5)=41.05°
{ const a = P.paneFov(1280, 720, 90, 640, 360), b = P.paneFov(720, 1280, 67.3, 360, 400), c = P.cropRect(720, 1280, 360, 400), pp = P.panes(360, 800), pl = P.panes(800, 360);
  ok(near(a.v, 58.715, 0.01) && near(a.h, 90, 1e-6), `חלון באותו יחס: אנכי ${a.v.toFixed(2)}°, אופקי ${a.h.toFixed(2)}°`);
  ok(near(b.v, 45.18, 0.05) && near(b.h, 41.05, 0.05) && c.w === 720 && c.h === 800 && c.y === 240, `לאורך 360×400 מתוך 720×1280: אנכי ${b.v.toFixed(2)}°, אופקי ${b.h.toFixed(2)}°, חיתוך ${c.w}×${c.h} מ-y=${c.y}`);
  ok(pp.portrait && pp.cam.y === 0 && pp.cam.h === 400 && pp.world.y === 400 && pp.world.h === 400 && !pl.portrait && pl.cam.w === 400 && pl.world.x === 400, 'חלוקת המסך: לאורך מצלמה למעלה/עולם למטה; לרוחב מצלמה משמאל/עולם מימין'); }
// באג משחק 02.12: חלון ריבועי במחשב → למעלה/למטה (גובה ≥ 0.9 × רוחב), לרוחב מובהק → שמאל/ימין; תג בניין לא מעל שורת "✕ חזרה"
{ const sq = P.panes(900, 900), sq2 = P.panes(1000, 920), wide = P.panes(1280, 800);
  ok(sq.portrait && sq2.portrait && sq2.cam.h === 460 && sq2.world.y === 460 && sq2.world.w === 1000, 'חלון ריבועי / כמעט ריבועי (1000×920) → מצלמה למעלה, עולם למטה');
  ok(!wide.portrait && wide.world.x === 640, 'חלון רחב (1280×800) → שמאל/ימין');
  const pane = { x: 640, y: 0, w: 640, h: 800 };
  ok(typeof P.badgeTop === 'function' && P.badgeTop(0, pane, 44) >= 44 + 14 && P.badgeTop(400, pane, 44) === 400 && P.badgeTop(5000, pane, 44) === 680, 'תג בניין: מתחת לשורת הכפתורים העליונה, בתוך החלון');
  ok(P.badgeTop(0, { x: 0, y: 460, w: 1000, h: 460 }, 44) === 14, 'חלון העולם למטה: השורה העליונה לא משפיעה'); }
console.log(fail ? `${fail} נכשלו` : 'הכול עבר'); process.exit(fail ? 1 : 0);
