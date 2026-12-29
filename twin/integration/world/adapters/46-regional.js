/* 46-regional.js — מצב אזורי (🗺): קומה בין העיר לכדור הארץ. אזור ראשון: חוף הדרום — אשדוד, אשקלון, קריית מלאכי, קריית גת.
 *
 * מה זה: מבט־על על אזור שלם (28×32 ק"מ) — קרקע (Copernicus GLO-30, תא 100 מ'), כל בניין כקופסה מסובבת אחת (40 אלף, קריאת ציור אחת),
 * כבישים ראשיים, אזורי בינוי/תעשייה/חקלאות, ים, ותוויות ערים ונקודות ציון. נכנסים מהעין הגדולה בכפתור "🗺 אזורי" (מודגש כשמתרחקים
 * מעבר ל-7 ק"מ) או ב-?region=1. התקרבות מתחת ל-2.5 ק"מ / הקשה על נקודה / "🏙 לעיר" → נחיתה בעין הגדולה במקום הזה. התרחקות מעבר
 * ל-160 ק"מ / "🌍 כדור" → כדור הארץ (67-globe). ?region=0 — המודול כבוי (העולם בדיוק כמו קודם).
 *
 * בלי לשבור את העולם (כמו 67-globe): מצב 'overlay' של המארח → העולם מושהה ולא מצויר; לאזור סצנה + מצלמה + WebGLRenderer משלו על
 * קנבס נפרד, רק כל זמן שהוא פתוח. ביציאה: dispose לכל גאומטריה/חומר/טקסטורה + forceContextLoss והסרת הקנבס. הנתונים הגולמיים
 * (≈ 0.6 MB בדחיסה, ≈ 1.6 MB פתוח) נשמרים במטמון בין כניסות; שום אובייקט תלת־ממד לא נשאר.
 *
 * נתונים: data/index.json → regions.<slug> → data/regions/<slug>/{manifest.json, overview.bin.gz (YZR1), overview.json.gz}
 * נבנים ב-twin/pipeline/build_region.py מאריחי כל הארץ (OSM גאופבריק, ODbL + Copernicus) — במסגרת הדגימה של העולם, כמו אשדוד.
 * אזורי התעשייה/מגורים: משוערים מטביעות הבניינים (מסומן "משוער" במסך) כל עוד לא נבנה עם --overpass.
 */
(function (root) {
  'use strict';
  const SEA = -32768, NODATA = -32767, VEX = 1.6;               // הגזמה אנכית לקרקע בלבד (האזור כמעט שטוח); הבניינים בגובה אמיתי
  const MIN_D = 2500, MAX_D = 160000, ENTER_HINT = 7000;
  const CLS_COL = [0xe9e2d4, 0x9aa3c8, 0xf0a860, 0xa9d38a, 0xffd36a];
  const ZONE_COL = ['rgba(240,232,214,.5)', 'rgba(126,120,178,.62)', 'rgba(200,120,170,.5)', 'rgba(150,196,110,.42)', 'rgba(90,120,150,.55)', 'rgba(90,170,90,.45)'];

  // ------------------------------------------------------------------ טהור (נבדק ב-Node: twin/integration/tools/test-regional.js)
  const PURE = Object.freeze({
    /** YZR1 → { ox, oy, gw, gh, step, nb, grid:Int16Array, b:{cx,cy,w,l,h,z,ang,cls} } (קואורדינטות במסגרת הדגימה, מטרים) */
    parseOverview(buf) {
      if (!buf || buf.byteLength < 24) throw new Error('YZR1: קובץ קצר');
      const dv = new DataView(buf), m = String.fromCharCode(dv.getUint8(0), dv.getUint8(1), dv.getUint8(2), dv.getUint8(3));
      if (m !== 'YZR1') throw new Error('YZR1: חתימה שגויה ' + m);
      const ox = dv.getInt32(6, true), oy = dv.getInt32(10, true), gw = dv.getUint16(14, true), gh = dv.getUint16(16, true), step = dv.getUint16(18, true), nb = dv.getUint32(20, true);
      const g0 = 24, b0 = g0 + gw * gh * 2, RS = 14;
      if (buf.byteLength < b0 + nb * RS) throw new Error('YZR1: חסרים נתונים');
      const grid = new Int16Array(gw * gh); for (let i = 0; i < grid.length; i++) grid[i] = dv.getInt16(g0 + i * 2, true);
      const b = { cx: new Float32Array(nb), cy: new Float32Array(nb), w: new Float32Array(nb), l: new Float32Array(nb), h: new Float32Array(nb), z: new Float32Array(nb), ang: new Float32Array(nb), cls: new Uint8Array(nb) };
      for (let i = 0, o = b0; i < nb; i++, o += RS) {
        b.cx[i] = ox + dv.getUint16(o, true) / 2; b.cy[i] = oy + dv.getUint16(o + 2, true) / 2;
        b.w[i] = dv.getUint16(o + 4, true) / 10; b.l[i] = dv.getUint16(o + 6, true) / 10; b.h[i] = dv.getUint16(o + 8, true) / 10;
        b.z[i] = dv.getInt16(o + 10, true) / 10; b.ang[i] = dv.getUint8(o + 12) / 255 * Math.PI; b.cls[i] = dv.getUint8(o + 13);
      }
      return { ox, oy, gw, gh, step, nb, grid, b };
    },
    /** [x0,y0,dx,dy,...] (מטרים מ-o) → [[E,N],...] */
    decM(r, ox, oy) { const out = []; if (!Array.isArray(r)) return out; let x = 0, y = 0; for (let i = 0; i + 1 < r.length; i += 2) { x += r[i]; y += r[i + 1]; out.push([ox + x, oy + y]); } return out; },
    /** גובה קרקע מוצג (מ') מתוך ערך רשת (דצימטרים) */
    gridY(v) { return v === SEA ? -4 : v === NODATA ? 0.6 * VEX : Math.max(0.6, v / 10) * VEX; },
    /** זווית המבט (רדיאנים מהאופק) לפי מרחק: 52° קרוב → 82° רחוק */
    pitch(d) { const t = Math.max(0, Math.min(1, Math.log(Math.max(MIN_D, d) / MIN_D) / Math.log(MAX_D / MIN_D))); return 0.91 + t * 0.52; },
    clampD(d) { return Number.isFinite(d) ? Math.max(MIN_D * 0.6, Math.min(MAX_D * 1.2, d)) : 30000; },
    /** שם קצר לתווית: עד הסוגריים / המקף הארוך, עד 30 תווים */
    short(s) { s = String(s == null ? '' : s).split(/\s[(–]/)[0].trim(); return s.length > 30 ? s.slice(0, 29) + '…' : s; },
    VEX, MIN_D, MAX_D,
  });
  if (typeof module !== 'undefined' && module.exports) module.exports = PURE;
  let _search = '';
  try { _search = root && root.location && typeof root.location.search === 'string' ? root.location.search : ''; } catch (_) { _search = ''; }
  if (!root || !root.YZW || typeof root.YZW.register !== 'function' || /[?&]region=0\b/.test(_search)) return;

  const qs = (() => { try { return new URLSearchParams(root.location ? root.location.search : ''); } catch (_) { return new URLSearchParams(''); } })();
  const BASE = qs.get('regionbase') || 'data/';
  const S = { on: false, built: false, gen: 0, W: null, R: null, cv: null, scene: null, cam: null, sea: null, bld: null, ter: null,
    C: { x: 0, z: 0, d: 30000 }, fly: null, ptr: new Map(), gest: null, ui: {}, labels: [], tex: [], cache: null, loading: null,
    origin: null, ctr: [0, 0], busy: false, fade: { t: 1 }, stats: { loadMs: 0, buildMs: 0, calls: 0, tris: 0, frames: 0, ms: 0 }, ivs: [], tos: [] };
  const $ = id => document.getElementById(id);
  const dev = () => root.YZDev && root.YZDev.D;
  const eio = t => t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2;

  // ------------------------------------------------------------------ טעינה (פעם אחת, למטמון)
  async function fetchBuf(url) {
    const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
    let buf = await r.arrayBuffer();
    if (buf.byteLength >= 2) { const u = new Uint8Array(buf, 0, 2); if (u[0] === 0x1f && u[1] === 0x8b) buf = await new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
    return buf;
  }
  const fetchJSON = async url => JSON.parse(new TextDecoder().decode(await fetchBuf(url)));
  function load() {
    if (S.cache) return Promise.resolve(S.cache);
    if (S.loading) return S.loading;
    const t0 = performance.now();
    S.loading = (async () => {
      const idx = await fetchJSON(BASE + 'index.json'), regs = idx.regions || {}, slug = qs.get('regionslug') && regs[qs.get('regionslug')] ? qs.get('regionslug') : Object.keys(regs)[0];
      if (!slug) throw new Error('אין אזור ב-index.json');
      const mp = BASE + regs[slug].manifest, dir = mp.slice(0, mp.lastIndexOf('/') + 1), m = await fetchJSON(mp);
      const [bin, ov] = await Promise.all([fetchBuf(dir + m.overview.bin), fetchJSON(dir + m.overview.json)]);
      const pack = PURE.parseOverview(bin);
      S.cache = { slug, m, pack, ov }; S.stats.loadMs = Math.round(performance.now() - t0); S.stats.bytes = bin.byteLength;
      return S.cache;
    })();
    S.loading.catch(() => { S.loading = null; });
    return S.loading;
  }

  // ------------------------------------------------------------------ מסגרת: מקומי (x מזרח, z דרום, מטרים ממרכז האזור) ⇄ דגימה ⇄ סצנת העולם
  const toLocal = (E, N) => ({ x: E - S.ctr[0], z: -(N - S.ctr[1]) });
  const toSample = (x, z) => ({ E: x + S.ctr[0], N: S.ctr[1] - z });
  function worldToLocal(x, z) { const c = S.W && S.W.coords; if (!c || !c.toITM) return null; const s = c.toITM(x, z); return s && Number.isFinite(s.E) ? toLocal(s.E, s.N) : null; }
  function localToWorld(x, z) { const c = S.W && S.W.coords; if (!c || !c.toScene) return null; const s = toSample(x, z), p = c.toScene(s.E, s.N); return p && Number.isFinite(p.x) ? p : null; }
  function inWorld(p) { const B = S.W && S.W.data && S.W.data.bounds; return !!(p && B && p.x >= B.minx && p.x <= B.maxx && p.z >= B.minz && p.z <= B.maxz); }

  // ------------------------------------------------------------------ בנייה
  function labelSprite(text, color, big) {
    const cv = document.createElement('canvas'), dpr = 2, fs = (big ? 17 : 12) * dpr, ctx = cv.getContext('2d'), font = `${big ? 800 : 600} ${fs}px Heebo,"Noto Sans Hebrew",system-ui,sans-serif`; ctx.font = font;
    const w = Math.ceil(ctx.measureText(text).width + 16 * dpr), h = Math.ceil(fs * 1.65); cv.width = w; cv.height = h;
    const c2 = cv.getContext('2d'); c2.font = font; c2.direction = 'rtl'; c2.textAlign = 'center'; c2.textBaseline = 'middle';
    c2.fillStyle = big ? 'rgba(8,12,22,.78)' : 'rgba(8,12,22,.62)'; const r = h / 2; c2.beginPath(); c2.moveTo(r, 0); c2.lineTo(w - r, 0); c2.arc(w - r, r, r, -Math.PI / 2, Math.PI / 2); c2.lineTo(r, h); c2.arc(r, r, r, Math.PI / 2, Math.PI * 1.5); c2.fill();
    c2.fillStyle = color; c2.fillText(text, w / 2, h / 2 + dpr);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; S.tex.push(t);
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, sizeAttenuation: false, depthTest: false, depthWrite: false, transparent: true }));
    s.userData.px = [w / dpr, h / dpr]; s.renderOrder = 5; s.center.set(0.5, 0); return s;
  }
  /** מרקם הקרקע: גבהים + ים, אזורים, כבישים ומסדרונות — מצויר פעם אחת על קנבס ונמתח על רשת הקרקע (קריאת ציור אחת) */
  function paintGround(c, lowTier) {
    const { pack: P, ov, m } = c, gw = P.gw, gh = P.gh, Wm = gw * P.step, Hm = gh * P.step;
    const maxPx = lowTier ? 1024 : 2048, k = maxPx / Math.max(Wm, Hm), cw = Math.round(Wm * k), ch = Math.round(Hm * k);
    const small = document.createElement('canvas'); small.width = gw; small.height = gh; const sc = small.getContext('2d'), id = sc.createImageData(gw, gh);
    for (let i = 0; i < gw * gh; i++) {
      const v = P.grid[i]; let r, g, b;
      if (v === SEA) { r = 47; g = 117; b = 166; }
      else { const hm = v === NODATA ? 1 : Math.max(0, v / 10), t = Math.min(1, hm / 260); r = 220 - t * 34; g = 210 - t * 26; b = 172 - t * 30; }   // גוון עדין: הגובה הוא DSM (עצים ובניינים מרימים תאים), התבליט בא מהתאורה
      id.data[i * 4] = r; id.data[i * 4 + 1] = g; id.data[i * 4 + 2] = b; id.data[i * 4 + 3] = 255;
    }
    sc.putImageData(id, 0, 0);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch; const x = cv.getContext('2d');
    x.imageSmoothingEnabled = true; x.drawImage(small, -0.5 * P.step * k, -0.5 * P.step * k, cw, ch);   // פיקסל = תא שמרכזו בנקודת הדגימה
    const X = E => (E - P.ox) * k, Y = N => (P.oy + Hm - N) * k, o = ov.o || [P.ox, P.oy];
    const path = pts => { x.beginPath(); pts.forEach(([E, N], i) => i ? x.lineTo(X(E), Y(N)) : x.moveTo(X(E), Y(N))); };
    for (const z of ov.zones || []) { const pts = PURE.decM(z.r, o[0], o[1]); if (pts.length < 3) continue; path(pts); x.closePath(); x.fillStyle = ZONE_COL[z.k] || ZONE_COL[0]; x.fill(); }
    x.lineCap = 'round'; x.lineJoin = 'round';
    for (const cls of [1, 2, 3]) {
      x.strokeStyle = cls === 3 ? '#f3b33d' : cls === 2 ? 'rgba(255,255,255,.92)' : 'rgba(255,255,255,.45)'; x.lineWidth = (cls === 3 ? 3.2 : cls === 2 ? 1.8 : 0.9) * (lowTier ? 0.7 : 1);
      x.beginPath();
      for (const r of ov.roads || []) { if (r[0] !== cls) continue; let E = o[0], N = o[1]; for (let i = 1; i + 1 < r.length; i += 2) { E += r[i]; N += r[i + 1]; if (i === 1) x.moveTo(X(E), Y(N)); else x.lineTo(X(E), Y(N)); } }
      x.stroke();
    }
    for (const cr of m.corridors || []) {
      const pts = PURE.decM(cr.r, o[0], o[1]); if (pts.length < 2) continue; const rail = /rail/.test(cr.kind);
      x.setLineDash(rail ? [10, 7] : []); x.strokeStyle = rail ? 'rgba(170,90,230,.95)' : 'rgba(255,120,40,.85)'; x.lineWidth = rail ? 3 : 5; path(pts); x.stroke();
    }
    x.setLineDash([]);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; S.tex.push(t);
    S.stats.texPx = cw + 'x' + ch; return t;
  }
  /** קרקע רחוקה (±100 ק"מ סביב אשדוד): אותה מסכת קו חוף OSM של העין הגדולה (assets/far/far_ov.png: G = יבשה, R = בנוי),
   *  צבועה פעם אחת על קנבס. כך מחוץ לאזור רואים יבשה וים במקומם, ולא ים בכל מקום. */
  function farGround(m, scene, lowTier) {
    const F = m.overview && m.overview.far, so = m.sample_offset; if (!F || !so) return;
    const g = S.gen, img = new Image();
    img.onload = () => {
      if (g !== S.gen || !S.scene) return;
      const n = lowTier ? 512 : 1024, cv = document.createElement('canvas'); cv.width = cv.height = n; const x = cv.getContext('2d'); x.drawImage(img, 0, 0, n, n);
      const id = x.getImageData(0, 0, n, n), d = id.data;
      for (let i = 0; i < d.length; i += 4) { const land = d[i + 1] / 255, bu = d[i] / 255 * land; d[i] = 47 + (214 - 47) * land - 20 * bu; d[i + 1] = 117 + (206 - 117) * land - 14 * bu; d[i + 2] = 166 + (168 - 166) * land + 10 * bu; d[i + 3] = 255; }
      x.putImageData(id, 0, 0);
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; S.tex.push(t);
      const pg = new THREE.PlaneGeometry(F.size_m, F.size_m); pg.rotateX(-Math.PI / 2);
      const L = toLocal(F.nw_itm_true[0] + F.size_m / 2 - so.dE, F.nw_itm_true[1] - F.size_m / 2 - so.dN);
      const pl = new THREE.Mesh(pg, new THREE.MeshLambertMaterial({ map: t, depthWrite: false })); pl.position.set(L.x, -0.5, L.z); pl.renderOrder = -2; scene.add(pl);
    };
    img.src = F.png;
  }
  function build(c, lowTier) {
    const t0 = performance.now(), T = THREE, P = c.pack, m = c.m;
    S.ctr = [P.ox + P.gw * P.step / 2, P.oy + P.gh * P.step / 2];
    const cv = document.createElement('canvas'); cv.id = 'yzRegCv'; cv.setAttribute('aria-label', 'מצב אזורי: ' + m.name_he); document.body.appendChild(cv);
    const R = new T.WebGLRenderer({ canvas: cv, antialias: !lowTier, alpha: false, powerPreference: 'high-performance' });
    R.setPixelRatio(Math.min((S.W.renderer && S.W.renderer.getPixelRatio()) || 1, lowTier ? 1 : 1.5)); R.setSize(innerWidth, innerHeight, false); R.outputColorSpace = T.SRGBColorSpace;
    cv.addEventListener('pointerdown', onDown); cv.addEventListener('wheel', onWheel, { passive: false }); S.R = R; S.cv = cv;
    const scene = new T.Scene(), sky = new T.Color(0xa9c9e6); scene.background = sky; scene.fog = new T.Fog(sky, 60000, 200000);
    const cam = new T.PerspectiveCamera(45, 1, 10, 400000);
    scene.add(new T.HemisphereLight(0xe8f1ff, 0x6b6250, 1.6)); const sun = new T.DirectionalLight(0xfff2dc, 1.7); sun.position.set(-0.5, 1, 0.35); scene.add(sun);
    // קרקע: רשת gw×gh (תא 100 מ'), מרקם מצויר
    const gw = P.gw, gh = P.gh, st = P.step, pos = new Float32Array(gw * gh * 3), uv = new Float32Array(gw * gh * 2);
    for (let r = 0; r < gh; r++) for (let q = 0; q < gw; q++) {
      const i = r * gw + q, E = P.ox + q * st, N = P.oy + (gh - r) * st, L = toLocal(E, N);   // נקודת הדגימה: x0 + s·25, y1 − r·25
      pos[i * 3] = L.x; pos[i * 3 + 1] = PURE.gridY(P.grid[i]); pos[i * 3 + 2] = L.z; uv[i * 2] = q / gw; uv[i * 2 + 1] = 1 - r / gh;
    }
    const idx = new Uint32Array((gw - 1) * (gh - 1) * 6); let n = 0;
    for (let r = 0; r < gh - 1; r++) for (let q = 0; q < gw - 1; q++) { const a = r * gw + q, b = a + 1, cc = a + gw, d = cc + 1; idx[n++] = a; idx[n++] = cc; idx[n++] = b; idx[n++] = b; idx[n++] = cc; idx[n++] = d; }
    const tg = new T.BufferGeometry(); tg.setAttribute('position', new T.BufferAttribute(pos, 3)); tg.setAttribute('uv', new T.BufferAttribute(uv, 2)); tg.setIndex(new T.BufferAttribute(idx, 1)); tg.computeVertexNormals();
    const ter = new T.Mesh(tg, new T.MeshLambertMaterial({ map: paintGround(c, lowTier) })); scene.add(ter);
    // ים: מישור אחד בגובה 0 (קודקודי ים ברשת ב-−4 מ')
    const sg = new T.PlaneGeometry(900000, 900000); sg.rotateX(-Math.PI / 2);
    const sea = new T.Mesh(sg, new T.MeshLambertMaterial({ color: 0x2f75a6, depthWrite: false })); sea.position.y = -1; sea.renderOrder = -3; scene.add(sea);
    farGround(m, scene, lowTier);
    // בניינים: קופסה מסובבת אחת לכל בניין — InstancedMesh, קריאת ציור אחת
    const B = P.b, bg = new T.BoxGeometry(1, 1, 1); { const ix = Array.from(bg.index.array); ix.splice(18, 6); bg.setIndex(ix); bg.clearGroups(); } bg.translate(0, 0.5, 0);   // בלי הפאה התחתונה: 10 משולשים לבניין
    const bm = new T.MeshLambertMaterial({ color: 0xffffff });
    const bld = new T.InstancedMesh(bg, bm, P.nb), M = new T.Matrix4(), Q = new T.Quaternion(), V = new T.Vector3(), SC = new T.Vector3(), UP = new T.Vector3(0, 1, 0), col = new T.Color();
    for (let i = 0; i < P.nb; i++) {
      const L = toLocal(B.cx[i], B.cy[i]); Q.setFromAxisAngle(UP, B.ang[i]); V.set(L.x, Math.max(0.6, B.z[i]) * VEX, L.z); SC.set(B.w[i], Math.max(3, B.h[i]), B.l[i]);
      M.compose(V, Q, SC); bld.setMatrixAt(i, M); col.setHex(CLS_COL[B.cls[i]] || CLS_COL[0]); bld.setColorAt(i, col);
    }
    bld.instanceMatrix.needsUpdate = true; if (bld.instanceColor) bld.instanceColor.needsUpdate = true; bld.computeBoundingSphere(); scene.add(bld);
    // תוויות: ערים תמיד; נקודות ציון כשקרוב; "אתם כאן"
    S.labels = [];
    for (const l of m.labels || []) {
      const city = l.kind === 'city', s = labelSprite((city ? '' : '• ') + PURE.short(l.name), city ? '#ffffff' : '#ffd99a', city);
      const L = toLocal(l.x, l.y); s.position.set(L.x, city ? 400 : 120, L.z); s.userData.city = city; scene.add(s); S.labels.push(s);
    }
    if (S.origin && S.origin.local) { const s = labelSprite('📍 אתם כאן', '#7fe0ff', false); s.position.set(S.origin.local.x, 60, S.origin.local.z); s.center.set(0.5, 1.15); s.userData.me = true; scene.add(s); S.labels.push(s); }
    const pri = u => u.me ? 1 : u.city ? 2 : 0; S.labels.sort((a, b) => pri(b.userData) - pri(a.userData));   // עדיפות בהסתרת חפיפות: ערים, אתם כאן, נקודות ציון
    Object.assign(S, { scene, cam, sea, bld, ter, built: true }); S.stats.buildMs = Math.round(performance.now() - t0); S.stats.nb = P.nb;
  }
  function teardown() {
    S.gen++;
    if (!S.built) return;
    try {
      S.scene.traverse(o => {
        try { if (o.geometry) o.geometry.dispose(); } catch (_) {}
        if (o.isInstancedMesh) { try { o.dispose(); } catch (_) {} }
        if (o.material) { try { if (o.material.map) o.material.map.dispose(); o.material.dispose(); } catch (_) {} }
      });
    } catch (_) {}
    for (const t of S.tex) { try { t.dispose(); } catch (_) {} } S.tex = []; S.labels = [];
    if (S.R) { try { S.cv.removeEventListener('pointerdown', onDown); S.cv.removeEventListener('wheel', onWheel); } catch (_) {} try { S.R.dispose(); S.R.forceContextLoss(); } catch (_) {} try { S.cv.remove(); } catch (_) {} }
    Object.assign(S, { scene: null, cam: null, sea: null, bld: null, ter: null, R: null, cv: null, built: false, size: null });
  }

  // ------------------------------------------------------------------ מצלמה וציור
  function placeCam() {
    const C = S.C, cam = S.cam, w = Math.max(1, innerWidth || 1), h = Math.max(1, innerHeight || 1);
    if (S.size !== w + 'x' + h) { S.size = w + 'x' + h; S.R.setSize(w, h, false); }
    const P = S.cache && S.cache.pack, hw = P ? P.gw * P.step / 2 + 15000 : 60000, hh = P ? P.gh * P.step / 2 + 15000 : 60000;
    C.x = Math.max(-hw, Math.min(hw, C.x)); C.z = Math.max(-hh, Math.min(hh, C.z));
    const ph = PURE.pitch(C.d); cam.position.set(C.x, Math.sin(ph) * C.d, C.z + Math.cos(ph) * C.d); cam.up.set(0, 1, 0); cam.lookAt(C.x, 0, C.z);
    cam.aspect = w / h; cam.near = Math.max(5, C.d * 0.02); cam.far = C.d * 6 + 120000; cam.updateProjectionMatrix();
    S.scene.fog.near = C.d * 1.6; S.scene.fog.far = C.d * 5 + 40000;
    const f = 1 / Math.tan(cam.fov * Math.PI / 360), showLm = C.d < 26000, taken = [], v = S._v || (S._v = new THREE.Vector3());
    cam.updateMatrixWorld();
    for (const s of S.labels) {   // תוויות בלי חפיפה: לפי סדר העדיפות (אתם כאן, ערים, נקודות ציון) — תווית שחופפת לקודמת מוסתרת
      const [pw, ph2] = s.userData.px; s.scale.set(pw * 2 / (f * h), ph2 * 2 / (f * h), 1);
      if (!(s.userData.city || s.userData.me || showLm)) { s.visible = false; continue; }
      v.copy(s.position).project(cam); if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) { s.visible = false; continue; }
      const sx = (v.x + 1) / 2 * w, sy = (1 - v.y) / 2 * h + (s.center.y - 0) * ph2, r = [sx - pw / 2 - 2, sy - ph2 - 2, sx + pw / 2 + 2, sy + 2];
      s.visible = !taken.some(q => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1]); if (s.visible) taken.push(r);
    }
  }
  function draw() {
    if (!S.R || !S.scene || !S.cam) return; const t0 = performance.now();
    placeCam(); S.R.render(S.scene, S.cam);
    const i = S.R.info; S.stats.calls = i.render.calls; S.stats.tris = i.render.triangles; S.stats.geoms = i.memory.geometries; S.stats.texs = i.memory.textures; S.stats.frames++;
    S.stats.ms += (performance.now() - t0 - S.stats.ms) * 0.1;
  }
  function flyTo(b, dur, cb) { S.fly = { a: { ...S.C }, b: { x: b.x, z: b.z, d: b.d }, t: 0, dur, cb }; }
  function stepFly(dt) {
    const F = S.fly; if (!F) return; F.t = Math.min(1, F.t + Math.max(0, dt) / Math.max(1e-3, F.dur)); const e = eio(F.t);
    S.C.x = F.a.x + (F.b.x - F.a.x) * e; S.C.z = F.a.z + (F.b.z - F.a.z) * e; S.C.d = Math.exp(Math.log(F.a.d) + (Math.log(F.b.d) - Math.log(F.a.d)) * e);
    if (F.t >= 1) { S.fly = null; if (F.cb) F.cb(); }
  }
  function fadeTo(b, dur, cb) { const el = S.ui.fade; S.fade = { a: el ? +el.style.opacity || 0 : 0, b, t: 0, t0: performance.now(), dur, cb }; }
  function stepFade() { const F = S.fade; if (F.t >= 1) return; F.t = Math.min(1, (performance.now() - F.t0) / Math.max(1, F.dur * 1000)); const v = F.a + (F.b - F.a) * F.t; if (S.ui.fade) { S.ui.fade.style.opacity = v.toFixed(3); S.ui.fade.style.display = v > 0.002 ? 'block' : 'none'; } if (F.t >= 1 && F.cb) { const cb = F.cb; F.cb = null; cb(); } }
  function clearFade() { S.fade = { t: 1 }; S.busy = false; if (S.ui.fade) { S.ui.fade.style.opacity = '0'; S.ui.fade.style.display = 'none'; } }

  // ------------------------------------------------------------------ מעברים
  function enterRegion() {
    if (S.busy || S.on || !S.W) return; const W = S.W, D = dev();
    const x = D && D.on ? D.tx : W.player.pos.x, z = D && D.on ? D.tz : W.player.pos.z;
    S.origin = { x, z, y: Math.max(0, W.data.H(x, z)), d: D && D.on ? D.dist : 3000 };
    S.busy = true; setInfo('<b>🗺 טוען את האזור…</b>');
    load().then(() => fadeTo(1, 0.25, () => { S.busy = false; if (!YZW.setMode('region', false, { x, y: S.origin.y, z })) fadeTo(0, 0.3); }),
      e => { S.busy = false; S.origin = null; YZW.notice('🗺 המצב האזורי לא נטען: ' + e.message, { ms: 3500 }); });
  }
  function landAtLocal(lx, lz) {
    if (S.busy || !S.on) return; const p = localToWorld(lx, lz);
    if (!p || !inWorld(p)) { YZW.notice('🗺 כאן עדיין אין עולם תלת־ממד — הקישו בתוך אזור העיר', { kind: 'info', ms: 2400 }); return; }
    S.busy = true;
    flyTo({ x: lx, z: lz, d: MIN_D }, 0.9, () => fadeTo(1, 0.25, () => {
      const W = S.W; S.busy = false; S.landing = true;
      try { YZW.setMode('dev', false, { x: p.x, y: Math.max(0, W.data.H(p.x, p.z)), z: p.z }); } finally { S.landing = false; }
      const D = dev(); if (D && D.on) { D.tx = p.x; D.tz = p.z; D.dist = 6000; D.fly = { a: { x: p.x, z: p.z, d: 6000 }, b: { x: p.x, z: p.z, d: 1400 }, t: 0 }; }
      fadeTo(0, 0.6);
    }));
  }
  function backToCity() { if (!S.on) return; const o = S.origin && S.origin.local; if (o && inWorld(localToWorld(o.x, o.z))) landAtLocal(o.x, o.z); else landAtLocal(S.C.x, S.C.z); }
  function toGlobe() {
    if (S.busy || !S.on) return; const G = root.YZGlobe;
    if (!G || typeof G.enter !== 'function') { S.C.d = MAX_D; return; }
    const o = S.origin; S.busy = true;
    fadeTo(1, 0.25, () => { S.busy = false; if (YZW.setMode('dev', false, o ? { x: o.x, y: o.y, z: o.z } : undefined)) { const D = dev(); if (D) { if (o) { D.tx = o.x; D.tz = o.z; } D.dist = 6000; } G.enter(); } else fadeTo(0, 0.3); });
  }

  // ------------------------------------------------------------------ קלט: גרירה = הזזה, צביטה/גלגלת = זום, הקשה = נחיתה
  function mPerPx() { return 2 * S.C.d * Math.tan(22.5 * Math.PI / 180) / Math.max(1, innerHeight || 1); }
  function zoomBy(f) { if (S.busy || !Number.isFinite(f) || f <= 0) return; S.fly = null; S.C.d = PURE.clampD(S.C.d * f); if (S.C.d < MIN_D) backToCity(); else if (S.C.d > MAX_D) toGlobe(); }
  function ground(cx, cy) {
    const r = S.cv.getBoundingClientRect(), v = new THREE.Vector3((cx - r.left) / r.width * 2 - 1, -((cy - r.top) / r.height) * 2 + 1, 0.5).unproject(S.cam).sub(S.cam.position).normalize();
    if (v.y > -1e-3) return null; const t = -S.cam.position.y / v.y; return { x: S.cam.position.x + v.x * t, z: S.cam.position.z + v.z * t };
  }
  function onDown(e) { if (!S.on) return; S.ptr.set(e.pointerId, { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t: performance.now() }); if (S.ptr.size === 2) { const [a, b] = [...S.ptr.values()]; S.gest = { d: Math.hypot(a.x - b.x, a.y - b.y), dist: S.C.d }; } }
  function onMove(e) {
    if (!S.on) return; const p = S.ptr.get(e.pointerId); if (!p) return; const dx = e.clientX - p.x, dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY;
    if (S.ptr.size === 1 && !S.busy) { S.fly = null; const k = mPerPx(); S.C.x -= dx * k; S.C.z -= dy * k / Math.max(0.35, Math.sin(PURE.pitch(S.C.d))); }
    else if (S.ptr.size === 2 && S.gest && !S.busy) { const [a, b] = [...S.ptr.values()], d = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)); S.fly = null; S.C.d = PURE.clampD(S.gest.dist * S.gest.d / d); if (S.C.d < MIN_D) backToCity(); else if (S.C.d > MAX_D) toGlobe(); }
  }
  function onUp(e) {
    if (!S.on) return; const p = S.ptr.get(e.pointerId); S.ptr.delete(e.pointerId); if (S.ptr.size < 2) S.gest = null;
    if (p && S.ptr.size === 0 && Math.hypot(e.clientX - p.x0, e.clientY - p.y0) < 10 && performance.now() - p.t < 450 && !S.busy && S.cam) { const g = ground(e.clientX, e.clientY); if (g) landAtLocal(g.x, g.z); }
  }
  function onWheel(e) { if (!S.on) return; e.preventDefault(); zoomBy(e.deltaY > 0 ? 1.18 : 0.85); }

  // ------------------------------------------------------------------ ממשק
  function ui() {
    const st = document.createElement('style'); st.textContent = `#yzRegB{position:fixed;z-index:13;left:84px;top:calc(env(safe-area-inset-top) + 180px);font-weight:700;font-size:13px;padding:6px 10px;min-height:36px;display:none}
body[data-yz-mode=dev] #yzRegB,body[data-yz-mode=region] #yzRegB{display:block}
body[data-yz-mode=region] #yzRegB{left:8px!important;top:calc(env(safe-area-inset-top) + 180px)!important}
#yzRegB.hint{box-shadow:0 0 0 2px #7fe0ff,0 0 14px #7fe0ffaa}
#yzRegCv{position:fixed;inset:0;width:100vw;height:100vh;z-index:10;display:block;touch-action:none}
#yzRegFade{position:fixed;inset:0;z-index:11;background:#0b1420;opacity:0;display:none;pointer-events:none}
#yzRegInfo{position:fixed;z-index:12;left:8px;right:8px;bottom:calc(env(safe-area-inset-bottom) + 10px);max-width:460px;margin:0 auto;background:rgba(10,14,24,.88);border:1px solid #ffffff1f;border-radius:14px;padding:7px 11px;color:#eef3f8;font-size:12px;direction:rtl;display:none}
body[data-yz-mode=region] #yzRegInfo,#yzRegInfo.load{display:block}
#yzRegInfo b{font-size:14px}#yzRegInfo .m{color:#9aa6b6;font-size:11px;margin-top:2px}#yzRegInfo .a{color:#7d8a9a;font-size:10px;margin-top:3px}
#yzRegInfo .lg{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:4px;font-size:11px}#yzRegInfo .lg i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-left:4px;vertical-align:-1px}
#yzRegZ{position:fixed;z-index:12;left:8px;top:calc(env(safe-area-inset-top) + 268px);display:none;flex-direction:column;gap:6px}
body[data-yz-mode=region] #yzRegZ{display:flex}#yzRegZ .btn{width:42px;height:42px;padding:0;font-size:20px}`;
    document.head.appendChild(st); S.ui.style = st;
    const b = document.createElement('button'); b.id = 'yzRegB'; b.className = 'btn'; b.setAttribute('aria-label', 'מצב אזורי או חזרה לעיר');
    b.onclick = () => { if (S.on) backToCity(); else enterRegion(); }; document.body.appendChild(b); S.ui.btn = b;
    const f = document.createElement('div'); f.id = 'yzRegFade'; document.body.appendChild(f); S.ui.fade = f;
    const i = document.createElement('div'); i.id = 'yzRegInfo'; i.setAttribute('role', 'status'); document.body.appendChild(i); S.ui.info = i;
    const z = document.createElement('div'); z.id = 'yzRegZ'; z.innerHTML = '<button class="btn" aria-label="התקרבות">＋</button><button class="btn" aria-label="התרחקות">−</button><button class="btn" aria-label="כדור הארץ">🌍</button>';
    z.children[0].onclick = () => zoomBy(0.6); z.children[1].onclick = () => zoomBy(1.6); z.children[2].onclick = () => toGlobe(); document.body.appendChild(z); S.ui.zoom = z;
    label();
  }
  /** הכפתור יושב משמאל לכפתור הכדור, באותה שורה (לא מתחת – שם תג הגרסה) */
  function placeBtn() { const g = $('yzGlobeB'), b = S.ui.btn; if (!g || !b) return; const r = g.getBoundingClientRect(); if (r.width > 0 && r.height > 0) { const L = Math.round(r.right + 6), T = Math.round(r.top), k = L + ',' + T; if (k !== S.btnPos) { S.btnPos = k; b.style.left = L + 'px'; b.style.top = T + 'px'; } } }   // כתיבה רק כשהמיקום השתנה
  function label() { if (S.ui.btn) S.ui.btn.textContent = S.on ? '🏙 לעיר' : '🗺 אזורי'; }
  function setInfo(html) { const i = S.ui.info; if (!i) return; i.innerHTML = html; i.classList.toggle('load', !S.on && !!html); if (!S.on && html) S.tos.push(setTimeout(() => { if (!S.on && S.ui.info) S.ui.info.classList.remove('load'); }, 4000)); }
  let infoT = 0;
  function info(dt) {
    infoT -= dt; if (infoT > 0 || !S.cache) return; infoT = 0.5; const m = S.cache.m, st = m.stats || {};
    const km = S.C.d >= 10000 ? Math.round(S.C.d / 1000) : (S.C.d / 1000).toFixed(1), est = /משוער/.test((m.sources || {}).zones || '');
    const lg = [['מגורים', '#e9e2d4'], ['תעשייה ומסחר', '#9aa3c8'], ['ציבורי', '#f0a860'], ['חקלאות', '#a9d38a'], ["40 מ'+", '#ffd36a']].map(([t, c]) => `<span><i style="background:${c}"></i>${t}</span>`).join('')
      + '<span><i style="background:#f3b33d"></i>כביש ראשי</span><span><i style="background:#aa5ae6"></i>מסילה</span>';
    S.ui.info.innerHTML = `<b>🗺 ${m.name_he}</b> · ${(st.buildings || 0).toLocaleString('he-IL')} בניינים · גובה ${km} ק״מ`
      + `<div class="lg">${lg}</div>`
      + '<div class="m">גרירה = הזזה · צביטה/גלגלת = זום · הקשה = נחיתה בעיר · התרחקות = כדור הארץ</div>'
      + `<div class="a">© OpenStreetMap contributors (ODbL) · Copernicus GLO-30 · גבהי בניינים: כלל אצבע${est ? ' · אזורי מגורים/תעשייה: משוער מטביעות הבניינים' : ''}</div>`;
  }

  function start(world) {
    const P = S.cache.pack; S.ctr = [P.ox + P.gw * P.step / 2, P.oy + P.gh * P.step / 2];
    S.origin.local = worldToLocal(S.origin.x, S.origin.z);
    build(S.cache, !!(world && world.quality && world.quality.tier === 'low'));
    const o = S.origin.local || { x: 0, z: 0 }; S.C = { x: o.x, z: o.z, d: Math.max(MIN_D * 1.6, Math.min(60000, S.origin.d || 6000)) };
    const asp = Math.max(0.3, (innerWidth || 1) / Math.max(1, innerHeight || 1)), fit = P.gw * P.step / (2 * Math.tan(22.5 * Math.PI / 180) * Math.min(asp, 1.3)) * 0.8;
    flyTo({ x: o.x * 0.5, z: o.z * 0.5, d: Math.max(S.C.d, Math.max(30000, Math.min(70000, fit))) }, 1.8);
    fadeTo(0, 0.5); infoT = 0; if (S.ui.info) S.ui.info.classList.remove('load');
  }

  // ------------------------------------------------------------------ רישום
  try { root.YZRegion = { S, PURE, enter: enterRegion, back: backToCity, toGlobe, load, stats: () => Object.assign({ on: S.on, d: S.C.d, x: S.C.x, z: S.C.z, cached: !!S.cache }, S.stats) }; } catch (_) {}
  const def = {
    id: 'region', name: 'מצב אזורי: חוף הדרום (בין העיר לכדור)', dept: 'integration (מצבי עיר/אזור/ארץ)', order: 46, provides: ['region'],
    requires: () => !!(typeof window !== 'undefined' && window.THREE && THREE.WebGLRenderer && THREE.InstancedMesh && window.YZW && typeof DecompressionStream === 'function'),
    init(world) {
      if (!world || !world.renderer) return;
      if (S.W || S.ui.btn) def.dispose(S.W || world);
      S.W = world; ui();
      addEventListener('pointermove', onMove); addEventListener('pointerup', onUp); addEventListener('pointercancel', onUp);
      S.keyFn = e => { if (e.code === 'Escape' && S.on && !S.busy) { e._yzHandled = true; e.stopImmediatePropagation(); backToCity(); } }; addEventListener('keydown', S.keyFn, true);
      S.blurFn = () => { S.ptr.clear(); S.gest = null; }; addEventListener('blur', S.blurFn);
      if (YZW.bus && YZW.bus.on) S.unMode = YZW.bus.on('mode', e => { const nx = e && (e.id || e.to); if (nx && nx !== 'region' && nx !== 'dev' && nx !== 'globe' && (S.busy || S.fade.t < 1)) clearFade(); });
      if (qs.get('region') === '1') { const t0 = performance.now(), iv = setInterval(() => { if (!S.W) { clearInterval(iv); return; } if (world.stats && world.stats.startMs && YZW.ready) { clearInterval(iv); S.tos.push(setTimeout(() => { if (!S.W) return; if (YZW.mode() !== 'dev') YZW.setMode('dev'); S.tos.push(setTimeout(() => { if (S.W) enterRegion(); }, 300)); }, 400)); } else if (performance.now() - t0 > 30000) clearInterval(iv); }, 100); S.ivs.push(iv); }
    },
    update(dt) {
      try {
        if (!Number.isFinite(dt) || dt < 0) dt = 0;
        stepFade();
        if (S.on && S.built) { stepFly(dt); draw(); info(dt); return; }
        const D = dev(); if (S.ui.btn) S.ui.btn.classList.toggle('hint', !!(D && D.on && D.dist >= ENTER_HINT && D.dist <= 400000));
        if (D && D.on && S.ui.btn && (S.posT = (S.posT || 0) - dt) <= 0) { S.posT = 0.5; placeBtn(); }
      } catch (_) {}
    },
    dispose(world) {
      for (const iv of S.ivs) clearInterval(iv); for (const to of S.tos) clearTimeout(to); S.ivs = []; S.tos = [];
      try { removeEventListener('pointermove', onMove); removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp); if (S.keyFn) removeEventListener('keydown', S.keyFn, true); if (S.blurFn) removeEventListener('blur', S.blurFn); } catch (_) {}
      if (S.unMode) { try { S.unMode(); } catch (_) {} S.unMode = null; }
      S.ptr.clear(); S.gest = null; clearFade(); S.on = false; S.fly = null; S.origin = null; teardown();
      for (const k of ['btn', 'fade', 'info', 'zoom', 'style']) { try { if (S.ui[k]) S.ui[k].remove(); } catch (_) {} }
      S.ui = {}; S.W = null;
    },
    modes: [{
      id: 'region', name: 'מצב אזורי', icon: '🗺', sub: 'אשדוד · אשקלון · קריית גת', kind: 'overlay', group: 'dev',
      enter(world, from, pos) {
        if (!S.origin) { const px = pos && Number.isFinite(pos.x) ? pos.x : 0, pz = pos && Number.isFinite(pos.z) ? pos.z : 0; S.origin = { x: px, z: pz, y: pos && Number.isFinite(pos.y) ? pos.y : 0, d: 3000 }; }
        S.on = true; S.ptr.clear(); S.gest = null; label();
        { const t = $('toast'); if (t) t.style.display = 'none'; document.body.classList.remove('yz-toast-open'); }
        if (S.cache) start(world);
        else {   // כניסה ישירה (תפריט המצבים / setMode) לפני שהנתונים נטענו: מסך טעינה, והבנייה בסיום הטעינה
          if (S.ui.fade) { S.ui.fade.style.opacity = '1'; S.ui.fade.style.display = 'block'; }
          if (S.ui.info) S.ui.info.innerHTML = '<b>🗺 טוען את האזור…</b>';
          const g = S.gen; load().then(() => { if (S.on && g === S.gen && !S.built) start(world); },
            e => { if (S.on && g === S.gen) { YZW.notice('🗺 המצב האזורי לא נטען: ' + e.message, { ms: 3500 }); clearFade(); YZW.setMode('dev'); } });
        }
      },
      exit() { S.on = false; S.fly = null; S.busy = false; if (!S.landing) clearFade(); teardown(); S.origin = null; label(); },
      update(dt, world) { const o = S.origin || (world && world.player && world.player.pos) || { x: 0, y: 0, z: 0 }; return { x: Number.isFinite(o.x) ? o.x : 0, y: Number.isFinite(o.y) ? o.y : 0, z: Number.isFinite(o.z) ? o.z : 0, speed: 0 }; },
    }],
  };
  try { root.YZW.register(def); } catch (_) {}
})(typeof window !== 'undefined' ? window : globalThis);
