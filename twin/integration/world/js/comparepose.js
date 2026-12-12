/* comparepose.js – מתמטיקת התנוחה של "מצב השוואה למציאות" (בקשת אריאל 01.12.2026). לוגיקה טהורה, נבדקת ב-node: tools/test-compare-pose.js.
 * קלט: זוויות deviceorientation (alpha/beta/gamma במעלות, לפי מפרט W3C: R = Rz(α)·Rx(β)·Ry(γ)) + זווית המסך (0/90/180/270).
 * פלט: לאן המצלמה האחורית מביטה – כיוון (מעלות עם השעון מהצפון), עלרוד (חיובי = למעלה) וגלגול (חיובי = הקצה הימני יורד).
 * מסגרות (לא מערבבים): חיישן = מזרח/צפון/מעלה (ENU); סצנת העולם = x מזרח, y מעלה, z דרום. הכיוון מהמצפן הוא ביחס לצפון *מגנטי*
 * (לא מתוקן כאן לצפון אמיתי); התיקון היחיד שמחושב הוא התכנסות הרשת (צפון רשת ישראל מול צפון אמיתי, כ-0.3° באשדוד).
 * אמת: מצפן של טלפון טועה במעלות בודדות עד עשרות מעלות ליד מתכת; שום דבר כאן לא "מדויק" – רק עקבי.
 */
(function (root) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const fin = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v)) ? v : d;
  const norm360 = a => Number.isFinite(a) ? ((a % 360) + 360) % 360 : 0;
  /** ההפרש הקצר מ-a אל b, בתחום (−180, 180] */
  const angDiff = (a, b) => { if (!Number.isFinite(a) || !Number.isFinite(b)) return 0; let d = norm360(norm360(b) - norm360(a)); if (d > 180) d -= 360; return d; };
  const clamp = (x, a, b) => !Number.isFinite(x) ? a : x < a ? a : x > b ? b : x;

  const core = {
    norm360, angDiff,
    /** ברירת מחדל לשדה הראייה של הצלע הארוכה של תמונת המצלמה, במעלות. משוער, לא נמדד:
     *  מניחים עדשה ראשית שקולה ל-26 מ"מ (אלכסון 43.27 מ"מ), חיישן 4:3 ⇒ צלע ארוכה 34.6 מ"מ ⇒ 2·atan(17.3/26) = 67.3°,
     *  ושהווידאו משתמש בכל רוחב החיישן. טלפון אמיתי יכול לסטות בכמה מעלות (ייצוב תמונה חותך) – לכן יש מחוון. */
    DEFAULT_FOV_LONG: 67,
    /** גובה העין מעל הקרקע במטרים (משוער: טלפון מוחזק מול הפנים) */
    EYE_M: 1.5,
    /** צירי המכשיר במסגרת העולם (מזרח, צפון, מעלה): X = ימין המכשיר, Y = ראש המכשיר, Z = יוצא מהמסך */
    axes(alpha, beta, gamma) {
      const a = fin(alpha) * D2R, b = fin(beta) * D2R, g = fin(gamma) * D2R;
      const cA = Math.cos(a), sA = Math.sin(a), cB = Math.cos(b), sB = Math.sin(b), cG = Math.cos(g), sG = Math.sin(g);
      return {
        X: [cA * cG - sA * sB * sG, sA * cG + cA * sB * sG, -cB * sG],
        Y: [-sA * cB, cA * cB, sB],
        Z: [cA * sG + sA * sB * cG, sA * sG - cA * sB * cG, cB * cG],
      };
    },
    /** תנוחת המצלמה האחורית. screenAngle = screen.orientation.angle. מחזיר {heading, pitch, roll, gimbal} במעלות.
     *  gimbal=true כשמביטים כמעט ישר למעלה/למטה: אז הכיוון נלקח מראש המסך (אין כיוון אופקי למצלמה עצמה). */
    pose(alpha, beta, gamma, screenAngle) {
      const { X, Y, Z } = core.axes(alpha, beta, gamma), F = [-Z[0], -Z[1], -Z[2]];
      const t = (norm360(Math.round(fin(screenAngle) / 90) * 90)) * D2R, c = Math.cos(t), s = Math.sin(t);
      // ימין ומעלה של *המסך* בצירי המכשיר: (cosθ, −sinθ, 0) ו-(sinθ, cosθ, 0)
      const Rt = [c * X[0] - s * Y[0], c * X[1] - s * Y[1], c * X[2] - s * Y[2]];
      const Up = [s * X[0] + c * Y[0], s * X[1] + c * Y[1], s * X[2] + c * Y[2]];
      const pitch = Math.asin(clamp(F[2], -1, 1)) * R2D, hz = Math.hypot(F[0], F[1]);
      let heading, gimbal = false;
      if (hz > 0.15) heading = Math.atan2(F[0], F[1]) * R2D;
      else { gimbal = true; const k = F[2] < 0 ? 1 : -1; heading = Math.atan2(k * Up[0], k * Up[1]) * R2D; }   // מביטים למטה: ראש המסך = קדימה
      const roll = Math.atan2(-Rt[2], Up[2]) * R2D;
      return { heading: norm360(heading), pitch, roll: gimbal ? 0 : roll, gimbal };
    },
    /** אירוע דפדפן → קריאה גולמית. מחזיר null כשאין נתונים (מחשב בלי חיישן).
     *  source: 'absolute' (אנדרואיד, deviceorientationabsolute) · 'webkit' (iOS, webkitCompassHeading – לא אומת על מכשיר) · 'relative' (אין צפון).
     *  accuracy: ± מעלות כשהדפדפן מדווח (רק iOS: webkitCompassAccuracy); null = לא מדווח; −1 = הדפדפן אומר שהמצפן לא מכויל. */
    fromEvent(e, screenAngle) {
      if (!e || typeof e !== 'object') return null;
      const num = v => typeof v === 'number' && Number.isFinite(v);
      let beta, gamma, alpha, wch, wca, abs;
      try { beta = e.beta; gamma = e.gamma; alpha = e.alpha; wch = e.webkitCompassHeading; wca = e.webkitCompassAccuracy; abs = e.absolute; } catch (_) { return null; }
      if (beta == null || gamma == null || !num(beta) || !num(gamma)) return null;
      let source = 'relative', accuracy = null;
      if (num(wch)) { alpha = 360 - wch; source = 'webkit'; if (num(wca)) accuracy = wca < 0 ? -1 : wca; }
      else if (abs === true && num(alpha)) source = 'absolute';
      if (!num(alpha)) { if (source !== 'relative') return null; alpha = 0; }
      const p = core.pose(alpha, beta, gamma, screenAngle);
      return { heading: p.heading, pitch: p.pitch, roll: p.roll, gimbal: p.gimbal, source, accuracy };
    },
    /** מצב המצפן לתצוגה: {state: 'ok'|'unknown'|'uncal'|'none', text} */
    compassState(raw) {
      if (!raw || typeof raw !== 'object') return { state: 'none', text: 'אין מצפן בדפדפן הזה' };
      let src, acc;
      try { src = raw.source; acc = raw.accuracy; } catch (_) { return { state: 'unknown', text: 'המצפן לא מכויל? הדפדפן לא מדווח דיוק' }; }
      if (src === 'relative' || (typeof acc === 'number' && acc < 0)) return { state: 'uncal', text: 'המצפן לא מכויל' };
      if (acc == null || !Number.isFinite(acc)) return { state: 'unknown', text: 'המצפן לא מכויל? הדפדפן לא מדווח דיוק' };
      return { state: 'ok', text: `מצפן ±${Math.round(clamp(acc, 0, 180))}° לפי הטלפון` };
    },
    /** מסנן מעגלי: צעד אחד מ-prev אל target (מעלות). קבוע הזמן מתקצר כשההפרש גדל – רעד קטן מוחלק, סיבוב אמיתי לא נגרר.
     *  תמיד בדרך הקצרה (359→1 עובר דרך 0), ואף פעם לא חוצה את היעד. */
    smoothAngle(prev, target, dt) {
      if (!Number.isFinite(target)) return Number.isFinite(prev) ? norm360(prev) : 0;
      if (prev == null || !Number.isFinite(prev)) return norm360(target);
      const p0 = norm360(prev);
      if (!Number.isFinite(dt) || dt <= 0) return p0;
      const d = angDiff(p0, target), ad = Math.abs(d);
      const tau = ad >= 15 ? 0.05 : ad <= 2 ? 0.30 : 0.30 - (ad - 2) / 13 * 0.25;
      return norm360(p0 + d * (1 - Math.exp(-Math.max(0, dt) / tau)));
    },
    smoothLin(prev, target, dt, tau) {
      if (!Number.isFinite(target)) return Number.isFinite(prev) ? prev : 0;
      if (prev == null || !Number.isFinite(prev)) return target;
      if (!Number.isFinite(dt) || dt <= 0) return prev;
      const t0 = Number.isFinite(tau) && tau > 0 ? tau : 0.15;
      const a = 1 - Math.exp(-Math.max(0, dt) / t0);
      const diff = target - prev;
      return Number.isFinite(diff) ? prev + diff * a : prev * (1 - a) + target * a;
    },
    /** התכנסות הרשת במעלות: כיוון רשת = כיוון אמיתי + c. מחושב מספרית מההמרה עצמה (itm.js), בלי קבוע. */
    gridConvergence(wgs84ToItm, lat, lon) {
      if (typeof wgs84ToItm !== 'function' || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) return 0;
      let a, b;
      try { a = wgs84ToItm(lat, lon); b = wgs84ToItm(lat + 0.001, lon); } catch (_) { return 0; }
      if (!a || !b || !Number.isFinite(a.E) || !Number.isFinite(a.N) || !Number.isFinite(b.E) || !Number.isFinite(b.N)) return 0;
      return Math.atan2(b.E - a.E, b.N - a.N) * R2D;
    },
    /** וקטור המבט בסצנה (x מזרח, y מעלה, z דרום) לכיוון ועלרוד נתונים */
    forward(heading, pitch) { const h = fin(heading) * D2R, p = fin(pitch) * D2R; return { x: Math.sin(h) * Math.cos(p), y: Math.sin(p), z: -Math.cos(h) * Math.cos(p) }; },
    /** זוויות אוילר (רדיאנים, סדר YXZ) למצלמת three שמביטה ל-−z: y = −כיוון, x = עלרוד, z = −גלגול */
    euler(heading, pitch, roll) { return { y: -fin(heading) * D2R, x: clamp(fin(pitch), -89, 89) * D2R, z: -fin(roll) * D2R }; },
    /** כיוון מצפן → yaw של המשחק (שם קדימה = (sin, cos) במישור x,z) */
    gameYaw(heading) { return Math.PI - fin(heading) * D2R; },
    headingFromGameYaw(yaw) { return norm360(180 - fin(yaw) * R2D); },
    /** חלוקת המסך: לאורך וגם חלון כמעט ריבועי (גובה ≥ 0.9 × רוחב) – מצלמה למעלה, עולם למטה; לרוחב מובהק – מצלמה משמאל, עולם מימין.
     *  (באג משחק 02.12: בחלון ריבועי במחשב החלוקה הייתה שמאל/ימין – שני חצאים צרים וגבוהים) */
    PORTRAIT_RATIO: 0.9,
    panes(w, h) {
      w = (Number.isFinite(w) && w > 0) ? w : 0; h = (Number.isFinite(h) && h > 0) ? h : 0;
      if (h >= w * core.PORTRAIT_RATIO) { const t = Math.floor(h / 2); return { portrait: true, cam: { x: 0, y: 0, w, h: t }, world: { x: 0, y: t, w, h: h - t } }; }
      const l = Math.floor(w / 2); return { portrait: false, cam: { x: 0, y: 0, w: l, h }, world: { x: l, y: 0, w: w - l, h } };
    },
    /** מיקום אנכי של תג בניין בחלון העולם (פיקסלים מראש החלון): לא מעל שורת הכפתורים העליונה (באג 02.12: תג "✗ חסר" כיסה את "✕ חזרה")
     *  y = המיקום המוקרן, pane = חלון העולם, barBottom = תחתית שורת הכפתורים במסך */
    badgeTop(y, pane, barBottom) { const lo = Math.max(14, (barBottom || 0) - pane.y + 14), hi = Math.max(lo, pane.h - 120); return Math.max(lo, Math.min(hi, y)); },
    /** החלק של תמונת הווידאו שנראה בחלון (object-fit: cover), בפיקסלים של הווידאו */
    cropRect(vw, vh, pw, ph) {
      if (!Number.isFinite(vw) || !Number.isFinite(vh) || vw <= 0 || vh <= 0 || !Number.isFinite(pw) || !Number.isFinite(ph) || pw <= 0 || ph <= 0) {
        return { x: 0, y: 0, w: (Number.isFinite(vw) && vw > 0) ? vw : 0, h: (Number.isFinite(vh) && vh > 0) ? vh : 0 };
      }
      const s = Math.max(pw / vw, ph / vh);
      if (!(s > 0) || !Number.isFinite(s)) return { x: 0, y: 0, w: vw, h: vh };
      const w = pw / s, h = ph / s;
      if (!Number.isFinite(w) || !Number.isFinite(h)) return { x: 0, y: 0, w: vw, h: vh };
      return { x: (vw - w) / 2, y: (vh - h) / 2, w, h };
    },
    /** שדה הראייה האנכי והאופקי של החלון, כשלצלע הארוכה של הווידאו יש fovLong מעלות (מודל חריר, בלי עיוות עדשה – משוער) */
    paneFov(vw, vh, fovLong, pw, ph) {
      const fov = Number.isFinite(fovLong) ? clamp(fovLong, 1, 179) : core.DEFAULT_FOV_LONG;
      if (!Number.isFinite(vw) || !Number.isFinite(vh) || vw <= 0 || vh <= 0 || !Number.isFinite(pw) || !Number.isFinite(ph) || pw <= 0 || ph <= 0) return { v: fov, h: fov };
      const f = Math.max(vw, vh) / 2 / Math.tan(fov * D2R / 2), c = core.cropRect(vw, vh, pw, ph);
      if (!(f > 0) || !Number.isFinite(f) || !(c.w > 0) || !(c.h > 0)) return { v: fov, h: fov };
      return { v: 2 * Math.atan(c.h / 2 / f) * R2D, h: 2 * Math.atan(c.w / 2 / f) * R2D };
    },
  };
  Object.freeze(core);
  if (typeof module !== 'undefined' && module && module.exports) module.exports = core;
  else if (root) try { root.ComparePose = core; } catch (_) {}
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
