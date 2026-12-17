/* 68-map-layers.js – שכבת יזם על המפה הדו־ממדית המלאה (מרחיב את window.YZMap של 64-map.js, לא משכתב אותו). 23.11.2026
 * הועבר ממפת היזם (twin/engine/map) מה שמתאים למפה שטוחה:
 *   🎨 טביעות בניינים מהאריחים הטעונים, צבע לפי גובה (אותו מדרג כמו שכבת "גובה" בעין הגדולה, 0–60+ מ').
 *   הקשה על בניין → כרטיס (קומות, גובה ±σ, טביעה, רחוב קרוב) · ⭐ סימון כנכס שלי · 👁 לראות בתלת־ממד · 📍 נקודה רגילה.
 *   ✏ שרטוט מגרש: פינות בהקשות, שטח במ"ר/דונם והיקף בזמן אמת. המצב המשותף הוא YZDev.D.pts (40-dev.js) –
 *      כל פינה עוברת ל-YZDev.addPoint (אותו אימות חיתוכים), ולכן המגרש מופיע מיד גם בתלת־ממד, ומגרש ששורטט בתלת־ממד מופיע כאן.
 *   🔍 חיפוש רחוב/בניין בשמות מהאריחים הטעונים (נרמול כמו במפת היזם: בלי ניקוד, "רח'", גרשיים), הדגשת הרחוב.
 *   ⭐ הנכסים שלי: כוכבים על המפה + רשימה (אותו מאגר G27.mine / localStorage w27.mine כמו במשחק).
 * המרות: סצנה → WGS84 דרך YZMap.sceneToLL (ITM + היסט הדגימה, itm.js). לכל אריח מחושבת פעם אחת העתקה אפינית
 *   סצנה → מרקטור (משיק במרכז האריח; שגיאה ≤0.1 פיקסל ≈ 2.5 ס"מ בזום 19 בתוך אריח של 1 ק"מ – נבדק ב-tools/test-map2d.js), כך שאלפי טביעות לא עוברות המרה מלאה.
 * שטח המגרש = נוסחת השרוך ברשת ישראל (מטרים של הסצנה), כמו ב-YZDev.stats(); סטיית קנה המידה של ITM באזור ~0.01% – זניחה.
 * ?maplayers=0 מכבה את המודול (המפה הבסיסית נשארת).
 */
(function () {
  'use strict';
  const TS = 256, IL = { E0: 100000, E1: 300000, N0: 350000, N1: 820000 };

  // ---------- חלק טהור (נבדק ב-node)
  const L = {};
  const MAX_LAT = 85.05112878;
  L.merc = (lat, lon) => { const la = Number.isFinite(lat) ? Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) : 0, lo = Number.isFinite(lon) ? lon : 0; const s = Math.sin(la * Math.PI / 180); return { X: (lo + 180) / 360, Y: 0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI) }; };
  L.unmerc = (X, Y) => { const x = Number.isFinite(X) ? X : 0.5, y = Number.isFinite(Y) ? Math.max(0, Math.min(1, Y)) : 0.5; return { lat: 180 / Math.PI * Math.atan(Math.sinh(Math.PI - 2 * Math.PI * y)), lon: x * 360 - 180 }; };
  const clampCoord = x => Math.max(-1e7, Math.min(1e7, x));
  L.shoelace = pts => {
    if (!Array.isArray(pts) || pts.length < 3) return 0;
    const v = [];
    for (const q of pts) if (q && Number.isFinite(q.x) && Number.isFinite(q.z)) v.push({ x: clampCoord(q.x), z: clampCoord(q.z) });
    if (v.length < 3) return 0;
    let a = 0; const n = v.length;
    for (let i = 0; i < n; i++) { const q = v[i], r = v[(i + 1) % n]; a += q.x * r.z - r.x * q.z; }
    return Math.abs(a / 2);
  };
  L.perimeter = (pts, closed = true) => {
    if (!Array.isArray(pts) || pts.length < 2) return 0;
    const v = [];
    for (const q of pts) if (q && Number.isFinite(q.x) && Number.isFinite(q.z)) v.push({ x: clampCoord(q.x), z: clampCoord(q.z) });
    if (v.length < 2) return 0;
    let p = 0; const n = v.length;
    for (let i = 0; i < (closed ? n : n - 1); i++) { const q = v[i], r = v[(i + 1) % n]; p += Math.hypot(r.x - q.x, r.z - q.z); }
    return p;
  };
  L.centroid = pts => {
    if (!Array.isArray(pts) || !pts.length) return null;
    let sx = 0, sz = 0, cnt = 0;
    for (const q of pts) if (q && Number.isFinite(q.x) && Number.isFinite(q.z)) { sx += q.x; sz += q.z; cnt++; }
    return cnt ? { x: sx / cnt, z: sz / cnt } : null;
  };
  /** העתקה אפינית סצנה(x,z) → מרקטור מנורמל [0..1], מ-3 נקודות סביב (x0,z0). toLL = (x,z) → {lat,lon} */
  L.affine = (toLL, x0, z0, d = 200) => {   // נגזרות מרכזיות (±d/2) – משיק במרכז האריח
    if (typeof toLL !== 'function' || !Number.isFinite(x0) || !Number.isFinite(z0) || !Number.isFinite(d) || d <= 0) return null;
    const h = d / 2, m = (x, z) => { try { const ll = toLL(x, z); return (ll && Number.isFinite(ll.lat) && Number.isFinite(ll.lon)) ? L.merc(ll.lat, ll.lon) : null; } catch (_) { return null; } };
    const P = m(x0, z0), xa = m(x0 - h, z0), xb = m(x0 + h, z0), za = m(x0, z0 - h), zb = m(x0, z0 + h); if (!P || !xa || !xb || !za || !zb) return null;
    return { x0, z0, X0: P.X, Y0: P.Y, Xx: (xb.X - xa.X) / d, Yx: (xb.Y - xa.Y) / d, Xz: (zb.X - za.X) / d, Yz: (zb.Y - za.Y) / d };
  };
  L.apply = (A, x, z) => {
    if (!A || !Number.isFinite(A.x0) || !Number.isFinite(A.z0) || !Number.isFinite(A.X0) || !Number.isFinite(A.Y0) || !Number.isFinite(A.Xx) || !Number.isFinite(A.Xz) || !Number.isFinite(A.Yx) || !Number.isFinite(A.Yz)) return { X: 0.5, Y: 0.5 };
    const dx = (Number.isFinite(x) ? x : 0) - A.x0, dz = (Number.isFinite(z) ? z : 0) - A.z0;
    return { X: A.X0 + dx * A.Xx + dz * A.Xz, Y: A.Y0 + dx * A.Yx + dz * A.Yz };
  };
  /** מטרים לפיקסל במרקטור בזום z */
  L.mpp = (lat, z) => { const la = Number.isFinite(lat) ? Math.max(-MAX_LAT, Math.min(MAX_LAT, lat)) : 0, zz = Number.isFinite(z) ? Math.max(-20, Math.min(30, z)) : 0; return 156543.03392 * Math.cos(la * Math.PI / 180) / 2 ** zz; };
  // מדרג גובה – זהה ל-ramp של 40-dev.js (שכבת "גובה", 0–60 מ'), ב-8 דליים כדי לצייר מעט מסלולים
  const STOPS = [[0.18, 0.42, 0.85], [0.2, 0.75, 0.6], [0.98, 0.83, 0.3], [0.93, 0.36, 0.25]], NB = 8, HMAX = 60;
  L.bucket = h => { const v = Number.isFinite(h) && h > 0 ? h : 0; return Math.max(0, Math.min(NB - 1, Math.floor(v / HMAX * NB))); };
  L.bucketColor = i => { const ii = Number.isFinite(i) ? Math.max(0, Math.min(NB - 1, i)) : 0; const t = (ii + 0.5) / NB, f = t * 3, k = Math.max(0, Math.min(2, Math.floor(f))), u = f - k, c = [0, 1, 2].map(j => Math.round(255 * (STOPS[k][j] + (STOPS[k + 1][j] - STOPS[k][j]) * u))); return `rgb(${c[0]},${c[1]},${c[2]})`; };
  L.norm = s => (s == null || typeof s === 'symbol' ? '' : String(s)).replace(/[֑-ׇ]/g, '').replace(/["'`״׳]/g, '').replace(/[-–־_.,()]/g, ' ').replace(/^(רח|רחוב|שד|שדרות)\s+/, '').replace(/\s+/g, ' ').trim().toLowerCase();
  L.pip = (p, n, x, z) => { if (!p || !Number.isInteger(n) || n < 3 || typeof p.length !== 'number' || p.length < n * 2 || !Number.isFinite(x) || !Number.isFinite(z)) return false; let c = false; for (let i = 0, j = n - 1; i < n; j = i++) { const ax = p[i * 2], az = p[i * 2 + 1], bx = p[j * 2], bz = p[j * 2 + 1]; if (!Number.isFinite(ax) || !Number.isFinite(az) || !Number.isFinite(bx) || !Number.isFinite(bz)) return false; if ((az > z) !== (bz > z) && x < (bx - ax) * (z - az) / (bz - az) + ax) c = !c; } return c; };
  /** אינדקס חיפוש מאריחים: רחובות (נקודה על הרחוב הקרובה למרכז) + בניינים עם שם */
  L.buildIndex = tiles => {
    const S = new Map(), out = [];
    if (!tiles || typeof tiles[Symbol.iterator] !== 'function') return out;
    for (const t of tiles) {
      if (!t) continue;
      for (const r of t.roads || []) { if (!r || !r.name || !r.p) continue; const o = S.get(r.name) || { sx: 0, sz: 0, w: 0, pts: [] };
        for (let i = 0; i + 1 < r.p.length; i += 2) { const rx = r.p[i], rz = r.p[i + 1]; if (!Number.isFinite(rx) || !Number.isFinite(rz)) continue; o.sx += rx; o.sz += rz; o.w++; o.pts.push(rx, rz); } S.set(r.name, o); }
      for (const b of t.blds || []) if (b && b.name && Number.isFinite(b.cx) && Number.isFinite(b.cz)) out.push({ kind: 'bld', name: b.name, key: L.norm(b.name), x: b.cx, z: b.cz, id: b.id });
    }
    for (const [nm, o] of S) { if (!o.w) continue; const cx = o.sx / o.w, cz = o.sz / o.w; let bx = cx, bz = cz, bd = Infinity;
      for (let i = 0; i < o.pts.length; i += 2) { const d = (o.pts[i] - cx) ** 2 + (o.pts[i + 1] - cz) ** 2; if (d < bd) { bd = d; bx = o.pts[i]; bz = o.pts[i + 1]; } }
      if (Number.isFinite(bx) && Number.isFinite(bz)) out.push({ kind: 'street', name: nm, key: L.norm(nm), x: bx, z: bz }); }
    return out;
  };
  L.search = (idx, q, max = 8) => {
    if (!Array.isArray(idx)) return [];
    const lim = Number.isFinite(max) ? Math.max(0, Math.floor(max)) : 8;
    if (lim === 0) return [];
    const nq = L.norm(q); if (nq.length < 2) return []; const w = nq.split(' '), r = [];
    for (const e of idx) if (e && typeof e.key === 'string' && w.every(x => e.key.includes(x))) r.push([e.key === nq ? 0 : e.key.startsWith(nq) ? 1 : 2, e.kind === 'street' ? 0 : 1, typeof e.name === 'string' ? e.name.length : 0, e]);
    r.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]); return r.slice(0, lim).map(x => x[3]);
  };
  L.inIL = s => !!s && Number.isFinite(s.trueE) && Number.isFinite(s.trueN) && s.trueE > IL.E0 && s.trueE < IL.E1 && s.trueN > IL.N0 && s.trueN < IL.N1;

  let _browserS = null;
  Object.defineProperty(L, 'S', { get: () => _browserS, enumerable: true });
  Object.freeze(L);
  if (typeof module !== 'undefined' && module && module.exports) module.exports = L;
  if (typeof window !== 'undefined') try { window.YZMapLayers = L; } catch (_) {}
  if (typeof YZW === 'undefined' || typeof document === 'undefined') return;
  let mapSearch = '';
  try { mapSearch = (typeof location !== 'undefined' && location && typeof location.search === 'string') ? location.search : ''; } catch (_) { mapSearch = ''; }
  if (/[?&](map|maplayers)=0\b/.test(mapSearch)) return;

  // ---------- חלק דפדפן
  const fmt = (v, d = 0) => Number(v).toLocaleString('he-IL', { maximumFractionDigits: d, minimumFractionDigits: d });
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const TYPE_HE = { apartments: 'בניין דירות', residential: 'מגורים', house: 'בית', detached: 'בית צמוד קרקע', semidetached_house: 'דו־משפחתי', commercial: 'מסחרי', retail: 'קמעונאות', industrial: 'תעשייה', warehouse: 'מחסן', school: 'בית ספר', kindergarten: 'גן ילדים', university: 'אקדמיה', public: 'ציבורי', synagogue: 'בית כנסת', hospital: 'בית חולים', office: 'משרדים', construction: 'בבנייה', hotel: 'מלון' };
  let W = null, M = null, ui = null, origClose = null;
  const timers = new Set();
  function later(fn, ms) { const id = setTimeout(() => { timers.delete(id); if (W && M) fn(); }, ms); timers.add(id); return id; }
  const S = { heights: (() => { try { return localStorage.getItem('yz.map.heights') !== '0'; } catch (e) { return true; } })(), sel: null, street: null, idx: null, idxN: -1, panel: '', drawSig: '' };
  const proj = new WeakMap();   // אריח → { A, polys }
  const dev = () => window.YZDev && window.YZDev.D ? window.YZDev : null;
  const G = () => W && W.G27;

  function tileProj(t) {
    if (!t || !M || typeof M.sceneToLL !== 'function') return null;
    let P = proj.get(t); if (P && P.n === (t.blds ? t.blds.length : 0)) return P;
    const b0 = t.blds && t.blds[0], x0 = t.cx != null ? t.cx : b0 ? b0.cx : 0, z0 = t.cz != null ? t.cz : b0 ? b0.cz : 0;
    const A = L.affine(M.sceneToLL, x0, z0); if (!A) return null;
    const polys = []; let X0 = 1, X1 = 0, Y0 = 1, Y1 = 0;
    for (const b of t.blds || []) { if (!b || !b.p || !Number.isInteger(b.n) || b.n < 3 || b.p.length < b.n * 2) continue; const q = new Float64Array(b.n * 2); let a0 = 1, a1 = 0, c0 = 1, c1 = 0;
      for (let i = 0; i < b.n; i++) { const m = L.apply(A, b.p[i * 2], b.p[i * 2 + 1]); q[i * 2] = m.X; q[i * 2 + 1] = m.Y; a0 = Math.min(a0, m.X); a1 = Math.max(a1, m.X); c0 = Math.min(c0, m.Y); c1 = Math.max(c1, m.Y); }
      polys.push({ b, q, a0, a1, c0, c1, k: L.bucket(b.h != null ? b.h : b.top - b.base) }); X0 = Math.min(X0, a0); X1 = Math.max(X1, a1); Y0 = Math.min(Y0, c0); Y1 = Math.max(Y1, c1); }
    P = { A, polys, X0, X1, Y0, Y1, n: polys.length }; proj.set(t, P); return P;
  }

  // ---------- ציור (נקרא מתוך draw של 64-map דרך M.layers)
  function layer(cx, V) {
    try {
    if (!W || !M || !cx || !V || !ui) return;
    const Sk = TS * 2 ** V.zi * V.sc, ox = V.w / 2 - V.cxp * V.sc, oy = V.h / 2 - V.cyp * V.sc;
    const vx0 = -ox / Sk, vx1 = (V.w - ox) / Sk, vy0 = -oy / Sk, vy1 = (V.h - oy) / Sk;
    const mineIds = new Set(G() && G().mine ? G().mine.keys() : []);
    const path = (q) => { cx.moveTo(q[0] * Sk + ox, q[1] * Sk + oy); for (let i = 2; i < q.length; i += 2) cx.lineTo(q[i] * Sk + ox, q[i + 1] * Sk + oy); cx.closePath(); };
    const showB = M.z >= 14 && W.data && W.data.tiles;
    let selP = null; const mineP = [];
    if (showB) {
      const buckets = S.heights ? Array.from({ length: NB }, () => []) : null;
      for (const t of W.data.tiles.values()) { if (!t.blds || !t.blds.length) continue; const P = tileProj(t); if (!P || P.X1 < vx0 || P.X0 > vx1 || P.Y1 < vy0 || P.Y0 > vy1) continue;
        for (const o of P.polys) { if (o.a1 < vx0 || o.a0 > vx1 || o.c1 < vy0 || o.c0 > vy1) continue;
          if (buckets) buckets[o.k].push(o.q); if (S.sel && o.b === S.sel) selP = o.q; if (mineIds.has(o.b.id)) mineP.push(o.q); } }
      if (buckets) { cx.globalAlpha = 0.72; for (let k = 0; k < NB; k++) { if (!buckets[k].length) continue; cx.beginPath(); for (const q of buckets[k]) path(q); cx.fillStyle = L.bucketColor(k); cx.fill(); }
        if (M.z >= 17) { cx.globalAlpha = 0.5; cx.lineWidth = 0.6; cx.strokeStyle = '#33415c'; cx.beginPath(); for (const B of buckets) for (const q of B) path(q); cx.stroke(); } cx.globalAlpha = 1; }
    }
    // רחוב מודגש
    if (S.street && W.data && W.data.tiles) { cx.strokeStyle = '#ff3d7f'; cx.globalAlpha = 0.85; cx.lineWidth = Math.max(4, Math.min(10, M.z - 10)); cx.lineCap = 'round'; cx.beginPath();
      for (const t of W.data.tiles.values()) { const P = t.roads && t.roads.length ? (proj.get(t) || tileProj(t)) : null; if (!P) continue;
        for (const r of t.roads) { if (r.name !== S.street || !r.p) continue; for (let i = 0; i + 1 < r.p.length; i += 2) { const m = L.apply(P.A, r.p[i], r.p[i + 1]); i ? cx.lineTo(m.X * Sk + ox, m.Y * Sk + oy) : cx.moveTo(m.X * Sk + ox, m.Y * Sk + oy); } } }
      cx.stroke(); cx.globalAlpha = 1; }
    // הנכסים שלי: מסגרת זהב + כוכב
    if (mineP.length) { cx.strokeStyle = '#ffc640'; cx.lineWidth = 3; cx.beginPath(); for (const q of mineP) path(q); cx.stroke(); }
    if (G() && G().mine) { cx.font = '17px system-ui'; cx.textAlign = 'center'; cx.textBaseline = 'middle';
      for (const o of G().mine.values()) { const ll = M.sceneToLL(o.cx, o.cz); if (!ll) continue; const p = V.toPx(ll.lat, ll.lon); if (p.x < -20 || p.y < -20 || p.x > V.w + 20 || p.y > V.h + 20) continue;
        cx.fillStyle = '#1b1300cc'; cx.beginPath(); cx.arc(p.x, p.y, 11, 0, 7); cx.fill(); cx.fillStyle = '#ffc640'; cx.fillText('⭐', p.x, p.y + 1); } }
    // בניין נבחר
    if (selP) { cx.fillStyle = '#ff9f1f88'; cx.strokeStyle = '#ff9f1f'; cx.lineWidth = 3; cx.beginPath(); path(selP); cx.fill(); cx.stroke(); }
    // מגרש (המצב המשותף עם התלת־ממד)
    const D = dev() && dev().D;
    if (D && D.pts.length) { const px = D.pts.map(q => { const ll = M.sceneToLL(q.x, q.z); return ll ? V.toPx(ll.lat, ll.lon) : null; }).filter(Boolean);
      cx.lineWidth = 3; cx.strokeStyle = '#ff3d7f'; cx.fillStyle = '#ff3d7f40'; cx.beginPath(); px.forEach((p, i) => i ? cx.lineTo(p.x, p.y) : cx.moveTo(p.x, p.y)); if (px.length > 2) { cx.closePath(); cx.fill(); } cx.stroke();
      for (const p of px) { cx.fillStyle = '#fff'; cx.strokeStyle = '#ff3d7f'; cx.lineWidth = 3; cx.beginPath(); cx.arc(p.x, p.y, 6, 0, 7); cx.fill(); cx.stroke(); }
      if (px.length > 2) { const c = L.centroid(px.map(p => ({ x: p.x, z: p.y }))), ly = Math.max(...px.map(p => p.y)) + 20, a = L.shoelace(D.pts), tx = fmt(a) + ' מ"ר';   // תווית מתחת למגרש – לא מתחת לסיכות
        cx.font = 'bold 13px system-ui'; cx.textAlign = 'center'; cx.textBaseline = 'middle'; const tw = cx.measureText(tx).width + 12;
        cx.fillStyle = '#0c1420e6'; cx.fillRect(c.x - tw / 2, ly - 11, tw, 22); cx.fillStyle = '#fff'; cx.fillText(tx, c.x, ly); } }
    // מקרא + סנכרון סרגל השרטוט (אם השרטוט שונה בתלת־ממד)
    ui.leg.style.display = showB && S.heights && !S.panel ? 'flex' : 'none';
    const sig = D ? (D.draw ? 1 : 0) + ':' + D.pts.length : ''; if (sig !== S.drawSig) { S.drawSig = sig; renderDraw(); }
    } catch (_) {}
  }

  // ---------- פאנלים בתחתית (אחד בכל פעם)
  function hidePk() { const pk = M.el && M.el.querySelector('.pk:not(.yzP)'); if (pk) pk.style.display = 'none'; M.pick = null; }
  function show(which, html) { S.panel = which; M.el.classList.toggle('yzPanel', !!which); ui.card.style.display = which === 'card' ? 'block' : 'none'; ui.draw.style.display = which === 'draw' ? 'block' : 'none';
    if (html != null) (which === 'draw' ? ui.draw : ui.card).innerHTML = html; if (which) hidePk(); M.dirty = true; }
  function hideCard() { if (S.panel === 'card') show(''); S.sel = null; M.dirty = true; }

  function buildingCard(b, ll) {
    S.sel = b; S.street = null; const g = G(), own = g && g.mine && g.mine.has(b.id), hgt = b.h != null ? b.h : b.top - b.base;
    const st = W.data.nearestStreet ? W.data.nearestStreet(b.cx, b.cz, 250) : '', est = b.conf == null || b.conf >= 2 || /[RNB]/.test(b.src || '');
    const typeLbl = Object.prototype.hasOwnProperty.call(TYPE_HE, b.type) ? TYPE_HE[b.type] : '';
    const realItm = (W && W.coords && typeof W.coords.toRealITM === 'function') ? W.coords.toRealITM(b.cx, b.cz) : null;
    const gmUrl = realItm && window.ITM && typeof window.ITM.govmapUrl === 'function' ? window.ITM.govmapUrl(realItm.E, realItm.N) : null;
    const gmBtn = gmUrl ? `<a class="btn" target="_blank" rel="noopener noreferrer" href="${esc(gmUrl)}">🗺 GovMap</a>` : '';
    show('card', `<div class="yzH">🏢 ${esc(b.name || typeLbl || 'בניין')}</div>
      <div class="yzK">${b.floors || '?'} קומות · גובה <b>${fmt(hgt, 0)}</b>${b.sigma ? ' ± ' + fmt(b.sigma, 0) : ''} מ' · טביעה ${fmt(b.area || 0)} מ"ר${est ? ' <span class="yzTag">משוער</span>' : ''}</div>
      ${st ? `<div class="yzK">ליד רחוב ${esc(st)}</div>` : ''}
      <div class="r"><button class="btn ${own ? 'on' : 'pri'}" id="yzLMine">${own ? '★ שלי ✓' : '⭐ סמן כשלי'}</button><button class="btn" id="yzL3d">👁 בתלת־ממד</button>${gmBtn}<button class="btn" id="yzLPt" aria-label="נקודה רגילה">📍</button><button class="btn" id="yzLX" aria-label="סגירה">✕</button></div>`);
    $('yzLX').onclick = hideCard;
    $('yzLPt').onclick = () => { hideCard(); M.choose(ll); };
    $('yzLMine').onclick = () => { if (g && g.toggleMine) { g.toggleMine(b); buildingCard(b, ll); } };
    $('yzL3d').onclick = () => { M.close(); if (window.YZChess && YZChess.seated && YZChess.leave) YZChess.leave(); if (g && g.S && g.S.inside) g.exitInterior(); W.player.selected = b; YZW.setMode('dev');
      later(() => { const d = dev(); if (d) { d.D.tx = b.cx; d.D.tz = b.cz; d.D.dist = Math.max(140, Math.min(400, Math.sqrt(b.area || 400) * 6)); } if (g && g.showCard) g.showCard(b); }, 60); };
  }
  const $ = id => document.getElementById(id);

  // ---------- שרטוט מגרש מהמפה (דרך YZDev – אותו אימות, אותו מצב, מסונכרן לתלת־ממד)
  function setPts(pts) { const d = dev(); if (!d) return; d.startDraw(); for (const p of pts) d.addPoint(p.x, p.z); }
  function refreshDevBar() { const d = dev(); if (d) d.setLayer(d.D.layer); }   // מרענן את סרגל העין הגדולה (renderBar) בלי לשנות שכבה
  function renderDraw() {
    const d = dev(); if (!d) return;
    const btn = ui.tools.querySelector('[data-t=draw]'); if (btn) btn.classList.toggle('on', !!d.D.draw);
    if (!d.D.draw) { if (S.panel === 'draw') show(''); return; }
    const p = d.D.pts, n = p.length, a = n > 2 ? L.shoelace(p) : 0;
    show('draw', `<div class="yzK">${n === 0 ? '✏ הקישו על פינות המגרש במפה (לפחות 3)' : n < 3 ? `✏ ${n} פינות · צריך לפחות 3` : `✏ ${n} פינות · שטח <b>${fmt(a)}</b> מ"ר (${fmt(a / 1000, 2)} דונם) · היקף ${fmt(L.perimeter(p))} מ'`}</div>
      <div class="r"><button class="btn pri" id="yzLDOk" ${n < 3 ? 'disabled' : ''}>✔ סיום</button><button class="btn" id="yzLDU" ${n ? '' : 'disabled'} aria-label="ביטול פינה אחרונה">↶</button><button class="btn" id="yzLDX" aria-label="ביטול השרטוט">✕</button></div>`);
    $('yzLDU').onclick = () => { const d2 = dev(); if (!d2) return; setPts(d2.D.pts.slice(0, -1)); M.dirty = true; };
    $('yzLDX').onclick = () => { const d2 = dev(); if (!d2) { show(''); return; } d2.startDraw(); d2.D.draw = false; refreshDevBar(); S.drawSig = ''; renderDraw(); M.dirty = true; };
    $('yzLDOk').onclick = () => { const d2 = dev(); if (d2 && d2.finish()) plotDone(); };
  }
  function plotDone() {
    const d = dev(); if (!d) return; const s = d.stats(), c = L.centroid(d.D.pts);
    show('card', `<div class="yzH">📐 מגרש משורטט</div><div class="yzK">שטח <b>${fmt(s.area)}</b> מ"ר (${fmt(s.area / 1000, 2)} דונם) · היקף ${fmt(s.per)} מ' · ${d.D.pts.length} פינות</div>
      <div class="yzK">מבנים בתוך המגרש: ${s.nb}${s.nb ? ` · טביעה ${fmt(s.foot)} מ"ר` : ''}<br><span class="yzTag">שרטוט ידני – לא חלקה רשומה</span></div>
      <div class="r"><button class="btn pri" id="yzLP3">👁 בתלת־ממד</button><button class="btn" id="yzLPX" aria-label="סגירה">✕</button></div>`);
    $('yzLPX').onclick = () => show('');
    $('yzLP3').onclick = () => { M.close(); if (window.YZChess && YZChess.seated && YZChess.leave) YZChess.leave(); const g = G(); if (g && g.S && g.S.inside) g.exitInterior(); YZW.setMode('dev'); later(() => { const d2 = dev(); if (!d2 || !d2.D || !d2.D.pts.length || !c) return; const D = d2.D, ext = Math.max(...D.pts.map(q => Math.hypot(q.x - c.x, q.z - c.z))); D.tx = c.x; D.tz = c.z; D.dist = Math.max(160, Math.min(1500, ext * 3.2)); d2.finish(); }, 60); };
  }
  function tapDraw(ll) {
    const d = dev(); if (!d) return;
    const s = M.llToSample(ll.lat, ll.lon); if (!L.inIL(s)) { YZW.notice('✏ שרטוט מגרש זמין רק בתחום ישראל (שם יש עולם תלת־ממד)', { kind: 'info', ms: 2200 }); return; }
    const p = W.coords.toScene(s.E, s.N); d.addPoint(p.x, p.z); M.dirty = true;
  }

  // ---------- הקשה
  function onTap(ll, px, py, dbl) {
    try {
      const d = dev(); if (d && d.D.draw) { tapDraw(ll); return true; }   // בשרטוט: כל הקשה = פינה (בלי זום כפול)
      if (dbl) return false;
      if (S.panel === 'card') show('');
      S.sel = null;
      if (M.z >= 15 && W.data && W.data.buildingAt) { const s = M.llToSample(ll.lat, ll.lon);
        if (L.inIL(s)) { const p = W.coords.toScene(s.E, s.N), pad = Math.min(6, 10 * L.mpp(ll.lat, M.z)), b = W.data.buildingAt(p.x, p.z, pad); if (b) { buildingCard(b, ll); return true; } } }
      M.dirty = true; return false;
    } catch (_) { return false; }
  }

  // ---------- חיפוש
  function getIdx() { if (!W || !W.data || !W.data.tiles) return []; const n = W.data.tiles.size; if (!S.idx || S.idxN !== n) { S.idx = L.buildIndex(W.data.tiles.values()); S.idxN = n; } return S.idx; }
  function goTo(x, z, zoom) { const ll = M.sceneToLL(x, z); if (!ll) return; M.lat = ll.lat; M.lon = ll.lon; M.z = Math.max(M.z, zoom); M.dirty = true; return ll; }
  function renderSearch() {
    const q = ui.q.value, res = L.search(getIdx(), q);
    ui.res.innerHTML = res.map((r, i) => `<button class="btn" data-i="${i}">${r.kind === 'street' ? '🛣' : '🏢'} ${esc(r.name)}</button>`).join('') || (L.norm(q).length > 1 ? '<div class="yzK">אין תוצאות באזור הטעון (החיפוש בשמות מ-OSM בתלת־ממד שנטען)</div>' : '');
    ui.res.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { const r = res[+b.dataset.i]; closeSearch();
      if (r.kind === 'street') { S.sel = null; S.street = r.name; goTo(r.x, r.z, 16.5); show(''); }
      else { S.street = null; const ll = goTo(r.x, r.z, 18), bb = W.data.buildingById ? W.data.buildingById(r.id) : null; if (bb && ll) buildingCard(bb, ll); } });
  }
  function closeSearch() { if (!ui) return; try { if (ui.srch && ui.srch.style) ui.srch.style.display = 'none'; } catch (_) {} try { const sb = ui.tools && ui.tools.querySelector('[data-t=srch]'); if (sb && sb.classList) sb.classList.remove('on'); } catch (_) {} try { if (ui.q && typeof ui.q.blur === 'function') ui.q.blur(); } catch (_) {} }

  // ---------- הנכסים שלי
  function mineList() {
    const g = G(), list = g && g.mine ? [...g.mine.values()].sort((a, b) => b.t - a.t) : [];
    show('card', `<div class="yzH">⭐ הנכסים שלי (${list.length})</div>` + (list.length ? `<div class="yzL">${list.map(o => `<button class="btn" data-id="${esc(o.id)}">${esc(o.name || o.street || 'בניין')} · ${o.floors || '?'} ק' · ${fmt(o.area || 0)} מ"ר</button>`).join('')}</div>`
      : '<div class="yzK">עוד אין. הקישו על בניין במפה ובחרו "⭐ סמן כשלי".</div>') + '<div class="r"><button class="btn" id="yzLMX" aria-label="סגירה">✕ סגירה</button></div>');
    $('yzLMX').onclick = () => show('');
    ui.card.querySelectorAll('[data-id]').forEach(bt => bt.onclick = () => { const o = g.mine.get(bt.dataset.id); if (!o) return; const ll = goTo(o.cx, o.cz, 18), b = W.data.buildingById ? W.data.buildingById(o.id) : null;
      if (b && ll) buildingCard(b, ll); else show(''); });
  }

  function build() {
    const oldCss = document.getElementById('yzMapLayersCss'); if (oldCss) oldCss.remove();
    const css = document.createElement('style'); css.id = 'yzMapLayersCss'; css.textContent = `
#yzMap .yzT{position:absolute;right:8px;top:calc(env(safe-area-inset-top) + 62px);display:flex;flex-direction:column;gap:6px}
#yzMap .yzT .btn{width:44px;height:44px;min-height:44px;padding:0;font-size:19px;box-shadow:0 2px 8px #0004}
#yzMap .yzS{position:absolute;top:calc(env(safe-area-inset-top) + 62px);right:60px;left:64px;max-width:420px;margin-inline-start:0;margin-inline-end:auto;display:none;direction:rtl;background:rgba(12,20,32,.95);border:1px solid #ffffff26;border-radius:14px;padding:6px;box-shadow:0 8px 24px #0008}
#yzMap .yzS input{font:inherit;font-size:16px;width:100%;box-sizing:border-box;min-height:44px;padding:8px 10px;border-radius:10px;border:1px solid #ffffff33;background:#0a111b;color:#eef3f8;user-select:text}
#yzMap .yzS .res,#yzMap .yzL{max-height:38vh;overflow:auto;display:flex;flex-direction:column;gap:4px;margin-top:4px}
#yzMap .yzS .res .btn,#yzMap .yzL .btn{min-height:40px;text-align:right;white-space:normal}
#yzMap .yzP .yzH{font-weight:700;font-size:14px;margin-bottom:4px}
#yzMap .yzP .yzK{font-size:12.5px;color:#cfd9e4;margin-bottom:6px;line-height:1.45}
#yzMap .yzP .r .btn,#yzMap .pk .r .btn{min-height:42px;min-width:42px}
#yzMap .tb .btn{min-height:42px;min-width:42px}
#yzMap.yzPanel .zm{top:calc(env(safe-area-inset-top) + 64px);bottom:auto}
#yzMap .yzP .r .btn:disabled{opacity:.45}
#yzMap .yzTag{font-size:10.5px;background:#ffffff1f;border-radius:6px;padding:1px 5px;color:#f6cf7f}
#yzMap .yzG{position:absolute;right:8px;bottom:calc(env(safe-area-inset-bottom) + 26px);display:none;align-items:center;gap:5px;font-size:10px;color:#222;background:#fffd;border-radius:6px;padding:1px 6px;direction:rtl}
#yzMap .yzG i{display:inline-block;width:70px;height:7px;border-radius:4px;background:linear-gradient(to left,${[0, 2, 5, 7].map(L.bucketColor).join(',')})}
`; document.head.appendChild(css);
    const el = M.el;
    const tools = document.createElement('div'); tools.className = 'yzT';
    tools.innerHTML = `<button class="btn ${S.heights ? 'on' : ''}" data-t="hgt" aria-label="צבע בניינים לפי גובה" title="צבע לפי גובה">🎨</button>` + (window.YZDev ? '<button class="btn" data-t="draw" aria-label="שרטוט מגרש" title="שרטוט מגרש">✏</button>' : '') +
      '<button class="btn" data-t="srch" aria-label="חיפוש רחוב" title="חיפוש רחוב">🔍</button><button class="btn" data-t="mine" aria-label="הנכסים שלי" title="הנכסים שלי">⭐</button>';
    const srch = document.createElement('div'); srch.className = 'yzS'; srch.innerHTML = '<input type="search" placeholder="רחוב או בניין…" aria-label="חיפוש רחוב או בניין" enterkeyhint="search"><div class="res"></div>';
    const card = document.createElement('div'); card.className = 'pk yzP'; card.setAttribute('aria-live', 'polite');
    const draw = document.createElement('div'); draw.className = 'pk yzP';
    const leg = document.createElement('div'); leg.className = 'yzG'; leg.innerHTML = '<span>גובה</span><span>0</span><i></i><span>60+ מ\'</span>';
    el.append(tools, srch, card, draw, leg);
    ui = { css, tools, srch, q: srch.querySelector('input'), res: srch.querySelector('.res'), card, draw, leg };
    // אירועי מצביע על הפאנלים לא יגיעו לקנבס (הם אחים שלו, לא ילדים) – אין צורך בעצירה
    tools.querySelector('[data-t=hgt]').onclick = e => { S.heights = !S.heights; e.currentTarget.classList.toggle('on', S.heights); try { localStorage.setItem('yz.map.heights', S.heights ? '1' : '0'); } catch (er) { /* */ } M.dirty = true; };
    const dr = tools.querySelector('[data-t=draw]'); if (dr) dr.onclick = () => { const d = dev(); if (!d) return; closeSearch(); S.sel = null;
      if (d.D.draw) { d.startDraw(); d.D.draw = false; refreshDevBar(); } else { d.startDraw(); if (M.z < 16) M.zoomAt(16, M.el.clientWidth / 2, M.el.clientHeight / 2); }
      S.drawSig = ''; M.dirty = true; };
    tools.querySelector('[data-t=srch]').onclick = e => { const open = srch.style.display !== 'block'; srch.style.display = open ? 'block' : 'none'; e.currentTarget.classList.toggle('on', open); if (open) { ui.q.focus(); renderSearch(); } };
    tools.querySelector('[data-t=mine]').onclick = () => { closeSearch(); if (S.panel === 'card' && ui.card.querySelector('#yzLMX')) show(''); else mineList(); };
    ui.q.addEventListener('input', renderSearch);
    ui.q.addEventListener('keydown', e => { if (e.key === 'Enter') { const b = ui.res.querySelector('[data-i]'); if (b) b.click(); } if (e.key === 'Escape') { e.stopPropagation(); closeSearch(); } });
  }

  function onEsc() {
    if (ui && ui.srch && ui.srch.style.display === 'block') { closeSearch(); return true; }
    if (S.panel === 'card') { hideCard(); return true; }
    return false;
  }

  const dispose = () => spec.dispose();
  const spec = {
    id: 'map-layers', name: 'מפה דו־ממדית: בניינים, מגרש, חיפוש, נכסים', dept: 'integration (ממפת היזם)', order: 68,
    requires: () => typeof window !== 'undefined' && !!window.YZMap,
    init(world) {
      if (!world) return;
      if (ui) dispose();
      W = world; M = typeof window !== 'undefined' ? window.YZMap : null; if (!M || !M.layers || !M.el) throw new Error('64-map.js בלי ווים (layers/onTap) – צריך את הגרסה המעודכנת');
      build(); M.layers.push(layer); M.onTap = onTap; M.onEsc = onEsc;
      origClose = M.close;
      M.close = () => {
        if (ui) { try { closeSearch(); } catch (_) {} try { hideCard(); } catch (_) {} }
        if (typeof origClose === 'function') { try { origClose(); } catch (_) {} }
      };
    },
    dispose() {
      for (const id of timers) try { clearTimeout(id); } catch (_) {}
      timers.clear();
      if (M) {
        if (origClose) { try { M.close = origClose; } catch (_) {} origClose = null; }
        try { const i = Array.isArray(M.layers) ? M.layers.indexOf(layer) : -1; if (i >= 0) M.layers.splice(i, 1); } catch (_) {}
        try { if (M.onTap === onTap) M.onTap = null; } catch (_) {}
        try { if (M.onEsc === onEsc) M.onEsc = null; } catch (_) {}
        try { if (M.el && M.el.classList) M.el.classList.remove('yzPanel'); } catch (_) {}
        try { M.dirty = true; } catch (_) {}
      }
      S.panel = ''; S.sel = null; S.street = null; S.drawSig = ''; S.idx = null; S.idxN = -1;
      if (ui) {
        ['tools', 'srch', 'card', 'draw', 'leg', 'css'].forEach(k => { try { if (ui[k] && ui[k].remove) ui[k].remove(); } catch (_) {} });
        ui = null;
      }
      W = null; M = null;
    },
  };
  try { YZW.register(spec); } catch (_) {}
  _browserS = S;
})();
