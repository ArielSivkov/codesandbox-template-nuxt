/* 59-avenues.js — שדרות: מחציות עם נתיבים, אי תנועה בין המחציות, חצים לפני צמתים ומכוניות חונות (הכול משוער)
 *
 * מה היה חסר: בתמונות מהרחוב יש נתיבים, חצים, אי תנועה בין שני הכיוונים והרבה מכוניות עומדות; בעולם היה פס אפור ריק עם קו מרכז כפול
 * לכל מחצית. שני מודולים בקובץ, לכל אחד מתג בכתובת: ?avenues=0 (מחציות, אי תנועה, חצים, כיוון נסיעה) · ?parked=0 (מכוניות חונות).
 *
 * מקור: רק קווי הכבישים של האריחים (OSM, ‏ODbL): מיקום, סוג ושם הרחוב. מחצית שדרה = קטע מסוג 3–4 שיש לו משמאלו קטע מקביל והפוך באותו שם
 * במרחק 5–17 מ' (בכל העיר השותף תמיד משמאל → כיוון השרטוט = כיוון הנסיעה). אין כאן שינוי של קו, רוחב או גובה בנתונים.
 * **משוער**: רוחב הכביש (מגיע מסוג הדרך) ולכן גם רוחב אי התנועה, מספר הנתיבים, החצים, הריצוף, האדמה, הצמחים והדקלים, והמכוניות החונות.
 * צורות וצבעים בלבד: צילומים מ-13.12.2026 – ריצוף אדום-חום ברוחב מכונית, אבני שפה שחור-לבן, ורצועת אדמה עם צמחים
 * נמוכים אפורים-ירוקים. שום צומת לא הועתק מהם. בלי נתיבי תחבורה ציבורית (אין מקור טוב), בלי לוחיות רישוי.
 *
 * ציור: אי התנועה והחצים = רשת אחת ממוזגת סביב המצלמה, נבנית מחדש אחרי 150 מ'. קווי הנתיבים מצוירים ב-53-materials-hd.js (r.half על רשומת
 * הכביש → בית הרוחב 101/86). כיוון הנסיעה ב-50-life-lite.js. דקלים נמסרים למחלקת הצמחייה כמשבצות. מכוניות: mods/vehicles.
 * כיבוי המודול בתוך העולם (לא בכתובת): דקלים שכבר נשתלו נשארים עד שהאריח יורד, כי במחלקת הצמחייה אין הסרה של עץ בודד.
 * לבדיקות: window.YZAvenues.core (פונקציות טהורות) ו-window.YZAvenues.stats().
 */
(function () {
  'use strict';
  const WIN = typeof window !== 'undefined' ? window : globalThis;
  const hypot = Math.hypot, floor = Math.floor;
  const clamp = (x, a, b) => (!Number.isFinite(x) || x < a ? a : x > b ? b : x);
  /** זרע דטרמיניסטי: מספרים שלמים → 0..1 */
  function rnd(a, b, c) { let h = 2166136261 ^ (a | 0); h = Math.imul(h, 16777619) ^ (b | 0); h = Math.imul(h, 16777619) ^ (c | 0); h ^= h >>> 13; h = Math.imul(h, 1540483477); h ^= h >>> 15; h = Math.imul(h, 668265263); h ^= h >>> 14; return (h >>> 0) / 4294967296; }

  // ================================================================== גאומטריה טהורה (נבדקת ב-tools/test-avenues.js בלי דפדפן)
  // צירים כמו בסצנה: x מזרח, z דרום. כיוון (dx, dz) → ימין = (−dz, dx), שמאל = (dz, −dx)
  const HALF = { min: 5, max: 17, step: 8, share: 0.5, anti: -0.9 };   // מרחק בין צירי המחציות (מ'), צעד דגימה, חלק האורך שחייב שותף
  const STRIP = { min: 1.5, brick: 2.5, max: 9, h: 0.15, kerb: 0.22, minLen: 4, end: 5, nose: 1.2 };   // רוחב פנוי מזערי, גבול ריצוף/אדמה, גובה, אבן שפה, ריצוף בקצה
  const ROW = 1.3, PALM = 16;                        // מרחק בין צמחים נמוכים, ובין דקלים (±1 מ')
  // דקלים בקבוצות (29.12.2026, משוער לפי צילומי רחוב): 2–4 דקלים במרחק 3.6–5 מ' זה מזה, ואחריהם רווח, במקום דקל בודד כל 16 מ'. ?palm=0 = כמו קודם
  let PALM2 = true; try { const l = WIN.location; if (l && typeof l.search === 'string' && /[?&]palm=0(&|$)/.test(l.search)) PALM2 = false; } catch (_) {}
  const GROUP = { cycle: 34, lead: [2, 6], step: [3.6, 5], n: [2, 4] };
  /** מקומות הדקלים לאורך הציר בין v0 ל-v1: [{v, u, g}] — g = מזהה הקבוצה (חברי קבוצה לא מדלגים זה על זה בשתילה) */
  function palmSpots(hx, hz, v0, v1) {
    const L = [];
    if (!PALM2) { for (let m = floor((v0 - 1) / PALM); (m + 0.5) * PALM - 1 < v1; m++) { const v = (m + 0.5) * PALM + rnd(hx, hz, m) * 2 - 1; if (v >= v0 && v < v1) L.push({ v, u: 0, g: null }); } return L; }
    for (let m = floor(v0 / GROUP.cycle) - 1; m * GROUP.cycle < v1; m++) {
      const n = GROUP.n[0] + floor(rnd(hx, hz, m * 3 + 1) * (GROUP.n[1] - GROUP.n[0] + 0.999)), st = GROUP.step[0] + rnd(hx, hz, m * 3 + 2) * (GROUP.step[1] - GROUP.step[0]);
      const s0 = m * GROUP.cycle + GROUP.lead[0] + rnd(hx, hz, m * 3) * (GROUP.lead[1] - GROUP.lead[0]), g = ((Math.imul(hx, 73856093) ^ Math.imul(hz, 19349663) ^ Math.imul(m, 83492791)) >>> 0) + 1;
      for (let j = 0; j < n; j++) { const v = s0 + j * st + (rnd(hx + j, hz, m + 7) - 0.5) * 0.5; if (v >= v0 && v < v1) L.push({ v, u: (rnd(hx, hz + j, m + 9) - 0.5) * 0.5, g }); }
    }
    return L;
  }
  const LIFT = c => 0.10 + c * 0.015;                // גובה הסרט של הכביש מעל הקרקע – כמו ribbon() ב-js/world.js
  /** רשת מקטעים של כבישים: מחפשים מקטעים ליד נקודה בלי לעבור על כל העיר */
  function segIndex(roads, ok) {
    const G = new Map(), C = 24;
    for (const r of roads) { if (!r || !r.p || (ok && !ok(r))) continue; const p = r.p;
      for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], bx = p[i + 2], bz = p[i + 3], l = hypot(bx - ax, bz - az); if (!(l > 0.05)) continue;
        const s = { r, ax, az, dx: (bx - ax) / l, dz: (bz - az) / l, l, q: 0 };
        for (let a = floor(Math.min(ax, bx) / C); a <= floor(Math.max(ax, bx) / C); a++) for (let b = floor(Math.min(az, bz) / C); b <= floor(Math.max(az, bz) / C); b++) { const k = a * 100003 + b; let c = G.get(k); if (!c) G.set(k, c = []); c.push(s); } } }
    return { C, G, q: 0 };
  }
  function eachNear(ix, x, z, rad, fn) {
    const C = ix.C, q = ++ix.q;
    for (let a = floor((x - rad) / C); a <= floor((x + rad) / C); a++) for (let b = floor((z - rad) / C); b <= floor((z + rad) / C); b++) { const c = ix.G.get(a * 100003 + b); if (c) for (const s of c) if (s.q !== q) { s.q = q; fn(s); } }
  }
  /** מרחק נקודה–מקטע */
  function segDist(s, x, z) { const t = clamp((x - s.ax) * s.dx + (z - s.az) * s.dz, 0, s.l); return hypot(s.ax + s.dx * t - x, s.az + s.dz * t - z); }
  /** השותף משמאל: קטע באותו שם, הפוך בכיוון, על הניצב לכיוון הנסיעה. מחזיר {t: מרחק בין הצירים, s} או null */
  function mate(ix, r, x, z, dx, dz) {
    const nx = dz, nz = -dx; let best = null;
    eachNear(ix, x, z, HALF.max + 1, s => { if (s.r === r || s.r.name !== r.name || dx * s.dx + dz * s.dz > HALF.anti) return;
      const den = nx * s.dz - nz * s.dx; if (Math.abs(den) < 0.5) return;
      const ox = s.ax - x, oz = s.az - z, t = (ox * s.dz - oz * s.dx) / den, u = (ox * nz - oz * nx) / den;
      if (u < -1 || u > s.l + 1 || t < HALF.min || t > HALF.max) return; if (!best || t < best.t) best = { t, s }; });
    return best;
  }
  const isMain = r => !!r && (r.c === 3 || r.c === 4) && !!r.name && !!r.p && r.p.length >= 4;
  const endKey = (x, z) => Math.round(x) + ',' + Math.round(z);
  const first = r => [r.p[0], r.p[1]], last = r => [r.p[r.p.length - 2], r.p[r.p.length - 1]];
  function dirAt(r, end) { const p = r.p, n = p.length; let dx, dz; if (end) { dx = p[n - 2] - p[n - 4]; dz = p[n - 1] - p[n - 3]; } else { dx = p[2] - p[0]; dz = p[3] - p[1]; } const l = hypot(dx, dz) || 1; return [dx / l, dz / l]; }
  function endMap(list, end) { const M = new Map(); for (const r of list) { const [x, z] = end ? last(r) : first(r), k = endKey(x, z); let a = M.get(k); if (!a) M.set(k, a = []); a.push(r); } return M; }
  function atPoint(M, x, z, fn) { const kx = Math.round(x), kz = Math.round(z); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const r of M.get((kx + a) + ',' + (kz + b)) || []) fn(r); }
  /** חלק האורך של r שיש לו שותף משמאל */
  function mateShare(ix, r) {
    let n = 0, f = 0; const p = r.p;
    for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], l = hypot(p[i + 2] - ax, p[i + 3] - az); if (!(l > 0.05)) continue; const dx = (p[i + 2] - ax) / l, dz = (p[i + 3] - az) / l, k = Math.max(1, Math.round(l / HALF.step));
      for (let q = 0; q < k; q++) { const s = (q + 0.5) * l / k; n += l / k; if (mate(ix, r, ax + dx * s, az + dz * s, dx, dz)) f += l / k; } }
    return n > 0 ? f / n : 0;
  }
  /** אילו קטעים הם מחציות של שדרה → Set של רשומות הכביש. cache = Map/WeakMap רשות: רשומה → חלק האורך שכבר חושב */
  function findHalves(roads, cache) {
    const list = roads.filter(isMain), ix = segIndex(list), out = new Set();
    for (const r of list) { let v = cache && cache.get(r); if (v === undefined || v === null) { v = mateShare(ix, r); if (cache) cache.set(r, v); } if (v >= HALF.share) out.add(r); }
    // קטע בין שתי מחציות של אותו רחוב (המרחק גדל מעל 17 מ', או קטע קצר בצומת): ממשיך להיות מחצית – אלא אם בקצה שלו נפגשים שני הכיוונים (שם הרחוב דו-סטרי)
    const S = endMap(list, false), E = endMap(list, true), near = (a, b) => hypot(a[0] - b[0], a[1] - b[1]) < 0.7;
    for (let pass = 0; pass < 3; pass++) { let add = 0;
      for (const r of list) { if (out.has(r)) continue; const a = first(r), b = last(r); let prev = false, next = false, two = false; const is = q => q !== r && q.name === r.name && out.has(q);
        atPoint(E, a[0], a[1], q => { if (is(q) && near(last(q), a)) prev = true; }); atPoint(S, b[0], b[1], q => { if (is(q) && near(first(q), b)) next = true; });
        atPoint(S, a[0], a[1], q => { if (is(q) && near(first(q), a)) two = true; }); atPoint(E, b[0], b[1], q => { if (is(q) && near(last(q), b)) two = true; });
        if (prev && next && !two) { out.add(r); add++; } }
      if (!add) break; }
    return out;
  }
  const before = (a, b) => a.p[0] - b.p[0] || a.p[1] - b.p[1] || a.p[2] - b.p[2] || a.p[3] - b.p[3];   // סדר קבוע לפי נקודת ההתחלה (לא לפי סדר הטעינה)
  /** שרשראות: מחציות עוקבות של אותו רחוב (הקטעים נחתכים בצמתים ובגבולות האריחים) → [[r, r, …]], בסדר קבוע */
  function chains(halves) {
    const list = [...halves].sort(before), S = endMap(list, false), next = new Map(), prev = new Map();
    for (const r of list) { const e = last(r), d = dirAt(r, true); let best = null, bd = 0.3;
      atPoint(S, e[0], e[1], q => { if (q === r || q.name !== r.name || prev.has(q)) return; const a = first(q); if (hypot(a[0] - e[0], a[1] - e[1]) > 0.7) return; const g = dirAt(q, false), dot = d[0] * g[0] + d[1] * g[1]; if (dot > bd) { bd = dot; best = q; } });
      if (best) { next.set(r, best); prev.set(best, r); } }
    const seen = new Set(), out = [];
    const walk = r0 => { const ch = []; for (let r = r0; r && !seen.has(r); r = next.get(r)) { seen.add(r); ch.push(r); } if (ch.length) out.push(ch); };
    for (const r of list) if (!prev.has(r)) walk(r);
    for (const r of list) walk(r);   // לולאות סגורות
    const lead = c => c.reduce((a, b) => (before(b, a) < 0 ? b : a));
    return out.map(c => [lead(c), c]).sort((a, b) => before(a[0], b[0])).map(a => a[1]);
  }
  /** נקודות הדגימה של הסרט – אותו חישוב כמו ribbon() ב-js/world.js, כדי שאבן השפה תשב בדיוק על קצה האספלט. v = מרחק מתחילת הקטע */
  function ribbonPoints(r) {
    const s = r.p, pts = [];
    for (let i = 0; i < s.length / 2 - 1; i++) { const ax = s[i * 2], az = s[i * 2 + 1], bx = s[i * 2 + 2], bz = s[i * 2 + 3], k = Math.max(1, Math.ceil(hypot(bx - ax, bz - az) / 8)); for (let q = 0; q < k; q++) pts.push(ax + (bx - ax) * q / k, az + (bz - az) * q / k); }
    pts.push(s[s.length - 2], s[s.length - 1]);
    const n = pts.length / 2, out = []; let v = 0;
    for (let i = 0; i < n; i++) { const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1); let dx = pts[b * 2] - pts[a * 2], dz = pts[b * 2 + 1] - pts[a * 2 + 1]; const l = hypot(dx, dz) || 1; if (i) v += hypot(pts[i * 2] - pts[i * 2 - 2], pts[i * 2 + 1] - pts[i * 2 - 1]);
      out.push({ x: pts[i * 2], z: pts[i * 2 + 1], dx: dx / l, dz: dz / l, w: r.w, c: r.c, r, v }); }
    return out;
  }
  /** חיתוך של קו מ-A לאורך len עם מקטע s: {a: מרחק לאורך הקו, sin} או null. כמעט מקביל (פחות מ-20°) – לא חיתוך */
  function cross(ax, az, dx, dz, len, s, slack) {
    const den = dx * s.dz - dz * s.dx; if (Math.abs(den) < 0.34) return null;
    const ox = s.ax - ax, oz = s.az - az, a = (ox * s.dz - oz * s.dx) / den, u = (ox * dz - oz * dx) / den;
    return a < 0 || a > len || u < -slack || u > s.l + slack ? null : { a, sin: Math.abs(den) };
  }
  /** כמה מ' להשאיר פתוח מכל צד של כביש חוצה: צומת של שני כבישים ראשיים → גם מעבר החציה (maxW/2 + 3.1 מ' מהצומת, js/world.js) */
  const mouth = (q, r) => q.w / 2 + (q.c >= 3 && r.c >= 3 && q.name !== r.name ? 3.6 : 1.4);
  /**
   * אי התנועה: לכל זוג מחציות רצועה אחת (מצוירת מהשרשרת הראשונה בסדר הקבוע).
   * area = {x, z, R} רשות: רק מה שבמעגל. מחזיר [{ pts: [{s, v, r, ex, ez, fx, fz, ce, cf, f}], gaps: [[a, b]…] }]
   * E = קצה האספלט של המחצית שלי, F = של השותפה, f = הרוחב הפנוי, s = מרחק לאורך הרצועה
   */
  function strips(halves, IA, area, ch) {
    ch = ch || chains(halves); const idOf = new Map(); ch.forEach((c, i) => c.forEach(r => idOf.set(r, i)));
    const inA = (x, z) => !area || (x - area.x) ** 2 + (z - area.z) ** 2 < area.R * area.R, IH = segIndex([...halves].filter(r => !area || touches(r, area.x, area.z, area.R + 30))), out = [];
    ch.forEach((c, id) => { let run = null; const end = () => { if (run && run.pts.length > 1) out.push(run); run = null; };
      for (const r of c) { if (area && !touches(r, area.x, area.z, area.R)) { end(); continue; }
        for (const q of ribbonPoints(r)) {
          const m = inA(q.x, q.z) ? mate(IH, r, q.x, q.z, q.dx, q.dz) : null, other = m ? idOf.get(m.s.r) : -1, f = m ? m.t - (q.w + m.s.r.w) / 2 : -1;
          if (!m || other === undefined || other === id || id > other || f < STRIP.min || f > STRIP.max) { end(); continue; }
          const nx = q.dz, nz = -q.dx, k = m.t - m.s.r.w / 2, pt = { ex: q.x + nx * q.w / 2, ez: q.z + nz * q.w / 2, fx: q.x + nx * k, fz: q.z + nz * k, ce: q.c, cf: m.s.r.c, f, s: 0, v: q.v, r };
          if (run) { const p = run.pts[run.pts.length - 1], d = hypot((pt.ex + pt.fx - p.ex - p.fx) / 2, (pt.ez + pt.fz - p.ez - p.fz) / 2); if (d > 14 || Math.abs(pt.f - p.f) > 3.5) end(); else pt.s = p.s + d; }
          if (!run) { pt.s = 0; run = { pts: [], gaps: [], id }; }
          run.pts.push(pt); } }
      end(); });
    for (const run of out) { const P = run.pts;
      for (let i = 0; i + 1 < P.length; i++) { const a = P[i], b = P[i + 1], ax = (a.ex + a.fx) / 2, az = (a.ez + a.fz) / 2, len = b.s - a.s; if (len < 0.01) continue; const dx = ((b.ex + b.fx) / 2 - ax) / len, dz = ((b.ez + b.fz) / 2 - az) / len;
        eachNear(IA, ax + dx * len / 2, az + dz * len / 2, len / 2 + 1, s => { const h = cross(ax, az, dx, dz, len, s, 0.6); if (!h) return; const g = mouth(s.r, a.r) / Math.max(0.5, h.sin); run.gaps.push([a.s + h.a - g, a.s + h.a + g]); }); }
      run.gaps.sort((x, y) => x[0] - y[0]);
      const more = []; for (const [a, b] of solid(run)) { let s = a, e = b; while (e - s >= STRIP.minLen && covered(IA, halves, stripAt(run, s))) s += 0.5; while (e - s >= STRIP.minLen && covered(IA, halves, stripAt(run, e))) e -= 0.5; if (s > a) more.push([a - 1, s]); if (e < b) more.push([e, b + 1]); }   // רצועה שמתחילה או נגמרת בתוך צומת
      if (more.length) { run.gaps.push(...more); run.gaps.sort((x, y) => x[0] - y[0]); } }
    return out;
  }
  /** חתך של אי התנועה יושב על כביש אחר (לא על שתי המחציות של אותו רחוב)? */
  function covered(IA, halves, q) {
    let on = false; for (const k of [0, 0.5, 1]) { const x = q.ex + (q.fx - q.ex) * k, z = q.ez + (q.fz - q.ez) * k; eachNear(IA, x, z, 6, s => { if (!on && s.r.c >= 2 && !(s.r.name === q.r.name && halves.has(s.r)) && segDist(s, x, z) < s.r.w / 2 + 0.3) on = true; }); }
    return on;
  }
  const BOX = new WeakMap();
  function boxOf(r) { let b = BOX.get(r); if (b) return b; const p = r.p; b = [1e9, -1e9, 1e9, -1e9]; for (let i = 0; i + 1 < p.length; i += 2) { b[0] = Math.min(b[0], p[i]); b[1] = Math.max(b[1], p[i]); b[2] = Math.min(b[2], p[i + 1]); b[3] = Math.max(b[3], p[i + 1]); } BOX.set(r, b); return b; }
  /** הכביש נוגע במעגל? (קודם לפי התיבה של כל הכביש, ואז לפי התיבה של כל מקטע – מספיק לסינון) */
  function touches(r, x, z, R) {
    const b = boxOf(r), R2 = R * R, far = (x0, x1, z0, z1) => (clamp(x, x0, x1) - x) ** 2 + (clamp(z, z0, z1) - z) ** 2 >= R2; if (far(b[0], b[1], b[2], b[3])) return false; const p = r.p;
    for (let i = 0; i + 3 < p.length; i += 2) if (!far(Math.min(p[i], p[i + 2]), Math.max(p[i], p[i + 2]), Math.min(p[i + 1], p[i + 3]), Math.max(p[i + 1], p[i + 3]))) return true; return false;
  }
  /** הקטעים הרצופים של רצועה בין הפתחים */
  function solid(run) { const L = run.pts[run.pts.length - 1].s, out = []; let at = 0; for (const [a, b] of run.gaps) { if (a - at >= STRIP.minLen) out.push([at, a]); at = Math.max(at, b); } if (L - at >= STRIP.minLen) out.push([at, L]); return out; }
  /** ערך הרצועה במרחק s (בין שתי דגימות) */
  function stripAt(run, s) { const P = run.pts; let i = 0, j = P.length - 1; while (j - i > 1) { const m = (i + j) >> 1; if (P[m].s <= s) i = m; else j = m; } const a = P[i], b = P[j], k = b.s > a.s ? clamp((s - a.s) / (b.s - a.s), 0, 1) : 0, L = (u, v) => u + (v - u) * k, one = a.r === b.r;
    return { s, ex: L(a.ex, b.ex), ez: L(a.ez, b.ez), fx: L(a.fx, b.fx), fz: L(a.fz, b.fz), f: L(a.f, b.f), le: L(LIFT(a.ce), LIFT(b.ce)), lf: L(LIFT(a.cf), LIFT(b.cf)), v: one ? L(a.v, b.v) : (k < 0.5 ? a.v : b.v), r: k < 0.5 ? a.r : b.r }; }

  // ------------------------------------------------------------------ חצים: היכן עוצרים, ולאן אפשר להמשיך
  const RING = new WeakMap();
  /** כיכר: קטע מעוגל (סיבוב של 40° ומעלה ברדיוס עד 32 מ') → {x, z, R} או null */
  function ringOf(r) {
    if (RING.has(r)) return RING.get(r); const p = r.p, n = p.length / 2; let o = null;
    if (n >= 4 && r.c >= 2) { let len = 0, turn = 0; const d = []; for (let i = 0; i + 1 < n; i++) { const dx = p[i * 2 + 2] - p[i * 2], dz = p[i * 2 + 3] - p[i * 2 + 1], l = hypot(dx, dz) || 1e-6; len += l; d.push([dx / l, dz / l]); if (i) turn += Math.atan2(d[i - 1][0] * dz / l - d[i - 1][1] * dx / l, d[i - 1][0] * dx / l + d[i - 1][1] * dz / l); }
      const R = len / Math.max(1e-6, Math.abs(turn)) * (n - 2) / (n - 1);
      if (Math.abs(turn) > 0.7 && len < 200 && R < 32) { const sg = turn > 0 ? 1 : -1; let x = 0, z = 0; for (let i = 1; i + 1 < n; i++) { let tx = d[i - 1][0] + d[i][0], tz = d[i - 1][1] + d[i][1]; const l = hypot(tx, tz) || 1; tx /= l; tz /= l; x += p[i * 2] - tz * sg * R; z += p[i * 2 + 1] + tx * sg * R; } o = { x: x / (n - 2), z: z / (n - 2), R }; } }
    RING.set(r, o); return o;
  }
  /** זרועות הצומת: כבישים (סוג 2+) שיוצאים ממעגל ברדיוס R סביב הצומת, ביחס לכיוון הנסיעה (dx, dz). מחצית שנכנסת לצומת לא נספרת */
  function arms(IA, halves, x, z, dx, dz, R) {
    const o = { left: false, right: false, straight: false };
    eachNear(IA, x, z, R + 1, s => { if (s.r.c < 2) return; const ox = s.ax - x, oz = s.az - z, b = ox * s.dx + oz * s.dz, D = b * b - (ox * ox + oz * oz - R * R); if (D <= 0) return; const q = Math.sqrt(D);
      for (const u of [-b - q, -b + q]) { if (u < 0 || u > s.l) continue; const px = (ox + s.dx * u) / R, pz = (oz + s.dz * u) / R, rad = px * s.dx + pz * s.dz; if (Math.abs(rad) < 0.5 || (halves.has(s.r) && rad < 0)) continue;   // משיק (כיכר) או מחצית נכנסת
        const f = px * dx + pz * dz, l = px * dz - pz * dx; if (f > 0.8) o.straight = true; else if (f > -0.75) { if (l > 0) o.left = true; else o.right = true; } } });
    return o;
  }
  /** צמתים לאורך שרשרת (line = נקודות הסרט עם s מצטבר) → [{s: קו העצירה, left, right, straight}] – רק היכן שאי התנועה נפתח, המחצית נגמרת, או בכיכר */
  function stops(line, IA, halves) {
    const hits = [], own = new Set(line.map(q => q.r)), out = [];
    for (let i = 0; i + 1 < line.length; i++) { const a = line[i], b = line[i + 1], len = b.s - a.s; if (len < 0.01) continue; const dx = (b.x - a.x) / len, dz = (b.z - a.z) / len;
      eachNear(IA, a.x + dx * len / 2, a.z + dz * len / 2, len / 2 + 1, s => { if (own.has(s.r) || s.r.c < 2) return; const h = cross(a.x, a.z, dx, dz, len, s, 0.6); if (!h) return;
        const x = a.x + dx * h.a, z = a.z + dz * h.a, l0 = (s.ax - x) * dz - (s.az - z) * dx, l1 = l0 + s.l * (s.dx * dz - s.dz * dx);   // כמה הכביש החוצה נמשך שמאלה מהציר שלי
        hits.push({ s: a.s + h.a, x, z, dx, dz, g: mouth(s.r, a.r) / Math.max(0.5, h.sin), l: Math.max(l0, l1), ring: ringOf(s.r) }); }); }
    hits.sort((p, q) => p.s - q.s); let c = null; const groups = []; for (const h of hits) { if (c && h.s - c[c.length - 1].s < 26) c.push(h); else groups.push(c = [h]); }
    let free = -1e9;
    for (const g of groups) { const a = g[0], b = g[g.length - 1], rg = g.find(h => h.ring), open = !!rg || g.some(h => h.l > 2), C = rg ? rg.ring : { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2, R: 17 }, o = arms(IA, halves, C.x, C.z, a.dx, a.dz, C.R + 10); if (!open) o.left = false;
      const at = a.s - a.g; if ((o.left || o.right) && (open || !o.straight)) out.push({ s: at, from: free, left: o.left, right: o.right, straight: o.straight }); free = b.s + b.g; }
    return out;
  }
  /** איזה חץ בכל נתיב, משמאל לימין: S ישר, L שמאלה, R ימינה, SL/SR משולב */
  function laneArrows(n, j) {
    const S = j.straight, Lf = j.left, Rt = j.right;
    if (!S) return n === 3 ? [Lf ? 'L' : 'R', Lf ? 'L' : 'R', Rt ? 'R' : 'L'] : [Lf ? 'L' : 'R', Rt ? 'R' : 'L'];
    return n === 3 ? [Lf ? 'L' : 'S', 'S', Rt ? 'SR' : 'S'] : [Lf ? 'SL' : 'S', Rt ? 'SR' : 'S'];
  }

  // ------------------------------------------------------------------ רשת אחת. סוג המשטח בתכונה aAv.z: 0 אבן שפה · 1 ריצוף · 2.n אדמה עם n שורות צמחים · 3 צבע לבן
  const mesh0 = () => ({ p: [], n: [], a: [], i: [], tris: 0 });
  const mix3 = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  /** מרובע A→B→C→D; o = לאן פונה הצד הקדמי (סדר הקודקודים מתוקן לפיו); a..d = [u, v] */
  function quad(M, A, B, C, D, o, a, b, c, d, k) {
    const ux = C[0] - A[0], uy = C[1] - A[1], uz = C[2] - A[2], wx = D[0] - B[0], wy = D[1] - B[1], wz = D[2] - B[2];
    let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx; const l = hypot(nx, ny, nz); if (l < 1e-5) return;
    const sg = nx * o[0] + ny * o[1] + nz * o[2] < 0 ? -1 : 1, up = o[1] > 0.5; nx = up ? 0 : nx / l * sg; ny = up ? 1 : ny / l * sg; nz = up ? 0 : nz / l * sg;
    const q = M.p.length / 3; for (const P of [A, B, C, D]) { M.p.push(P[0], P[1], P[2]); M.n.push(nx, ny, nz); } for (const t of [a, b, c, d]) M.a.push(t[0], t[1], k);
    if (sg > 0) M.i.push(q, q + 1, q + 2, q, q + 2, q + 3); else M.i.push(q, q + 2, q + 1, q, q + 3, q + 2); M.tris += 2;
  }
  const UP = [0, 1, 0], rows = f => clamp(floor((f - 0.9) / 1.25), 1, 4);
  /** קטע אחד של אי תנועה, מ-a עד b לאורך run: אבן שפה משני הצדדים, קצוות מעוגלים, ריצוף או אדמה. H = גובה הקרקע. out = {plants, palms} רשות */
  function emitStrip(M, run, a, b, H, out) {
    for (const q of run.pts) if (q.ye === undefined) { q.ye = H(q.ex, q.ez) + LIFT(q.ce); q.yf = H(q.fx, q.fz) + LIFT(q.cf); }   // כמו הסרט: גובה בכל דגימה וישר ביניהן
    const L = b - a, ra = Math.min(STRIP.nose, stripAt(run, a).f / 2, L / 3), rb = Math.min(STRIP.nose, stripAt(run, b).f / 2, L / 3), long = L > 2 * STRIP.end + 3, S = new Set([a, a + STRIP.kerb, b - STRIP.kerb, b]);
    const F = []; for (let s = a; s <= b; s += 2) F.push(stripAt(run, s).f); F.sort((x, y) => x - y); const garden = long && F[F.length >> 1] > STRIP.brick;   // חומר אחד לכל הרצועה, לפי הרוחב החציוני
    for (const q of run.pts) if (q.s > a + 0.05 && q.s < b - 0.05) S.add(q.s);
    for (const e of [0.134, 0.5, 1]) { S.add(a + ra * e); S.add(b - rb * e); }
    if (long) { S.add(a + STRIP.end); S.add(b - STRIP.end); }
    const P = run.pts, yAt = (s, k) => { let i = 0, j = P.length - 1; while (j - i > 1) { const m = (i + j) >> 1; if (P[m].s <= s) i = m; else j = m; } const t = P[j].s > P[i].s ? clamp((s - P[i].s) / (P[j].s - P[i].s), 0, 1) : 0; return P[i][k] + (P[j][k] - P[i][k]) * t; };
    let p = null, ke = 0, kf = 0;
    for (const s of [...S].sort((x, y) => x - y)) {
      const q = stripAt(run, s), d = hypot(q.fx - q.ex, q.fz - q.ez) || 1, cx = (q.fx - q.ex) / d, cz = (q.fz - q.ez) / d, ye = yAt(s, 'ye'), yf = yAt(s, 'yf');
      const ia = s < a + ra ? ra - Math.sqrt(Math.max(0, ra * ra - (a + ra - s) ** 2)) : 0, ib = s > b - rb ? rb - Math.sqrt(Math.max(0, rb * rb - (s - b + rb) ** 2)) : 0, ins = Math.max(ia, ib), w = Math.max(0, d - 2 * ins), k = Math.min(STRIP.kerb, w / 2);
      const at = (o, up) => [q.ex + cx * o, ye + (yf - ye) * o / d + up, q.ez + cz * o];
      const c = { s, v: q.v, r: q.r, d, w, cx, cz, E0: at(ins, -0.02), E1: at(ins, STRIP.h), E2: at(ins + k, STRIP.h), F2: at(d - ins - k, STRIP.h), F1: at(d - ins, STRIP.h), F0: at(d - ins, -0.02), u: d / 2 - ins - k };
      if (!p) { if (w > 0.05) quad(M, c.E0, c.E1, c.F1, c.F0, [run.pts[0].ex - run.pts[1].ex, 0, run.pts[0].ez - run.pts[1].ez], [0, 0], [0, 0], [0, w], [0, w], 0); }
      else if (s - p.s > 0.02) {
        const le = hypot(c.E1[0] - p.E1[0], c.E1[2] - p.E1[2]), lf = hypot(c.F1[0] - p.F1[0], c.F1[2] - p.F1[2]), e0 = [0, ke], e1 = [0, ke += le], f0 = [0, kf], f1 = [0, kf += lf], m = (s + p.s) / 2, f = (c.d + p.d) / 2;
        quad(M, p.E0, p.E1, c.E1, c.E0, [-cx, 0, -cz], e0, e0, e1, e1, 0); quad(M, p.E1, p.E2, c.E2, c.E1, UP, e0, e0, e1, e1, 0);
        quad(M, p.F1, p.F2, c.F2, c.F1, UP, f0, f0, f1, f1, 0); quad(M, p.F0, p.F1, c.F1, c.F0, [cx, 0, cz], f0, f0, f1, f1, 0);
        const v0 = p.v, v1 = p.r === c.r && c.v > p.v ? c.v : p.v + (s - p.s), rim = m < a + STRIP.kerb || m > b - STRIP.kerb, soil = !rim && garden && f > STRIP.brick - 0.6 && m > a + STRIP.end && m < b - STRIP.end, n = soil ? rows(f) : 0;
        if (rim) quad(M, p.E2, p.F2, c.F2, c.E2, UP, [0, -p.u], [0, p.u], [0, c.u], [0, -c.u], 0);   // אבן שפה גם בחזית הקצה
        else quad(M, p.E2, p.F2, c.F2, c.E2, UP, [-p.u, v0], [p.u, v0], [c.u, v1], [-c.u, v1], soil ? 2 + n / 10 : 1);
        if (soil && out) plant(out, p, c, v0, v1, f, n);
      }
      p = c;
    }
    if (p && p.w > 0.05) { const z = run.pts.length - 1; quad(M, p.E0, p.E1, p.F1, p.F0, [run.pts[z].ex - run.pts[z - 1].ex, 0, run.pts[z].ez - run.pts[z - 1].ez], [0, 0], [0, 0], [0, p.w], [0, p.w], 0); }
  }
  /** צמחים נמוכים בשורות ודקלים (קבוצות של 2–4 עם רווחים; עם ?palm=0 דקל כל 14–18 מ') בין שני חתכים. המקום נקבע מתחילת קטע הכביש, ולכן לא זז בבנייה מחדש */
  function plant(out, p, c, v0, v1, f, n) {
    const hx = Math.round(p.r.p[0]), hz = Math.round(p.r.p[1]), pos = (v, u) => { const k = (v - v0) / (v1 - v0 || 1), o = 0.5 + u / f; return mix3(mix3(p.E1, p.F1, o), mix3(c.E1, c.F1, o), k); };
    const spots = palmSpots(hx, hz, v0, v1), near = (v, u) => { for (const s of spots) if (Math.abs(v - s.v) < 0.9 && Math.abs(u - s.u) < 0.8) return true; return false; };
    for (const s of spots) { const q = pos(s.v, s.u), e = { x: q[0], z: q[2] }; if (s.g !== null) e.g = s.g; out.palms.push(e); }
    for (let k = Math.ceil(v0 / ROW - 0.5); (k + 0.5) * ROW < v1; k++) for (let j = 0; j < n; j++) { const h = rnd(hx + k, hz, j + 50); if (h < 0.08) continue; const v = (k + 0.5) * ROW, u = (j + 0.5 - n / 2) * ROW; if (near(v, u)) continue;
      const q = pos(v, u); out.plants.push(q[0], q[1], q[2], h); }
  }

  // ------------------------------------------------------------------ חצים (a = קדימה, b = ימינה; במטרים). צורה וגודל לפי הצילומים: כ-3 מ' אורך, ראש ברוחב כמטר
  const shaft = l => [[0, -0.09], [0, 0.09], [l, 0.09], [l, -0.09]], tip = [[1.9, -0.45], [1.9, 0.45], [3, 0], [3, 0]];
  const turn = (a, s) => [[[a, 0], [a, 0.55 * s], [a + 0.2, 0.55 * s], [a + 0.2, 0]], [[a - 0.33, 0.55 * s], [a + 0.53, 0.55 * s], [a + 0.1, 1.15 * s], [a + 0.1, 1.15 * s]]];
  const ARROW = { S: [shaft(1.9), tip], L: [shaft(2.4), ...turn(2.2, -1)], R: [shaft(2.4), ...turn(2.2, 1)], SL: [shaft(1.9), tip, ...turn(0.75, -1)], SR: [shaft(1.9), tip, ...turn(0.75, 1)] };
  const laneOffsets = w => (w > 9.5 ? [-w / 3, 0, w / 3] : [-w / 4, w / 4]);   // מרכזי הנתיבים, משמאל לימין (ימין חיובי)
  function emitArrow(M, line, s, b0, kind, H) {
    const P = (a, b) => { const t = s + a; let i = 0; while (i < line.length - 2 && line[i + 1].s < t) i++; const q = [line[i], line[i + 1]]; for (const e of q) if (e.yr === undefined) { const h = e.w / 2; e.yr = H(e.x - e.dz * h, e.z + e.dx * h) + LIFT(e.c); e.yl = H(e.x + e.dz * h, e.z - e.dx * h) + LIFT(e.c); }
      const k = clamp((t - q[0].s) / Math.max(1e-3, q[1].s - q[0].s), 0, 1), o = b0 + b, at = e => [e.x - e.dz * o, e.yl + (e.yr - e.yl) * (0.5 + o / e.w) + 0.03, e.z + e.dx * o]; return mix3(at(q[0]), at(q[1]), k); };
    for (const S of ARROW[kind]) quad(M, P(...S[0]), P(...S[1]), P(...S[2]), P(...S[3]), UP, [0, 0], [0, 0], [0, 1], [0, 1], 3);
  }
  /** כל החצים של שרשרת אחת: 8 ו-25 מ' לפני קו העצירה, חץ בכל נתיב, רק בקטע ישר */
  function arrows(line, IA, halves) {
    const out = [], idx = s => { let i = 0; while (i < line.length - 2 && line[i + 1].s < s) i++; return line[i]; };
    for (const j of stops(line, IA, halves)) for (const d of [8, 25]) { const s = j.s - d - 3; if (s < 1 || s < j.from + 4) continue; const q = idx(s), e = idx(Math.max(0, j.s - 0.1)); if (q.dx * e.dx + q.dz * e.dz < 0.94) continue;
      const O = laneOffsets(q.w), K = laneArrows(O.length, j); O.forEach((b, i) => out.push({ s, b, kind: K[i], x: q.x, z: q.z, dx: q.dx, dz: q.dz })); }
    return out;
  }
  /** שרשרת → קטעי קו רציפים (נקודות הסרט עם s מצטבר), רק כבישים שנוגעים במעגל */
  function linesOf(chain, area) {
    const out = []; let cur = null; for (const r of chain) { if (area && !touches(r, area.x, area.z, area.R + 40)) { cur = null; continue; } if (!cur) out.push(cur = []); for (const q of ribbonPoints(r)) { const p = cur[cur.length - 1]; q.s = p ? p.s + hypot(q.x - p.x, q.z - p.z) : 0; cur.push(q); } }
    return out.filter(l => l.length > 1);
  }
  /** הכול יחד: roads = הכבישים שבסביבה, halves = Set, H = גובה קרקע, area = {x, z, R} → {M, plants, palms, stats} */
  function build(roads, halves, H, area, ch) {
    const loc = area ? roads.filter(r => touches(r, area.x, area.z, area.R + 40)) : roads, IA = segIndex(loc), M = mesh0(), out = { plants: [], palms: [] }, st = { strips: 0, m: 0, arrows: 0 }; ch = ch || chains(halves);
    for (const run of strips(halves, IA, area, ch)) for (const [a, b] of solid(run)) { emitStrip(M, run, a, b, H, out); st.strips++; st.m += b - a; }
    for (const c of ch) for (const line of linesOf(c, area)) for (const w of arrows(line, IA, halves)) { if (area && (w.x - area.x) ** 2 + (w.z - area.z) ** 2 > area.R * area.R) continue; emitArrow(M, line, w.s, w.b, w.kind, H); st.arrows++; }
    return { M, plants: out.plants, palms: out.palms, stats: st };
  }

  // ------------------------------------------------------------------ מקומות חניה: סוגי רחוב 1–2, שתי השפות, 60%–75% תפוס, לפי זרע
  const PARK = { pitch: 5.9, clear: 12, car: 4.6, wide: 1.86, bay: 1.78 };
  /** צמתים (לכל סוגי הדרך): נקודה משותפת עם שלוש זרועות ומעלה, או שני כבישים שנפגשים בזווית → [x, z, …] */
  function nodes(roads) {
    const M = new Map();
    for (const r of roads) { const p = r.p, n = p.length / 2; for (let i = 0; i < n; i++) { const k = Math.round(p[i * 2] * 2) + ',' + Math.round(p[i * 2 + 1] * 2); let e = M.get(k); if (!e) M.set(k, e = { x: p[i * 2], z: p[i * 2 + 1], a: [], r: new Set() }); e.r.add(r);
      for (const j of [i - 1, i + 1]) if (j >= 0 && j < n) { const dx = p[j * 2] - p[i * 2], dz = p[j * 2 + 1] - p[i * 2 + 1], l = hypot(dx, dz); if (l > 0.5) e.a.push(dx / l, dz / l); } } }
    const out = [];
    for (const e of M.values()) { if (e.r.size < 2) continue; if (e.a.length >= 6 || (e.a.length === 4 && e.a[0] * e.a[2] + e.a[1] * e.a[3] > -0.8)) out.push(e.x, e.z); }
    return out;
  }
  function pointGrid(xz, C) { const G = new Map(); for (let i = 0; i < xz.length; i += 2) { const k = floor(xz[i] / C) * 100003 + floor(xz[i + 1] / C); let a = G.get(k); if (!a) G.set(k, a = []); a.push(xz[i], xz[i + 1]); }
    return (x, z, r) => { for (let a = floor((x - r) / C); a <= floor((x + r) / C); a++) for (let b = floor((z - r) / C); b <= floor((z + r) / C); b++) { const c = G.get(a * 100003 + b); if (c) for (let i = 0; i < c.length; i += 2) if ((c[i] - x) ** 2 + (c[i + 1] - z) ** 2 < r * r) return true; } return false; }; }
  /**
   * מקומות החניה התפוסים של כביש אחד: [{id, x, z, dx, dz (לאן הרכב פונה), c, u, v (הגרלות)}]
   * env (כל שדה רשות): ix = רשת כל הכבישים, halves, node(x,z,r), building(x,z,pad), plant(x,z,r), lamp(x,z,r), bad(x,z), inside(x,z) = רק כאן, wait(x,z) = עוד אין נתונים, memo = Map,
   * bays = מערך: לרחוב מסוג 1 (5 מ' בלי מדרכה) נרשם גם מפרץ חניה באספלט לצד הדרך – [ax, az, bx, bz, cx, cz, dx, dz, s0, s1] לכל מקום, a,b בשפת הכביש ו-c,d בצד החיצוני; בלעדיו הרכב היה עומד על דשא
   */
  function parkSlots(r, env) {
    const out = []; if (!r || (r.c !== 1 && r.c !== 2) || !r.p || r.p.length < 4) return out; env = env || {};
    const p = r.p, kx = Math.round(p[0] * 2), kz = Math.round(p[1] * 2), side0 = r.c === 2 ? r.w / 2 + 0.15 : r.w / 2 + 0.65;   // סוג 2: חצי על המדרכה (הנוסעים עוברים עד 2.65 מ' מהציר); סוג 1: לצד הנתיב
    for (const sd of [1, -1]) {   // 1 = ימין לכיוון השרטוט: הרכב פונה עם הכיוון; −1 = שמאל: פונה נגדו (חונים עם כיוון התנועה)
      const occ = 0.60 + 0.15 * rnd(kx, kz, sd * 7 + 3); let at = PARK.pitch * (0.5 + rnd(kx, kz, sd * 11 + 5) * 0.8), acc = 0, k = 0, px = 1e9, pz = 1e9;
      for (let i = 0; i + 3 < p.length; i += 2) { const ax = p[i], az = p[i + 1], l = hypot(p[i + 2] - ax, p[i + 3] - az); if (!(l > 0.05)) continue; const dx = (p[i + 2] - ax) / l, dz = (p[i + 3] - az) / l;
        const bay = env.bays && r.c === 1 ? [] : null, P = (t, o) => [ax + dx * t - dz * o * sd, az + dz * t + dx * o * sd];
        for (; at < acc + l; at += PARK.pitch, k++) { const taken = rnd(kx * 3 + k, kz, sd * 13 + 1) <= occ; if (!taken && !bay) continue;   // מקום ריק
          const s = at - acc; if (s < PARK.car / 2 || s > l - PARK.car / 2) continue;   // לא על שבירה של הקו
          const u = rnd(kx + k * 5, kz + 1, sd * 17 + 2), v = rnd(kx - k * 7, kz + 2, sd * 19 + 4), off = (side0 + (u - 0.5) * 0.14) * sd, sj = s + (v - 0.5) * 0.8, x = ax + dx * sj - dz * off, z = az + dz * sj + dx * off;
          if (taken) { if (hypot(x - px, z - pz) < 4.9) continue; px = x; pz = z; }   // בצד הפנימי של עיקול המקומות מצטופפים
          if ((env.inside && !env.inside(x, z)) || (env.wait && env.wait(x, z))) continue;
          const id = kx + '_' + kz + '_' + sd + '_' + k; let no = env.memo && env.memo.get(id); if (no === undefined) { no = blocked(r, x, z, dx, dz, env); if (env.memo) env.memo.set(id, no); }
          if (no) continue; if (bay) bay.push([k, Math.max(0, s - PARK.pitch / 2), Math.min(l, s + PARK.pitch / 2)]);
          if (taken) out.push({ id, x, z, dx: dx * sd, dz: dz * sd, c: r.c, u, v }); }
        if (bay) bay.forEach(([n, a, b], i) => { const o0 = r.w / 2 - 0.1, o1 = r.w / 2 + PARK.bay, ca = i && bay[i - 1][0] === n - 1 ? 0 : 0.9, cb = i + 1 < bay.length && bay[i + 1][0] === n + 1 ? 0 : 0.9; env.bays.push([...P(a, o0), ...P(b, o0), ...P(b - cb, o1), ...P(a + ca, o1), acc + a, acc + b]); });   // קצה המפרץ אלכסוני
        acc += l; } }
    return out;
  }
  function blocked(r, x, z, dx, dz, env) {
    const a = PARK.car / 2, b = PARK.wide / 2;
    if (env.bad && env.bad(x, z)) return true;
    if (env.node && env.node(x, z, PARK.clear + a)) return true;
    const C = [[0, 0], [a, b], [a, -b], [-a, b], [-a, -b]].map(([u, v]) => [x + dx * u - dz * v, z + dz * u + dx * v]);
    if (env.ix) { let hit = false; eachNear(env.ix, x, z, 11, s => { if (hit) return; const q = s.r, m = q === r ? (r.c === 2 ? 2.5 : 2.05) : q.w / 2 + (env.halves && env.halves.has(q) ? 3.5 : q.c >= 3 ? 2 : 0.25); for (const [cx, cz] of C) if (segDist(s, cx, cz) < m) { hit = true; return; } }); if (hit) return true; }
    if (env.building) for (const [cx, cz] of C) if (env.building(cx, cz, 0.4)) return true;
    if (env.lamp && env.lamp(x, z, 2.9)) return true;
    if (env.plant) for (const u of [0, 1.6, -1.6]) if (env.plant(x + dx * u, z + dz * u, b + 0.55)) return true;
    return false;
  }
  const core = { HALF, STRIP, PARK, ROW, PALM, GROUP, palmSpots, palm2: PALM2, LIFT, ARROW, rnd, segIndex, eachNear, segDist, mate, findHalves, chains, ribbonPoints, strips, solid, stripAt, ringOf, arms, stops, laneArrows, laneOffsets, arrows, linesOf, build, nodes, pointGrid, parkSlots, touches };
  const A = { core, stats: () => ({}) };
  try { if (!Object.isFrozen(WIN)) WIN.YZAvenues = A; } catch (_) {}

  // ================================================================== בעולם (דפדפן בלבד)
  if (typeof THREE === 'undefined' || !THREE || typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  const now = () => performance.now(), tierOf = w => { const t = w && w.quality && w.quality.tier; return t === 'low' || t === 'high' ? t : 'medium'; };
  const _v = new THREE.Vector3();

  // ------------------------------------------------------------------ רשת הכבישים של האריחים הטעונים – משותפת לשני המודולים
  const N = { all: [], halves: new Set(), ch: [], ver: 0, sig: new Map(), share: new WeakMap(), rd: null };
  function net(world) {
    const W = world.data.W, ts = [...W.tiles.values()].filter(t => t && t.roads && t.roads.length); if (N.rd && N.rd.length === ts.length && ts.every((t, i) => t.roads === N.rd[i])) return N;
    N.rd = ts.map(t => t.roads); N.ver++; N.all = []; const have = new Set(ts.map(t => t.key)), sig = new Map();
    for (const t of ts) { let g = ''; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) g += have.has((t.tx + a) + '_' + (t.ty + b)) ? 1 : 0; sig.set(t.key, g);
      if (N.sig.has(t.key) && N.sig.get(t.key) !== g) { const x0 = t.tx * 1000 - W.OX + 20, z0 = -((t.ty + 1) * 1000 - W.OY) + 20; for (const r of t.roads) { const b = boxOf(r); if (b[0] < x0 || b[1] > x0 + 960 || b[2] < z0 || b[3] > z0 + 960) N.share.delete(r); } }   // שכן חדש: רק כבישים ליד הגבול נבדקים שוב
      for (const r of t.roads) N.all.push(r); }
    N.sig = sig; N.halves = findHalves(N.all, N.share); N.ch = chains(N.halves); return N;
  }
  const lampsOf = world => { const l = world.providers && world.providers.lamps; return Array.isArray(l) ? l : []; };
  const gridOf = (list, C) => { const a = []; for (const q of list) if (q && Number.isFinite(q.x) && Number.isFinite(q.z)) a.push(q.x, q.z); return pointGrid(a, C); };
  function focus(world, low) {   // מרכז הבנייה: המצלמה; ממבט גבוה – הנקודה שלפניה, ורדיוס גדול יותר
    const c = world.camera, p = c && c.position; if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return null; const h = Math.max(0, p.y - Math.max(0, world.data.H(p.x, p.z))); if (h < 80) return { x: p.x, z: p.z, R: 400 };
    c.getWorldDirection(_v); const l = hypot(_v.x, _v.z) || 1, k = Math.min(500, h * 1.5); return { x: p.x + _v.x / l * k, z: p.z + _v.z / l * k, R: low ? 400 : Math.min(800, 400 + h) };
  }

  // ------------------------------------------------------------------ חומר אחד לאי התנועה ולחצים
  const F_AV = `
varying vec4 vAv; uniform float uAvR;
float avH(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.y); }
float avN(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3.0 - 2.0 * f); return mix(mix(avH(i), avH(i + vec2(1.0, 0.0)), f.x), mix(avH(i + vec2(0.0, 1.0)), avH(i + vec2(1.0, 1.0)), f.x), f.y); }
vec3 avAlb() {   // צבעים ליניאריים: היחס לאספלט נמדד בצילומים (13.12.2026)
  vec2 q = vAv.xy; float k = vAv.z, px = max(length(dFdx(q)), length(dFdy(q)));   // px = מטרים לפיקסל: פרט קטן מפיקסל נעלם לממוצע
  float big = avN(q * 0.7 + 3.1), fine = mix(avN(q * 9.0), 0.5, smoothstep(0.05, 0.25, px)), grit = mix(avN(q * 43.0), 0.5, smoothstep(0.008, 0.035, px));
  if (k < 0.5) { float aa = clamp(fwidth(q.y), 0.002, 1.0), s = smoothstep(0.5 - aa, 0.5 + aa, abs(fract(q.y * 0.5) * 2.0 - 1.0)); s = mix(s, 0.5, smoothstep(0.4, 1.2, aa));   // אבן שפה: מטר שחור, מטר לבן
    return mix(vec3(0.035, 0.035, 0.038), vec3(0.50, 0.50, 0.47), s) * (0.80 + 0.25 * big + 0.15 * fine); }
  if (k < 1.5) { float row = floor(q.y / 0.10), near = 1.0 - smoothstep(0.02, 0.07, px); vec2 c = vec2(q.x / 0.20 + 0.5 * mod(row, 2.0), q.y / 0.10), f = abs(fract(c) - 0.5);   // ריצוף: אבן 10×20 ס"מ
    float gap = max(smoothstep(0.455, 0.49, f.x), smoothstep(0.42, 0.48, f.y)) * near;
    return vec3(0.245, 0.140, 0.108) * mix(1.0, 0.82 + 0.36 * avH(floor(c) + 0.5), near) * (0.78 + 0.44 * big) * (1.0 - 0.45 * gap); }
  if (k < 2.9) { vec3 c = mix(vec3(0.120, 0.062, 0.026), vec3(0.185, 0.105, 0.052), big) * (0.80 + 0.40 * fine) * (0.80 + 0.40 * grit);   // אדמה, ועליה n שורות של צמחים נמוכים: מרחוק כתם צבע, מקרוב הצל של הצמח שבנפח
    float n = floor((k - 2.0) * 10.0 + 0.5), u = q.x + n * 0.65, r = floor(u / 1.3), j = floor(q.y / 1.3), h = avH(vec2(r + 7.0, j)), fr = smoothstep(uAvR - 5.0, uAvR, vAv.w), R = 0.36 + 0.14 * h;
    vec2 o = vec2(u - (r + 0.5) * 1.3, q.y - (j + 0.5) * 1.3) + (vec2(h, avH(vec2(j + 3.0, r))) - 0.5) * 0.3 * fr;   // מרחוק: שיח בצורה לא סדורה, לא נקודה עגולה
    float leaf = mix(avN(q * 7.0 + 2.0), 0.5, smoothstep(0.08, 0.35, px)), d = length(o) + (0.10 + 0.32 * fr) * (avN(q * 3.1 + 5.0) - 0.5) + 0.14 * fr * (leaf - 0.5), aa = max(px, 0.02), m = (r < 0.0 || r >= n) ? 0.0 : 1.0 - smoothstep(R - aa, R + aa, d);
    vec3 far = mix(vec3(0.034, 0.044, 0.020), vec3(0.165, 0.175, 0.105), clamp(0.55 * (1.0 - d / R) + 1.1 * (leaf - 0.2), 0.0, 1.0));
    return mix(c, mix(c * 0.42, far, fr), m); }
  return vec3(0.62, 0.62, 0.60) * (0.60 + 0.40 * smoothstep(0.25, 0.6, big * 0.6 + fine * 0.4));   // צבע לבן, מעט שחוק
}`;
  /** עם 53-materials-hd: השיידר של הכביש (פנסי רחוב, אור לילה, נורמל) עם צבע המשטח שלנו; בלעדיו: Lambert פשוט */
  function stripMat(road) {
    const hd = !!(road && road.userData && road.userData.yzHdKind === 'road'), m = new THREE.MeshLambertMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 });
    m.name = 'yz-avenues'; if (hd) { m.defines = Object.assign({}, road.defines); delete m.defines.ESH_MARK; }
    m.onBeforeCompile = (sh, r) => {
      if (hd) road.onBeforeCompile(sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aAv; varying vec4 vAv;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAv = vec4(aAv, distance(cameraPosition.xz, (modelMatrix * vec4(position, 1.0)).xz));');
      sh.uniforms.uAvR = S.uR;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + F_AV);
      const at = 'diffuseColor.rgb *= eshAlb;';
      if (sh.fragmentShader.indexOf(at) >= 0) sh.fragmentShader = sh.fragmentShader.replace(at, 'eshAlb = avAlb(); eshPaint = 0.0; eshTar = 0.0; eshSeal = 0.0; eshTrack = 0.0;\n' + at);
      else sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', 'vec3 avC = avAlb(); diffuseColor.rgb *= avC; totalEmissiveRadiance *= avC * 0.35;');
    };
    m.customProgramCacheKey = () => 'yz-avenues-' + (hd ? 'hd' : 'plain') + '-v1'; return m;
  }

  // ------------------------------------------------------------------ מודול 1: מחציות, אי תנועה, חצים, צמחים
  const BUSH = { low: [26, 90], medium: [42, 180], high: [60, 320], rgb: [0.32, 0.31, 0.235] };   // רדיוס (מ') ומספר מרבי של צמחים נמוכים בנפח; גוון אפור-ירוק
  const S = { on: false, ver: -1, uR: { value: 0 }, root: null, mesh: null, mat: null, road: null, bush: null, dirty: false, force: false, at: null, plants: [], palms: [], done: new Map(), veg: null, palmT: 0, bushAt: null, stats: {} };
  function flags(world, on) {   // r.half על רשומת הכביש: 53 מצייר לפיו את הקווים, 50 נוסע לפיו
    let n = 0; for (const t of world.data.W.tiles.values()) { if (!t || !t.roads) continue; let ch = false; for (const r of t.roads) { const h = !!on && N.halves.has(r); if (h) n++; if (!!r.half !== h) { r.half = h; ch = true; } } if (ch && WIN.YZHd && typeof WIN.YZHd.retag === 'function') WIN.YZHd.retag(t); }
    S.stats.halves = n;
  }
  function rebuild(world, a) {
    const t0 = now(), H = (x, z) => world.data.H(x, z), B = build(N.all, N.halves, H, a, N.ch), M = B.M; S.at = a; S.plants = B.plants; S.palms = B.palms; S.palmT = 0; S.bushAt = null;
    if (S.mesh) { S.root.remove(S.mesh); S.mesh.geometry.dispose(); S.mesh = null; }
    if (M.i.length) {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(M.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(M.n), 3)); g.setAttribute('aAv', new THREE.BufferAttribute(new Float32Array(M.a), 3));
      g.setIndex(new THREE.BufferAttribute(M.p.length / 3 > 65535 ? new Uint32Array(M.i) : new Uint16Array(M.i), 1)); g.computeBoundingSphere();
      S.mesh = new THREE.Mesh(g, S.mat); S.mesh.name = 'avenues-strip'; S.mesh.renderOrder = 2; S.mesh.receiveShadow = true; S.mesh.matrixAutoUpdate = false; S.mesh.userData.noCoalesce = true; S.root.add(S.mesh);   // נבנה מחדש → לא לאיחוד הרשתות של 14
    }
    Object.assign(S.stats, B.stats, { tris: M.tris, plants: B.plants.length / 4, palms: B.palms.length, ms: +(now() - t0).toFixed(1), builds: (S.stats.builds || 0) + 1 });
  }
  /** צמח נמוך: כרטיסי עלים מהאטלס של js/flora.js (16 משולשים, אותו חומר כמו כל הצמחים – רוח, פנסים, לילה); בלי flora – כיפה פשוטה */
  function bushMesh(max) {
    const F = WIN.ESHFlora; let g = null, mat = null;
    try { if (F && F.speciesModel && F.material) { const b = F.speciesModel({ arch: 'dwarf', code: 'ARTE', h: [0.5, 0.6], crown: [1.0, 1.1] }, false); if (b && b.geo) { g = b.geo; mat = F.material({ wind: true, name: 'avenues-plants' }); } } } catch (e) { g = mat = null; }
    if (!g || !mat) {
      const K = 6, P = [], C = [], I = [], ring = (r, y, c, o) => { for (let i = 0; i < K; i++) { const a = (i + o) / K * Math.PI * 2; P.push(Math.cos(a) * r, y, Math.sin(a) * r); C.push(c, c, c); } };
      ring(0.40, 0, 0.45, 0); ring(0.48, 0.28, 0.95, 0.5); P.push(0, 0.52, 0); C.push(1.2, 1.2, 1.2); for (let i = 0; i < K; i++) { const j = (i + 1) % K; I.push(i, i + K, j, j, i + K, j + K, i + K, 2 * K, j + K); }
      g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(C), 3)); g.setIndex(I); g.computeVertexNormals(); mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    }
    const m = new THREE.InstancedMesh(g, mat, max); m.name = 'avenues-plants'; m.count = 0; m.visible = false; m.receiveShadow = true; m.userData.noCoalesce = true; return m;
  }
  function clearBush() { const m = S.bush; if (!m) return; S.bush = null; if (m.parent) m.parent.remove(m); m.geometry.dispose(); m.material.dispose(); m.dispose(); }   // לפני שהמארח מנקה את הקבוצה: הטקסטורות של האטלס משותפות לכל הצמחים
  const _m = new THREE.Matrix4(), _c = new THREE.Color();
  function bushes(cam, tier) {   // הצמחים הקרובים בלבד; רחוק יותר רואים את הכתם המצויר על האדמה
    const [R0, max] = BUSH[tier], L = S.plants, sel = []; let R = R0; S.bushAt = { x: cam.x, z: cam.z }; S.stats.bushes = 0;
    for (let i = 0; i < L.length; i += 4) { const d = (L[i] - cam.x) ** 2 + (L[i + 2] - cam.z) ** 2; if (d < R * R) sel.push([d, i]); }
    if (!sel.length) { S.uR.value = 0; if (S.bush) { S.bush.count = 0; S.bush.visible = false; } return; }
    if (S.bush && S.bush.instanceMatrix.count !== max) clearBush();
    if (!S.bush) { S.bush = bushMesh(max); S.root.add(S.bush); }
    if (sel.length > max) { sel.sort((a, b) => a[0] - b[0]); sel.length = max; R = Math.sqrt(sel[max - 1][0]); }
    sel.forEach(([d, i], k) => { const h = L[i + 3], s = (0.8 + 0.45 * h) * clamp((R - Math.sqrt(d)) / 5, 0.05, 1), a = h * 40, c = Math.cos(a) * s, n = Math.sin(a) * s, y = s * (0.85 + 0.35 * ((h * 7) % 1)), g = 0.85 + 0.35 * ((h * 13) % 1);
      _m.set(c, 0, n, L[i], 0, y, 0, L[i + 1] - 0.03, -n, 0, c, L[i + 2], 0, 0, 0, 1); S.bush.setMatrixAt(k, _m); S.bush.setColorAt(k, _c.setRGB(BUSH.rgb[0] * g, BUSH.rgb[1] * g, BUSH.rgb[2] * g)); });
    S.uR.value = R; S.bush.count = sel.length; S.bush.visible = true; S.bush.instanceMatrix.needsUpdate = true; S.bush.instanceColor.needsUpdate = true; S.bush.computeBoundingSphere(); S.stats.bushes = sel.length;   // מאחורי המצלמה → לא מצויר
  }
  /** דקלים: נמסרים למחלקת הצמחייה, רק היכן שאין עץ ב-7 מ' ואין פנס, פעם אחת לכל מקום */
  function palms(world) {
    const V = WIN.YZVeg, veg = V && V.veg; if (!veg || typeof veg.fillSlots !== 'function' || !V.fed) return; if (veg !== S.veg) { S.veg = veg; S.done.clear(); }
    const W = world.data.W, by = new Map(), lamp = gridOf(lampsOf(world), 32);
    for (const q of S.palms) { const E = q.x + W.OX, n = W.OY - q.z, key = floor(E / 1000) + '_' + floor(n / 1000); if (!V.fed.has(key)) continue; let D = S.done.get(key); if (!D) S.done.set(key, D = new Set()); const c = q.g != null ? Math.round(q.x * 2) + ',' + Math.round(q.z * 2) : Math.round(q.x / 4) + ',' + Math.round(q.z / 4); if (D.has(c)) continue; D.add(c);
      if (lamp(q.x, q.z, 2.2)) continue; const b = (Math.imul(floor(E / 250), 73856093) ^ Math.imul(floor(n / 250), 19349663)) >>> 0; let l = by.get(key); if (!l) by.set(key, l = []); const sl = { x: q.x, z: q.z, species: b % 100 < 55 ? 'PHOE' : 'WASH' }; if (q.g != null) sl.grp = q.g; l.push(sl); }   // אותו כלל מין כמו הדקלים של העולם (48-vegetation)
    for (const [key, l] of by) { try { S.stats.palmsPlanted = (S.stats.palmsPlanted || 0) + (veg.fillSlots(key, l, { dedupe: 7 }) || 0); } catch (e) { console.warn('[avenues] palms', e); } }
  }
  YZW.register({
    id: 'avenues', name: 'שדרות: נתיבים, אי תנועה, חצים (משוער)', dept: 'integration', order: 59,
    init(world, api) { Object.assign(S, { on: true, ver: -1, root: api.group('avenues'), dirty: true, force: true, at: null, stats: {} }); S.done.clear(); api.eachTile((t, kind) => { if (kind === 'lod') return; S.dirty = true; if (kind === 'remove' && t) S.done.delete(t.key); }); },
    update(dt, world) {
      if (!S.on || !world.data || !world.data.W || !world.camera) return; const W = world.data.W, tier = tierOf(world), cam = world.camera.position;
      if (S.dirty) { S.dirty = false; net(world); if (S.ver !== N.ver) { S.ver = N.ver; flags(world, true); S.force = true; } }
      if (S.road !== W.MAT.road || !S.mat) { const old = S.mat; S.road = W.MAT.road; S.mat = stripMat(S.road); if (S.mesh) S.mesh.material = S.mat; if (old) old.dispose(); }   // 53 החליף את חומר הכביש (עלייה, שינוי איכות)
      if (S.road && S.road.emissive) { S.mat.emissive.copy(S.road.emissive); S.mat.emissiveIntensity = S.road.emissiveIntensity; }   // "אור עירוני" של atmo-lite בלילה
      const a = focus(world, tier === 'low'); if (!a) return;
      if (S.force || !S.at || hypot(a.x - S.at.x, a.z - S.at.z) > 150 || a.R > S.at.R * 1.4 || a.R < S.at.R * 0.6) { S.force = false; rebuild(world, a); }
      if (S.palms.length && now() > S.palmT) { S.palmT = now() + 1500; palms(world); }
      if (!S.bushAt || hypot(cam.x - S.bushAt.x, cam.z - S.bushAt.z) > 6 || S.tier !== tier) { S.tier = tier; bushes(cam, tier); }
    },
    dispose(world) { S.on = false; try { if (world && world.data && world.data.W) flags(world, false); } catch (e) { /* */ } clearBush(); if (S.mat) S.mat.dispose(); Object.assign(S, { mesh: null, mat: null, road: null, root: null, at: null, plants: [], palms: [], bushAt: null, veg: null }); },
  });

  // ------------------------------------------------------------------ מודול 2: מכוניות חונות
  const CARS = { low: { max: 60, lod: [9, 45], cull: 60, top: 45 }, medium: { max: 150, lod: [12, 40], cull: 120, bays: true }, high: { max: 180, lod: [16, 55], cull: 130, bays: true } };   // בנמוכה בלי מפרצים: קריאת ציור אחת פחות
  const TY = ['hatch', 'suv', 'sedan', 'suv', 'hatch', 'mini', 'sedan', 'hatch', 'mpv'], PAINT = [[42, '#e9ebec'], [18, '#b4b8bc'], [12, '#8d9298'], [14, '#282b30'], [8, '#464a50'], [6, '#223a63']];   // כמו 63-livestreet (התפלגות מתמונות)
  const P = { on: false, gen: 0, root: null, bay: null, fleet: null, tier: null, load: 0, live: new Map(), memo: new Map(), ver: '', at: null, again: 0, spot: null, last: null, t0: 0, nightT: 0, stats: {} };
  const colourOf = u => { let q = u * 100; for (const [w, c] of PAINT) if ((q -= w) <= 0) return c; return PAINT[0][1]; };
  const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _M = new THREE.Matrix4();
  function put(world, s) {   // הרכב יושב על הקרקע גם בשיפוע
    const H = (x, z) => Math.max(0, world.data.H(x, z)), f = H(s.x + s.dx * 1.35, s.z + s.dz * 1.35), b = H(s.x - s.dx * 1.35, s.z - s.dz * 1.35), l = H(s.x + s.dz * 0.75, s.z - s.dx * 0.75), r = H(s.x - s.dz * 0.75, s.z + s.dx * 0.75);
    const y = (f + b) / 2 + (s.c === 2 ? 0.11 : 0.07), id = P.fleet.add(TY[floor(s.u * 997) % TY.length], { x: s.x, y, z: s.z, h: Math.atan2(s.dx, s.dz) + (s.v - 0.5) * 0.05, colour: colourOf((s.u * 7 + s.v * 3) % 1), parked: true }); if (id < 0) return id;
    _z.set(s.dx * 2.7, clamp(f - b, -0.6, 0.6), s.dz * 2.7).normalize(); _x.set(s.dz * 1.5, clamp(l - r, -0.25, 0.25), -s.dx * 1.5).normalize(); _y.crossVectors(_z, _x).normalize(); _x.crossVectors(_y, _z); _M.makeBasis(_x, _y, _z).setPosition(s.x, y, s.z); P.fleet.bm.setMatrixAt(id, _M); return id;
  }
  /** מקומות שלא חונים בהם: סביב 63-livestreet (יש שם רכבים משלו, וגם נקודת הפתיחה), נקודת הנחיתה של המצגת, והרכבים והעצים של תוספי המעבדה */
  function keepOut(world) {
    const C = world.coords, out = [], add = (p, r) => { if (p && Number.isFinite(p.x) && Number.isFinite(p.z)) out.push([p.x, p.z, r]); }; add(C.toScene(164750, 634161), 135); if (world.home) add(C.toScene(world.home.E, world.home.N), 40);
    if (typeof C.fromRealITM === 'function') { add(C.fromRealITM(168003, 632394.6), 35); add(C.fromRealITM(168122, 632708), 45); } return out;
  }
  function vegReady(world) {   // הצמחייה של האריח כבר נשתלה? (אחרת רכב היה עומד בתוך עץ). אין מחלקת צמחייה, או עברו 15 ש' → לא מחכים
    const V = WIN.YZVeg; if (now() - P.t0 > 15000 || !V || !V.fed) return null; if (!V.veg) { const p = typeof YZW.plugins === 'function' && YZW.plugins().find(q => q.id === 'vegetation'); if (!p || (p.state !== 'on' && p.state !== 'loading' && p.state !== 'registered')) return null; }
    return (x, z) => !V.fed.has(floor((x + world.data.W.OX) / 1000) + '_' + floor((world.data.W.OY - z) / 1000));
  }
  function refill(world, cam) {
    const t0 = now(), T = CARS[P.tier], R = T.cull + 30, W = world.data.W, V = WIN.YZVeg, veg = V && V.veg, lamps = lampsOf(world), ver = N.ver + '|' + (V && V.fed ? V.fed.size : 0) + '|' + lamps.length; if (ver !== P.ver) { P.ver = ver; P.memo.clear(); }
    const loc = N.all.filter(r => touches(r, cam.x, cam.z, R + 40)), wait = vegReady(world), K = P.keep || (P.keep = keepOut(world)); let later = false;
    const env = { ix: segIndex(loc), halves: N.halves, node: pointGrid(nodes(loc), 32), memo: P.memo, building: (x, z, p) => !!W.buildingAt(x, z, p), lamp: gridOf(lamps.filter(l => l && Math.abs(l.x - cam.x) < R + 5 && Math.abs(l.z - cam.z) < R + 5), 24),
      plant: veg && veg.plantsNear ? gridOf(veg.plantsNear(cam.x, cam.z, R + 6).filter(q => q.h > 0.5), 24) : null, bad: (x, z) => K.some(k => (k[0] - x) ** 2 + (k[1] - z) ** 2 < k[2] * k[2]),
      inside: (x, z) => (x - cam.x) ** 2 + (z - cam.z) ** 2 < R * R && !(P.spot && (P.spot.x - x) ** 2 + (P.spot.z - z) ** 2 < 81), wait: wait ? (x, z) => { if (!wait(x, z)) return false; later = true; return true; } : null };
    env.bays = T.bays ? [] : null; const list = []; for (const r of loc) if (r.c <= 2 && touches(r, cam.x, cam.z, R)) for (const s of parkSlots(r, env)) { s.d = (s.x - cam.x) ** 2 + (s.z - cam.z) ** 2; list.push(s); }
    list.sort((a, b) => a.d - b.d); if (list.length > T.max) list.length = T.max;
    const want = new Set(list.map(s => s.id)); for (const [id, i] of P.live) if (!want.has(id)) { P.fleet.remove(i); P.live.delete(id); }
    for (const s of list) if (!P.live.has(s.id)) { const i = put(world, s); if (i >= 0) P.live.set(s.id, i); }
    bays(world, env.bays || []); P.at = { x: cam.x, z: cam.z }; P.again = later ? now() + 700 : 0; P.cars = list; P.stats = { cars: P.live.size, bays: env.bays ? env.bays.length : 0, ms: +(now() - t0).toFixed(1), fills: (P.stats.fills || 0) + 1, waiting: later };
  }
  /** מפרצי החניה של הרחובות הצרים: רשת אחת בחומר של הכביש עצמו (אותו אספלט), 2 משולשים למקום */
  function bays(world, L) {
    const old = P.bay; P.bay = null; if (old) { if (old.parent) old.parent.remove(old); old.geometry.dispose(); } if (!L.length || !P.root) return;
    const n = L.length, p = new Float32Array(n * 12), q = new Float32Array(n * 12), uv = new Float32Array(n * 8), e = new Uint8Array(n * 8), I = [], H = (x, z) => Math.max(0, world.data.H(x, z)) + 0.05;
    L.forEach((b, i) => { for (let k = 0; k < 4; k++) { const j = i * 4 + k; p[j * 3] = b[k * 2]; p[j * 3 + 1] = H(b[k * 2], b[k * 2 + 1]); p[j * 3 + 2] = b[k * 2 + 1]; q[j * 3 + 1] = 1; uv[j * 2] = k < 2 ? 0.2 : 0; uv[j * 2 + 1] = b[k === 0 || k === 3 ? 8 : 9] / 16; e[j * 2] = 50; e[j * 2 + 1] = 7; }
      const j = i * 4, up = (b[3] - b[1]) * (b[4] - b[0]) - (b[2] - b[0]) * (b[5] - b[1]) > 0; if (up) I.push(j, j + 1, j + 2, j, j + 2, j + 3); else I.push(j, j + 2, j + 1, j, j + 3, j + 2); });
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(q, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('aEsh', new THREE.BufferAttribute(e, 2)); g.setIndex(I); g.computeBoundingSphere();   // aEsh = רוחב 5.0 מ' וזרע, כמו tagGeo ב-53
    const m = P.bay = new THREE.Mesh(g, world.data.W.MAT.road); m.name = 'parked-bays'; m.renderOrder = 1; m.receiveShadow = true; m.userData.noCoalesce = true; P.root.add(m);
  }
  function drop() { if (P.fleet) { const o = P.fleet.object; if (o && o.parent) o.parent.remove(o); try { P.fleet.dispose(); } catch (e) { /* */ } } P.fleet = null; P.live.clear(); P.at = null; }
  async function loadFleet(world, api) {
    const gen = P.gen, tier = tierOf(world), T = CARS[tier], ok = () => P.on && gen === P.gen;
    if (!WIN.ESH_GLTF) await api.loadScript('vendor/loaders.js'); if (!ok()) return; if (!WIN.ESH_VEHICLES) await api.loadScript('mods/vehicles/vehicles.js'); if (!ok()) return;
    const V = WIN.ESH_VEHICLES, types = [...new Set(TY)]; await V.init({ base: 'mods/vehicles/models/', renderer: world.renderer, tier }); await V.load(types); if (!ok()) return;
    const f = await V.parked([], { seed: 59, blobs: true, glow: false, shadows: false, lod: T.lod, cull: T.cull, max: T.max + 8, types }); if (!ok()) { f.dispose(); return; }
    drop(); f.o.lod = T.lod; f.object.traverse(o => { o.userData.noCoalesce = true; }); f.object.name = 'vehicles-parked'; P.root.add(f.object); P.fleet = f; P.tier = tier; P.load = 0;
  }
  YZW.register({
    id: 'parked', name: 'מכוניות חונות לאורך הרחובות (משוער)', dept: 'integration', order: 59,
    late: true,   // אחרי מצב המצלמה: במבט מלמעלה המצלמה שמציירת אינה זו של הדמות, ובלי זה הרכבים נשארו גם מגובה 120 מ' (top = מאיזה גובה הם מוסתרים; בטלפון 45 מ')
    init(world, api) { P.gen++; Object.assign(P, { on: true, root: api.group('vehicles-parked'), fleet: null, tier: null, load: 0, ver: '', at: null, again: 0, spot: null, last: null, keep: null, t0: now(), api, stats: {} }); P.live.clear(); P.memo.clear(); },
    update(dt, world) {
      if (!P.on || !world.data || !world.data.W || !world.camera || !world.stats || !world.stats.startMs) return; const cam = world.camera.position, me = world.player && world.player.pos;
      if (me) { if (!P.last || hypot(me.x - P.last.x, me.z - P.last.z) > 60) { P.spot = { x: me.x, z: me.z }; P.at = null; } else if (P.spot && hypot(me.x - P.spot.x, me.z - P.spot.z) > 80) P.spot = null; P.last = { x: me.x, z: me.z }; }   // לא חונים בדיוק במקום שהמבקר הונח בו
      if (P.tier !== tierOf(world) && !P.load) { P.load = 1; P.gen++; loadFleet(world, P.api).catch(e => { console.warn('[parked]', e); P.on = false; P.stats.error = String(e && e.message || e); }); }
      if (!P.fleet) return; const high = cam.y - Math.max(0, world.data.H(cam.x, cam.z)) > (CARS[P.tier].top || CARS[P.tier].cull * 1.8); P.fleet.object.visible = !high; if (P.bay) { P.bay.visible = !high; if (P.bay.material !== world.data.W.MAT.road) P.bay.material = world.data.W.MAT.road; } if (high) return; net(world);
      if (!P.at || hypot(cam.x - P.at.x, cam.z - P.at.z) > 25 || (P.again && now() > P.again) || !P.ver.startsWith(N.ver + '|')) refill(world, cam);
      else if (now() > (P.lookT || 0)) { P.lookT = now() + 2000; const V = WIN.YZVeg; if (P.ver !== N.ver + '|' + (V && V.fed ? V.fed.size : 0) + '|' + lampsOf(world).length) refill(world, cam); }   // עצים או פנסים הגיעו אחרי הרכבים
      P.fleet.update(dt, world.camera); const V = WIN.ESH_VEHICLES, L = WIN.YZLiveStreet;
      if (V && !(L && (L.fleet || L.fleetDay)) && now() > P.nightT) { P.nightT = now() + 500; V.tick(0, clamp((2 - (world.sun ? world.sun.elevation : 10)) / 8, 0, 1), world.camera); }   // לילה/יום לחומר הרכבים, אם 63-livestreet לא עושה זאת
    },
    dispose(world) { P.on = false; P.gen++; drop(); try { bays(world, []); } catch (e) { /* */ } P.root = null; P.tier = null; P.last = null; P.spot = null; },
  });
  A.stats = () => ({ avenues: Object.assign({ on: S.on }, S.stats), parked: Object.assign({ on: P.on, tier: P.tier }, P.stats, P.fleet ? { fleet: P.fleet.stats() } : {}) });
  A.S = S; A.P = P; A.net = N;
})();
