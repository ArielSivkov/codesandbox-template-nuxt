/* עדכון היופי ביום (מחלקת האינטגרציה, 23.11.2026 13:30) — לפי 12 תמונות שטח ביום (רחוב הארז / מועדון השחמט) (054–065).
 * קובץ אחד, ניתן להסרה: ?beautyday=0 מכבה את כל מה שכאן (וגם את מסלול היום ב-61-beauty).
 *  1) מועדון שחמט אשדוד: הבניין שסוגר את קצה רחוב הארז (w543568895, 26.7×12.5 מ') מקבל גובה קומה אחת (4.5 מ' — נגזר מ-061/063),
 *     ודגם מעליו: טיח לבן מחוספס, חלונות קטנים גבוהים עם סורגים, שלט גג כחול-לבן, מפלס מוגבה עם מעקה לבן ורמפה, גגון כניסה.
 *     זיהוי הבניין: [לא אומת בשטח] — נגזר מכך שהמועדון סוגר את קצה הרחוב בתמונות 064/062 ושהחניה בניצב מולו (061).
 *     המידות מהמחלקה למו"פ (rnd/plugin/inspired: גובה קיר 4.3 מ', מפלס 0.45 מ'); הטקסטורה פרוצדורלית בלבד — אין פיקסלים מהתמונות.
 *     3 קריאות ציור (קירות+שלט במרקם אחד, פרטים בצבעי קודקוד, מוטות מעקה) — רק כשהאריח טעון.
 *  2) עצי תוסף הקרקע בלילה: "הרמה" קלה (emissive) כדי שלא יהיו צלליות שחורות לגמרי מול פנסים (נמדד בסבב הלילה 032).
 * אין כאן שינוי מראה ללילה מלבד סעיף 2.
 */
(function () {
  'use strict';
  let _search = '';
  try { if (typeof location !== 'undefined' && typeof location.search === 'string') _search = location.search; } catch (e) { _search = ''; }
  const qs = new URLSearchParams(_search);
  const OFF = qs.get('beautyday') === '0';
  const _rawBdTree = qs.has('bd_tree') ? +qs.get('bd_tree') : 0.035;
  const WIN = typeof window !== 'undefined' ? window : {};
  const D = Object.assign({ club: !OFF && qs.get('club') !== '0', treeNight: OFF ? 0 : (Number.isFinite(_rawBdTree) ? Math.max(0, Math.min(2, _rawBdTree)) : 0.035) }, WIN.YZDay || {});
  try { WIN.YZDay = D; } catch (_) { /* frozen window */ }
  const CLUB_ID = 'w543568895', STREET_END = { x: -1500, z: 210 };   // קצה הארז (סצנה) — הצד של המועדון שפונה אליו = החזית
  // פלטה מדודה ונגזרת מצילום אריאל night-2026-11-30-4.jpg + קטלוג 001/002/003/045/061/063 (twin/integration/tools/haerez-look/measured_params.json)
  const CLUB_PALETTE = {
    plaster: '#DED6C6',       // טיח שמנת־לבן מחוספס (night-4: #6D604E, Lab [41.5, 2.1, 12.2] → נגזר ליום)
    plinth: '#C9B290',        // מסד בטון מוגבה בגוון בז׳־חם (night-4: #9D7D55, Lab [54.6, 7.0, 26.5])
    railing: '#F2F1EC',       // מעקה מתכת לבן (night-4: #998D76, ייחוס לבן)
    stairs: '#9E958A',        // מדרגות בטון (night-4: #3B3127)
    wingWall: '#DCD5C8',      // קיר צד מטויח למדרגות (night-4)
    canopy: '#2D3136',        // גגון כניסה כהה משופע (night-4: #171616)
    curbYellow: '#D6B44A',    // אבן שפה צהובה לאורך בסיס המסד (night-4: #7C6439, קטלוג 045)
    dumpster: '#46734B',      // מכל אשפה ירוק 1100 ליטר (night-4: #2D3121 → נגזר ליום)
    dumpsterLid: '#2A3F2B',   // מכסה כהה משופע למכל 1100 ליטר (night-4)
    acUnit: '#ECEEEB',        // יחידת מזגן חיצונית לבנה (night-2: #AAB5B8, קטלוג 061)
    plinthH: 0.92,            // גובה מסד מוגבה (נגזר מספירת 6–7 מדרגות ב-night-4 וקטלוג 001)
    stepsCount: 6,            // מספר מדרגות בכניסה (נספר ב-night-4)
    source: 'night-2026-11-30-4.jpg + catalog 001/002/003/045/061/063',
  };
  if (D.club) { try { WIN.YZ_BOVR = Object.assign(WIN.YZ_BOVR || {}, { [CLUB_ID]: { h: 4.6, f: 1, ty: 'block', note: 'מועדון שחמט אשדוד — קומה אחת על מסד מוגבה (נגזר מתמונות היום 061/063; הזיהוי לא אומת בשטח)' } }); } catch (_) { /* frozen window */ } }
  const clamp = (x, a, b) => !Number.isFinite(x) ? a : x < a ? a : x > b ? b : x;
  const S = { world: null, api: null, root: null, club: null, mats: [], timers: new Set(), hinted: false, gen: 0, PALETTE: CLUB_PALETTE };
  try { WIN.YZBeautyDay = S; } catch (_) {}
  // רמז לתוסף הבניינים (world.providers.buildingHints): מבנה ציבור, קומה אחת, טיח, גג שטוח — בלי גג רעפים/גינה/מרפסות של "וילה"
  const CLUB_HINT = Object.freeze({ ty: 'public', floors: 1, h: 4.6, m: 'plaster', rs: 'flat', gf: 0, src: 'beautyday (תמונות 061/063)', conf: 0.5 });
  function hookHints(world) {
    if (!D.club || !world || !world.providers || S.hinted) return false;
    const prev = world.providers.buildingHints;
    try {
      world.providers.buildingHints = (id, b, tk) => S.world && id === CLUB_ID ? CLUB_HINT : !prev ? null : typeof prev === 'function' ? prev(id, b, tk) : prev instanceof Map || typeof prev.get === 'function' ? prev.get(id) : Object.prototype.hasOwnProperty.call(prev, id) ? prev[id] : null;
      S.hinted = true;
      return true;
    } catch (_) { return false; }
  }
  try { hookHints(WIN.YZW && WIN.YZW.world); } catch (e) { /* */ }

  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

  // ---------- מרקם אחד (אטלס 2048×640): חזית קדמית, חזית אחורית, צד, שלט
  const PPM = 40;   // פיקסלים למטר בחזית
  function atlas(L, D_, H) {
    if (typeof document === 'undefined' || typeof THREE === 'undefined') return { tex: null, fu: 1, bu: 1 };
    const c = document.createElement('canvas'); c.width = 2048; c.height = 640; const g = c.getContext && c.getContext('2d');
    if (!g) { const t = new THREE.CanvasTexture(c); return { tex: t, fu: 1, bu: 1 }; }
    const R = rng(895);
    // טיח מחוספס בגוון שמנת־בז׳ מדוד מ-night-2026-11-30-4.jpg: אריח רעש 128² אחד (נוצר פעם אחת) שנמרח כתבנית — זול בטעינה
    const nz = document.createElement('canvas'); nz.width = nz.height = 128; { const q = nz.getContext && nz.getContext('2d'); if (q) { q.fillStyle = CLUB_PALETTE.plaster; q.fillRect(0, 0, 128, 128);
      for (let i = 0; i < 820; i++) { const a = (R() - 0.5) * 0.17; q.fillStyle = a > 0 ? `rgba(255,252,244,${a.toFixed(3)})` : `rgba(85,74,58,${(-a).toFixed(3)})`; const s = 1 + R() * 2.5; q.fillRect(R() * 128, R() * 128, s, s); } } }
    const pat = g.createPattern(nz, 'repeat') || CLUB_PALETTE.plaster;
    const plaster = (x, y, w, h) => { g.fillStyle = pat; g.fillRect(x, y, w, h);
      const gr = g.createLinearGradient(0, y + h * 0.80, 0, y + h); gr.addColorStop(0, 'rgba(110,98,80,0)'); gr.addColorStop(1, 'rgba(110,98,80,0.32)'); g.fillStyle = gr; g.fillRect(x, y + h * 0.80, w, h * 0.20); };   // לכלוך תחתון
    const win = (x, y, w, h) => { g.fillStyle = '#CFC7B8'; g.fillRect(x - 4, y - 4, w + 8, h + 8); g.fillStyle = '#252B31'; g.fillRect(x, y, w, h);
      g.fillStyle = 'rgba(140,160,180,0.28)'; g.fillRect(x, y, w, h * 0.34);
      g.strokeStyle = '#F0EFE9'; g.lineWidth = 2.4; for (let k = 1; k < 5; k++) { g.beginPath(); g.moveTo(x + w * k / 5, y); g.lineTo(x + w * k / 5, y + h); g.stroke(); }   // 4 סורגים אנכיים (night-4, 002)
      g.beginPath(); g.moveTo(x, y + h / 2); g.lineTo(x + w, y + h / 2); g.stroke();
      g.fillStyle = 'rgba(95,82,66,0.28)'; g.fillRect(x + w * 0.08, y + h + 3, w * 0.84, 11); };   // כתם ניקוז מתחת לאדן
    const strip = (y0, len, door) => { const wpx = Math.min(2048, Math.round(len * PPM)), hpx = 192; plaster(0, y0, wpx, hpx);
      const sx = wpx / (len * PPM), n = door ? 6 : 7, ww = 0.95 * PPM * sx, wh = 0.82 * PPM, top = y0 + (0.52 / H) * hpx;   // 6 חלונות בחזית (063), 7 בדופן/גב (061)
      for (let i = 0; i < n; i++) { const cx = (door ? 3.5 : 1.5) * PPM * sx + i * ((len - (door ? 4.9 : 3.0)) / Math.max(1, n - 1)) * PPM * sx; win(cx - ww / 2, top, ww, wh * (hpx / (H * PPM))); }
      if (door) { const dx = 0.85 * PPM * sx, dw = 1.25 * PPM * sx, dh = (2.15 / H) * hpx; const baseY = y0 + hpx - (CLUB_PALETTE.plinthH / H) * hpx;
        g.fillStyle = '#3A322B'; g.fillRect(dx, baseY - dh, dw, dh); g.fillStyle = '#231E1A'; g.fillRect(dx + dw * 0.48, baseY - dh, dw * 0.05, dh);
        // סמל עוגן אשדוד כחול ליד הכניסה (003/063)
        const ax = dx + dw + 0.72 * PPM * sx, ay = baseY - (1.45 / H) * hpx, ar = 0.28 * PPM * sx;
        g.fillStyle = '#1F4B8F'; g.beginPath(); g.arc(ax, ay, ar, 0, 7); g.fill();
        g.strokeStyle = '#F2F1EC'; g.lineWidth = 2.5; g.beginPath(); g.moveTo(ax, ay - ar * 0.55); g.lineTo(ax, ay + ar * 0.5); g.stroke();
        g.beginPath(); g.arc(ax, ay + ar * 0.1, ar * 0.45, 0.25, Math.PI - 0.25); g.stroke(); }
      return wpx; };
    const fw = strip(0, L, true), bw = strip(192, L, false);
    plaster(0, 384, 1024, 128); win(1024 * 0.42, 384 + (0.52 / H) * 128, 1024 * 0.95 / D_, 0.82 / H * 128);
    // שלט גג: לבן עם מסגרת כחולה, כיתוב "מועדון שחמט אשדוד" + 3 סמלים (002/063)
    g.fillStyle = '#F6F5F0'; g.fillRect(1024, 384, 1024, 256); g.fillStyle = '#1D4B94'; g.fillRect(1024, 384, 1024, 22); g.fillRect(1024, 618, 1024, 22);
    g.fillStyle = '#1D4B94'; g.font = 'bold 88px Heebo, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.fillText('מועדון שחמט אשדוד', 1495, 512);
    for (const [cx, col] of [[1975, '#1D4B94'], [1900, '#2E7D32'], [1825, '#C49A3A']]) { g.fillStyle = col; g.beginPath(); g.arc(cx, 512, 26, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true;
    return { tex: t, fu: fw / 2048, bu: bw / 2048 };
  }

  // ---------- גאומטריה ממוזגת
  function geo() { return { p: [], n: [], u: [], c: [] }; }
  function quad(G, a, b, c, d, nrm, uv, col) {   // a,b,c,d בכיוון נגד השעון במבט מבחוץ
    const P = [a, b, c, a, c, d], U = uv ? [uv[0], uv[1], uv[2], uv[0], uv[2], uv[3]] : null;
    for (let i = 0; i < 6; i++) { G.p.push(P[i][0], P[i][1], P[i][2]); G.n.push(nrm[0], nrm[1], nrm[2]); if (U) G.u.push(U[i][0], U[i][1]); if (col) G.c.push(col[0], col[1], col[2]); }
  }
  function boxG(G, x0, x1, y0, y1, z0, z1, col) {
    const v = (x, y, z) => [x, y, z];
    quad(G, v(x0, y0, z1), v(x1, y0, z1), v(x1, y1, z1), v(x0, y1, z1), [0, 0, 1], null, col);
    quad(G, v(x1, y0, z0), v(x0, y0, z0), v(x0, y1, z0), v(x1, y1, z0), [0, 0, -1], null, col);
    quad(G, v(x1, y0, z1), v(x1, y0, z0), v(x1, y1, z0), v(x1, y1, z1), [1, 0, 0], null, col);
    quad(G, v(x0, y0, z0), v(x0, y0, z1), v(x0, y1, z1), v(x0, y1, z0), [-1, 0, 0], null, col);
    quad(G, v(x0, y1, z1), v(x1, y1, z1), v(x1, y1, z0), v(x0, y1, z0), [0, 1, 0], null, col);
    quad(G, v(x0, y0, z0), v(x1, y0, z0), v(x1, y0, z1), v(x0, y0, z1), [0, -1, 0], null, col);
  }
  function mesh(G, mat) {
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(G.p, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(G.n, 3));
    if (G.u.length) bg.setAttribute('uv', new THREE.Float32BufferAttribute(G.u, 2)); if (G.c.length) bg.setAttribute('color', new THREE.Float32BufferAttribute(G.c, 3));
    bg.computeBoundingSphere(); const m = new THREE.Mesh(bg, mat); m.castShadow = m.receiveShadow = true; return m;
  }
  const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };   // צבעי קודקוד במרחב ליניארי (three ממיר מ-sRGB)

  function obb(b) {
    if (!b || !b.p || !Number.isInteger(b.n) || b.n < 3 || b.p.length < b.n * 2) return null;
    const p = b.p, n = b.n; let best = 0, bi = 0;
    for (let i = 0; i < n; i++) {
      if (!Number.isFinite(p[i * 2]) || !Number.isFinite(p[i * 2 + 1])) return null;
      const j = (i + 1) % n, l = Math.hypot(p[j * 2] - p[i * 2], p[j * 2 + 1] - p[i * 2 + 1]); if (l > best) { best = l; bi = i; }
    }
    if (!(best > 1e-6)) return null;
    const j = (bi + 1) % n, ux = (p[j * 2] - p[bi * 2]) / best, uz = (p[j * 2 + 1] - p[bi * 2 + 1]) / best, vx = -uz, vz = ux;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let i = 0; i < n; i++) { const a = p[i * 2] * ux + p[i * 2 + 1] * uz, c = p[i * 2] * vx + p[i * 2 + 1] * vz; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, c); b1 = Math.max(b1, c); }
    const ca = (a0 + a1) / 2, cb = (b0 + b1) / 2; return { cx: ca * ux + cb * vx, cz: ca * uz + cb * vz, ux, uz, vx, vz, L: a1 - a0, D: b1 - b0 };
  }

  function buildClub(b) {
    const o = obb(b); if (!o) return null;
    const pad = 0.18, L = o.L + 2 * pad, Dd = o.D + 2 * pad, H = 4.75, TH = CLUB_PALETTE.plinthH, TD = 1.65;
    // החזית = הצד הארוך שפונה לקצה הרחוב
    const s = ((STREET_END.x - o.cx) * o.vx + (STREET_END.z - o.cz) * o.vz) >= 0 ? 1 : -1;
    const nx = o.vx * s, nz = o.vz * s, rx = nz, rz = -nx;   // ימין של מי שעומד מול החזית
    const A = atlas(L, Dd, H), V = 192 / 640, base = b.base || 0;
    const W = geo(), K = geo();
    // קירות: z=0 חזית, z=-Dd אחור, x∈[0,L]
    quad(W, [0, 0, 0], [L, 0, 0], [L, H, 0], [0, H, 0], [0, 0, 1], [[0, 1 - V], [A.fu, 1 - V], [A.fu, 1], [0, 1]]);
    quad(W, [L, 0, -Dd], [0, 0, -Dd], [0, H, -Dd], [L, H, -Dd], [0, 0, -1], [[0, 1 - 2 * V], [A.bu, 1 - 2 * V], [A.bu, 1 - V], [0, 1 - V]]);
    const sv0 = 1 - 2 * V, sv1 = 1 - 2 * V - 128 / 640;
    quad(W, [L, 0, 0], [L, 0, -Dd], [L, H, -Dd], [L, H, 0], [1, 0, 0], [[0, sv1], [0.5, sv1], [0.5, sv0], [0, sv0]]);
    quad(W, [0, 0, -Dd], [0, 0, 0], [0, H, 0], [0, H, -Dd], [-1, 0, 0], [[0, sv1], [0.5, sv1], [0.5, sv0], [0, sv0]]);
    // שלט גג (דו-צדדי) ליד הקצה השמאלי, על עמודים
    const sw = 4.2, sh = 1.05, sx0 = 1.2, sy0 = H + 0.55, sz = -0.35, us = [[0.5, 0], [1, 0], [1, 1 - 2 * V], [0.5, 1 - 2 * V]];   // v קטן = תחתית האזור באטלס
    quad(W, [sx0, sy0, sz], [sx0 + sw, sy0, sz], [sx0 + sw, sy0 + sh, sz], [sx0, sy0 + sh, sz], [0, 0, 1], us);
    quad(W, [sx0 + sw, sy0, sz - 0.02], [sx0, sy0, sz - 0.02], [sx0, sy0 + sh, sz - 0.02], [sx0 + sw, sy0 + sh, sz - 0.02], [0, 0, -1], us);
    // פרטים מדודים מצילום night-2026-11-30-4.jpg + 001/061/063 (צבעי קודקוד — 0 קריאות ציור נוספות)
    const roof = lin('#9A958C'), cap = lin('#DDD6C7'), terr = lin(CLUB_PALETTE.plinth), rail = lin(CLUB_PALETTE.railing), grey = lin('#7E7B76'),
      curbY = lin(CLUB_PALETTE.curbYellow), ac = lin(CLUB_PALETTE.acUnit), acFan = lin('#2C3035'), canopy = lin(CLUB_PALETTE.canopy),
      stairsC = lin(CLUB_PALETTE.stairs), wingC = lin(CLUB_PALETTE.wingWall), binC = lin(CLUB_PALETTE.dumpster), binLid = lin(CLUB_PALETTE.dumpsterLid), wheelC = lin('#1C1E20');
    boxG(K, 0, L, H - 0.05, H + 0.02, -Dd, 0, roof);
    boxG(K, -0.08, L + 0.08, H, H + 0.24, -0.24, 0.06, cap); boxG(K, -0.08, L + 0.08, H, H + 0.24, -Dd - 0.06, -Dd + 0.24, cap);
    boxG(K, -0.08, 0.22, H, H + 0.24, -Dd, 0, cap); boxG(K, L - 0.22, L + 0.08, H, H + 0.24, -Dd, 0, cap);
    boxG(K, -0.02, L + 0.02, 0, 0.35, -Dd - 0.02, 0.03, grey);   // צוקל תחתון
    for (const dx of [0.35, sw - 0.35]) boxG(K, sx0 + dx - 0.04, sx0 + dx + 0.04, H, sy0 + 0.1, sz - 0.12, sz - 0.04, grey);
    // מזגנים על הגג ועל הדופן (קטלוג 061 + night-2)
    boxG(K, L * 0.62, L * 0.62 + 1.0, H, H + 0.6, -2.2, -1.5, ac); boxG(K, L * 0.3, L * 0.3 + 0.9, H, H + 0.55, -Dd + 1.2, -Dd + 1.9, ac);
    for (const ax of [L * 0.34, L * 0.78]) { boxG(K, ax, ax + 0.82, TH + 1.65, TH + 2.22, 0, 0.34, ac); boxG(K, ax + 0.10, ax + 0.50, TH + 1.74, TH + 2.13, 0.33, 0.36, acFan); }
    // מסד בטון מוגבה (0.92 מ' — 6 מדרגות, night-4) + פס אבן שפה צהוב לאורך הבסיס (night-4, 045)
    boxG(K, 0, L, 0, TH, 0, TD, terr);
    boxG(K, 0.3, L, 0, 0.15, TD, TD + 0.22, curbY);
    // 6 מדרגות בטון אל הכניסה + קיר צד משופע משמאל למדרגות (night-4)
    const stX0 = 0.55, stX1 = 2.25, nSt = CLUB_PALETTE.stepsCount;
    for (let i = 0; i < nSt; i++) { const yTop = TH * (1 - i / nSt), z0 = TD + i * 0.32, z1 = z0 + 0.34;
      boxG(K, stX0, stX1, 0, yTop, z0, z1, stairsC); }
    for (let i = 0; i < 4; i++) { const f = i / 4, z0 = TD - 0.1 + f * 2.0, z1 = z0 + 0.52, hW = (TH + 0.85) * (1 - f * 0.42);
      boxG(K, stX0 - 0.22, stX0, 0, hW, z0, z1, wingC); }
    // גגון כניסה כהה משופע מעל פתח המועדון והמדרגות (night-4: #171616)
    boxG(K, 0.25, 2.75, TH + 2.42, TH + 2.54, 0, 1.55, canopy);
    boxG(K, 0.25, 2.75, TH + 2.28, TH + 2.42, 1.35, 2.05, canopy);
    // רמפה נגישה בניצב לחזית (063)
    const rampW = 1.5, rx0 = L * 0.56;
    for (let i = 0; i < 7; i++) { const z0 = TD + i * 0.86; boxG(K, rx0, rx0 + rampW, 0, TH * (1 - (i + 1) / 8), z0, z0 + 0.86, stairsC); }
    // מכל אשפה ירוק 1100 ליטר על 4 גלגלים צמוד לקיר המדרגות (נצפה ב-night-2026-11-30-4.jpg)
    const bx0 = stX0 - 1.52, bz0 = TD + 0.55;
    boxG(K, bx0, bx0 + 1.24, 0.16, 1.20, bz0, bz0 + 0.96, binC);
    boxG(K, bx0 - 0.03, bx0 + 1.27, 1.20, 1.34, bz0 - 0.03, bz0 + 0.99, binLid);
    for (const [wx, wz] of [[0.14, 0.14], [1.10, 0.14], [0.14, 0.82], [1.10, 0.82]]) boxG(K, bx0 + wx - 0.07, bx0 + wx + 0.07, 0, 0.16, bz0 + wz - 0.07, bz0 + wz + 0.07, wheelC);
    // מעקה מתכת לבן: מאחז עליון + תחתון + מוטות צפופים + עמודוני עיגון חיצוניים היורדים על פני המסד (חתימת night-4)
    const RH = 1.0, rlz = TD - 0.04, runs = [[stX1 + 0.05, rx0 - 0.05], [rx0 + rampW + 0.05, L - 0.12]];
    const bars = [];
    for (const [a, c] of runs) { if (c - a < 0.5) continue;
      boxG(K, a, c, TH + RH - 0.03, TH + RH + 0.03, rlz - 0.03, rlz + 0.03, rail);
      boxG(K, a, c, TH + 0.08, TH + 0.12, rlz - 0.025, rlz + 0.025, rail);
      for (let x = a; x <= c; x += 0.13) bars.push([x, TH + 0.10, TH + RH, rlz]);
      for (let x = a; x <= c; x += 2.0) boxG(K, x - 0.03, x + 0.03, TH - 0.42, TH + RH, TD - 0.01, TD + 0.06, rail);   // עמודי עיגון על חזית המסד
    }
    for (const xx of [rx0 - 0.05, rx0 + rampW + 0.05]) { boxG(K, xx - 0.03, xx + 0.03, TH * 0.15 + RH - 0.03, TH + RH + 0.03, TD, TD + 6.0, rail);
      for (let z = TD; z <= TD + 6.0; z += 1.2) boxG(K, xx - 0.025, xx + 0.025, 0, TH + RH, z, z + 0.05, rail); }
    const Bg = geo(); for (const [x, y0, y1, z] of bars) boxG(Bg, x - 0.012, x + 0.012, y0, y1, z - 0.012, z + 0.012, rail);
    const wm = new THREE.MeshLambertMaterial({ map: A.tex, side: THREE.FrontSide }), km = new THREE.MeshLambertMaterial({ vertexColors: true });
    wm.name = 'beautyday.club.walls'; km.name = 'beautyday.club.detail';
    // הארת פנס רחוב/חניה כפלית בלילה בלבד (albedo * uClubLamp; 0 ביום) — שומרת על ניגודיות גגון כהה, מכל ירוק, אבן שפה צהובה ומעקה לבן
    for (const m of [wm, km]) {
      const u = { value: new THREE.Vector3(0, 0, 0) }; if (!m.userData || typeof m.userData !== 'object') m.userData = {}; m.userData.uClubLamp = u;
      m.onBeforeCompile = sh => { sh.uniforms.uClubLamp = u;
        sh.fragmentShader = 'uniform vec3 uClubLamp;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * uClubLamp;\n#include <opaque_fragment>'); };
    }
    S.mats.push(wm, km);
    const g = new THREE.Group(); g.name = 'beautyday:chessclub'; g.add(mesh(W, wm)); g.add(mesh(K, km)); const bm = mesh(Bg, km); bm.castShadow = false; g.add(bm);
    const m4 = new THREE.Matrix4().makeBasis(new THREE.Vector3(rx, 0, rz), new THREE.Vector3(0, 1, 0), new THREE.Vector3(nx, 0, nz));
    m4.setPosition(o.cx + nx * (Dd / 2) - rx * (L / 2), base - 0.02, o.cz + nz * (Dd / 2) - rz * (L / 2));
    g.matrixAutoUpdate = false; g.matrix.copy(m4); g.matrixWorldNeedsUpdate = true;
    g.userData = { prov: 'מכויל לצילום אריאל night-2026-11-30-4.jpg + קטלוג 001/002/003/045/061/063 (מסד 0.92 מ׳, 6 מדרגות, גגון כהה, אבן שפה צהובה, מכל 1100 ל׳, עמודי מעקה; מידות משוערות)', building: b.id, L: +L.toFixed(1), D: +Dd.toFixed(1), palette: CLUB_PALETTE };
    return g;
  }
  function clearTimers() { for (const id of S.timers) { try { clearTimeout(id); } catch (_) {} } S.timers.clear(); }
  function tryClub(g) {
    if ((g != null && g !== S.gen) || !D.club || S.club || !S.world || !S.root || !S.world.data || typeof S.world.data.buildingById !== 'function') return;
    let b = null; try { b = S.world.data.buildingById(CLUB_ID); } catch (e) { b = null; }
    if (!b) return;
    try { S.club = buildClub(b); if (S.club) { S.root.add(S.club); S.api && S.api.emit && S.api.emit('beautyday-club', S.club.userData); } } catch (e) { freeClub(); console.warn('[beautyday] club', e); }
  }

  // ---------- עצי תוסף הקרקע בלילה + החזר אור פנסי רחוב על חזית המועדון בלילה (night-2026-11-30-4.jpg)
  function treeLift(world) {
    let ym = null, sun = null;
    try { ym = WIN.YZMAT; sun = world && world.sun; } catch (_) { return; }
    if (!sun) return;
    let el = NaN; try { el = sun.elevation; } catch (_) { return; }
    if (!Number.isFinite(el)) return; const night = clamp((2 - el) / 8, 0, 1);
    if (ym && typeof ym.get === 'function' && D.treeNight) {
    for (const slot of ['ground.trees', 'ground.impostors']) { let m = null; try { m = ym.get(slot); } catch (e) { m = null; } if (m && m.emissive && typeof m.emissive.setRGB === 'function') { try { m.emissive.setRGB(0.16, 0.15, 0.10).multiplyScalar(D.treeNight * night * 3.0); } catch (e) { /* */ } } }
    }
    // בלילה בלבד (0 ביום): הארת פנסי הרחוב הכפלית על חזית המועדון, המסד והמעקה (ag/haerez-look, מכויל ל-night-4)
    for (const m of (Array.isArray(S.mats) ? S.mats : [])) { const u = m && m.userData && m.userData.uClubLamp; if (!u || !u.value) continue;
      try { if (m.name === 'beautyday.club.walls') u.value.set(0.155, 0.136, 0.110).multiplyScalar(night); else if (m.name === 'beautyday.club.detail') u.value.set(0.165, 0.145, 0.116).multiplyScalar(night); } catch (_) {} }
  }

  if (typeof YZW !== 'undefined' && YZW && typeof YZW.register === 'function') { try { YZW.register({
    id: 'beautyday', name: 'עדכון היופי ביום: מועדון השחמט, עצים בלילה', dept: 'integration', order: 62,
    init(world, api) {
      freeClub(); clearTimers();
      if (!world || !api || typeof api.group !== 'function') return;
      S.gen++; const g = S.gen;
      S.world = world; S.api = api; S.root = api.group('beautyday'); if (hookHints(world) && api.emit) { try { api.emit('buildingHints', { src: 'beautyday' }); } catch (_) {} }
      if (api.on) api.on('env', () => { if (g === S.gen) treeLift(world); }); treeLift(world);
      if (D.club) { const later = () => { const tid = setTimeout(() => { S.timers.delete(tid); tryClub(g); }, 0); S.timers.add(tid); }; later(); if (api.eachTile) api.eachTile((t, kind) => { if (g !== S.gen) return; if (kind === 'add' && !S.club) later(); if (kind === 'remove' && S.club && world.data && typeof world.data.buildingById === 'function') { let cur = null; try { cur = world.data.buildingById(CLUB_ID); } catch (_) { cur = null; } if (!cur) freeClub(); } }); }
      try { WIN.YZBeautyDay = S; } catch (_) { /* frozen window */ }
    },
    update(dt, world) { if (!Number.isFinite(dt) || dt <= 0) return; if (S._t === undefined || !Number.isFinite(S._t)) S._t = 0; S._t += dt; if (S._t > 2) { S._t = 0; treeLift(world); } },
    dispose() { S.gen++; clearTimers(); freeClub(); if (S.root && S.root.parent && typeof S.root.parent.remove === 'function') { try { S.root.parent.remove(S.root); } catch (_) {} } S.world = null; S.api = null; S.root = null; S._t = 0; if (WIN.YZMAT && typeof WIN.YZMAT.get === 'function') for (const slot of ['ground.trees', 'ground.impostors']) { let m = null; try { m = WIN.YZMAT.get(slot); } catch (e) { m = null; } if (m && m.emissive && typeof m.emissive.setRGB === 'function') { try { m.emissive.setRGB(0, 0, 0); } catch (_) {} } } },
  }); } catch (_) {} }
  function freeClub() {
    if (S.club) {
      try { if (typeof S.club.traverse === 'function') S.club.traverse(o => { try { if (o && o.geometry && typeof o.geometry.dispose === 'function') o.geometry.dispose(); } catch (_) {} }); } catch (_) {}
      try { if (S.root && typeof S.root.remove === 'function') S.root.remove(S.club); } catch (_) {}
      S.club = null;
    }
    const mats = S.mats; S.mats = [];
    for (const m of mats) {
      try { if (m && m.map && typeof m.map.dispose === 'function') m.map.dispose(); } catch (_) {}
      try { if (m && typeof m.dispose === 'function') m.dispose(); } catch (_) {}
    }
  }
})();
