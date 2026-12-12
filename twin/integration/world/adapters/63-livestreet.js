/* רחוב חי ביום (מחלקת האינטגרציה, 24.11.2026) — רחוב הארז / מועדון השחמט / השיטה / האורן, לפי תמונות היום 055–063.
 * חריגה אחת מהקפאת היכולות (אריאל, 24.11 00:50). קובץ אחד, ניתן להסרה: ?livestreet=0 מכבה הכול.
 * חלקים (דגל לכל חלק, ?ls_<חלק>=0/1):
 *   walk   — מדרכות: מרצפות אדומות מלבניות בקשר חצי-לבנה, פס בהיר ליד אבן השפה, אבן שפה אפורה, כחול-לבן בחניית נכים, מכסי ביוב עגולים
 *   walls  — קירות גינה מטויחים בז' + גדר עץ כהה מעליהם + שערי שלבים כהים; משוכות ושיחים צפופים, בוגנוויליה אדומה על הקירות
 *   poles  — עמודי חשמל בטון + חוטים עיליים (שקע קטנרי) + חיבורי בתים
 *   bins   — פחי אשפה ירוקים על גלגלים
 *   cars   — רכבים חונים (דגמי CC0 של מחלקת כלי הרכב, BatchedMesh + LOD): לאורך המדרכה המזרחית של הארז ובחניית המועדון
 *   trees  — עצים לפי מין דרך מודול הצמחייה (זית, וושינגטוניה, תמר, פיקוס; מעט קרובים בתלת־ממד, כרטיסים זולים רחוק);
 *            לא בתוך מסדרון המצלמה של תנוחות הלילה (006/008/015/032)
 *   facade — חומר חזית לבניינים שבקובץ הנתונים (טיח לבן / אפור / בז' / אבן עם פס) · typo — מיפוי חומר לפי טיפולוגיה ברדיוס 450 מ' (כבוי: הוריד את ציון היום)
 *   bovr   — עקיפות בניינים מקובץ הנתונים 63-livestreet.data.js (הסתרה/גובה/טיפוס/חומר חזית) — כל רשומה עם סיבה ומספר תמונה
 *   people — הולכי רגל: מוודא שיש כמה אנשים על המדרכות ליד השחקן ביום (מודול הדמויות; דליל)
 * כל הגאומטריה פרוצדורלית; אין כאן פיקסלים מהתמונות. מיקומי קירות/עמודים/רכבים — משוערים לפי קווי הרחוב והבניינים (לא מדידה).
 */
(function () {
  'use strict';
  const qs = (() => { try { return new URLSearchParams(typeof location !== 'undefined' && location ? location.search : ''); } catch (e) { return { get: () => null, has: () => false }; } })();
  const OFF = qs.get('livestreet') === '0';
  const DEF = { walk: true, walls: true, poles: true, bins: true, cars: true, trees: true, bovr: true, facade: true, typo: false, people: true };
  const P = {}; for (const k in DEF) P[k] = !OFF && (qs.has('ls_' + k) ? qs.get('ls_' + k) !== '0' : DEF[k]);
  const WIN = typeof window !== 'undefined' ? window : {};
  const rawData = (WIN.YZ_LIVESTREET && typeof WIN.YZ_LIVESTREET === 'object') ? WIN.YZ_LIVESTREET : {};
  const DATA = Object.assign({ buildings: {}, trees: [], center: { E: 164750, N: 634161, r: 125 } }, rawData);
  if (!DATA.buildings || typeof DATA.buildings !== 'object') DATA.buildings = {};
  if (!Array.isArray(DATA.trees)) DATA.trees = [];
  if (!DATA.center || typeof DATA.center !== 'object') DATA.center = { E: 164750, N: 634161, r: 125 };
  const S = { world: null, api: null, root: null, built: false, fleet: null, mats: [], geos: [], insts: [], timers: [], stats: {}, vegDone: false, t: 0, gen: 0 };
  try { WIN.YZLiveStreet = S; } catch (_) { /* frozen window */ }

  // ---------- עקיפות בניינים (לפני פענוח האריחים): הסתרה / גובה / קומות דרך YZ_BOVR (תיקון BD1–BD3 ב-world.js)
  if (P.bovr) {
    try {
      if (!WIN.YZ_BOVR || typeof WIN.YZ_BOVR !== 'object' || Array.isArray(WIN.YZ_BOVR)) WIN.YZ_BOVR = {};
      const ov = WIN.YZ_BOVR;
      if (ov && !Object.isFrozen(ov)) {
        for (const id in DATA.buildings) { if (!Object.prototype.hasOwnProperty.call(DATA.buildings, id)) continue; const r = DATA.buildings[id]; if (!r || (!r.hide && !r.h) || (r.optIn && qs.get('ls_' + r.optIn) !== '1')) continue; if (ov[id] && !r.hide) continue;
          ov[id] = Object.assign({}, ov[id] || {}, r.hide ? { hide: 1 } : { h: r.h, f: r.floors, ty: r.ty }, { note: (r.tag || '') + ': ' + r.reason + ' (' + (r.photos || []).join(',') + ')' }); }
      }
    } catch (_) { /* frozen window/YZ_BOVR */ }
  }
  const MATS = { plaster: 0, stone: 1, concrete: 2, glass: 3, club_plaster: 4, grey_render: 5, beige_block: 6, stone_stripe: 7 };
  const hasOwn = (o, k) => !!o && Object.prototype.hasOwnProperty.call(o, k);
  function hookHints(world) {
    if (!(P.bovr || P.facade) || !world || !world.providers || S.hinted) return false; S.hinted = true;
    const prev = world.providers.buildingHints, C = DATA.center, T = DATA.typology;
    const look = (id, b, tk) => !prev ? null : typeof prev === 'function' ? prev(id, b, tk) : prev instanceof Map || typeof prev.get === 'function' ? prev.get(id) : (hasOwn(prev, id) ? prev[id] : null);
    const fn = (id, b, tk) => {
      const base = look(id, b, tk), r0 = P.bovr && hasOwn(DATA.buildings, id) ? DATA.buildings[id] : null, r = r0 && (!r0.optIn || qs.get('ls_' + r0.optIn) === '1') ? r0 : null;
      if (r) { const h = Object.assign({}, base || {}); if (r.ty) h.ty = r.ty; if (r.floors) h.floors = r.floors; if (r.h) h.h = r.h; if (r.rs) h.rs = r.rs; if (r.shop != null) h.gf = r.shop; if (r.m && P.facade && hasOwn(MATS, r.m)) h.m = MATS[r.m]; h.src = 'livestreet ' + (r.tag || '') + ' (' + (r.photos || []).join(',') + ')'; return h; }
      if (P.typo && T && b && world.coords && world.coords.toScene) { const c = world.coords.toScene(C.E, C.N); if (c && Math.hypot(b.cx - c.x, b.cz - c.z) < T.r) {
        const ty = world.G27 && world.G27.W && world.G27.W.tyOf ? world.G27.W.tyOf(b) : (b.floors >= 12 ? 'tower' : b.floors <= 2 ? 'villa' : 'block'); const pal = hasOwn(T, ty) ? T[ty] : null;
        if (pal && pal.length) { const idStr = (id != null && typeof id !== 'symbol') ? String(id) : ''; const s = (parseInt(idStr.replace(/\D/g, '').slice(-6), 10) || 0) % pal.length; if (hasOwn(MATS, pal[s])) return Object.assign({}, base || {}, { m: MATS[pal[s]], src: (base && base.src ? base.src + ' + ' : '') + 'livestreet ' + T.tag }); } } }
      return base;
    };
    try { world.providers.buildingHints = fn; return true; } catch (_) { return false; }
  }
  try { hookHints(WIN.YZW && WIN.YZW.world); } catch (e) { /* */ }

  // ---------- עזרים
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const hash = (x, z, k) => { let h = Math.imul((x * 73856093) ^ (z * 19349663) ^ (k * 83492791), 0x9E3779B1); h ^= h >>> 15; return (h >>> 0) / 4294967296; };
  const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
  function G() { return { p: [], n: [], c: [], u: [] }; }
  function tri(A, a, b, c, col, uv) { const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    let nx = e1[1] * e2[2] - e1[2] * e2[1], ny = e1[2] * e2[0] - e1[0] * e2[2], nz = e1[0] * e2[1] - e1[1] * e2[0]; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (ny < -0.5) { const t = b; b = c; c = t; nx = -nx; ny = -ny; nz = -nz; if (uv) uv = [uv[0], uv[2], uv[1]]; }   // משטחים אופקיים תמיד כלפי מעלה (שני צדי הרחוב)
    for (const [q, k] of [[a, 0], [b, 1], [c, 2]]) { A.p.push(q[0], q[1], q[2]); A.n.push(nx, ny, nz); A.c.push(col[0], col[1], col[2]); if (uv) A.u.push(uv[k][0], uv[k][1]); } }
  function quad(A, a, b, c, d, col, uv) { tri(A, a, b, c, col, uv && [uv[0], uv[1], uv[2]]); tri(A, a, c, d, col, uv && [uv[0], uv[2], uv[3]]); }
  // קופסה מכוונת: מרכז בסיס (x,y,z), כיוון u (יחידה במישור), רוחב לאורך u, עומק לאורך הנורמל, גובה
  function obox(A, x, y, z, ux, uz, len, dep, h, col, colTop) {
    const vx = -uz, vz = ux, hl = len / 2, hd = dep / 2;
    const P_ = (a, b, yy) => [x + ux * a + vx * b, yy, z + uz * a + vz * b];
    const c0 = P_(-hl, -hd, y), c1 = P_(hl, -hd, y), c2 = P_(hl, hd, y), c3 = P_(-hl, hd, y), d0 = P_(-hl, -hd, y + h), d1 = P_(hl, -hd, y + h), d2 = P_(hl, hd, y + h), d3 = P_(-hl, hd, y + h);
    quad(A, c0, c1, d1, d0, col); quad(A, c1, c2, d2, d1, col); quad(A, c2, c3, d3, d2, col); quad(A, c3, c0, d0, d3, col); quad(A, d0, d1, d2, d3, colTop || col);
  }
  function cyl(A, x, y, z, r0, r1, h, seg, col) { for (let i = 0; i < seg; i++) { const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832;
    quad(A, [x + Math.cos(a0) * r0, y, z + Math.sin(a0) * r0], [x + Math.cos(a1) * r0, y, z + Math.sin(a1) * r0], [x + Math.cos(a1) * r1, y + h, z + Math.sin(a1) * r1], [x + Math.cos(a0) * r1, y + h, z + Math.sin(a0) * r1], col); } }
  function disc(A, x, y, z, r, seg, col) { for (let i = 0; i < seg; i++) { const a0 = i / seg * 6.2832, a1 = (i + 1) / seg * 6.2832; tri(A, [x, y, z], [x + Math.cos(a1) * r, y, z + Math.sin(a1) * r], [x + Math.cos(a0) * r, y, z + Math.sin(a0) * r], col); } }
  function mesh(A, mat, name) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(A.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(A.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(A.c, 3)); if (A.u.length) g.setAttribute('uv', new THREE.Float32BufferAttribute(A.u, 2)); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.name = name; m.matrixAutoUpdate = false; m.updateMatrix(); S.geos.push(g); return m; }
  function pip(px, pz, p, n) { let ins = false; for (let i = 0, j = n - 1; i < n; j = i++) { const xi = p[i * 2], zi = p[i * 2 + 1], xj = p[j * 2], zj = p[j * 2 + 1];
    if ((zi > pz) !== (zj > pz) && px < (xj - xi) * (pz - zi) / (zj - zi) + xi) ins = !ins; } return ins; }

  // ---------- מרקמים (פרוצדורליים)
  function paverTex() {   // מרצפות מלבניות 20×10 ס"מ בקשר חצי-לבנה; גוון בבהירות בלבד — הצבע מגיע מצבעי הקודקוד (אדום / פס בהיר)
    if (typeof document === 'undefined' || typeof THREE === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'), R = rng(5);
    if (!g) return null;
    g.fillStyle = '#a6a6a6'; g.fillRect(0, 0, 256, 256);
    const bw = 256 / 5, bh = 256 / 10;
    for (let r = 0; r < 10; r++) for (let k = -1; k < 6; k++) { const x = k * bw + (r % 2) * bw / 2, y = r * bh, v = 236 + (R() - 0.5) * 34;
      g.fillStyle = `rgb(${v | 0},${v | 0},${v | 0})`; g.fillRect(x + 1.5, y + 1.5, bw - 3, bh - 3);
      for (let s = 0; s < 6; s++) { const w = (R() - 0.5) * 26; g.fillStyle = w > 0 ? `rgba(255,255,255,${(w / 120).toFixed(3)})` : `rgba(0,0,0,${(-w / 120).toFixed(3)})`; g.fillRect(x + 2 + R() * (bw - 8), y + 2 + R() * (bh - 6), 3 + R() * 6, 2 + R() * 3); } }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
  }
  function slatTex() {   // שלבי מתכת/עץ כהים אנכיים עם מרווחים — גדרות ושערים (night-2/3 + 057/058/062/064, ag/haerez-look)
    if (typeof document === 'undefined' || typeof THREE === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = 128; c.height = 64; const g = c.getContext('2d'), R = rng(9);
    if (!g) return null;
    g.fillStyle = '#14161a'; g.fillRect(0, 0, 128, 64);
    for (let i = 0; i < 16; i++) { const v = 0.85 + R() * 0.26; g.fillStyle = `rgb(${(44 * v) | 0},${(47 * v) | 0},${(52 * v) | 0})`; g.fillRect(i * 8 + 1, 0, 6, 64);
      for (let s = 0; s < 4; s++) { g.fillStyle = `rgba(0,0,0,${(0.08 + R() * 0.1).toFixed(2)})`; g.fillRect(i * 8 + 1 + R() * 5, R() * 64, 1, 6 + R() * 18); } }
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; return t;
  }

  // ---------- בניית הרחוב
  const FAR_NIGHT = ['015', '032'];   // תנוחות לילה רחוקות מהארז: מה שבמסדרון המבט שלהן מוצג רק ביום (015 הורע ב-3.5% כשהוצג גם בלילה)
  const NIGHT_POSES = [['006', 164761.9, 634188.8, 246.2], ['008', 164765.1, 634196.1, 257.8], ['015', 164655, 634174, 278], ['032', 164765, 634043, 281.5]];
  function inNightCorridor(world, x, z, margin, only) {   // בתוך חרוט המבט (±34°) של תנוחת לילה כלשהי עד 260 מ'
    if (!world || !world.coords || typeof world.coords.toScene !== 'function') return false;
    for (const [id, E, N, hd] of NIGHT_POSES) { if (only && !only.includes(id)) continue; const s = world.coords.toScene(E, N); if (!s) continue; const dx = x - s.x, dz = z - s.z, d = Math.hypot(dx, dz); if (d > 260 || d < 1) continue;
      const h = hd * Math.PI / 180, fx = Math.sin(h), fz = -Math.cos(h), cosA = (dx * fx + dz * fz) / d; if (cosA > Math.cos((34 + (margin || 0)) * Math.PI / 180)) return true; }
    return false;
  }
  // מקום החניה של רכב השחקן בבית (אותו חישוב כמו placeAt ב-host.js): הרחוב נבנה לפני/אחרי ההצבה, לכן לפי world.home ולא לפי S.car
  function homeCar(world) { const h = world && world.home; if (!h || !world.coords || typeof world.coords.toScene !== 'function') return null; const y = h.yaw, p = world.coords.toScene(h.E, h.N); if (!p) return null; const x = p.x + Math.cos(y) * h.side, z = p.z - Math.sin(y) * h.side;
    return { x: x - Math.cos(y) * 3.2 + Math.sin(y) * 3, z: z + Math.sin(y) * 3.2 + Math.cos(y) * 3 }; }
  function build(world) {
    const W = world.data.W, H = (x, z) => Math.max(0, world.data.H(x, z)), C = world.coords.toScene(DATA.center.E, DATA.center.N), R0 = DATA.center.r;
    const roads = [], blds = [];
    for (const t of W.tiles.values()) { for (const r of t.roads || []) { const p = r.p; let near = false; for (let i = 0; i < p.length; i += 2) if (Math.hypot(p[i] - C.x, p[i + 1] - C.z) < R0 + 40) { near = true; break; } if (near) roads.push(r); }
      for (const b of t.blds || []) if (Math.hypot(b.cx - C.x, b.cz - C.z) < R0 + 60) blds.push(b); }
    if (!roads.some(r => r.c === 2 && r.name === 'הארז')) return false;
    const inB = (x, z, pad) => { for (const b of blds) { if (x < b.minx - pad || x > b.maxx + pad || z < b.minz - pad || z > b.maxz + pad) continue; if (pip(x, z, b.p, b.n)) return b; if (pad > 0) { for (const [ox, oz] of [[pad, 0], [-pad, 0], [0, pad], [0, -pad]]) if (pip(x + ox, z + oz, b.p, b.n)) return b; } } return null; };
    const roadDist = (x, z, skip) => { let bd = 1e9, bw = 0; for (const r of roads) { if (r === skip) continue; const p = r.p; for (let i = 0; i < p.length / 2 - 1; i++) { const ax = p[i * 2], az = p[i * 2 + 1], dx = p[i * 2 + 2] - ax, dz = p[i * 2 + 3] - az, l2 = dx * dx + dz * dz || 1e-9;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / l2, 0, 1), d = Math.hypot(ax + dx * t - x, az + dz * t - z) - r.w / 2; if (d < bd) { bd = d; bw = r.w; } } } return bd; };
    // שתי קבוצות: SN = תמיד; SD = רק ביום (שמש > 5°) — מה שהפריע לזוגות הלילה (מסדרון 015/032, רכב/עמוד בנקודת צלם)
    const SN = { walk: G(), prop: G(), fence: G(), hedge: [], bins: [] }, SD = { walk: G(), prop: G(), fence: G(), hedge: [], bins: [] };
    let A_walk = SN.walk, A_prop = SN.prop, A_fence = SN.fence, hedge = SN.hedge, bins = SN.bins; const walkPts = [], poles = [], cars = [], trees = [];
    const PAL_D = DATA.palette || {};
    const RED = lin(PAL_D.paverRed || '#C48872'), RED2 = lin(PAL_D.paverRed2 || '#B67B66'), STRIPE = lin(PAL_D.paverStripe || '#E8E3D9'),
      KERB = lin(PAL_D.kerb || '#B9B4AA'), KERBT = lin(PAL_D.kerbTop || '#CFCBC2'), BLUE = lin('#2c5fa8'), WHITE = lin('#e9e9e6'),
      WALL = (PAL_D.gardenWalls || ['#CFC0A7', '#D6CBB8', '#C3B49A', '#DDD4C3']).map(lin), CAP = lin(PAL_D.gardenCap || '#B8AE9E'),
      MH = lin('#4b4a47'), MH2 = lin('#6a6863'), POLE = lin('#9a9893'), BIN = lin(PAL_D.binGreen || '#355C3B'), BINL = lin(PAL_D.binLid || '#26432B'),
      PAINT_B = lin('#2b5fae'), LINEW = lin(PAL_D.lotLine || '#D5D2CA'), LOT_C = lin(PAL_D.asphaltLot || '#625B52'),
      GATE_FR = lin(PAL_D.gateFrame || '#B8B1A6'), ELEC_C = lin(PAL_D.elecCabinet || '#C2B9A8'), HYD_C = lin(PAL_D.hydrantRed || '#9E2F2B'),
      SCH_B = lin(PAL_D.schoolBlue || '#295476'), SCH_BAR = lin(PAL_D.schoolBarrier || '#7A352A'), STONE_W = lin(PAL_D.stoneWall || '#8D806F'),
      PERG_W = lin(PAL_D.pergolaWood || '#6E5540'), PERG_LED = lin(PAL_D.pergolaLed || '#C4E5EB'), AC_C = lin(PAL_D.acUnit || '#ECEEEB'),
      SCONCE_C = lin('#FCE8B2'), BENCH_W = lin('#8E6340'), DARK_M = lin('#35393F');
    const SW = 2.4, KW = 0.16, Y_RD = 0.13, Y_SW = 0.25;
    let wallM = 0, walkM = 0, disabledDone = 0;
    const R = rng(2411), rej = [0, 0, 0, 0, 0], erezRej = {};
    for (const r of roads) {
      if (r.c !== 2 && r.c !== 1) continue; const p = r.p, n = p.length / 2, hw = r.w / 2; const isErez = r.name === 'הארז';
      for (let i = 0; i < n - 1; i++) {
        const ax = p[i * 2], az = p[i * 2 + 1], bx = p[i * 2 + 2], bz = p[i * 2 + 3], L = Math.hypot(bx - ax, bz - az); if (L < 2) continue;
        const ux = (bx - ax) / L, uz = (bz - az) / L;
        for (const side of [-1, 1]) {
          const nx = -uz * side, nz = ux * side; const STEP = 1.0, ns = Math.floor(L / STEP);
          // דגימות: מדרכה תקינה = בתוך הרדיוס, לא בצומת (רחוק מכביש אחר), לא בתוך בניין
          const ok = [], dayArr = []; for (let s = 0; s <= ns; s++) { const t = s * STEP + STEP / 2; if (t > L) { ok.push(false); continue; } const cx = ax + ux * t, cz = az + uz * t;
            const mx = cx + nx * (hw + 0.8), mz = cz + nz * (hw + 0.8);
            dayArr[s] = inNightCorridor(world, cx, cz, 0, FAR_NIGHT); const c1 = Math.hypot(cx - C.x, cz - C.z) < R0, c2 = c1 && roadDist(mx, mz, r) > 1.2, c3 = c2 && roadDist(cx + nx * (hw + 0.3), cz + nz * (hw + 0.3), r) > 0.5, c4 = c3 && !inB(mx, mz, 0);
            rej[c1 ? c2 ? c3 ? c4 ? 4 : 3 : 2 : 1 : 0]++; ok.push(c4); if (isErez) { const k = (side > 0 ? 'W' : 'E') + (c1 ? c2 ? c3 ? c4 ? 4 : 3 : 2 : 1 : 0); erezRej[k] = (erezRej[k] || 0) + 1; } }
          for (let s = 0; s < ns; s++) {
            if (!ok[s]) continue; { const SS = dayArr[s] ? SD : SN; A_walk = SS.walk; A_prop = SS.prop; A_fence = SS.fence; hedge = SS.hedge; bins = SS.bins; } const t0 = s * STEP, t1 = Math.min(L, t0 + STEP); const x0 = ax + ux * t0, z0 = az + uz * t0, x1 = ax + ux * t1, z1 = az + uz * t1;
            const h0 = H(x0, z0), h1 = H(x1, z1);
            const disabled = isErez && nx > 0 && t0 >= 23 && t0 < 28;   // חניית נכים אחת בצד המזרחי של הארז (057/058; מיקום משוער)
            if (P.walk) {
              const kin = hw, kout = hw + KW; const wout = hw + SW;   // רוחב מלא גם כשטביעת הבניין נכנסת למדרכה (062: מדרכה ~2.4 מ' עד החזית; הטביעה כנראה מוסטת ~1 מ')
              const at = (t, h, l, y) => { const x = ax + ux * t + nx * l, z = az + uz * t + nz * l; return [x, H(x, z) + y, z]; };
              // אבן שפה: פאה לכביש + פאה עליונה (כחול-לבן בחניית נכים)
              const kc = disabled ? ((s % 2) ? BLUE : WHITE) : KERB, kt = disabled ? kc : KERBT;
              quad(A_prop, at(t0, h0, kin, Y_RD - 0.04), at(t1, h1, kin, Y_RD - 0.04), at(t1, h1, kin, Y_SW + 0.01), at(t0, h0, kin, Y_SW + 0.01), kc);
              quad(A_prop, at(t0, h0, kin, Y_SW + 0.01), at(t1, h1, kin, Y_SW + 0.01), at(t1, h1, kout, Y_SW + 0.01), at(t0, h0, kout, Y_SW + 0.01), kt);
              // פס בהיר (2 שורות מרצפות) + מרצפות אדומות; uv במטרים (1 מ' = אריח מרקם)
              const sl = kout + 0.42, rc = hash(s, i, 3) < 0.5 ? RED : RED2;
              quad(A_walk, at(t0, h0, kout, Y_SW), at(t1, h1, kout, Y_SW), at(t1, h1, sl, Y_SW), at(t0, h0, sl, Y_SW), STRIPE, [[t0, kout], [t1, kout], [t1, sl], [t0, sl]]);
              quad(A_walk, at(t0, h0, sl, Y_SW), at(t1, h1, sl, Y_SW), at(t1, h1, wout, Y_SW), at(t0, h0, wout, Y_SW), rc, [[t0, sl], [t1, sl], [t1, wout], [t0, wout]]);
              walkM += STEP; if (s % 4 === 0) walkPts.push(ax + ux * t0 + nx * (hw + 1.2), az + uz * t0 + nz * (hw + 1.2));
              if (s % 23 === 11) { const mx = ax + ux * (t0 + 0.5) + nx * (hw + 1.5), mz = az + uz * (t0 + 0.5) + nz * (hw + 1.5); disc(A_prop, mx, h0 + Y_SW + 0.012, mz, 0.36, 12, MH2); disc(A_prop, mx, h0 + Y_SW + 0.016, mz, 0.29, 12, MH); }
              if (disabled && s === 23) { const l0 = hw - 2.5, l1 = hw - 0.05;   // צבע כחול על הכביש + קווים לבנים (058)
                const at2 = (t, l) => [ax + ux * t + nx * l, H(ax + ux * t, az + uz * t) + Y_RD + 0.008, az + uz * t + nz * l];
                quad(A_prop, at2(t0, l0), at2(t0, l1), at2(Math.min(L, t0 + 5), l1), at2(Math.min(L, t0 + 5), l0), PAINT_B);
                for (const tt of [t0, Math.min(L, t0 + 5) - 0.12]) quad(A_prop, at2(tt, l0), at2(tt, l1), at2(tt + 0.12, l1).map((v, k) => k === 1 ? v + 0.001 : v), at2(tt + 0.12, l0).map((v, k) => k === 1 ? v + 0.001 : v), LINEW);
                disabledDone++; }
            }
            // קיר גינה + גדר + משוכה: רק כשיש בניין עד 16 מ' מאחורי קו הקיר (מגרש מגורים), ולא בתוך בניין
            const wl = hw + SW + 0.12, wx = ax + ux * (t0 + 0.5) + nx * wl, wz = az + uz * (t0 + 0.5) + nz * wl;
            let lot = null; if (P.walls) for (const d of [3, 6, 9, 12, 16]) { lot = inB(wx + nx * d, wz + nz * d, 0); if (lot) break; }
            if (P.walls && lot && !inB(wx, wz, 0.25) && !(lot.id === 'w543568895')) {
              const lotSeed = parseInt(String(lot.id).replace(/\D/g, '').slice(-5), 10) || 7, style = lotSeed % 3, gate = ((s + lotSeed) % 13) === 0;
              const hWall = style === 1 ? 1.75 : 1.15 + (lotSeed % 5) * 0.06, hFence = style === 0 ? 0.75 : style === 2 ? 0.55 : 0, hy = H(wx, wz), wc = WALL[lotSeed % 4];
              if (gate) { const g0 = [wx - ux * 0.5, hy + 0.02, wz - uz * 0.5], g1 = [wx + ux * 0.5, hy + 0.02, wz + uz * 0.5];   // שער שלבים כהה
                quad(A_fence, g0, g1, [g1[0], hy + 1.95, g1[2]], [g0[0], hy + 1.95, g0[2]], [1, 1, 1], [[0, 0], [2, 0], [2, 1], [0, 1]]);
                quad(A_fence, g1, g0, [g0[0], hy + 1.95, g0[2]], [g1[0], hy + 1.95, g1[2]], [0.8, 0.8, 0.8], [[0, 0], [2, 0], [2, 1], [0, 1]]);
                if (P.bins && ((s + lotSeed) % 2 === 0)) bins.push([wx - nx * 0.55 + ux * 0.9, hy + Y_SW, wz - nz * 0.55 + uz * 0.9, Math.atan2(nx, nz)]);
              } else if (isErez && side === 1 && ((t0 >= 18 && t0 < 22) || (t0 >= 44 && t0 < 48))) {
                // שער חניה רחב משלבים שחורים עם מסגרת בטון ומנורת קיר (וילה מודרנית מערב הארז — night-2026-11-30-3.jpg + 064)
                const g0 = [wx - ux * 0.5, hy + 0.02, wz - uz * 0.5], g1 = [wx + ux * 0.5, hy + 0.02, wz + uz * 0.5];
                quad(A_fence, g0, g1, [g1[0], hy + 2.15, g1[2]], [g0[0], hy + 2.15, g0[2]], [1, 1, 1], [[0, 0], [2, 0], [2, 1], [0, 1]]);
                quad(A_fence, g1, g0, [g0[0], hy + 2.15, g0[2]], [g1[0], hy + 2.15, g1[2]], [0.8, 0.8, 0.8], [[0, 0], [2, 0], [2, 1], [0, 1]]);
                obox(A_prop, wx, hy + 2.15, wz, ux, uz, 1.04, 0.28, 0.34, GATE_FR, CAP);
                if (t0 === 18 || t0 === 44) { obox(A_prop, wx - ux * 0.52, hy - 0.1, wz - uz * 0.52, ux, uz, 0.32, 0.32, 2.55, GATE_FR, CAP);
                  obox(A_prop, wx - ux * 0.52 - nx * 0.18, hy + 2.12, wz - uz * 0.52 - nz * 0.18, ux, uz, 0.14, 0.10, 0.20, SCONCE_C); }
                if (t0 === 21 || t0 === 47) obox(A_prop, wx + ux * 0.52, hy - 0.1, wz + uz * 0.52, ux, uz, 0.32, 0.32, 2.55, GATE_FR, CAP);
              } else {
                obox(A_prop, wx, hy - 0.2, wz, ux, uz, 1.0, 0.2, hWall + 0.2, wc, CAP); wallM += 1;
                if (hFence > 0) { const f0 = [wx - ux * 0.5, hy + hWall, wz - uz * 0.5], f1 = [wx + ux * 0.5, hy + hWall, wz + uz * 0.5], top = hy + hWall + hFence;
                  quad(A_fence, f0, f1, [f1[0], top, f1[2]], [f0[0], top, f0[2]], [1, 1, 1], [[0, 0], [2, 0], [2, hFence], [0, hFence]]);
                  quad(A_fence, f1, f0, [f0[0], top, f0[2]], [f1[0], top, f1[2]], [0.8, 0.8, 0.8], [[0, 0], [2, 0], [2, hFence], [0, hFence]]); }
                // משוכות / שיחים צפופים מעבר לקיר (055/057/058/062), בוגנוויליה על חלק מהקירות
                const hv = hash(s, lotSeed, 7); if (hv < 0.8) { const boug = hash(s >> 2, lotSeed, 9) < 0.22, sz = boug ? 0.75 + hv * 0.5 : 1.1 + hv * 1.6;   // בוגנוויליה: גושים קטנים שנשפכים מעל הקיר
                  hedge.push([wx + nx * (boug ? 0.15 : 0.75) + ux * (hv - 0.4), hy + hWall + (boug ? 0.05 : -0.55) + sz * 0.25, wz + nz * (boug ? 0.15 : 0.75) + uz * (hv - 0.4), sz, boug ? 1 : 0, hv]); }
                if (P.trees && !dayArr[s] && s % 9 === (lotSeed % 9) && hash(s, lotSeed, 13) < 0.55) {
                  // עץ בחצר: עד 3.2 מ' מהקיר, אבל לפחות 1.5 מ' מקיר הבית (לפני 02.12 נשתל 3.2 מ' קבוע – גם בתוך הבית)
                  let fd = 0; for (let d = 1.2; d <= 3.21; d += 0.2) { if (inB(wx + nx * d, wz + nz * d, 0) || world.data.buildingAt(wx + nx * d, wz + nz * d, 1.6)) break; fd = d; }
                  if (fd >= 1.2) trees.push({ x: wx + nx * fd, z: wz + nz * fd, sp: ['OLEA', 'WASH', 'OLEA', 'PHOE', 'FMIC', 'WASH', 'CERA'][(lotSeed + s) % 7], crown: Math.min(6, 2 * (fd + 1.2)) }); }
              }
            }
            // עמודי חשמל: צד אחד לכל רחוב (בהארז — מערבי, 055), כל ~32 מ'
            if (P.poles && side === 1 && s % 30 === 12) { const px = ax + ux * (t0 + 0.5) + nx * (hw + 0.45), pz = az + uz * (t0 + 0.5) + nz * (hw + 0.45); poles.push({ x: px, y: H(px, pz) + Y_SW, z: pz, ux, uz, nx, nz, r, day: !!dayArr[s] }); }
            // רכבים חונים: מקבילים בצד המזרחי של הארז (055/062), מרווחים ופערים
            const myCar = homeCar(world), kx = ax + ux * (t0 + 2.6) + nx * (hw - 1.15), kz = az + uz * (t0 + 2.6) + nz * (hw - 1.15);   // החניה של רכב השחקן נשארת פנויה (02.12: נולד בתוך רכב חונה)
            if (P.cars && isErez && nx > 0 && s % 6 === 0 && t0 > 6 && t0 + 5.2 < L - 9 && (t0 + 5.2 < 23 || t0 > 28) && hash(s, 1, 17) < 0.8 && !(myCar && Math.hypot(kx - myCar.x, kz - myCar.z) < 5)) cars.push({ x: kx, z: kz, h: Math.atan2(-ux, -uz) + (hash(s, 2, 3) - 0.5) * 0.06 });
            if (P.cars && isErez && nx > 0 && s === 23) cars.push({ x: ax + ux * 25.5 + nx * (hw - 1.15), z: az + uz * 25.5 + nz * (hw - 1.15), h: Math.atan2(-ux, -uz), colour: '#26282c', type: 'suv' });
          }
        }
      }
    }
    A_walk = SN.walk; A_prop = SN.prop; A_fence = SN.fence; hedge = SN.hedge; bins = SN.bins;
    // ---------- חניית מועדון השחמט, גבול בית ספר גאולים וריהוט הארז (מכויל ל-night-2026-11-30-1..4.jpg — 0 קריאות ציור נוספות)
    const cb = world.data.buildingById('w543568895');
    if (cb) {
      const o = obb(cb), end = { x: -1500, z: 210 }; const sgn = ((end.x - o.cx) * o.vx + (end.z - o.cz) * o.vz) >= 0 ? 1 : -1, fx = o.vx * sgn, fz = o.vz * sgn;
      // 1) משטח אספלט מרוצף לחניית המועדון (במקום דשא ירוק מתחת לרכבים! night-4, night-2, 001/003/045/061/063)
      if (P.walk) {
        const chP = world.coords.toScene(164772.3, 634185.9);
        const ptL = (a, d, dy) => { const x = o.cx + o.ux * a + fx * d, z = o.cz + o.uz * a + fz * d; return [x, H(x, z) + (dy || 0.04), z]; };
        const a0 = -o.L / 2 - 12.5, a1 = o.L / 2 + 2.5, d0 = o.D / 2 + 1.62, d1 = o.D / 2 + 14.2;
        const na = 10, nd = 6;
        for (let ia = 0; ia < na; ia++) for (let id = 0; id < nd; id++) {
          const aa0 = a0 + (a1 - a0) * ia / na, aa1 = a0 + (a1 - a0) * (ia + 1) / na;
          const dd0 = d0 + (d1 - d0) * id / nd, dd1 = d0 + (d1 - d0) * (id + 1) / nd;
          const am = (aa0 + aa1) / 2, dm = (dd0 + dd1) / 2;
          const mx = o.cx + o.ux * am + fx * dm, mz = o.cz + o.uz * am + fz * dm;
          // להשאיר חלון נקי מתחת לרחבת השחמט כדי ששיפוע הקרקע לא יחתוך את הריצוף
          if (Math.hypot(mx - chP.x, mz - chP.z) < 2.2) continue;
          quad(A_prop, ptL(aa0, dd0, 0.035), ptL(aa1, dd0, 0.035), ptL(aa1, dd1, 0.035), ptL(aa0, dd1, 0.035), LOT_C);
        }
        // קווי תאי חניה ניצבים לבנים שחוקים (061/063)
        for (let k = 0; k <= 7; k++) {
          const a = -o.L / 2 + 0.8 + k * 2.75; if (a > o.L / 2 - 0.5) break;
          const dd0 = o.D / 2 + 2.0, dd1 = o.D / 2 + 6.9;
          quad(A_prop, ptL(a - 0.05, dd0, 0.055), ptL(a + 0.05, dd0, 0.055), ptL(a + 0.05, dd1, 0.055), ptL(a - 0.05, dd1, 0.055), LINEW);
        }
      }
      // 2) גדר ושער כחול־טורקיז של בית ספר גאולים + שלטים + מעקה חסימה אדום־חום + שני דגלי ישראל (night-2026-11-30-4.jpg + 003)
      if (P.walls) {
        const gA = world.coords.toScene(164758.2, 634201.6), gB = world.coords.toScene(164746.2, 634194.2);
        const gdx = gB.x - gA.x, gdz = gB.z - gA.z, gL = Math.hypot(gdx, gdz) || 1, gux = gdx / gL, guz = gdz / gL, gnx = -guz, gnz = gux;
        // חומה נמוכה + 3 עמודי בטון + מסגרת גדר כחולה + מוטות אנכיים (בלי לחסום כביש)
        const gyMid = H((gA.x + gB.x) / 2, (gA.z + gB.z) / 2);
        obox(A_prop, (gA.x + gB.x) / 2, gyMid, (gA.z + gB.z) / 2, gux, guz, gL, 0.24, 0.34, GATE_FR, CAP);
        for (const t of [0.02, 0.36, 0.72, 0.98]) { const px = gA.x + gdx * t, pz = gA.z + gdz * t;
          obox(A_prop, px, H(px, pz), pz, gux, guz, 0.34, 0.34, 2.12, GATE_FR, CAP); }
        obox(A_prop, (gA.x + gB.x) / 2, gyMid + 1.96, (gA.z + gB.z) / 2, gux, guz, gL - 0.2, 0.06, 0.06, SCH_B);
        obox(A_prop, (gA.x + gB.x) / 2, gyMid + 0.42, (gA.z + gB.z) / 2, gux, guz, gL - 0.2, 0.05, 0.05, SCH_B);
        for (let s = 0.22; s < gL - 0.2; s += 0.24) { const px = gA.x + gux * s, pz = gA.z + guz * s;
          obox(A_prop, px, H(px, pz) + 0.34, pz, gux, guz, 0.03, 0.03, 1.65, SCH_B); }
        // שלט כחול ושלט אדום על שער בית הספר (night-4)
        const b1x = gA.x + gdx * 0.54 + gnx * 0.07, b1z = gA.z + gdz * 0.54 + gnz * 0.07;
        obox(A_prop, b1x, H(b1x, b1z) + 0.85, b1z, gux, guz, 2.1, 0.04, 0.75, lin('#1C3C6B'));
        const b2x = gA.x + gdx * 0.22 + gnx * 0.07, b2z = gA.z + gdz * 0.22 + gnz * 0.07;
        obox(A_prop, b2x, H(b2x, b2z) + 0.85, b2z, gux, guz, 1.8, 0.04, 0.75, lin('#9E2D28'));
        // מעקה חסימת הולכי רגל אדום־חום לפני השער (night-4)
        const brx = gA.x + gdx * 0.56 + gnx * 1.15, brz = gA.z + gdz * 0.56 + gnz * 1.15, bry = H(brx, brz);
        obox(A_prop, brx, bry + 0.88, brz, gux, guz, 2.3, 0.06, 0.06, SCH_BAR);
        obox(A_prop, brx, bry + 0.48, brz, gux, guz, 2.3, 0.05, 0.05, SCH_BAR);
        for (const off of [-0.95, 0.95]) obox(A_prop, brx + gux * off, bry, brz + guz * off, gux, guz, 0.06, 0.06, 0.92, SCH_BAR);
        // 2 תרני דגלי ישראל מאחורי השער (night-4 + 003)
        for (const t of [0.30, 0.64]) { const fx_ = gA.x + gdx * t - gnx * 1.1, fz_ = gA.z + gdz * t - gnz * 1.1, fy_ = H(fx_, fz_);
          cyl(A_prop, fx_, fy_, fz_, 0.04, 0.025, 5.4, 6, WHITE);
          obox(A_prop, fx_ + gux * 0.48, fy_ + 4.55, fz_ + guz * 0.48, gux, guz, 0.90, 0.03, 0.62, WHITE);
          obox(A_prop, fx_ + gux * 0.48, fy_ + 5.02, fz_ + guz * 0.48, gux, guz, 0.90, 0.04, 0.10, BLUE);
          obox(A_prop, fx_ + gux * 0.48, fy_ + 4.62, fz_ + guz * 0.48, gux, guz, 0.90, 0.04, 0.10, BLUE); }
      }
      // 3) הצד שמול המועדון (w543568901): קיר אבן טבעית + פרגולה בלד לבן־קר + יחידת מזגן לבנה + זוג פחים ירוקים (night-2026-11-30-2.jpg)
      if (P.walls) {
        const opp = world.data.buildingById('w543568901');
        if (opp) {
          const oo = obb(opp);
          // קיר אבן טבעית נמוך בפינת החניה (night-2 שמאל)
          const stP = world.coords.toScene(164777.5, 634176.2), stY = H(stP.x, stP.z);
          obox(A_prop, stP.x, stY - 0.1, stP.z, o.ux, o.uz, 5.6, 0.38, 1.55, STONE_W, CAP);
          // פרגולת חצר עם פסי לד לבן־קר (night-2 מרכז — ללא PointLight, גאומטריה בלבד)
          const pgP = world.coords.toScene(164773.2, 634175.8), pgY = H(pgP.x, pgP.z);
          for (const [dx, dz] of [[-1.6, -1.1], [1.6, -1.1], [-1.6, 1.1], [1.6, 1.1]])
            obox(A_prop, pgP.x + o.ux * dx + fx * dz, pgY, pgP.z + o.uz * dx + fz * dz, o.ux, o.uz, 0.12, 0.12, 2.7, PERG_W);
          obox(A_prop, pgP.x, pgY + 2.68, pgP.z, o.ux, o.uz, 3.5, 2.4, 0.10, PERG_W);
          obox(A_prop, pgP.x, pgY + 2.58, pgP.z, o.ux, o.uz, 3.1, 0.14, 0.05, PERG_LED);
          // מעבה מזגן לבן חיצוני בקומה השנייה של הבית ממול (night-2)
          const acP = world.coords.toScene(164770.8, 634175.2);
          obox(A_prop, acP.x, H(acP.x, acP.z) + 4.4, acP.z, oo.ux, oo.uz, 0.85, 0.36, 0.58, AC_C);
          // זוג פחים ירוקים מול המועדון (night-2)
          if (P.bins) { const bP = world.coords.toScene(164771.0, 634178.4); bins.push([bP.x, H(bP.x, bP.z) + 0.12, bP.z, 0.4]); bins.push([bP.x + 1.0, H(bP.x + 1.0, bP.z) + 0.12, bP.z - 0.3, 0.4]); }
        }
        // ארון חשמל אפור במדרכה המזרחית + ברז כיבוי אדום (night-1, night-3)
        const ec = world.coords.toScene(164761.0, 634168.5);
        obox(A_prop, ec.x, H(ec.x, ec.z) + Y_SW, ec.z, o.ux, o.uz, 0.78, 0.42, 1.32, ELEC_C, CAP);
        const hy = world.coords.toScene(164759.2, 634172.0);
        cyl(A_prop, hy.x, H(hy.x, hy.z) + Y_SW, hy.z, 0.11, 0.09, 0.78, 6, HYD_C);
        // ספסל קהילתי ליד רחבת השחמט (משוער — ליד 164772.3, 634185.9)
        const bn = world.coords.toScene(164775.2, 634184.4), bny = H(bn.x, bn.z);
        obox(A_prop, bn.x, bny + 0.44, bn.z, o.ux, o.uz, 1.65, 0.46, 0.06, BENCH_W);
        obox(A_prop, bn.x - fx * 0.20, bny + 0.76, bn.z - fz * 0.20, o.ux, o.uz, 1.65, 0.06, 0.36, BENCH_W);
        for (const off of [-0.66, 0.66]) obox(A_prop, bn.x + o.ux * off, bny, bn.z + o.uz * off, o.ux, o.uz, 0.08, 0.44, 0.46, DARK_M);
      }
      // 4) חניית מועדון השחמט: שורה של רכבים בניצב לחזית לפי ההתפלגות המדודה (night-3 + 061/063; מדלג על רמפת הנכים בדיוק גאומטרי)
      if (P.cars) {
        const CD = DATA.carsDist || {};
        const COLS = CD.clubCols || ['#e9ebec', '#464a50', '#b4b8bc', '#e9ebec', '#282b30', '#8d9298', '#223a63', '#e9ebec'];
        const TYP = CD.clubTypes || ['hatch', 'suv', 'sedan', 'suv', 'hatch', 'mini', 'sedan', 'hatch'];
        const rx = fz, rz = -fx, rampOff = (o.L + 0.36) * 0.56 + 0.75 - (o.L + 0.36) / 2;   // מרכז הרמפה בציר rx של 62-beautyday
        const rampA = rampOff * (rx * o.ux + rz * o.uz);
        for (let k = 0; k < 8; k++) { const a = -o.L / 2 + 2.2 + k * 2.75; if (a > o.L / 2 - 1) break;
          if (Math.abs(a - rampA) < 2.4) continue;   // לא לחנות על רמפת הנכים של המועדון
          const d = o.D / 2 + 1.6 + 0.4 + 2.35, x = o.cx + o.ux * a + fx * d, z = o.cz + o.uz * a + fz * d; if (roadDist(x, z, null) < 1.0) continue;
          cars.push({ x, z, h: Math.atan2(fx, fz) + (hash(k, 5, 5) - 0.5) * 0.08, colour: COLS[k], type: TYP[k] }); }
      }
    }
    // נקודות הצלם (קובץ הנתונים): בלי רכב שעומד על מקום הצלם (3.2 מ') ובלי עמוד עד 5 מ'
    const FREE = (DATA.freeSpots || []).map(([E, N]) => world.coords.toScene(E, N)), nearFree = (x, z, r) => FREE.some(f => Math.hypot(f.x - x, f.z - z) < r);
    for (const c of cars) if (nearFree(c.x, c.z, 3.2)) c.day = true;   // לא נמחקים — מוצגים רק ביום
    for (const q of poles) if (nearFree(q.x, q.z, 5)) q.day = true;
    // עמודים + חוטים
    const wiresN = [], wiresD = []; let wires = wiresN;
    if (P.poles) { const byRoad = new Map(); for (const q of poles) { if (!byRoad.has(q.r)) byRoad.set(q.r, []); byRoad.get(q.r).push(q); }
      for (const q of poles) { A_prop = q.day ? SD.prop : SN.prop; cyl(A_prop, q.x, q.y - 0.3, q.z, 0.17, 0.10, 9.3, 6, POLE); obox(A_prop, q.x, q.y + 8.2, q.z, q.nx, q.nz, 1.6, 0.1, 0.1, POLE);
        disc(A_prop, q.x, q.y + 9.0, q.z, 0.1, 6, POLE); } A_prop = SN.prop;
      const sag = (a, b, n, s) => { for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n, y = t => a[1] + (b[1] - a[1]) * t - s * 4 * t * (1 - t); wires.push(a[0] + (b[0] - a[0]) * t0, y(t0), a[2] + (b[2] - a[2]) * t0, a[0] + (b[0] - a[0]) * t1, y(t1), a[2] + (b[2] - a[2]) * t1); } };
      for (const list of byRoad.values()) for (let k = 0; k < list.length - 1; k++) { const a = list[k], b = list[k + 1]; if (Math.hypot(a.x - b.x, a.z - b.z) > 45) continue; wires = a.day || b.day ? wiresD : wiresN;
        for (const off of [-0.7, 0, 0.7]) sag([a.x + a.nx * off, a.y + 8.25, a.z + a.nz * off], [b.x + b.nx * off, b.y + 8.25, b.z + b.nz * off], 8, 0.55); }
      for (const q of poles) { wires = q.day ? wiresD : wiresN; for (const side of [1, -1]) { const d = 9 + hash(q.x | 0, side, 3) * 4, tx = q.x + q.nx * side * d + q.ux * 4, tz = q.z + q.nz * side * d + q.uz * 4;   // חיבורי בתים (055)
        sag([q.x, q.y + 7.6, q.z], [tx, H(tx, tz) + 4.2, tz], 6, 0.35); } } }
    // ---------- רשתות (פעמיים: הקבוצה הקבועה והקבוצה של היום בלבד; המרקמים משותפים)
    const T = THREE, TX = {};
    const addNightLamp = (m) => {
      const u = { value: new T.Vector3(0, 0, 0) }; if (!m.userData || typeof m.userData !== 'object') m.userData = {}; m.userData.uLsLamp = u;
      m.onBeforeCompile = sh => { sh.uniforms.uLsLamp = u;
        sh.fragmentShader = 'uniform vec3 uLsLamp;\n' + sh.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * uLsLamp;\n#include <opaque_fragment>'); };
      return m;
    };
    const emit = (A_walk, A_prop, A_fence, wires, hedge, bins, parent) => {
    if (A_walk.p.length) { const m = addNightLamp(new T.MeshLambertMaterial({ vertexColors: true, map: TX.pav || (TX.pav = paverTex()), polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); m.name = 'livestreet.pavers'; S.mats.push(m);
      const ms = mesh(A_walk, m, 'livestreet:pavers'); ms.receiveShadow = true; parent.add(ms); }
    if (A_prop.p.length) { const m = addNightLamp(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })); m.name = 'livestreet.props'; S.mats.push(m); const ms = mesh(A_prop, m, 'livestreet:props'); ms.castShadow = world.quality.tier !== 'low'; ms.receiveShadow = true; parent.add(ms); }
    if (A_fence.p.length) { const m = new T.MeshLambertMaterial({ vertexColors: true, map: TX.slat || (TX.slat = slatTex()) }); m.name = 'livestreet.fence'; S.mats.push(m); parent.add(mesh(A_fence, m, 'livestreet:fences')); }
    if (wires.length) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(wires, 3)); const m = new T.LineBasicMaterial({ color: 0x1d1d1f, transparent: true, opacity: 0.85 }); S.mats.push(m); S.geos.push(g);
      const l = new T.LineSegments(g, m); l.name = 'livestreet:wires'; l.matrixAutoUpdate = false; parent.add(l); }
    if (hedge.length) { const g = new T.IcosahedronGeometry(0.5, 0); const pa = g.attributes.position; for (let i = 0; i < pa.count; i++) { const x = pa.getX(i), y = pa.getY(i), z = pa.getZ(i), k = 0.82 + 0.36 * hash(Math.round(x * 50), Math.round(y * 50), Math.round(z * 50) + 3); pa.setXYZ(i, x * k, y * k * 0.8, z * k); } g.computeVertexNormals(); S.geos.push(g);
      const m = new T.MeshLambertMaterial({ color: 0xffffff }); m.name = 'livestreet.hedge'; S.mats.push(m);
      const im = new T.InstancedMesh(g, m, hedge.length); im.name = 'livestreet:hedges'; const M = new T.Matrix4(), q = new T.Quaternion(), c = new T.Color();
      hedge.forEach((h, i) => { const sx = h[3] * (1.3 + h[5] * 0.6), sy = h[3] * (h[4] ? 0.75 : 1.0), sz = h[3] * 1.05; q.setFromAxisAngle(new T.Vector3(0, 1, 0), h[5] * 6.28); M.compose(new T.Vector3(h[0], h[1], h[2]), q, new T.Vector3(sx, sy, sz)); im.setMatrixAt(i, M);
        if (h[4]) c.setRGB(0.42 + 0.12 * h[5], 0.06, 0.13 + 0.06 * h[5]); else c.setRGB(0.16 + 0.08 * h[5], 0.30 + 0.12 * h[5], 0.10 + 0.04 * h[5]); im.setColorAt(i, c); });
      if (im.instanceMatrix) im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      im.castShadow = world.quality.tier !== 'low'; im.receiveShadow = true; S.insts.push(im); parent.add(im); }
    if (bins.length) { const A = G(); obox(A, 0, 0, 0, 1, 0, 0.58, 0.72, 1.0, BIN); obox(A, 0, 1.0, -0.02, 1, 0, 0.62, 0.78, 0.06, BINL); const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(A.p, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(A.n, 3)); g.setAttribute('color', new T.Float32BufferAttribute(A.c, 3)); S.geos.push(g);
      const m = new T.MeshLambertMaterial({ vertexColors: true }); S.mats.push(m); const im = new T.InstancedMesh(g, m, bins.length); im.name = 'livestreet:bins'; const M = new T.Matrix4(), q = new T.Quaternion();
      bins.forEach((b, i) => { q.setFromAxisAngle(new T.Vector3(0, 1, 0), b[3]); M.compose(new T.Vector3(b[0], b[1], b[2]), q, new T.Vector3(1, 1, 1)); im.setMatrixAt(i, M); }); if (im.instanceMatrix) im.instanceMatrix.needsUpdate = true; im.castShadow = world.quality.tier !== 'low'; S.insts.push(im); parent.add(im); }
    };
    emit(SN.walk, SN.prop, SN.fence, wiresN, SN.hedge, SN.bins, S.root);
    S.dayGroup = new THREE.Group(); S.dayGroup.name = 'livestreet:dayOnly'; S.root.add(S.dayGroup);
    emit(SD.walk, SD.prop, SD.fence, wiresD, SD.hedge, SD.bins, S.dayGroup);
    A_walk = SN.walk; A_prop = SN.prop; A_fence = SN.fence; hedge = SN.hedge.concat(SD.hedge); bins = SN.bins.concat(SD.bins); wires = wiresN.concat(wiresD);
    S.stats = { rej: rej.join('/'), erezRej, carsDay: cars.filter(c => c.day).length, polesDay: poles.filter(q => q.day).length, nRoads: roads.length, walkM, wallM, poles: poles.length, wireSegs: wires.length / 6, hedges: hedge.length, bins: bins.length, cars: cars.length, treesPlanned: trees.length, disabled: disabledDone,
      tris: (A_walk.p.length + A_prop.p.length + A_fence.p.length) / 9 + hedge.length * 20 + bins.length * 20 };
    S.cars = cars; S.trees = trees; S.walkPts = walkPts; return true;
  }
  function obb(b) {
    if (!b || !b.p || !(b.n > 0)) return { cx: 0, cz: 0, ux: 1, uz: 0, vx: 0, vz: 1, L: 0, D: 0 };
    const p = b.p, n = b.n; let best = 0, bi = 0;
    for (let i = 0; i < n; i++) { const j = (i + 1) % n, l = Math.hypot(p[j * 2] - p[i * 2], p[j * 2 + 1] - p[i * 2 + 1]); if (l > best) { best = l; bi = i; } }
    if (!(best > 1e-6)) return { cx: b.cx || 0, cz: b.cz || 0, ux: 1, uz: 0, vx: 0, vz: 1, L: 0, D: 0 };
    const j = (bi + 1) % n, ux = (p[j * 2] - p[bi * 2]) / best, uz = (p[j * 2 + 1] - p[bi * 2 + 1]) / best, vx = -uz, vz = ux;
    let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
    for (let i = 0; i < n; i++) { const a = p[i * 2] * ux + p[i * 2 + 1] * uz, c = p[i * 2] * vx + p[i * 2 + 1] * vz; a0 = Math.min(a0, a); a1 = Math.max(a1, a); b0 = Math.min(b0, c); b1 = Math.max(b1, c); }
    const ca = (a0 + a1) / 2, cb = (b0 + b1) / 2; return { cx: ca * ux + cb * vx, cz: ca * uz + cb * vz, ux, uz, vx, vz, L: a1 - a0, D: b1 - b0 };
  }
  // ---------- רכבים חונים (מחלקת כלי הרכב)
  async function cars(world, api, gen) {
    if ((gen != null && gen !== S.gen) || !S.cars || !S.cars.length || !S.root) return;
    if (!window.ESH_GLTF) await api.loadScript('vendor/loaders.js');
    if (gen != null && gen !== S.gen) return;
    if (!window.ESH_VEHICLES) await api.loadScript('mods/vehicles/vehicles.js');
    if (gen != null && gen !== S.gen) return;
    const V = window.ESH_VEHICLES; await V.init({ base: 'mods/vehicles/models/', renderer: world.renderer, tier: world.quality.tier });
    if ((gen != null && gen !== S.gen) || !S.cars || !S.root) return;
    const H = (x, z) => Math.max(0, world.data.H(x, z)), R = rng(77);
    const CD = DATA.carsDist || {};
    const PAL = CD.colors || [[42, '#e9ebec'], [18, '#b4b8bc'], [12, '#8d9298'], [14, '#282b30'], [8, '#464a50'], [6, '#223a63']];   // התפלגות מדודה (night-3 + 001/055/061/063)
    const pick = () => { let u = R() * 100; for (const [w, c] of PAL) { if ((u -= w) <= 0) return c; } return '#e9ebec'; };
    const TY = CD.types || ['hatch', 'suv', 'sedan', 'suv', 'hatch', 'mini', 'sedan', 'hatch'];
    const slots = S.cars.map((c, i) => ({ x: c.x, y: H(c.x, c.z) + 0.13, z: c.z, h: c.h, type: c.type || TY[(i * 5 + 3) % TY.length], colour: c.colour || pick() }));
    const low = world.quality.tier === 'low';
    const opt = { seed: 24, shadows: !low, blobs: true, lod: low ? [9, 45] : [22, 90], cull: low ? 60 : 160 };
    const sN = slots.filter((q, i) => !S.cars[i].day), sD = slots.filter((q, i) => S.cars[i].day);
    if (sN.length) {
      const fl = await V.parked(sN, opt);
      if ((gen != null && gen !== S.gen) || !S.root) { try { fl.dispose(); } catch (e) { /* */ } return; }
      S.fleet = fl; if (low) S.fleet.o.lod = [9, 45]; S.root.add(S.fleet.object);
    }   // חסכונית: LOD0 רק עד 9 מ', ומעבר ל-60 מ' לא מציירים
    if (sD.length) {
      const fld = await V.parked(sD, Object.assign({}, opt, { seed: 25 }));
      if ((gen != null && gen !== S.gen) || !S.dayGroup) { try { fld.dispose(); } catch (e) { /* */ } return; }
      S.fleetDay = fld; if (low) S.fleetDay.o.lod = [9, 45]; S.dayGroup.add(S.fleetDay.object);
    }   // רכבים בנקודות צלם הלילה — רק ביום
  }
  // ---------- עצים לפי מין (מודול הצמחייה)
  function plantTrees(world) {
    const VG = WIN.YZVeg && WIN.YZVeg.veg; if (!VG || S.vegDone || !world || !world.data || !world.data.W) return false;
    const list = []; const add = (x, z, sp, crown, h) => { if (inNightCorridor(world, x, z, 4)) { S.stats.treesSkippedNight = (S.stats.treesSkippedNight || 0) + 1; return; } list.push({ x, z, species: sp, maxCrown: crown, h }); };
    for (const t of S.trees || []) { if (!t) continue; add(t.x, t.z, t.sp, t.crown); }
    for (const t of DATA.trees || []) { if (!t) continue; if (!world.coords || typeof world.coords.toScene !== 'function') break; const s = world.coords.toScene(t.E, t.N); if (s) add(s.x, s.z, t.sp, t.crown, t.h); }
    if (P.bovr) for (const id in DATA.buildings) { if (!hasOwn(DATA.buildings, id)) continue; const r = DATA.buildings[id]; if (!r || !r.hide || !r.replace || (r.optIn && qs.get('ls_' + r.optIn) !== '1')) continue; const b = findRaw(world, id); if (!b) continue;
      for (const q of r.replace) add(b.x + q.dE, b.z - q.dN, q.sp, q.crown, q.h); }
    if (!list.length) { S.vegDone = true; return true; }
    const byKey = new Map(); for (const q of list) { const E = q.x + world.data.W.OX, N = world.data.W.OY - q.z, key = Math.floor(E / 1000) + '_' + Math.floor(N / 1000); if (!byKey.has(key)) byKey.set(key, []); byKey.get(key).push(q); }
    let n = 0; for (const [key, sl] of byKey) { try { n += VG.fillSlots(key, sl) || 0; } catch (e) { console.warn('[livestreet] trees', e); } }
    if (!n) return false; S.stats.trees = n; S.vegDone = true; return true;
  }
  function findRaw(world, id) {   // בניין מוסתר לא נמצא ב-t.blds — המרכז נשמר ב-YZ_BOVR_HIDDEN (תיקון BD3)
    const h = WIN.YZ_BOVR_HIDDEN && WIN.YZ_BOVR_HIDDEN[id]; if (h) return h;
    const b = world && world.data && typeof world.data.buildingById === 'function' ? world.data.buildingById(id) : null; return b ? { x: b.cx, z: b.cz } : null;
  }
  // ---------- הולכי רגל: כמה אנשים על המדרכות ביום (מודול הדמויות)
  // ביום (שמש > 4°): אם פחות מ-3 הולכי רגל עד 55 מ' מהשחקן — מעבירים עד 2 הולכים רחוקים (>150 מ') לנקודת מדרכה מאחורי המצלמה, עם יעד לאורך הרחוב.
  // דליל בכוונה (בתמונות 055–063 כמעט אין אנשים); עלות: בדיקה אחת ל-6 ש', בלי גאומטריה חדשה.
  function people(world) {
    const N = WIN.G27NPC, sim = N && N.sim; if (!sim || !Array.isArray(sim.agents) || !S.walkPts || !S.walkPts.length || !world || !world.sun || world.sun.elevation < 4 || !world.player || !world.player.pos || !world.camera || !world.coords || typeof world.coords.toScene !== 'function') return;
    const pp = world.player.pos, cam = world.camera, C = world.coords.toScene(DATA.center.E, DATA.center.N); if (!C || Math.hypot(pp.x - C.x, pp.z - C.z) > DATA.center.r + 60) return;
    const fd = new THREE.Vector3(0, 0, -1);
    if (typeof cam.getWorldDirection === 'function') { try { cam.getWorldDirection(fd); } catch (_) {} }
    let near = 0; const far = [];
    for (const a of sim.agents) { if (!a || a.state !== 'walk') continue; const d = Math.hypot(a.x - pp.x, a.z - pp.z); if (d < 55) near++; else if (d > 150 && far.length < 4) far.push(a); }
    const st = S.stats.people = S.stats.people || { near: 0, moved: 0 }; st.near = near; if (near >= 3) return;
    const W = S.walkPts, cand = []; for (let i = 0; i < W.length; i += 2) { const dx = W[i] - pp.x, dz = W[i + 1] - pp.z, d = Math.hypot(dx, dz); if (d > 22 && d < 55 && (dx * fd.x + dz * fd.z) < 0) cand.push(i); }
    for (let k = 0; k < Math.min(2, 3 - near, far.length) && cand.length; k++) { const a = far[k], i = cand[(Math.random() * cand.length) | 0], j = cand[(Math.random() * cand.length) | 0];
      a.x = W[i]; a.z = W[i + 1]; a.target = { x: W[j], z: W[j + 1] }; a.path = null; a.pi = 0; if (Array.isArray(sim.pathQueue)) sim.pathQueue.push(a); st.moved++; }
  }

  const pluginDef = {
    id: 'livestreet', name: 'רחוב חי ביום: מדרכות, קירות, שיחים, עמודים, רכבים, עצים', dept: 'integration', order: 63,
    init(world, api) {
      if (!world || !api) return;
      if (S.world || S.root || S.mats.length || S.geos.length || S.insts.length || S.fleet || S.fleetDay) pluginDef.dispose();
      S.gen++; const g = S.gen;
      S.world = world; S.api = api; S.root = api.group('livestreet'); if (OFF) return;
      if (hookHints(world)) { try { if (typeof api.emit === 'function') api.emit('buildingHints', { src: 'livestreet' }); } catch (_) {} }
      S.t0 = performance.now();   // הבנייה (וטעינת הרכבים) נדחית ל-6 ש' אחרי העלייה — לא לגזול פריימים בהפעלה (בדיקת העשן: "העולם ממשיך לצייר")
      const tryBuild = () => { if (g !== S.gen || !S.root || S.built || performance.now() - S.t0 < 6000) return; try { if (build(world)) { S.built = true; if (P.cars) cars(world, api, g).catch(e => console.warn('[livestreet] cars', e)); try { if (typeof api.emit === 'function') api.emit('livestreet', S.stats); } catch (_) {} } } catch (e) { console.warn('[livestreet] build', e); S.built = true; } };
      S.tryBuild = tryBuild; api.eachTile((t, kind) => { if (kind === 'add' && !S.built) { const tid = setTimeout(() => { const idx = S.timers.indexOf(tid); if (idx >= 0) S.timers.splice(idx, 1); tryBuild(); }, 0); S.timers.push(tid); } });
      try { WIN.YZLiveStreet = S; } catch (_) { /* frozen window */ }
    },
    update(dt, world) {
      if (OFF || !world) return;
      const safeDt = Number.isFinite(dt) && dt >= 0 ? dt : 0;
      let sun = null, cam = null;
      try { sun = world.sun; } catch (_) { sun = null; }
      try { cam = world.camera; } catch (_) { cam = null; }
      // יום/לילה נפרדים: קבוצת "יום בלבד" מוצגת כשהשמש מעל 5°, ונעלמת מתחת ל-3° (היסטרזיס; בין לבין — המצב הקודם נשמר)
      if (S.dayGroup && sun) { try { const el = sun.elevation; if (el > 5 && !S.dayGroup.visible) S.dayGroup.visible = true; else if (el < 3 && S.dayGroup.visible) S.dayGroup.visible = false; } catch (_) {} }
      if (S.fleet && typeof S.fleet.update === 'function') { try { S.fleet.update(safeDt, cam); } catch (e) { /* */ } }
      if (S.fleetDay && S.dayGroup && S.dayGroup.visible && typeof S.fleetDay.update === 'function') { try { S.fleetDay.update(safeDt, cam); } catch (e) { /* */ } }
      if ((S.fleet || S.fleetDay) && WIN.ESH_VEHICLES && typeof WIN.ESH_VEHICLES.tick === 'function' && sun) { try { WIN.ESH_VEHICLES.tick(safeDt, clamp((2 - sun.elevation) / 8, 0, 1), cam); } catch (e) { /* */ } }
      // החזר אור פנסי רחוב כפלי בלילה בלבד (0 ביום; מכויל ל-night-2026-11-30-1..4.jpg, ag/haerez-look)
      if (S.built && Array.isArray(S.mats) && S.mats.length && sun && Number.isFinite(sun.elevation)) { try {
        const night = clamp((2 - sun.elevation) / 8, 0, 1);
        for (const m of S.mats) { const u = m && m.userData && m.userData.uLsLamp; if (!u || !u.value) continue;
          if (m.name === 'livestreet.props') u.value.set(0.165, 0.145, 0.116).multiplyScalar(night);
          else if (m.name === 'livestreet.pavers') u.value.set(0.135, 0.118, 0.095).multiplyScalar(night); }
      } catch (_) {} }
      if (!Number.isFinite(S.tp)) S.tp = 0;
      S.tp += safeDt; if (S.tp > 6) { S.tp = 0; if (P.people) try { people(world); } catch (e) { /* */ } }
      if (!Number.isFinite(S.t)) S.t = 0;
      S.t += safeDt; if (S.t > 1) { S.t = 0; if (!S.built && S.tryBuild) { try { S.tryBuild(); } catch (_) {} } if (S.built && P.trees && !S.vegDone) { try { plantTrees(world); } catch (_) {} } }
    },
    dispose() {
      S.gen++;
      for (const tid of S.timers) { try { clearTimeout(tid); } catch (e) { /* */ } }
      S.timers = [];
      for (const k of ['fleet', 'fleetDay']) if (S[k]) { try { S[k].dispose(); } catch (e) { /* */ } S[k] = null; }
      if (S.root && S.root.parent && typeof S.root.parent.remove === 'function') { try { S.root.parent.remove(S.root); } catch (e) { /* */ } }
      for (const im of S.insts) { try { if (im && typeof im.dispose === 'function') im.dispose(); } catch (e) { /* */ } }
      const tex = new Set();
      for (const m of S.mats) { try { if (m && m.map) tex.add(m.map); } catch (_) {} try { if (m && typeof m.dispose === 'function') m.dispose(); } catch (e) { /* */ } }
      for (const t of tex) { try { if (t && typeof t.dispose === 'function') t.dispose(); } catch (e) { /* */ } }
      for (const g of S.geos) { try { if (g && typeof g.dispose === 'function') g.dispose(); } catch (e) { /* */ } }
      S.insts = []; S.mats = []; S.geos = []; S.built = false; S.vegDone = false; S.dayGroup = null; S.root = null; S.world = null; S.api = null; S.tryBuild = null; S.cars = null; S.trees = null; S.walkPts = null; S.t = 0; S.tp = 0;
    },
  };
  if (typeof YZW !== 'undefined' && YZW && typeof YZW.register === 'function') { try { YZW.register(pluginDef); } catch (_) {} }
})();
