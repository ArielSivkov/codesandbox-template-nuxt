/* comparecov.js – כיסוי, הפעלת צילום, סיכום הבדל ואריזת zip של "מצב השוואה למציאות". לוגיקה טהורה, נבדקת ב-node: tools/test-compare-cov.js.
 * מסגרת אחת בכל הקובץ: סצנת העולם במטרים – x מזרח, z דרום (צפון = −z). כיוון = מעלות עם השעון מהצפון: קדימה = (sin h, −cos h).
 * טביעת בניין = מערך שטוח [x0,z0,x1,z1,…] כמו b.p בעולם.
 * כל הספים כאן משוערים (לא נמדדו מול שחזור אמיתי) ומסומנים כך גם בממשק. הסתרה נבדקת בדו־ממד בלבד (בלי גבהים, עצים ורכבים).
 */
(function (root) {
  'use strict';
  const D2R = Math.PI / 180, R2D = 180 / Math.PI;
  const norm360 = a => Number.isFinite(a) ? ((a % 360) + 360) % 360 : 0;
  const angDiff = (a, b) => { if (!Number.isFinite(a) || !Number.isFinite(b)) return 0; let d = norm360(b - a); if (d > 180) d -= 360; return d; };
  const SECTORS = Object.freeze(['הצפונית', 'הצפון־מזרחית', 'המזרחית', 'הדרום־מזרחית', 'הדרומית', 'הדרום־מערבית', 'המערבית', 'הצפון־מערבית']);
  let _crcT = null;
  const safeNum = v => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
  const safeStr = v => (v == null || typeof v === 'symbol' ? '' : String(v));

  const core = {
    // ---- ספים (כולם משוערים)
    BIN_DEG: 10,          // רוחב תא בטבעת הכיוונים (כמו בסורק השטח: 36 תאים)
    SPOT_M: 5,            // "אותה נקודה" לטבעת: צילומים עד 5 מ' מכאן
    AUTO_DEG: 15,         // צילום אוטומטי: שינוי כיוון
    AUTO_M: 2,            // צילום אוטומטי: שינוי מיקום
    AUTO_MIN_S: 1,        // לא יותר מצילום אחד בשנייה
    GOOD_M: 40,           // חזית "נסרקה טוב": מרחק עד 40 מ'…
    GOOD_INC: 45,         // …ובזווית עד 45° מהניצב לקיר
    PART_M: 80,           // חזית "חלקית": עד 80 מ'…
    PART_INC: 75,         // …ועד 75° מהניצב
    GOOD_FRAC: 0.6,       // בניין "נסרק טוב": 60% מאורך הקירות נסרקו טוב
    MIN_EDGE_M: 1,        // קיר קצר מזה לא נספר
    SECTORS,
    bearing(ax, az, bx, bz) {
      if (!Number.isFinite(ax) || !Number.isFinite(az) || !Number.isFinite(bx) || !Number.isFinite(bz)) return 0;
      return norm360(Math.atan2(bx - ax, -(bz - az)) * R2D);
    },
    bin(heading, binDeg) {
      const bd = (Number.isFinite(binDeg) && binDeg > 0) ? Math.max(1, binDeg) : core.BIN_DEG;
      const n = Math.max(1, Math.round(360 / bd));
      return Math.floor(norm360(heading) / (360 / n)) % n;
    },

    /** טבעת הכיוונים: כמה צילומים מכסים כל תא, מתוך הצילומים שצולמו עד SPOT_M מ' מ-here.
     *  תא מכוסה כשהמרכז שלו בתוך שדה הראייה האופקי של הצילום (hfov; בלי hfov – רק התא של הכיוון עצמו). */
    ring(caps, here, o) {
      o = (o && typeof o === 'object') ? o : {};
      const rawBd = safeNum(o.binDeg);
      const bd = Number.isFinite(rawBd) && rawBd > 0 ? Math.max(1, rawBd) : core.BIN_DEG;
      const n = Math.max(1, Math.round(360 / bd)), out = new Array(n).fill(0);
      if (!Array.isArray(caps) || !here || !Number.isFinite(here.x) || !Number.isFinite(here.z)) return out;
      const rawR = o.radius == null ? core.SPOT_M : safeNum(o.radius);
      const R = Number.isFinite(rawR) && rawR >= 0 ? rawR : core.SPOT_M;
      for (const c of caps) {
        if (!c || !Number.isFinite(c.heading) || !Number.isFinite(c.x) || !Number.isFinite(c.z) || Math.hypot(c.x - here.x, c.z - here.z) > R) continue;
        const half = (Number.isFinite(c.hfov) && c.hfov > 0 ? c.hfov : 0) / 2; let any = false;
        for (let i = 0; i < n; i++) if (Math.abs(angDiff(c.heading, (i + 0.5) * bd)) <= half) { out[i]++; any = true; }
        if (!any) out[core.bin(c.heading, bd)]++;
      }
      return out;
    },
    ringSummary(r) { if (!Array.isArray(r) || !r.length) return { done: 0, total: 0, missing: 0 }; const done = r.filter(v => typeof v === 'number' && v > 0).length; return { done, total: r.length, missing: r.length - done }; },
    /** טווחי הכיוונים שחסרים, כטקסט קצר: "חסר: 90°–180°" */
    ringMissingText(r) {
      if (!Array.isArray(r) || !r.length) return 'עוד לא צולם כלום מכאן';
      const cov = v => typeof v === 'number' && v > 0;
      const n = r.length, bd = 360 / n; if (r.every(cov)) return 'כל הכיוונים צולמו מכאן'; if (r.every(v => !cov(v))) return 'עוד לא צולם כלום מכאן';
      let s = 0; while (s < n && !cov(r[s])) s++;   // מתחילים מתא מכוסה כדי שטווח חסר לא ייחתך ב-0°
      const parts = []; let run = null;
      for (let k = 1; k <= n; k++) { const i = (s + k) % n; if (!cov(r[i])) { if (!run) run = { a: i, len: 0 }; run.len++; } else if (run) { parts.push(run); run = null; } }
      parts.sort((a, b) => b.len - a.len);
      return 'חסר: ' + parts.slice(0, 2).map(p => `\u2066${Math.round(p.a * bd)}°–${Math.round(norm360((p.a + p.len) * bd))}°\u2069`).join(', ');   // LRI…PDI: הטווח נקרא משמאל לימין גם בשורה עברית
    },

    /** האם לצלם עכשיו אוטומטית. last = הצילום הקודם {t, heading, x, z} (או null). מחזיר סיבה ('first'|'heading'|'move') או null. */
    autoReason(last, cur) {
      if (!cur || !Number.isFinite(cur.heading)) return null;
      if (!last) return 'first';
      if (!Number.isFinite(cur.t) || !Number.isFinite(last.t) || cur.t - last.t < core.AUTO_MIN_S) return null;
      if (Math.abs(angDiff(last.heading, cur.heading)) >= core.AUTO_DEG) return 'heading';
      if (Number.isFinite(cur.x) && Number.isFinite(cur.z) && Number.isFinite(last.x) && Number.isFinite(last.z) && Math.hypot(cur.x - last.x, cur.z - last.z) >= core.AUTO_M) return 'move';
      return null;
    },

    // ---- גאומטריה של טביעות
    area(p) {
      if (!Array.isArray(p) || p.length < 6) return 0;
      let s = 0; const n = Math.floor(p.length / 2);
      for (let i = 0; i < n; i++) { const j = (i + 1) % n; const xi = p[i * 2], yi = p[i * 2 + 1], xj = p[j * 2], yj = p[j * 2 + 1]; if (!Number.isFinite(xi) || !Number.isFinite(yi) || !Number.isFinite(xj) || !Number.isFinite(yj)) continue; s += xi * yj - xj * yi; }
      return s / 2;
    },
    /** קירות הטביעה: [{i, ax, az, bx, bz, mx, mz, len, nx, nz (ניצב החוצה), az°: לאן החזית פונה, sector 0..7}] */
    edges(p) {
      if (!Array.isArray(p) || p.length < 6) return [];
      const n = Math.floor(p.length / 2), sgn = core.area(p) > 0 ? 1 : -1, out = [];
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n, ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1];
        if (!Number.isFinite(ax) || !Number.isFinite(az) || !Number.isFinite(bx) || !Number.isFinite(bz)) continue;
        const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
        if (len < 1e-6) continue;
        const nx = sgn * dz / len, nz = -sgn * dx / len, faces = norm360(Math.atan2(nx, -nz) * R2D);
        out.push({ i, ax, az, bx, bz, mx: (ax + bx) / 2, mz: (az + bz) / 2, len, nx, nz, faces, sector: Math.round(faces / 45) % 8 });
      }
      return out;
    },
    segHit(ax, az, bx, bz, cx, cz, dx, dz) {   // קטעים נחתכים ממש (לא רק נוגעים בקצה)
      if (!Number.isFinite(ax) || !Number.isFinite(az) || !Number.isFinite(bx) || !Number.isFinite(bz) ||
          !Number.isFinite(cx) || !Number.isFinite(cz) || !Number.isFinite(dx) || !Number.isFinite(dz)) return false;
      const d = (bx - ax) * (dz - cz) - (bz - az) * (dx - cx); if (Math.abs(d) < 1e-12) return false;
      const t = ((cx - ax) * (dz - cz) - (cz - az) * (dx - cx)) / d, u = ((cx - ax) * (bz - az) - (cz - az) * (bx - ax)) / d;
      return t > 1e-6 && t < 1 - 1e-6 && u > 1e-6 && u < 1 - 1e-6;
    },
    /** האם קו הראייה מהמצלמה אל נקודה נחסם בקיר של בניין כלשהו (דו־ממד). skip = {id, i}: הקיר שאליו מביטים. */
    blocked(cx, cz, tx, tz, blds, skip) {
      if (!Array.isArray(blds)) return false;
      for (const b of blds) { if (!b || !Array.isArray(b.p) || b.p.length < 6) continue; const p = b.p, n = Math.floor(p.length / 2);
        if (Number.isFinite(b.minx) && Number.isFinite(b.maxx) && Number.isFinite(b.minz) && Number.isFinite(b.maxz) &&
            (Math.max(cx, tx) < b.minx || Math.min(cx, tx) > b.maxx || Math.max(cz, tz) < b.minz || Math.min(cz, tz) > b.maxz)) continue;
        for (let i = 0; i < n; i++) { if (skip && skip.id === b.id && skip.i === i) continue; const j = (i + 1) % n;
          if (core.segHit(cx, cz, tx, tz, p[i * 2], p[i * 2 + 1], p[j * 2], p[j * 2 + 1])) return true; } }
      return false;
    },
    quality(d, inc) { if (!Number.isFinite(d) || !Number.isFinite(inc) || d < 0 || inc < 0) return 0; return d <= core.GOOD_M && inc <= core.GOOD_INC ? 2 : d <= core.PART_M && inc <= core.PART_INC ? 1 : 0; },
    /** אילו חזיתות נראות בצילום. cam = {x, z, heading, hfov}; blds = [{id, p, …}].
     *  לכל קיר דוגמים 3 נקודות (¼, ½, ¾): בתוך שדה הראייה, פונה למצלמה, לא נחסם. f = החלק שנראה (0..1), d = מרחק לאמצע, inc = זווית מהניצב.
     *  מחזיר [{id, edges: [{i, d, inc, f, q, sector}]}] – רק קירות עם q>0. */
    visible(cam, blds) {
      const out = [];
      if (!cam || !Number.isFinite(cam.x) || !Number.isFinite(cam.z) || !Number.isFinite(cam.heading) || !Array.isArray(blds)) return out;
      const half = (Number.isFinite(cam.hfov) && cam.hfov > 0 ? cam.hfov : 60) / 2;
      for (const b of blds) {
        if (!b || !b.p || b.p.length < 6) continue;
        const es = [];
        for (const e of core.edges(b.p)) {
          if (e.len < core.MIN_EDGE_M) continue;
          const vx = cam.x - e.mx, vz = cam.z - e.mz, d = Math.hypot(vx, vz); if (d > core.PART_M || d < 0.3) continue;
          const cosi = (vx * e.nx + vz * e.nz) / d; if (cosi <= 0) continue;   // גב הקיר
          const inc = Math.acos(Math.min(1, cosi)) * R2D, q = core.quality(d, inc); if (!q) continue;
          let seen = 0;
          for (const t of [0.25, 0.5, 0.75]) { const px = e.ax + (e.bx - e.ax) * t, pz = e.az + (e.bz - e.az) * t;
            if (Math.abs(angDiff(cam.heading, core.bearing(cam.x, cam.z, px, pz))) > half) continue;
            if (core.blocked(cam.x, cam.z, px, pz, blds, { id: b.id, i: e.i })) continue; seen++; }
          if (seen) es.push({ i: e.i, d: +d.toFixed(1), inc: Math.round(inc), f: +(seen / 3).toFixed(2), q, sector: e.sector });
        }
        if (es.length) out.push({ id: b.id, edges: es });
      }
      return out;
    },
    /** צבירת כיסוי: cov = Map(id → Map(i → {q, d, f})). לכל קיר נשמר הטוב ביותר שנראה. */
    accumulate(cov, vis) {
      if (!cov || typeof cov.get !== 'function' || typeof cov.set !== 'function' || !Array.isArray(vis)) return cov;
      for (const v of vis) { if (!v || !Array.isArray(v.edges)) continue; let m = cov.get(v.id); if (!m || typeof m.get !== 'function' || typeof m.set !== 'function') cov.set(v.id, m = new Map());
        for (const e of v.edges) {
          if (!e || e.i == null || !Number.isFinite(e.q) || !Number.isFinite(e.d) || !Number.isFinite(e.f)) continue;
          const o = m.get(e.i);
          if (!o || typeof o !== 'object') m.set(e.i, { q: e.q, d: e.d, f: e.f });
          else if (Object.isFrozen(o)) m.set(e.i, { q: Math.max(o.q, e.q), d: Math.min(o.d, e.d), f: Math.max(o.f, e.f) });
          else { if (e.q > o.q) o.q = e.q; if (e.d < o.d) o.d = e.d; if (e.f > o.f) o.f = e.f; }
        } }
      return cov;
    },
    /** מצב בניין: {status: 'good'|'partial'|'missing', label, good, any (חלק מאורך הקירות 0..1), minD, hint, sectors: [{sector, len, good, any}]} */
    status(p, m) {
      const es = core.edges(p).filter(e => e.len >= core.MIN_EDGE_M), sec = SECTORS.map((_, k) => ({ sector: k, len: 0, good: 0, any: 0 }));
      let tot = 0, good = 0, any = 0, minD = Infinity, far = 0, obl = 0;
      const getEdge = (m && typeof m.get === 'function') ? i => m.get(i) : () => null;
      for (const e of es) { const s = sec[e.sector], c = getEdge(e.i); tot += e.len; s.len += e.len;
        if (!c) continue;
        const cf = Number.isFinite(c.f) ? Math.max(0, Math.min(1, c.f)) : 0;
        const cd = Number.isFinite(c.d) ? c.d : Infinity;
        const l = e.len * cf; any += l; s.any += l; if (cd < minD) minD = cd;
        if (c.q === 2) { good += l; s.good += l; } else if (cd > core.GOOD_M) far += l; else obl += l; }
      if (!tot) return { status: 'missing', label: 'חסר', good: 0, any: 0, minD: null, hint: 'אין קירות למדוד', sectors: sec };
      const gf = good / tot, af = any / tot, st = gf >= core.GOOD_FRAC ? 'good' : af > 0 ? 'partial' : 'missing';
      let hint = '';
      if (st === 'missing') hint = 'עוד לא צולם';
      else {
        const miss = sec.filter(s => s.len >= core.MIN_EDGE_M && s.any < s.len * 0.34).sort((a, b) => (b.len - b.any) - (a.len - a.any));
        const seenSec = sec.filter(s => s.any > 0).length;
        if (st === 'partial' && far + obl > any * 0.5 && far >= obl) hint = `צלם מקרוב יותר (עד ${core.GOOD_M} מ')`;
        else if (st === 'partial' && far + obl > any * 0.5) hint = 'צלם ישר מול החזית';
        else if (miss.length) hint = 'חסרה החזית ' + SECTORS[miss[0].sector] + (seenSec === 1 && st !== 'good' ? ' · צלם גם מהצד' : '');
        else if (st !== 'good') hint = 'צלם גם מהצד';
      }
      return { status: st, label: st === 'good' ? 'נסרק טוב' : st === 'partial' ? 'חלקי' : 'חסר', good: gf, any: af, minD: Number.isFinite(minD) ? minD : null, hint, sectors: sec };
    },
    /** הבניין הראשון שקרן המבט פוגעת בו: {b, d} או null */
    rayHit(cam, blds, maxD) {
      if (!cam || !Number.isFinite(cam.x) || !Number.isFinite(cam.z) || !Number.isFinite(cam.heading) || !Array.isArray(blds)) return null;
      const f = { x: Math.sin(cam.heading * D2R), z: -Math.cos(cam.heading * D2R) }, R = (Number.isFinite(maxD) && maxD > 0) ? maxD : 120; let best = null;
      for (const b of blds) { if (!b || !Array.isArray(b.p) || b.p.length < 6) continue; const p = b.p, n = Math.floor(p.length / 2);
        for (let i = 0; i < n; i++) { const j = (i + 1) % n, ax = p[i * 2] - cam.x, az = p[i * 2 + 1] - cam.z, ex = p[j * 2] - p[i * 2], ez = p[j * 2 + 1] - p[i * 2 + 1];
          const den = f.x * ez - f.z * ex; if (Math.abs(den) < 1e-12) continue;
          const t = (ax * ez - az * ex) / den, u = (ax * f.z - az * f.x) / den;
          if (t > 0 && t <= R && u >= 0 && u <= 1 && (!best || t < best.d)) best = { b, d: t }; } }
      return best;
    },

    /** סיכום הבדל גס בין שתי תמונות RGBA באותו גודל: רשת 3×3 של הפרש צבע ממוצע (מרחק אוקלידי ב-RGB, 0..441.7).
     *  משוער, לא מדד דיוק: מושפע מתאורה, איזון לבן, רכבים ואנשים, ומכל סטייה של GPS/מצפן. */
    diffGrid(a, b, w, h) {
      if (!a || !b || !Number.isFinite(w) || !Number.isFinite(h) || w <= 0 || h <= 0) {
        return { grid: new Array(9).fill(0), mean: 0, max: 441.7, note: 'משוער, לא מדד דיוק' };
      }
      const W = Math.floor(w), H = Math.floor(h);
      if (W <= 0 || H <= 0 || W * H > 16777216 || W * H * 4 > Math.max(a.length || 0, b.length || 0) || W * H * 4 > Math.min(a.length || 0, b.length || 0)) {
        return { grid: new Array(9).fill(0), mean: 0, max: 441.7, note: 'משוער, לא מדד דיוק' };
      }
      const sum = (px, cx, cy) => { const x0 = Math.floor(cx * W / 3), x1 = Math.floor((cx + 1) * W / 3), y0 = Math.floor(cy * H / 3), y1 = Math.floor((cy + 1) * H / 3); let r = 0, g = 0, bl = 0, n = 0;
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const k = (y * W + x) * 4; if (k + 2 >= px.length) continue; const pr = px[k], pg = px[k + 1], pb = px[k + 2]; r += Number.isFinite(pr) ? pr : 0; g += Number.isFinite(pg) ? pg : 0; bl += Number.isFinite(pb) ? pb : 0; n++; } return n ? [r / n, g / n, bl / n] : [0, 0, 0]; };
      const grid = []; let tot = 0;
      for (let cy = 0; cy < 3; cy++) for (let cx = 0; cx < 3; cx++) { const p = sum(a, cx, cy), q = sum(b, cx, cy), d = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); grid.push(+d.toFixed(1)); tot += d; }
      return { grid, mean: +(tot / 9).toFixed(1), max: 441.7, note: 'משוער, לא מדד דיוק' };
    },

    // ---- zip בלי דחיסה (JPEG כבר דחוס), בלי קוד צד שלישי. files = [{name (ASCII), data: Uint8Array, date?: Date}] → Uint8Array
    crc32(u8) {
      if (!u8 || typeof u8.length !== 'number' || !Number.isFinite(u8.length) || u8.length < 0) return 0;
      let t = _crcT; if (!t) { t = _crcT = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } }
      let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) { const b = typeof u8[i] === 'number' ? (u8[i] & 0xFF) : 0; c = t[(c ^ b) & 0xFF] ^ (c >>> 8); } return (c ^ 0xFFFFFFFF) >>> 0;
    },
    zip(files) {
      const enc = s => {
        const clean = safeStr(s).replace(/\\/g, '/').split('/').filter(seg => seg && seg !== '.' && seg !== '..').join('/').slice(0, 255) || 'file';
        const u = new Uint8Array(clean.length);
        for (let i = 0; i < clean.length; i++) u[i] = clean.charCodeAt(i) & 0x7F;
        return u;
      };
      const safeDate = v => {
        if (v instanceof Date) { try { const ms = v.getTime(); if (Number.isFinite(ms)) return v; } catch (_) {} }
        return new Date();
      };
      const recs = []; let size = 22;
      for (const f of Array.isArray(files) ? files : []) {
        if (!f) continue;
        const data = f.data instanceof Uint8Array ? f.data : new Uint8Array(0);
        const name = enc(f.name || 'file'), d = safeDate(f.date), crc = core.crc32(data);
        const yr = Math.min(2107, Math.max(1980, d.getFullYear()));
        const time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((yr - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
        recs.push({ name, data, crc, time, date }); size += 30 + name.length + data.length + 46 + name.length;
      }
      const out = new Uint8Array(size), dv = new DataView(out.buffer); let o = 0;
      for (const r of recs) { r.off = o; dv.setUint32(o, 0x04034b50, true); dv.setUint16(o + 4, 20, true); dv.setUint16(o + 6, 0, true); dv.setUint16(o + 8, 0, true); dv.setUint16(o + 10, r.time, true); dv.setUint16(o + 12, r.date, true);
        dv.setUint32(o + 14, r.crc, true); dv.setUint32(o + 18, r.data.length, true); dv.setUint32(o + 22, r.data.length, true); dv.setUint16(o + 26, r.name.length, true); dv.setUint16(o + 28, 0, true);
        out.set(r.name, o + 30); out.set(r.data, o + 30 + r.name.length); o += 30 + r.name.length + r.data.length; }
      const cd = o;
      for (const r of recs) { dv.setUint32(o, 0x02014b50, true); dv.setUint16(o + 4, 20, true); dv.setUint16(o + 6, 20, true); dv.setUint16(o + 8, 0, true); dv.setUint16(o + 10, 0, true); dv.setUint16(o + 12, r.time, true); dv.setUint16(o + 14, r.date, true);
        dv.setUint32(o + 16, r.crc, true); dv.setUint32(o + 20, r.data.length, true); dv.setUint32(o + 24, r.data.length, true); dv.setUint16(o + 28, r.name.length, true);
        dv.setUint16(o + 30, 0, true); dv.setUint16(o + 32, 0, true); dv.setUint16(o + 34, 0, true); dv.setUint16(o + 36, 0, true); dv.setUint32(o + 38, 0, true); dv.setUint32(o + 42, r.off, true);
        out.set(r.name, o + 46); o += 46 + r.name.length; }
      dv.setUint32(o, 0x06054b50, true); dv.setUint16(o + 4, 0, true); dv.setUint16(o + 6, 0, true); dv.setUint16(o + 8, recs.length, true); dv.setUint16(o + 10, recs.length, true);
      dv.setUint32(o + 12, o - cd, true); dv.setUint32(o + 16, cd, true); dv.setUint16(o + 20, 0, true);
      return out;
    },
  };
  Object.freeze(core);
  if (typeof module !== 'undefined' && module && module.exports) module.exports = core;
  else if (root) try { root.CompareCov = core; } catch (_) {}
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null));
