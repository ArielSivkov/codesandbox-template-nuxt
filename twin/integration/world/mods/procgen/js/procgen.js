/* מחולל פרוצדורלי לריהוט רחוב – עולם תאום ESH27 (אשדוד).
 * קלט: אריח וקטורי (o, b, rd) + style_rules.json. פלט: מופעים לכל סוג (x, y, סיבוב, קנה מידה) – לשכפול (InstancedMesh).
 * דטרמיניסטי: זרע = FNV-1a של (מפתח אריח | שם רחוב | נקודת התחלה וסוף מעוגלות). לאריחים אין מזהה דרך OSM ב-rd – לכן לפי גאומטריה.
 * כל אובייקט: מקור "נגזר מסגנון השכונה" + הפניה לרחוב (שם אמיתי מ-rd.n) + הסגנון שנבחר והסתברותו.
 * עובד גם ב-node (module.exports) וגם בדפדפן (window.ESH_PROCGEN). בלי תלות ב-three.js. */
(function (root) {
  'use strict';
  const PROV = 'נגזר מסגנון השכונה';
  const Q = 10;
  const HALF_W = Object.freeze({ 1: 2.5, 2: 3.5, 3: 4.25, 4: 5.0, 5: 5.25 });   // חצי רוחב הכביש המצויר לפי סוג (world.js), כדי שפנסים יעמדו על המדרכה ולא על האספלט
  const EDGE_M = 5.25 + 1.0;   // חצי הכביש הרחב ביותר (HALF_W[5]) + מטר מדרכה
  const KINDS = Object.freeze(['lamp_curved_led', 'lamp_led_white', 'lamp_ornate_red_double', 'tree_ficus', 'tree_young', 'palm_date', 'fence', 'street_sign', 'curb_paint',
                 'crosswalk', 'tactile', 'ac_unit', 'balcony', 'shopfront', 'shop_sign']);
  // בסיס לכל סוג – כולם "נגזר מסגנון השכונה"; כאן פירוט מה מאחורי הכלל (כנות: מה נצפה ומה הנחה)
  const BASIS = Object.freeze({ lamp_curved_led: 'נצפה ב-011, 015–017, 032', lamp_led_white: 'נצפה ב-004, 007, 009, 020, 027', lamp_ornate_red_double: 'נצפה ב-018, 019, 034, 035',
    tree_ficus: 'נצפה ב-019, 027, 035 (מין משוער)', tree_young: 'משוער', palm_date: 'נצפה ב-007, 019', fence: 'נצפה (סוגים) – מיקום משוער', street_sign: 'סגנון נצפה ב-015 (כחול) / 032 (לבן); מיקום בצומת – משוער',
    curb_paint: 'כלל נלמד: 3/4 תצפיות ליד צומת', crosswalk: 'נצפה ב-001, 020, 028, 035 (פס ~50 ס"מ)', tactile: 'נצפה ב-035', ac_unit: 'משוער – לא נמדד בתמונות', balcony: 'משוער – לפי קומות במודל',
    shopfront: 'נצפה ב-019, 027, 034, 035 (קומת מסחר בשדרות)', shop_sign: 'נצפה (שלטים מוארים) – תוכן/צבע משוער' });
  const TREE_MAP = Object.freeze({ tree_broadleaf_large: 'tree_ficus', tree_ficus: 'tree_ficus', street_trees_young: 'tree_young', palm_date: 'palm_date', palm_small_pots: 'palm_date', cypress_row: 'tree_young' });
  const FENCE_KINDS = Object.freeze(['rail_white_metal', 'fence_white_picket', 'wall_stone_clad', 'fence_dark_slats', 'fence_metal_bars', 'rail_red_median', 'fence_blue_rail', 'rail_grey_metal']);

  const hasOwn = Object.prototype.hasOwnProperty;
  const safeStr = v => (v == null || typeof v === 'symbol') ? '' : String(v);
  const safeNum = v => (v == null || typeof v === 'symbol') ? NaN : Number(v);
  function fnv1a(str) { const s = safeStr(str); let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
  function mulberry32(a) { let s = (typeof a === 'symbol' ? 0 : (a | 0)); return function () { s |= 0; s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  function decode(r) {
    if (!Array.isArray(r) || r.length < 2) return new Float64Array(0);
    const len = r.length & ~1;
    const a = new Float64Array(len); let x = 0, y = 0;
    for (let i = 0; i < len; i += 2) {
      const dx = safeNum(r[i]), dy = safeNum(r[i + 1]);
      x += Number.isFinite(dx) ? dx : 0; y += Number.isFinite(dy) ? dy : 0;
      a[i] = x / Q; a[i + 1] = y / Q;
    }
    return a;
  }
  function pick(rng, dist) {
    if (!dist || typeof dist !== 'object') return undefined;
    let s = 0, lastKey = undefined;
    for (const k in dist) { if (!hasOwn.call(dist, k)) continue; const w = safeNum(dist[k]); if (Number.isFinite(w) && w > 0) { s += w; lastKey = k; } }
    if (!(s > 0)) return lastKey;
    let u = rng() * s;
    for (const k in dist) { if (!hasOwn.call(dist, k)) continue; const w = safeNum(dist[k]); if (Number.isFinite(w) && w > 0) { u -= w; if (u <= 0) return k; } }
    return lastKey;
  }

  // רסטר תפוסה של בניינים (תא 2.5 מ') – לא מציבים אובייקט בתוך בניין
  function occupancy(tile) {
    const C = 2.5, N = Math.ceil(1100 / C), off = 50, g = new Uint8Array(N * N);
    for (const b of Array.isArray(tile.b) ? tile.b : []) {
      if (!b || !b.r || !b.r[0]) continue;
      const p = decode(b.r[0]); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let i = 0; i < p.length; i += 2) { x0 = Math.min(x0, p[i]); x1 = Math.max(x1, p[i]); y0 = Math.min(y0, p[i + 1]); y1 = Math.max(y1, p[i + 1]); }
      const xs = [];
      for (let cy = Math.max(0, Math.floor((y0 + off) / C)); cy <= Math.min(N - 1, Math.floor((y1 + off) / C)); cy++) {   // מילוי בשורות סריקה
        const py = cy * C - off + C / 2; xs.length = 0;
        for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) { const yi = p[i + 1], yj = p[j + 1]; if ((yi > py) !== (yj > py)) xs.push((p[j] - p[i]) * (py - yi) / (yj - yi) + p[i]); }
        xs.sort((a, b) => a - b);
        for (let k = 0; k + 1 < xs.length; k += 2) {
          const ca = Math.max(0, Math.ceil((xs[k] + off) / C - 0.5)), cb = Math.min(N - 1, Math.floor((xs[k + 1] + off) / C - 0.5));
          for (let cx = ca; cx <= cb; cx++) g[cy * N + cx] = 1;
        }
      }
    }
    return (x, y) => { const cx = Math.floor((x + off) / C), cy = Math.floor((y + off) / C); return cx >= 0 && cy >= 0 && cx < N && cy < N && g[cy * N + cx] === 1; };
  }

  function junctionSet(roads) {   // צמתים: קודקוד שמופיע ביותר מדרך אחת (עיגול 0.5 מ')
    const m = new Map();
    roads.forEach((r, ri) => { for (let i = 0; i < r.p.length; i += 2) { const k = Math.round(r.p[i] * 2) + ',' + Math.round(r.p[i + 1] * 2); const s = m.get(k) || new Set(); s.add(ri); m.set(k, s); } });
    const J = new Set(); for (const [k, s] of m) if (s.size >= 2) J.add(k); return J;
  }

  function styleProbs(rules, cls, wx, wy, roadName) {
    const pMap = (rules && rules.p_style_given_road_class && rules.p_style_given_road_class.v) || {};
    const cKey = safeStr(cls);
    const srcProb = hasOwn.call(pMap, cKey) ? pMap[cKey] : (hasOwn.call(pMap, '2') ? pMap['2'] : {});
    const base = Object.assign({}, srcProb);
    const params = (rules && rules.params) || {};
    const R = Math.max(1, safeNum(rules && rules.proximity_m && rules.proximity_m.v) || 120); let observed = false;
    for (const o of (rules && Array.isArray(rules.observed_points) ? rules.observed_points : [])) {
      if (!o || typeof o !== 'object') continue;
      const d = Math.hypot(o.x - wx, o.y - wy); if (d > 4 * R || !hasOwn.call(base, o.cls)) continue;
      base[o.cls] += 2 * Math.exp(-d / R); if (d < 40) observed = true;
    }
    for (const k in base) if (!hasOwn.call(base, k) || !hasOwn.call(params, k)) delete base[k];
    let s = 0; for (const k in base) if (hasOwn.call(base, k)) { const bv = safeNum(base[k]); base[k] = Number.isFinite(bv) && bv > 0 ? bv : 0; s += base[k]; }
    for (const k in base) if (hasOwn.call(base, k)) base[k] /= s || 1;
    return { probs: base, observed };
  }

  function generateTile(tile, rules, opts) {
    opts = opts || {};
    const t0 = (typeof performance !== 'undefined' ? performance : Date).now();
    if (!tile || typeof tile !== 'object' || !Array.isArray(tile.o) || tile.o.length < 2 || !rules || typeof rules !== 'object') {
      const empty = { key: (tile && tile.k) || '', origin: [0, 0], prov: PROV, roads: [], kinds: {}, total: 0, ms: 0 };
      for (const k of KINDS) empty.kinds[k] = { n: 0, data: new Float32Array(0) };
      return empty;
    }
    const key = tile.k || '', ox = Number.isFinite(tile.o[0]) ? tile.o[0] : 0, oy = Number.isFinite(tile.o[1]) ? tile.o[1] : 0;
    const roads = (Array.isArray(tile.rd) ? tile.rd : []).map(r => { const rc = r ? safeNum(r.c) : 2; return { n: safeStr(r && r.n), c: Number.isFinite(rc) ? rc : 2, p: decode(r && r.r) }; });
    const occ = occupancy(tile), J = junctionSet(roads);
    // אספלט מצויר: נקודה בתוך חצי הרוחב של דרך כלשהי באריח (רשת 20 מ'). פנס שנופל שם נדחף למדרכה או לא מוצב
    const AG = 20, agrid = new Map();
    roads.forEach(r => { const hw = hasOwn.call(HALF_W, r.c) ? HALF_W[r.c] : 4.5; for (let i = 0; i + 3 < r.p.length; i += 2) { const ax = r.p[i], ay = r.p[i + 1], bx = r.p[i + 2], by = r.p[i + 3];
      const x0 = Math.floor((Math.min(ax, bx) - hw) / AG), x1 = Math.floor((Math.max(ax, bx) + hw) / AG), y0 = Math.floor((Math.min(ay, by) - hw) / AG), y1 = Math.floor((Math.max(ay, by) + hw) / AG);
      for (let gx = x0; gx <= x1; gx++) for (let gy = y0; gy <= y1; gy++) { const k = gx + ',' + gy; if (!agrid.has(k)) agrid.set(k, []); agrid.get(k).push([ax, ay, bx, by, hw]); } } });
    const onAsphalt = (x, y) => { const L = agrid.get(Math.floor(x / AG) + ',' + Math.floor(y / AG)); if (!L) return false;
      for (const [ax, ay, bx, by, hw] of L) { const dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-9; let t = ((x - ax) * dx + (y - ay) * dy) / l2; t = t < 0 ? 0 : t > 1 ? 1 : t; const qx = ax + dx * t - x, qy = ay + dy * t - y; if (qx * qx + qy * qy < (hw + 0.1) * (hw + 0.1)) return true; }
      return false; };
    const isJ = (x, y) => J.has(Math.round(x * 2) + ',' + Math.round(y * 2));
    const out = { key, origin: [ox, oy], prov: PROV, roads: [], kinds: {} };
    const buf = {}; KINDS.forEach(k => buf[k] = []);
    const push = (k, x, y, rot, sc, ri, extra) => {
      if (!k || !buf[k]) return;
      if (!hasOwn.call(buf, k) || !Number.isFinite(x) || !Number.isFinite(y)) return;
      if (x < -20 || y < -20 || x > 1020 || y > 1020) return;
      buf[k].push(x, y, Number.isFinite(rot) ? rot : 0, Number.isFinite(sc) ? sc : 1, ri, Number.isFinite(extra) ? extra : 0);
    };
    roads.forEach((r, ri) => {
      const n = r.p.length / 2; if (n < 2) return;
      const seedKey = key + '|' + r.n + '|' + Math.round(r.p[0]) + ',' + Math.round(r.p[1]) + '|' + Math.round(r.p[2 * n - 2]) + ',' + Math.round(r.p[2 * n - 1]);
      const rng = mulberry32(fnv1a(seedKey));
      let L = 0; const seg = []; for (let i = 0; i < n - 1; i++) { const dx = r.p[2 * i + 2] - r.p[2 * i], dy = r.p[2 * i + 3] - r.p[2 * i + 1], l = Math.hypot(dx, dy); seg.push(l); L += l; }
      const mid = Math.floor((n - 1) / 2);
      const sp = styleProbs(rules, r.c, ox + r.p[2 * mid], oy + r.p[2 * mid + 1], r.n);
      const style = pick(rng, sp.probs);
      if (!style || !rules.params || !hasOwn.call(rules.params, style)) return;
      const P = rules.params[style], pri = (rules.classes && hasOwn.call(rules.classes, style) && rules.classes[style]) ? rules.classes[style].priors : null;
      if (!P) return;
      out.roads.push({ i: ri, n: r.n, c: r.c, len: Math.round(L), style, p: Math.round((sp.probs[style] || 0) * 100) / 100, seed: seedKey, basis: sp.observed ? 'תצפית ברחוב זה' : 'סגנון השכונה' });
      const hw = hasOwn.call(HALF_W, r.c) ? HALF_W[r.c] : 4.5;
      const at = (s) => { let acc = 0; for (let i = 0; i < seg.length; i++) { if (acc + seg[i] >= s || i === seg.length - 1) { const u = seg[i] ? Math.min(1, (s - acc) / seg[i]) : 0, x = r.p[2 * i] + (r.p[2 * i + 2] - r.p[2 * i]) * u, y = r.p[2 * i + 1] + (r.p[2 * i + 3] - r.p[2 * i + 1]) * u; const ang = Math.atan2(r.p[2 * i + 3] - r.p[2 * i + 1], r.p[2 * i + 2] - r.p[2 * i]); return [x, y, ang]; } acc += seg[i]; } };
      const side = (pt, off) => [pt[0] - Math.sin(pt[2]) * off, pt[1] + Math.cos(pt[2]) * off];   // off>0 = שמאל לכיוון הדרך
      const jStart = isJ(r.p[0], r.p[1]), jEnd = isJ(r.p[2 * n - 2], r.p[2 * n - 1]);
      const nearJ = s => (jStart && s < 10) || (jEnd && L - s < 10);
      // פנסים
      if (L > 12 && P.lamp_spacing_m && P.lamp_side && P.lamp_h_m) {
        const spc = Math.max(2, Math.max(1, (Number.isFinite(Number(P.lamp_spacing_m.v)) && Number(P.lamp_spacing_m.v) > 0 ? Number(P.lamp_spacing_m.v) : 28) * (r.c === 1 ? 1.3 : 1)));
        let k = 0;
        for (let s = rng() * spc * 0.6 + 4; s < L - 3; s += spc * (0.9 + 0.2 * rng()), k++) {
          const pt = at(s); let q;
          if (P.lamp_side.v === 'median' && r.c >= 3) q = [pt[0], pt[1]];
          else if (P.lamp_side.v === 'both') q = side(pt, (k % 2 ? 1 : -1) * (hw + 0.8));
          else q = side(pt, -(hw + 0.8));
          if (onAsphalt(q[0], q[1])) { const alt = [side(pt, -(hw + 0.8)), side(pt, hw + 0.8)].find(c => !onAsphalt(c[0], c[1])); if (!alt) continue; q = alt; }
          // 0.7.1: ליד גבול האריח אין לנו את כבישי האריח השכן (פנסים נפלו על שושנה דמארי/שד' הרצל בגבול 164/165/170) – לא מציבים ברצועת חצי-כביש מהגבול
          if (q[0] < EDGE_M || q[1] < EDGE_M || q[0] > 1000 - EDGE_M || q[1] > 1000 - EDGE_M) continue;
          if (occ(q[0], q[1])) continue;
          push(P.lamp_kind, q[0], q[1], pt[2], (Number(P.lamp_h_m.v) || 8) / 8, ri);
        }
      }
      // עצים
      if (pri && pri.tree && L > 10 && P.tree_spacing_m) {
        const td = {}; for (const kk in pri.tree) { if (!hasOwn.call(pri.tree, kk)) continue; const m = hasOwn.call(TREE_MAP, kk) ? TREE_MAP[kk] : null; if (m && pri.tree[kk] && Number.isFinite(pri.tree[kk].p)) td[m] = (td[m] || 0) + pri.tree[kk].p; }
        if (Object.keys(td).length > 0) {
          const pTree = Math.min(0.85, 0.25 + (Number(pri.tree._n_total) || 0) / Math.max(1, rules.classes[style].n_photos || 1) * 0.3);
          const spc = Math.max(2, Math.max(1, Number.isFinite(Number(P.tree_spacing_m.v)) && Number(P.tree_spacing_m.v) > 0 ? Number(P.tree_spacing_m.v) : 14));
          for (let s = rng() * spc + 3; s < L - 3; s += spc * (0.8 + 0.4 * rng())) {
            if (rng() > pTree || nearJ(s)) continue;
            const pt = at(s), sd = rng() < 0.5 ? 1 : -1, q = side(pt, sd * (hw + 2.2));
            if (occ(q[0], q[1])) continue;
            const kind = pick(rng, td);
            if (!kind) continue;
            push(kind, q[0], q[1], rng() * 6.283, 0.8 + 0.4 * rng(), ri);
          }
        }
      }
      // גדרות (מקטעים של 8 מ' – קנה מידה x = אורך)
      if (pri && pri.fence && r.c <= 2 && L > 16 && P.fence_setback_m) {
        const fd = {}; FENCE_KINDS.forEach(f => { if (pri.fence[f] && f !== 'rail_red_median' && Number.isFinite(pri.fence[f].p)) fd[f] = pri.fence[f].p; });
        if (Object.keys(fd).length > 0) {
          const setb = Math.max(2.5, Number.isFinite(P.fence_setback_m.v) ? P.fence_setback_m.v : 2.5);
          for (const sd of [1, -1]) for (let s = 6; s < L - 6; s += 8) {
            if (nearJ(s) || rng() < 0.35) continue;
            const pt = at(s + 4), q = side(pt, sd * (hw + setb)); if (occ(q[0], q[1])) continue;
            const fIdx = FENCE_KINDS.indexOf(pick(rng, fd));
            if (fIdx >= 0) push('fence', q[0], q[1], pt[2], 8, ri, fIdx);
          }
        }
      }
      if (style === 'שדרה עירונית ותיקה' && r.c >= 3 && L > 20)   // מעקה אדום על אי התנועה – נצפה ב-018/019
        for (let s = 10; s < L - 10; s += 8) { const pt = at(s + 4); push('fence', pt[0], pt[1], pt[2], 8, ri, FENCE_KINDS.indexOf('rail_red_median')); }
      // שלטי שם רחוב בצמתים (סגנון 015: כחול, מסגרת לבנה, עברית למעלה/אנגלית למטה, עמוד לבן מעוטר)
      if (r.n && r.c >= 2) {
        for (const [isj, s, dir] of [[jStart, 2.5, 1], [jEnd, L - 2.5, -1]]) {
          if (!isj || L < 8) continue;
          const pt = at(s), q = side(pt, dir * (hw + 1.0)); if (occ(q[0], q[1])) continue;
          const sMap = rules.sign_style_by_class && rules.sign_style_by_class.v;
          let ss = (sMap && hasOwn.call(sMap, style)) ? sMap[style] : 'new_blue', bestD = 120;
          for (const o of rules.observed_signs || []) { if (!o || typeof o !== 'object') continue; const d = Math.hypot(o.x - ox - q[0], o.y - oy - q[1]); if (d < bestD) { bestD = d; ss = o.style; } }   // סגנון לפי קטע: שלט שנצפה קרוב קובע
          push('street_sign', q[0], q[1], pt[2] + Math.PI / 2, 1, ri, ss === 'old_white' ? 1 : 0);   // extra: 0 = כחול חדש (015), 1 = לבן ישן (032)
        }
      }
      // מעברי חצייה (פסים ~0.5 מ', לפי 028) + אריחים מישושיים בשני הצדדים (035)
      if (r.c >= 2) for (const [isj, s0, dir] of [[jStart, 0, 1], [jEnd, L, -1]]) {
        if (!isj || L < 16 || rng() > 0.55) continue;
        const pt = at(s0 + dir * 6), nx = -Math.sin(pt[2]), ny = Math.cos(pt[2]);
        for (let w = -hw + 0.6; w <= hw - 0.4; w += 1.0) push('crosswalk', pt[0] + nx * w, pt[1] + ny * w, pt[2], 1, ri);
        for (const sd of [1, -1]) { const q = [pt[0] + nx * sd * (hw + 0.9), pt[1] + ny * sd * (hw + 0.9)]; if (!occ(q[0], q[1])) push('tactile', q[0], q[1], pt[2], 1, ri); }
      }
      // צביעת שפה אדום-לבן ליד צמתים (כלל נלמד: p_near)
      const cr = Array.isArray(rules.rules) ? rules.rules.find(x => x && x.id === 'curb_rw_near_junction') : null;
      if (cr && cr.gen_param && Number.isFinite(cr.gen_param.paint_within_m) && r.c >= 2) {
        const W = Math.max(0, cr.gen_param.paint_within_m);
        for (const [isj, s0, dir] of [[jStart, 0, 1], [jEnd, L, -1]]) {
          if (!isj || rng() > cr.p_near || L < W + 4) continue;
          for (let d = 4, k = 0; d < W + 4; d += 1.5, k++) { const pt = at(s0 + dir * d); for (const sd of [1, -1]) { const q = side(pt, sd * hw); push('curb_paint', q[0], q[1], pt[2], 1.5, ri, k % 2); } }
        }
      }
    });
    // חזיתות: מזגנים, מרפסות, חזית מסחרית מוארת – זרע לפי מזהה בניין (OSM)
    const grid = new Map(), G = 20;   // רשת דרכים ראשיות (סוג ≥3) לזיהוי חזית מסחרית
    roads.forEach(r => { if (r.c < 3) return; for (let i = 0; i < r.p.length; i += 2) { const k = Math.floor(r.p[i] / G) + ',' + Math.floor(r.p[i + 1] / G); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(r.p[i], r.p[i + 1]); } });
    const nearMain = (x, y) => { let best = 1e9; const cx = Math.floor(x / G), cy = Math.floor(y / G); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const L = grid.get((cx + a) + ',' + (cy + b)); if (L) for (let i = 0; i < L.length; i += 2) best = Math.min(best, Math.hypot(L[i] - x, L[i + 1] - y)); } return best; };
    (Array.isArray(tile.b) ? tile.b : []).forEach((b, bi) => {
      if (!b || !b.r || !b.r[0] || opts.noFacades) return;
      const p = decode(b.r[0]);
      if (p.length < 6) return;
      const f = Number.isFinite(b.f) && b.f > 0 ? b.f : 1;
      const H = (Number.isFinite(b.h) && b.h > 0 ? b.h : f * 3 * Q) / Q;
      const fh = H / Math.max(1, f), rng = mulberry32(fnv1a(b.i || (key + bi)));
      let ccw = 0; for (let i = 0, j = p.length - 2; i < p.length; j = i, i += 2) ccw += p[j] * p[i + 1] - p[i] * p[j + 1];
      const out_ = ccw > 0 ? 1 : -1, ref = -1 - bi;
      let nAC = 0, shop = false; const commercial = f >= 3 && b.t !== 'school' && b.t !== 'house' && b.t !== 'detached';
      let longest = -1, longL = 0;
      for (let i = 0; i < p.length; i += 2) { const j = (i + 2) % p.length, L = Math.hypot(p[j] - p[i], p[j + 1] - p[i + 1]); if (L > longL) { longL = L; longest = i; } }
      for (let i = 0; i < p.length; i += 2) {
        const j = (i + 2) % p.length, x0 = p[i], y0 = p[i + 1], dx = p[j] - x0, dy = p[j + 1] - y0, L = Math.hypot(dx, dy);
        if (L < 4) continue;
        const ang = Math.atan2(dy, dx), nx = out_ * dy / L, ny = -out_ * dx / L, mx = x0 + dx / 2, my = y0 + dy / 2;
        if (commercial && L > 7 && nearMain(mx + nx * 6, my + ny * 6) < 16) {   // קומת קרקע מסחרית מול שדרה
          shop = true; const n = Math.max(1, Math.floor(L / 6));
          for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, x = x0 + dx * t + nx * 0.12, y = y0 + dy * t + ny * 0.12;
            push('shopfront', x, y, ang, L / n * 0.9, ref, 0); push('shop_sign', x + nx * 0.1, y + ny * 0.1, ang, L / n * 0.8, ref, Math.floor(rng() * 6)); }
        }
        if (f >= 2) for (let fl = shop ? 1 : 0; fl < f && nAC < 40; fl++) {   // מזגנים
          if (rng() > Math.min(0.8, L / 14)) continue;
          const t = 0.15 + 0.7 * rng(); push('ac_unit', x0 + dx * t + nx * 0.3, y0 + dy * t + ny * 0.3, ang, 1, ref, fl * fh + 0.6 + rng() * 0.8); nAC++;
        }
        if (i === longest && f >= 3 && L > 8 && b.t !== 'school') for (let fl = 1; fl < f; fl++) {   // מרפסות על הקיר הארוך
          const nb = L > 16 ? 2 : 1;
          for (let k = 0; k < nb; k++) { const t = (k + 0.5) / nb; push('balcony', x0 + dx * t + nx * 0.7, y0 + dy * t + ny * 0.7, ang, 1, ref, fl * fh); }
        }
      }
    });
    let total = 0;
    for (const k of KINDS) { const a = buf[k]; out.kinds[k] = { n: a.length / 6, data: Float32Array.from(a) }; total += a.length / 6; }
    out.total = total;
    out.ms = Math.round(((typeof performance !== 'undefined' ? performance : Date).now() - t0) * 100) / 100;
    return out;
  }

  function digest(res) {   // טביעת אצבע לבדיקת דטרמיניזם
    let h = 0x811c9dc5;
    if (!res || !res.kinds || typeof res.kinds !== 'object') return (h >>> 0).toString(16);
    for (const k of KINDS) { const entry = res.kinds[k]; const d = entry && entry.data; if (!d) continue; for (let i = 0; i < d.length; i++) { h ^= Math.round(d[i] * 100) & 0xffffffff; h = Math.imul(h, 0x01000193); } }
    return (h >>> 0).toString(16);
  }

  const API = { generateTile, digest, KINDS, FENCE_KINDS, PROV, BASIS, fnv1a, mulberry32 };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else if (root) { try { if (!Object.isFrozen(root)) root.ESH_PROCGEN = API; } catch (_) {} }
})(typeof self !== 'undefined' ? self : this);
