/* jlm/01-kotel.js – ירושלים, סצנה 1: הכותל המערבי ורחבת התפילה (גרסה 0, 02.12.2026, בקשת אריאל:
 * "סצנה אחת מושלמת שמתחילה מהכותל… תאום דיגיטלי זה אמנות, אבל עם נאמנות למציאות").
 *
 * מה הסצנה עושה היום:
 *   ① מלבישה את הבניין "הכותל המערבי" שבנתונים (OSM w817206833) במעטפת אבן: היום הוא מצויר כקופסת שיכון עם חלונות.
 *      הפאה המערבית (זו שפונה לרחבה) מקבלת את מבנה הנדבכים האמיתי; שאר הפאות והגג – אבן פשוטה.
 *   ② פורשת ריצוף אבן על הקרקע שלפני הכותל, לאורך קטע התפילה הפתוח.
 *   ③ מחיצה בין עזרת הגברים לעזרת הנשים.
 * הכול נבנה רק כשהשחקן קרוב (עד 2.5 ק"מ) ומשתחרר כשהוא מתרחק (4 ק"מ). ?kotel=0 מכבה.
 *
 * מה נמדד / ממקור (ראה FACTS למטה – כל שורה עם המקור שלה):
 *   · מיקום, צורה, בסיס וראש הקיר: מהבניין עצמו בנתונים שלנו (טביעת הרגל של OSM, גובה 18.6 מ' מתג הגובה שם).
 *     הגובה שמתפרסם: 19 מ' מעל הרחבה. אורך קטע התפילה הפתוח: 57 מ'.
 *   · 28 נדבכים מעל הקרקע: 7 הרודיאניים (אבני גזית גדולות עם סיתות שוליים), 4 אומיים, 17 של אבנים קטנות (עות'מאני ומאוחר).
 *     (הקרן למורשת הכותל סופרת 29; ויקיפדיה ורוב המקורות 28. כאן 28.)
 *   · אבני הנדבכים התחתונים: גובה ממוצע כ-1 מ', אורך ממוצע כ-3.3 מ'. החומר: גיר מלכה.
 * מה משוער (מסומן [משוער] בקוד): גובה כל נדבך בנפרד (רק הסכום והחלוקה 7/4/17 ידועים), אורך כל אבן, הגוונים, הבלייה,
 *   שיחי הצלף, מיקום המחיצה (12 מ' מהקצה הדרומי), וגודל אבני הריצוף. המרקם מחולל בקוד – הוא לא צילום של הכותל.
 * מה חסר (לגרסאות הבאות): הרחבה במציאות שטוחה – אצלנו הקרקע משופעת, כי נתוני הגובה (30 מ' לפיקסל) מורחים את קיר
 *   התמך; גשר המוגרבים; קשת וילסון; גדר הרחבה; כיפת הסלע ואל-אקצא שמעל; והתאמה מול תמונות ברישיון פתוח.
 *
 * מעטפת חיצונית ציבורית בלבד. לוגיקה טהורה נבדקת ב-node (tools/test-kotel.js); הציור והבנייה – בדפדפן.
 */
(function (root) {
  'use strict';

  const FACTS = [
    { what: 'קטע התפילה הפתוח: 57 מ\'', value: 57, src: 'https://en.wikipedia.org/wiki/Western_Wall' },
    { what: 'גובה מעל הרחבה: 19 מ\' (בנתונים שלנו 18.6 מ\', מתג הגובה ב-OSM)', value: 19, src: 'https://en.wikipedia.org/wiki/Western_Wall' },
    { what: '45 נדבכים, 28 מעל הקרקע ו-17 מתחת (לפי הקרן למורשת הכותל: 46 ו-29)', value: 28, src: 'https://thekotel.org/en/facts-and-figures/' },
    { what: '7 נדבכים הרודיאניים, 4 אומיים, ומעליהם אבנים קטנות מאוחרות', value: [7, 4, 17], src: 'https://en.wikipedia.org/wiki/Western_Wall' },
    { what: 'אבני הנדבכים התחתונים: גובה ממוצע כ-1 מ\', אורך ממוצע כ-3.3 מ\'', value: [1.0, 3.3], src: 'https://www.encyclopedia.com/philosophy-and-religion/judaism/judaism/western-wall' },
    { what: 'טביעת הרגל של הקיר', value: 'OSM way 817206833', src: '© OpenStreetMap contributors (ODbL)' },
  ];

  function rng(seed) { let a = (typeof seed === 'number' && Number.isFinite(seed) ? seed : 1967) >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

  const core = {
    FACTS,
    ANCHOR: { lat: 31.776807, lon: 35.234431 },   // נקודה בתוך טביעת הרגל של הקיר – רק כדי למצוא את הבניין בנתונים
    OSM_ID: 'w817206833',
    WALL_H: 18.6,          // מ' – מהנתונים שלנו (המתפרסם: 19)
    OPEN_M: 57,            // מ' – קטע התפילה הפתוח, נמדד מהקצה הדרומי של הקיר
    PERIOD_M: 25.6,        // מ' – אורך המרקם לפני שהוא חוזר על עצמו
    SPLIT: [7, 4, 17],     // הרודיאני, אומי, אבנים קטנות = 28
    MECH_FROM_SOUTH: 12,   // מ' [משוער] – מיקום המחיצה; עזרת הנשים בדרום
    MECH_LEN: 18, MECH_H: 1.9,   // מ' [משוער]
    PAVE_DEPTH: 44, PAVE_STEP: 2, PAVER_M: 0.5,   // מ' – עומק הריצוף מערבה, צפיפות הרשת, [משוער] גודל אבן ריצוף
    NEAR_M: 2500, FAR_M: 4000,
    rng,
    /** 28 הנדבכים מלמטה למעלה: { kind: 'herod'|'umayyad'|'late', h }. הסכום = total בדיוק. גובה כל נדבך בנפרד [משוער]. */
    BELOW_H: 1.1,          // מ' [משוער] – גובה נדבך קבור (הרודיאני) שנחשף כשהקרקע בנתונים נמוכה מבסיס הקיר
    /** כמה נדבכים קבורים לצייר מתחת למפלס הרחבה כדי לכסות drop מטרים (עד 8; במציאות 17 קבורים) */
    buried(drop) { if (typeof drop !== 'number' || !Number.isFinite(drop) || drop <= 0) return 0; return Math.max(0, Math.min(8, Math.ceil(drop / core.BELOW_H))); },
    courses(total) {
      if (typeof total !== 'number' || !Number.isFinite(total) || total <= 0) total = core.WALL_H;
      else if (total > 1e6) total = 1e6;
      const H = [1.10, 1.05, 1.12, 1.08, 1.02, 1.10, 1.05], U = [0.85, 0.80, 0.82, 0.78];
      const sH = H.reduce((a, b) => a + b, 0), sU = U.reduce((a, b) => a + b, 0), nL = core.SPLIT[2];
      const k = total / 18.6, out = [];   // קנה מידה אחיד אם הגובה בנתונים ישתנה
      for (const h of H) out.push({ kind: 'herod', h: h * k });
      for (const h of U) out.push({ kind: 'umayyad', h: h * k });
      const hl = (total - (sH + sU) * k) / nL; for (let i = 0; i < nL; i++) out.push({ kind: 'late', h: hl });
      return out;
    },
    /** אורכי האבנים בנדבך אחד, סכום = period בדיוק (כדי שהמרקם ייסגר בלי תפר). [משוער] בתוך הממוצעים שמתפרסמים. */
    blocks(kind, period, rnd) {
      if (typeof period !== 'number' || !Number.isFinite(period) || period <= 0) return [];
      if (period > 1e5) period = 1e5;
      if (typeof rnd !== 'function') rnd = rng(1967);
      const [lo, hi] = kind === 'herod' ? [2.0, 4.6] : kind === 'umayyad' ? [0.9, 1.9] : [0.45, 0.95];
      const MAX_BLOCKS = 4096;
      const out = []; let s = 0;
      while (s < period - hi && out.length < MAX_BLOCKS - 2) {
        const rv = rnd();
        const u = Number.isFinite(rv) ? Math.max(0, Math.min(1, rv)) : 0.5;
        const l = lo + (hi - lo) * u;
        out.push(l); s += l;
      }
      const rest = period - s;
      if (rest > hi) { out.push(rest / 2, rest / 2); }
      else if (rest < lo * 0.6 && out.length) out[out.length - 1] += rest;
      else if (rest > 0) out.push(rest);
      return out;
    },
    area2(r) {
      if (!Array.isArray(r) || r.length < 3) return 0;
      const pts = r.filter(p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]));
      if (pts.length < 3) return 0;
      let a = 0; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += p[0] * q[1] - q[0] * p[1]; } return a;
    },
    /** מרחיב מצולע ב-d מטרים החוצה (נקודת מפגש של שתי הצלעות המוזזות; חידוד מוגבל ל-3d) */
    offsetRing(r, d) {
      if (!Array.isArray(r) || r.length < 3) return [];
      const pts = r.filter(p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]));
      if (pts.length < 3) return [];
      if (!Number.isFinite(d)) d = 0;
      const n = pts.length, sgn = core.area2(pts) > 0 ? 1 : -1, out = [];
      for (let i = 0; i < n; i++) { const a = pts[(i - 1 + n) % n], b = pts[i], c = pts[(i + 1) % n];
        let e1x = b[0] - a[0], e1y = b[1] - a[1], e2x = c[0] - b[0], e2y = c[1] - b[1]; const l1 = Math.hypot(e1x, e1y) || 1, l2 = Math.hypot(e2x, e2y) || 1;
        e1x /= l1; e1y /= l1; e2x /= l2; e2y /= l2;
        const n1x = e1y * sgn, n1y = -e1x * sgn, n2x = e2y * sgn, n2y = -e2x * sgn;   // נורמלים החוצה
        let mx = n1x + n2x, my = n1y + n2y; const ml = Math.hypot(mx, my);
        if (ml < 1e-6) { out.push([b[0] + n1x * d, b[1] + n1y * d]); continue; }
        mx /= ml; my /= ml; const k = Math.min(3, 1 / Math.max(0.2, mx * n1x + my * n1y));
        out.push([b[0] + mx * d * k, b[1] + my * d * k]); }
      return out;
    },
    /** לכל צלע: נורמל החוצה ואורך. מערכת הסצנה: x מזרח, z דרום → "מערבה" = nx שלילי */
    edges(r) {
      if (!Array.isArray(r) || r.length < 2) return [];
      const pts = r.filter(p => Array.isArray(p) && p.length >= 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]));
      if (pts.length < 2) return [];
      const n = pts.length, sgn = core.area2(pts) > 0 ? 1 : -1, out = [];
      for (let i = 0; i < n; i++) { const a = pts[i], b = pts[(i + 1) % n], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1e-9;
        out.push({ i, a, b, L, nx: dz / L * sgn, nz: -dx / L * sgn }); } return out;
    },
    /** הפאה המערבית: הצלעות שפונות מערבה, מסודרות מדרום לצפון (z יורד), עם מרחק מצטבר s0 מהקצה הדרומי */
    westChain(r) {
      if (!Array.isArray(r) || r.length < 2) { const empty = []; empty.total = 0; return empty; }
      const w = core.edges(r).filter(e => e.nx < -0.6 && e.L > 0.5).map(e => (e.a[1] >= e.b[1] ? { p: e.a, q: e.b, L: e.L, nx: e.nx, nz: e.nz } : { p: e.b, q: e.a, L: e.L, nx: e.nx, nz: e.nz }));
      w.sort((u, v) => v.p[1] - u.p[1]); let s = 0; for (const e of w) { e.s0 = s; s += e.L; } w.total = s; return w;
    },
    /** נקודה במרחק s מהקצה הדרומי לאורך הפאה המערבית + הנורמל שם */
    along(chain, s) {
      if (!Array.isArray(chain) || !chain.length) return null;
      const valid = chain.filter(e => e && Array.isArray(e.p) && Array.isArray(e.q) && Number.isFinite(e.L) && Number.isFinite(e.s0));
      if (!valid.length) return null;
      if (typeof s !== 'number' || !Number.isFinite(s)) s = 0;
      for (const e of valid) if (s <= e.s0 + e.L || e === valid[valid.length - 1]) { const t = e.L > 1e-9 ? Math.max(0, Math.min(1, (s - e.s0) / e.L)) : 0;
        return { x: e.p[0] + (e.q[0] - e.p[0]) * t, z: e.p[1] + (e.q[1] - e.p[1]) * t, nx: e.nx, nz: e.nz }; } return null;
    },
  };
  (function _df(o) { if (!o || typeof o !== 'object' || Object.isFrozen(o)) return; Object.freeze(o); for (const k of Object.keys(o)) _df(o[k]); })(core);
  if (typeof module !== 'undefined' && module.exports) { module.exports = core; return; }
  if (!root || !root.YZW || typeof root.YZW.register !== 'function' || !root.document || !root.THREE) return;
  let _search = '';
  try { _search = (root.location && typeof root.location.search === 'string') ? root.location.search : ''; } catch (_) {}
  if (/[?&]kotel=0\b/.test(_search)) return;

  // ------------------------------------------------------------------ ציור המרקמים (מחולל, לא צילום)
  const T = root.THREE;
  const clamp = v => Math.max(0, Math.min(255, v | 0)), rgb = (r, g, b, a) => `rgba(${clamp(r)},${clamp(g)},${clamp(b)},${a === undefined ? 1 : a})`;
  function tex(c, repS, repT) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace || t.colorSpace; t.wrapS = T.RepeatWrapping; t.wrapT = repT ? T.RepeatWrapping : T.ClampToEdgeWrapping; t.anisotropy = 4; return t; }
  function speckle(x, w, h, n, rnd, a) { for (let i = 0; i < n; i++) { const d = rnd() < 0.5 ? 0 : 255; x.fillStyle = `rgba(${d},${d},${d},${a * (0.4 + rnd() * 0.6)})`; x.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } }

  function wallTexture(totalH, nBelow) {
    const Wd = 1024, Hd = 1024, c = document.createElement('canvas'); c.width = Wd; c.height = Hd; const x = c.getContext && c.getContext('2d'), rnd = rng(1967);
    if (!x) return new T.DataTexture(new Uint8Array([210, 194, 160, 255]), 1, 1);
    const below = nBelow * core.BELOW_H, pxM = Wd / core.PERIOD_M, pyM = Hd / (totalH + below);
    const cs = []; for (let i = 0; i < nBelow; i++) cs.push({ kind: 'herod', h: core.BELOW_H, buried: true }); for (const co of core.courses(totalH)) cs.push(co);
    x.fillStyle = rgb(210, 194, 160); x.fillRect(0, 0, Wd, Hd);
    let yb = Hd;   // מציירים מלמטה (גובה הרחבה) כלפי מעלה
    cs.forEach((co, ci) => {
      const hp = co.h * pyM, yt = yb - hp, base = co.kind === 'herod' ? [206, 188, 150] : co.kind === 'umayyad' ? [212, 197, 162] : [220, 209, 180];
      let xb = (rnd() * 1.2) * pxM * -1;   // היסט אקראי לכל נדבך כדי שהפוגות לא יתיישרו
      const ls = core.blocks(co.kind, core.PERIOD_M, rnd);
      for (const l of ls) { const wp = l * pxM, d = (rnd() - 0.5) * 22, warm = (rnd() - 0.5) * 8;
        for (const off of [0, Wd]) {   // ציור כפול כדי שהמרקם ייסגר בלי תפר
          const X = xb + off; if (X > Wd || X + wp < 0) continue;
          x.fillStyle = rgb(base[0] + d + warm, base[1] + d, base[2] + d - warm); x.fillRect(X, yt, wp, hp);
          if (co.kind === 'herod') {   // סיתות שוליים: מסגרת חלקה וכהה מעט, ובמרכז "בליטה" מחוספסת ובהירה מעט
            const m = Math.max(3, 0.09 * pxM), mv = Math.max(3, 0.09 * pyM);
            x.fillStyle = rgb(base[0] + d - 12, base[1] + d - 12, base[2] + d - 12, 0.9); x.fillRect(X, yt, wp, hp);
            x.fillStyle = rgb(base[0] + d + 8, base[1] + d + 7, base[2] + d + 4); x.fillRect(X + m, yt + mv, wp - 2 * m, hp - 2 * mv);
            const g = x.createLinearGradient(0, yt + mv, 0, yb - mv); g.addColorStop(0, 'rgba(255,250,235,0.10)'); g.addColorStop(1, 'rgba(40,30,15,0.12)');
            x.fillStyle = g; x.fillRect(X + m, yt + mv, wp - 2 * m, hp - 2 * mv);
            if (rnd() < 0.45) { x.fillStyle = `rgba(70,58,40,${0.06 + rnd() * 0.10})`; x.beginPath(); x.ellipse(X + wp * (0.3 + rnd() * 0.4), yt + hp * (0.3 + rnd() * 0.4), wp * (0.15 + rnd() * 0.25), hp * (0.15 + rnd() * 0.25), rnd() * 3, 0, 6.3); x.fill(); }   // בלייה
          } else if (rnd() < 0.2) { x.fillStyle = `rgba(60,50,35,${0.05 + rnd() * 0.08})`; x.fillRect(X + 1, yt + 1, wp - 2, hp - 2); }
          x.fillStyle = 'rgba(52,42,28,0.55)'; x.fillRect(X + wp - 1, yt, co.kind === 'herod' ? 2 : 1.4, hp);   // פוגה אנכית
        }
        xb += wp; }
      x.fillStyle = 'rgba(48,38,26,0.6)'; x.fillRect(0, yb - (co.kind === 'herod' ? 2 : 1.4), Wd, co.kind === 'herod' ? 2.4 : 1.6);   // פוגה אופקית
      co._yt = yt; co._yb = yb; yb = yt;
    });
    // בלייה כללית: פסי נזילה כהים, שני המטרים התחתונים מוחלקים וחמים יותר (מגע ידיים), החלק העליון בהיר יותר
    for (let i = 0; i < 46; i++) { const sx = rnd() * Wd, sy = rnd() * Hd * 0.7, len = Hd * (0.1 + rnd() * 0.35), w = 3 + rnd() * 14, g = x.createLinearGradient(0, sy, 0, sy + len);
      g.addColorStop(0, `rgba(70,56,36,${0.03 + rnd() * 0.06})`); g.addColorStop(1, 'rgba(60,48,30,0)'); x.fillStyle = g; x.fillRect(sx, sy, w, len); if (sx + w > Wd) x.fillRect(sx - Wd, sy, w, len); }
    { const y1 = Hd - below * pyM, g = x.createLinearGradient(0, y1 - 2.1 * pyM, 0, y1); g.addColorStop(0, 'rgba(150,120,70,0)'); g.addColorStop(1, 'rgba(150,120,70,0.16)'); x.fillStyle = g; x.fillRect(0, y1 - 2.1 * pyM, Wd, 2.1 * pyM + below * pyM); }
    { const g = x.createLinearGradient(0, 0, 0, Hd * 0.4); g.addColorStop(0, 'rgba(255,250,236,0.13)'); g.addColorStop(1, 'rgba(255,250,236,0)'); x.fillStyle = g; x.fillRect(0, 0, Wd, Hd * 0.4); }
    speckle(x, Wd, Hd, 14000, rnd, 0.10);
    // שיחי צלף בין האבנים [משוער: מספר ומיקום] – גדלים בעיקר בגובה, בפוגות
    for (let i = 0; i < 7; i++) { const co = cs[nBelow + 8 + Math.floor(rnd() * 12)], bx = rnd() * Wd, by = co._yb;
      for (let k = 0; k < 34; k++) { const a = rnd() * 6.3, r = rnd() * (9 + rnd() * 16), px = bx + Math.cos(a) * r * 1.25, py = by + Math.abs(Math.sin(a)) * r * 0.9 - 2, g = 88 + rnd() * 50;
        x.fillStyle = rgb(60 + rnd() * 40, g, 34 + rnd() * 26, 0.85); x.beginPath(); x.arc(px, py, 2 + rnd() * 3.4, 0, 6.3); x.fill(); if (px > Wd) { x.beginPath(); x.arc(px - Wd, py, 3, 0, 6.3); x.fill(); } } }
    // פתקים בפוגות, בגובה היד (0.6–2 מ')
    for (let i = 0; i < 150; i++) { const co = cs[nBelow + Math.floor(rnd() * 2)], px = rnd() * Wd, py = (rnd() < 0.5 ? co._yt : co._yb) - 1 + rnd() * 2; if (Hd - below * pyM - py < 0.5 * pyM) continue; x.fillStyle = `rgba(244,240,228,${0.55 + rnd() * 0.4})`; x.fillRect(px, py, 2 + rnd() * 2, 1.4); }
    return tex(c, true, false);
  }
  function plainStoneTexture() {   // אבנים קטנות לפאות האחרות ולגג: נדבכים של כ-0.4 מ', אריח של 6.4 מ'
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext && c.getContext('2d'), rnd = rng(70), px = S / 6.4;
    if (!x) return new T.DataTexture(new Uint8Array([205, 193, 164, 255]), 1, 1);
    x.fillStyle = rgb(205, 193, 164); x.fillRect(0, 0, S, S);
    for (let r = 0; r < 16; r++) { const y = r * 0.4 * px; let X = -rnd() * 0.6 * px; while (X < S) { const w = (0.45 + rnd() * 0.55) * px, d = (rnd() - 0.5) * 20; x.fillStyle = rgb(205 + d, 193 + d, 164 + d - 3); x.fillRect(X, y, w, 0.4 * px);
        x.fillStyle = 'rgba(52,42,28,0.45)'; x.fillRect(X + w - 1, y, 1.3, 0.4 * px); X += w; } x.fillStyle = 'rgba(48,38,26,0.5)'; x.fillRect(0, y, S, 1.4); }
    speckle(x, S, S, 5000, rnd, 0.09); return tex(c, true, true);
  }
  function pavingTexture() {   // ריצוף אבן בהיר [משוער: גודל ודוגמה], אריח של 4 מ'
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext && c.getContext('2d'), rnd = rng(28), n = Math.round(4 / core.PAVER_M), p = S / n;
    if (!x) return new T.DataTexture(new Uint8Array([214, 205, 184, 255]), 1, 1);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const d = (rnd() - 0.5) * 14; x.fillStyle = rgb(214 + d, 205 + d, 184 + d); x.fillRect(i * p, j * p, p, p); }
    x.fillStyle = 'rgba(70,60,44,0.32)'; for (let i = 0; i <= n; i++) { x.fillRect(i * p - 0.6, 0, 1.2, S); x.fillRect(0, i * p - 0.6, S, 1.2); }
    speckle(x, S, S, 4000, rnd, 0.07); return tex(c, true, true);
  }

  // ------------------------------------------------------------------ בנייה
  let W = null; const S = { built: false, group: null, tried: 0, why: 'ממתין', info: null, tick: 0, b: null, keep: null };
  const sampleOf = ll => { const c = W.coords, t = c.wgs84ToItm(ll.lat, ll.lon), o = c.sampleOffset || { dE: 0, dN: 0 }; return { E: t.E - o.dE, N: t.N - o.dN }; };

  function build() {
    if (!W || !W.G27 || !W.coords || !W.coords.wgs84ToItm) return false;
    const G = W.G27, GW = G.W, a = sampleOf(core.ANCHOR), sc = GW.toScene(a.E, a.N), b = GW.buildingAt(sc.x, sc.z);
    if (!b) { S.why = 'האריח של הכותל עוד לא נטען'; return false; }
    if (String(b.id) !== core.OSM_ID) { S.why = 'הבניין בנקודת העוגן אינו הכותל (' + b.id + ') – לא מלבישים בניין אחר'; S.tried = 1e9; return false; }
    const ring = []; for (let i = 0; i < b.n; i++) ring.push([b.p[i * 2], b.p[i * 2 + 1]]);
    const out = core.offsetRing(ring, 0.3), E = core.edges(out), chain = core.westChain(out);
    if (!chain.length) { S.why = 'לא נמצאה פאה מערבית'; S.tried = 1e9; return false; }
    const totalH = b.top - b.base, yTop = b.top + 0.12, yPlaza = b.base;
    let yMin = yPlaza; for (const p of out) { const h = GW.H(p[0], p[1]); if (isFinite(h)) yMin = Math.min(yMin, h); } const yBot = yMin - 1.5;
    const g = new T.Group(); g.name = 'jlm-kotel';
    const owned = [];
    const track = o => { if (o) owned.push(o); return o; };
    const freeOwned = () => {
      const seen = new Set();
      for (const x of owned) {
        if (!x || seen.has(x)) continue;
        seen.add(x);
        if (x.map && !seen.has(x.map)) { seen.add(x.map); try { if (typeof x.map.dispose === 'function') x.map.dispose(); } catch (_) {} }
        try { if (typeof x.dispose === 'function') x.dispose(); } catch (_) {}
      }
      try { if (g.parent && typeof g.parent.remove === 'function') g.parent.remove(g); } catch (_) {}
    };
    try {
      const nBelow = core.buried(yPlaza - yMin + 0.3), below = nBelow * core.BELOW_H;
      const wallTex = track(wallTexture(totalH, nBelow)), plainTex = track(plainStoneTexture()), paveTex = track(pavingTexture());
      const mWest = track(new T.MeshStandardMaterial({ map: wallTex, roughness: 0.96, metalness: 0, side: T.DoubleSide }));
      const mPlain = track(new T.MeshStandardMaterial({ map: plainTex, roughness: 0.97, metalness: 0, side: T.DoubleSide }));
      // ① מעטפת הקיר
      const P = [], N = [], U = [], iW = [], iP = []; let vi = 0;
      const quad = (ax, az, bx, bz, nx, nz, u0, u1, v0, v1, idx) => {
        if (-(bz - az) * nx + (bx - ax) * nz < 0) { let t = ax; ax = bx; bx = t; t = az; az = bz; bz = t; t = u0; u0 = u1; u1 = t; }   // כיוון המשולשים = הנורמל החיצוני (אחרת התאורה מתהפכת)
        P.push(ax, yBot, az, bx, yBot, bz, bx, yTop, bz, ax, yTop, az); for (let k = 0; k < 4; k++) N.push(nx, 0, nz); U.push(u0, v0, u1, v0, u1, v1, u0, v1); idx.push(vi, vi + 1, vi + 2, vi, vi + 2, vi + 3); vi += 4; };
      const vW = y => (y - (yPlaza - below)) / (totalH + below);
      for (const e of chain) quad(e.p[0], e.p[1], e.q[0], e.q[1], e.nx, e.nz, e.s0 / core.PERIOD_M, (e.s0 + e.L) / core.PERIOD_M, vW(yBot), vW(yTop), iW);
      const isWest = e => e.nx < -0.6 && e.L > 0.5; let run = 0;
      for (const e of E) { if (isWest(e)) continue; quad(e.a[0], e.a[1], e.b[0], e.b[1], e.nx, e.nz, run / 6.4, (run + e.L) / 6.4, yBot / 6.4, yTop / 6.4, iP); run += e.L; }
      const tris = T.ShapeUtils.triangulateShape(out.map(p => new T.Vector2(p[0], p[1])), []), t0 = vi;   // גג
      for (const p of out) { P.push(p[0], yTop, p[1]); N.push(0, 1, 0); U.push(p[0] / 6.4, p[1] / 6.4); vi++; }
      for (const t of tris) iP.push(t0 + t[0], t0 + t[1], t0 + t[2]);
      const geo = track(new T.BufferGeometry()); geo.setAttribute('position', new T.Float32BufferAttribute(P, 3)); geo.setAttribute('normal', new T.Float32BufferAttribute(N, 3)); geo.setAttribute('uv', new T.Float32BufferAttribute(U, 2));
      geo.setIndex([...iW, ...iP]); geo.addGroup(0, iW.length, 0); geo.addGroup(iW.length, iP.length, 1);
      const wall = new T.Mesh(geo, [mWest, mPlain]); wall.name = 'kotel-wall'; wall.castShadow = wall.receiveShadow = true; g.add(wall);
      // ② ריצוף פרוש על הקרקע: לאורך קטע התפילה הפתוח (מהקצה הדרומי), מערבה מהקיר
      const openLen = Math.min(core.OPEN_M, chain.total), st = core.PAVE_STEP, ns = Math.round(openLen / st), nt = Math.round(core.PAVE_DEPTH / st);
      const pp = [], pu = [], pi = [], ok = [];
      for (let i = 0; i <= ns; i++) { const q = core.along(chain, i * openLen / ns); for (let j = 0; j <= nt; j++) { const t = 0.15 + j * core.PAVE_DEPTH / nt, X = q.x + q.nx * t, Z = q.z + q.nz * t, h = GW.H(X, Z);
          pp.push(X, (isFinite(h) ? h : yPlaza) + 0.16, Z); pu.push(i * openLen / ns / 4, t / 4); ok.push(j === 0 || !GW.buildingAt(X, Z)); } }
      const id = (i, j) => i * (nt + 1) + j; let quads = 0;
      for (let i = 0; i < ns; i++) for (let j = 0; j < nt; j++) { const a = id(i, j), b2 = id(i + 1, j), c2 = id(i + 1, j + 1), d = id(i, j + 1); if (!(ok[a] && ok[b2] && ok[c2] && ok[d])) continue; pi.push(a, b2, c2, a, c2, d); quads++; }
      const pg = track(new T.BufferGeometry()); pg.setAttribute('position', new T.Float32BufferAttribute(pp, 3)); pg.setAttribute('uv', new T.Float32BufferAttribute(pu, 2)); pg.setIndex(pi); pg.computeVertexNormals();
      const mPave = track(new T.MeshStandardMaterial({ map: paveTex, roughness: 0.9, metalness: 0, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
      const pave = new T.Mesh(pg, mPave); pave.name = 'kotel-paving'; pave.receiveShadow = true; g.add(pave);
      // ③ המחיצה [משוער: מיקום, אורך וגובה] – ניצבת לקיר, עוקבת אחרי הקרקע
      { const q = core.along(chain, Math.min(core.MECH_FROM_SOUTH, openLen * 0.4)), mp = [], mi = [], k = 9;
        for (let j = 0; j <= k; j++) { const t = 0.4 + j * core.MECH_LEN / k, X = q.x + q.nx * t, Z = q.z + q.nz * t, h = GW.H(X, Z); const y = (isFinite(h) ? h : yPlaza) + 0.07; mp.push(X, y, Z, X, y + core.MECH_H, Z); }
        for (let j = 0; j < k; j++) { const a2 = j * 2; mi.push(a2, a2 + 2, a2 + 3, a2, a2 + 3, a2 + 1); }
        const mg = track(new T.BufferGeometry()); mg.setAttribute('position', new T.Float32BufferAttribute(mp, 3)); mg.setIndex(mi); mg.computeVertexNormals();
        const mMech = track(new T.MeshStandardMaterial({ color: 0xe8e2d2, roughness: 0.85, side: T.DoubleSide, transparent: true, opacity: 0.93 }));
        const mech = new T.Mesh(mg, mMech); mech.name = 'kotel-mechitza'; mech.castShadow = true; g.add(mech); }
      hush(b);
      W.scene.add(g); S.group = g; S.built = true; S.why = 'נבנה';
      S.info = { id: b.id, base: +b.base.toFixed(1), top: +b.top.toFixed(1), height: +totalH.toFixed(1), westFaceM: +chain.total.toFixed(1), openM: +openLen.toFixed(1), ringPts: ring.length, pavingQuads: quads, meshes: g.children.length,
        courses: core.courses(totalH).length, buriedShown: nBelow, provenance: 'מעטפת מהנתונים (OSM) · מרקם מחולל בקוד, לא צילום' };
      return true;
    } catch (e) {
      unhush();
      freeOwned();
      throw e;
    }
  }
  /** תוסף הבניינים תולה מזגנים, סוככים ומרפסות על כל בניין, ומניח דודי שמש על הגג – גם על הכותל, שבנתונים הוא "בניין".
   *  הוא מדלג על בניין שאין לו b._yz, אז מחזירים לו שם null (הגאומטריה שלו ממשיכה להיבנות כרגיל, והמעטפת שלנו מכסה אותה).
   *  התיקון הנכון לטווח ארוך: בתוסף הבניינים עצמו – סוג "wall" לא מקבל חזית מגורים. */
  function hush(b) { if (!b || b === S.b) return; unhush(); try { const keep = b._yz; Object.defineProperty(b, '_yz', { configurable: true, get() { return null; }, set() {} }); S.b = b; S.keep = keep; } catch (e) { /* */ } }
  function unhush() { if (!S.b) return; try { delete S.b._yz; if (S.keep) S.b._yz = S.keep; } catch (e) { /* */ } S.b = null; S.keep = null; }
  function dispose() {
    unhush(); S.tried = 0; S.tick = 0;
    const grp = S.group;
    S.group = null; S.built = false; S.why = 'שוחרר (רחוק)';
    if (!grp) return;
    const seenG = new Set(), seenM = new Set(), seenT = new Set();
    try {
      if (typeof grp.traverse === 'function') grp.traverse(o => {
        if (!o) return;
        if (o.geometry && !seenG.has(o.geometry)) { seenG.add(o.geometry); try { o.geometry.dispose(); } catch (_) {} }
        const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
        for (const m of ms) if (m && !seenM.has(m)) { seenM.add(m); if (m.map && !seenT.has(m.map)) { seenT.add(m.map); try { m.map.dispose(); } catch (_) {} } try { m.dispose(); } catch (_) {} }
      });
    } catch (_) {}
    try { if (grp.parent && typeof grp.parent.remove === 'function') grp.parent.remove(grp); else if (W && W.scene && typeof W.scene.remove === 'function') W.scene.remove(grp); } catch (_) {}
  }

  try { root.YZKotel = Object.freeze({ core, state: S, rebuild() { dispose(); if (!W) return false; S.tried = 0; return build(); } }); } catch (_) {}
  try {
    root.YZW.register(Object.freeze({
      id: 'jlm-kotel', name: 'ירושלים · סצנה 1: הכותל המערבי', dept: 'integration', order: 71,
      init(world) { dispose(); W = world || null; S.tried = 0; S.tick = 0; },
      update() {
        try {
          if (!W || !W.stats || !W.stats.startMs || !W.coords || !W.coords.wgs84ToItm || !W.G27 || !W.G27.W || !W.player || !W.player.pos) return;
          if (S.built && (S.tick++ % 30) !== 0) return;   // לפני הבנייה בודקים כל פריים: המעטפת וההשתקה חייבות להקדים את תוסף הבניינים (נטען אחרינו ב-index.html)
          const a = sampleOf(core.ANCHOR), sc = W.G27.W.toScene(a.E, a.N), p = W.player.pos;
          if (!sc || !Number.isFinite(sc.x) || !Number.isFinite(sc.z)) return;
          const d = Math.hypot(p.x - sc.x, p.z - sc.z);
          if (!S.built && d < core.NEAR_M && S.tried < 400) {
            S.tried++;
            try { build(); } catch (e) {
              let msg = '';
              try { msg = e && e.message ? String(e.message) : (typeof e === 'symbol' ? e.description || 'symbol' : String(e)); } catch (_) {}
              S.why = 'שגיאה בבנייה: ' + msg; S.tried = 1e9;
              try { console.warn('[kotel]', e); } catch (_) {}
            }
          }
          else if (S.built && d > core.FAR_M) dispose();
          else if (!S.built && d > core.FAR_M && S.tried > 0) S.tried = 0;
          else if (S.built) { const b = W.G27.W.buildingAt(sc.x, sc.z); if (b && b !== S.b && String(b.id) === core.OSM_ID) hush(b); }   // האריח נטען מחדש → אובייקט בניין חדש
        } catch (_) {}
      },
      dispose() { dispose(); W = null; },
    }));
  } catch (_) {}
})(typeof window !== 'undefined' ? window : globalThis);
