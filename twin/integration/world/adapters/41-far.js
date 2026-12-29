/* הקרקע הרחוקה של העין הגדולה — רצף "רחוב → שכונה → עיר → אשדוד → החוף → ישראל → כדור הארץ" (בקשת אריאל 24.11 04:30).
 * פועל רק במצב העין הגדולה ורק מגובה 90 מ' ומעלה (ברחוב אין שום שינוי — שער התמונות לא מושפע).
 *  1. כיפה: טבעת קוטבית סביב מוקד המצלמה עד 400 ק"מ, על פני כדור (רדיוס כדור הארץ) שמשיק למוקד.
 *     צבע: region_day.jpg (NASA, 24–46°E) בכל מקום — בלי תפר מול הכדור. assets/far/far_ov.png (אשדוד ±100 ק"מ, תא 100 מ') = מסכה: קו חוף OSM ושטח בנוי.
 *     אין זיגזג: קו החוף נקבע לפי פיקסל במרקם (100 מ'), לא לפי ריבועי 1 ק"מ. אין "וילונות": בתוך אריח טעון הכיפה נמחקת (מסכת אריחים),
 *     מחוצה לו הגובה דועך מגובה קצה האריחים ל-0 על פני 2 ק"מ. אריחי "יבשה שטוחה" המשוערים (flatTile) מוסתרים כשהכיפה פעילה.
 *  2. כדור: SphereGeometry עם earth_day_2k.jpg (NASA Blue Marble דרך three-globe, נחלת הכלל), משיק למוקד ומסובב לפי קו הרוחב/האורך שלו.
 * מקור: window.YZFar.view (נכתב ע"י מצב dev בכל פריים): { tx, tz, dist, alt }.
 * עם 48b-ground-look (ברירת מחדל; ?groundlook=0 מחזיר את הכיפה הישנה): במקום משבצות של 180 מ' — רעש חלק וצבעי שדה/חול/עשב כמו באריחים (משוער),
 *     מעבר של ~400 מ' בגבול האריחים, וסגירת הפס הבהיר (שמיים) ליד אריח חסר ובמדרגות גובה: גובה הכיפה נלקח משולי האריחים והיא ממשיכה
 *     רצועה צרה מתחתם. (הקווים הדקים המנוקדים בין שני אריחים טעונים הם עניין אחר: דילוג של כיסוי הקרקע בפיקסל הקצה — מטופל ב-48b.)
 */
(function () {
  'use strict';
  const RE = 6371000, R1 = 12000;          // רדיוס כדור הארץ; עד R1 מהמוקד הכיפה שטוחה (תואם למישור הים של המשחק ולאריחים השטוחים)
  const NR = 48, NS = 96, RMAX = 400000;
  const OV = { o: [66000, 735000], size: 201000 };   // overview.png: פינה צפון-מערבית, 2010 תאים × 100 מ' (ITM אמיתי)
  const REG = { lon: [24, 46], lat: [20, 42] };
  let REF = [0.267, 0.197, 0.099];   // צבע יבשה ממוצע (ליניארי) של מרקם NASA סביב אשדוד — מכויל ב-tools/make_far.py
  const F = { ready: false, loading: false, on: false, gen: 0, grp: null, cap: null, globe: null, at: null, mask: null, maskT: 0, flatHidden: false, view: null, stats: {} };
  if (typeof window !== 'undefined') try { window.YZFar = F; } catch (_) {}

  // ממצא 12: תיקון קודקודי גבול אריח שנותרו OUT מעל הים (pipEN על קצה אריח מחזיר false → דיפוזיה מרימה קיר יבשה +1 מ׳ בתוך הים)
  function fixSeaBorderSpikes(t) {
    if (!t || t.empty || !t.hgt || t.hgt.length !== 1681 || t._seaBorderFixed) return 0;
    const NT = 41, SEA_Y = -2.5, h = t.hgt;
    const isSea = idx => { const v = h[idx]; return typeof v === 'number' && Number.isFinite(v) && v <= -2.0; };
    let fixed = 0;
    const toFix = [];
    for (let r = 0; r < NT; r++) for (let k = 0; k < NT; k++) {
      if (r !== 0 && r !== NT - 1 && k !== 0 && k !== NT - 1) continue;
      const i = r * NT + k;
      const hv = h[i];
      if (typeof hv !== 'number' || !Number.isFinite(hv) || hv <= -0.5) continue;
      const ri = r === 0 ? 1 : (r === NT - 1 ? NT - 2 : r);
      const ki = k === 0 ? 1 : (k === NT - 1 ? NT - 2 : k);
      if (!isSea(ri * NT + ki)) continue;
      const ri2 = r === 0 ? 2 : (r === NT - 1 ? NT - 3 : r);
      const ki2 = k === 0 ? 2 : (k === NT - 1 ? NT - 3 : k);
      let seaSupport = isSea(ri2 * NT + ki2);
      if (!seaSupport && (r === 0 || r === NT - 1)) {
        seaSupport = (k > 0 && isSea(ri * NT + k - 1)) || (k < NT - 1 && isSea(ri * NT + k + 1));
      } else if (!seaSupport) {
        seaSupport = (r > 0 && isSea((r - 1) * NT + ki)) || (r < NT - 1 && isSea((r + 1) * NT + ki));
      }
      if (seaSupport) toFix.push(i);
    }
    if (toFix.length) {
      const geo = t.terrain && t.terrain.geometry;
      const posAttr = geo && geo.attributes && geo.attributes.position;
      const colAttr = geo && geo.attributes && geo.attributes.color;
      for (const i of toFix) {
        try {
          h[i] = SEA_Y;
          if (h[i] !== SEA_Y) continue;
          if (posAttr && posAttr.array && i * 3 + 2 < posAttr.array.length) posAttr.array[i * 3 + 1] = SEA_Y;
          if (colAttr && colAttr.array && i * 3 + 2 < colAttr.array.length) { colAttr.array[i * 3] = 0.78; colAttr.array[i * 3 + 1] = 0.72; colAttr.array[i * 3 + 2] = 0.58; }
          fixed++;
        } catch (_) { /* read-only/frozen height array */ }
      }
      if (fixed) {
        if (posAttr) posAttr.needsUpdate = true;
        if (colAttr) colAttr.needsUpdate = true;
        if (geo && typeof geo.computeVertexNormals === 'function') geo.computeVertexNormals();
      }
    }
    try { if (Object.isExtensible(t)) t._seaBorderFixed = true; } catch (_) {}
    return fixed;
  }

  function computeSeaBox(sea, ocean, camPos) {
    let sx = 0, sz = 0;
    try {
      sx = sea && sea.position && typeof sea.position.x === 'number' && Number.isFinite(sea.position.x) ? sea.position.x : 0;
      sz = sea && sea.position && typeof sea.position.z === 'number' && Number.isFinite(sea.position.z) ? sea.position.z : 0;
      if (sea && sea.visible) return [sx, sz, 7990];
    } catch (_) { sx = 0; sz = 0; }
    try {
      if (ocean && ocean.visible && camPos) {
        const cx = typeof camPos.x === 'number' && Number.isFinite(camPos.x) ? camPos.x : 0;
        const cz = typeof camPos.z === 'number' && Number.isFinite(camPos.z) ? camPos.z : 0;
        return [cx, cz, 14700];
      }
    } catch (_) { /* ignore throwing getters */ }
    return [sx, sz, 0];
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Object.freeze({ fixSeaBorderSpikes, computeSeaBox });
    return;
  }
  // מראה הקרקע של 48b (צבעים + רעש משותפים). null = כבוי → כל הקוד הישן כמו שהיה
  const GLOOK = () => { try { const g = window.YZGroundLook; return g && g.on && g.ready && g.U ? g : null; } catch (_) { return null; } };
  const STRIP = 30;   // מ': רוחב הרצועה שמתחת לשולי אריח טעון (סוגרת מדרגות גובה בין אריחים ובין אריח לכיפה)
  const drop = r => r <= R1 ? 0 : (r * r - R1 * R1) / (2 * RE);   // ירידת פני הכדור מעבר לאזור השטוח (קירוב פרבולי — מספיק עד 400 ק"מ)

  function load(world) {
    if (typeof THREE === 'undefined' || !THREE || typeof THREE.TextureLoader !== 'function') { F.err = 'no THREE'; return Promise.resolve(); }
    F.loading = true; const myGen = F.gen; const L = new THREE.TextureLoader(), base = 'assets/far/';
    const ld = (n, data) => new Promise((ok, no) => L.load(base + n, t => { t.colorSpace = data ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4; ok(t); }, undefined, () => no(new Error(n))));
    return Promise.all([ld('far_ov.png', true), ld('region_day.jpg'), ld('earth_day_2k.jpg')]).then(([ov, reg, earth]) => {
      if (myGen !== F.gen || !F.grp) { try { ov.dispose(); } catch (_) {} try { reg.dispose(); } catch (_) {} try { earth.dispose(); } catch (_) {} return; }
      build(world, ov, reg, earth); F.ready = true;
    })
      .catch(e => { if (myGen === F.gen) { F.err = e.message; console.warn('[far]', e.message); } }).finally(() => { if (myGen === F.gen) F.loading = false; });
  }

  // הכיפה עם צבעי 48b: אותו קו חוף, אותו ים ואותו שטח בנוי; רק צבע היבשה שונה, והמחיקה בתוך אריח משאירה רצועה בשוליים
  function capLook(sh, gl) {
    Object.assign(sh.uniforms, gl.U);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOv; attribute vec2 aReg; varying vec2 vOv; varying vec2 vReg; varying vec3 vWp;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOv = aOv; vReg = aReg; vWp = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uOv, uReg, uMask; uniform vec2 uMask0, uOrg; uniform vec3 uSeaBox, uSea, uRef; uniform vec4 uGlFoc; varying vec2 vOv; varying vec2 vReg; varying vec3 vWp;
${gl.HEAD}`)
      .replace('#include <map_fragment>', `
  vec2 cf = vec2(vWp.x + uOrg.x, uOrg.y - vWp.z) / 1000.0 - uMask0; vec2 cell = floor(cf);
  float inTile = 0.0; if (cell.x >= 0.0 && cell.y >= 0.0 && cell.x < 128.0 && cell.y < 128.0) inTile = texelFetch(uMask, ivec2(cell), 0).r;
  vec4 ov = texture2D(uOv, vOv); vec3 cr = texture2D(uReg, vReg).rgb;
  float inOv = 1.0 - smoothstep(0.44, 0.5, length(vOv - 0.5));
  float rsea = smoothstep(0.02, 0.08, cr.b - cr.r);
  float land = mix(1.0 - rsea, smoothstep(0.35, 0.65, ov.g), inOv);
  vec3 lc = mix(cr, uRef, rsea);                                         // NASA, כמו קודם — למבט רחוק מאוד ולחלל
  float dF = distance(vWp.xz, uGlFoc.xy);
  glNoise(vWp.xz);
  vec3 near = glOpen();                                                  // אותו שדה כמו בתוך האריחים: בלי תפר בגבול
  vec4 big = texture2D(uGlN, vec2(0.6 * vWp.x - 0.8 * vWp.z, 0.8 * vWp.x + 0.6 * vWp.z) / 13700.0);   // כתמים של ק"מ: שוברים את החזרה של הרעש
  vec3 mean = mix(uGlDry, uGlGreen, 0.30 * uGlQ.z), tone = clamp(lc / uRef, vec3(0.55), vec3(1.7)) * mean;   // גוון אזורי לפי NASA, בבהירות של השדה הקרוב
  near *= 0.86 + 0.28 * big.r; tone *= 0.84 + 0.32 * (0.6 * big.g + 0.4 * glA.b);
  vec3 lnd = mix(near, tone, smoothstep(3500.0, 14000.0, dF));
  lnd = mix(lnd, lc, max(uGlFoc.w, smoothstep(60000.0, 220000.0, dF)));
  lnd = mix(lnd, mix(uGlYardB * 0.8, vec3(0.19, 0.18, 0.17), max(uGlFoc.w, smoothstep(20000.0, 60000.0, dF))), clamp(ov.r * inOv, 0.0, 0.6));   // שטח בנוי: אפור-בז' כמו החצרות
  vec3 c = mix(mix(uSea, cr, rsea * mix(1.0, 0.45, inOv)), lnd, land);
  float sea = 1.0 - land;
  bool inBox = abs(vWp.x - uSeaBox.x) < uSeaBox.z && abs(vWp.z - uSeaBox.y) < uSeaBox.z;
  vec2 eb = min(fract(cf), 1.0 - fract(cf)) * 1000.0;
  if (inTile > 0.5 && sea < 0.5 && (min(eb.x, eb.y) > uGlFoc.z || vWp.y < 0.6)) discard;   // בתוך אריח טעון האריח מצייר; בשוליים הכיפה נשארת מתחתיו וסוגרת סדקים
  if (sea > 0.5 && inBox) discard;
  diffuseColor.rgb *= c;`);
  }

  function build(world, ovT, regT, earthT) {
    const W = world.data.W;
    // מסכת אריחים טעונים: 128×128 תאים של 1 ק"מ סביב מרכז הדגימה (1 = יש אריח אמיתי → הכיפה לא מצוירת שם)
    F.mask = new THREE.DataTexture(new Uint8Array(128 * 128 * 4), 128, 128); F.mask.magFilter = F.mask.minFilter = THREE.NearestFilter; F.mask.needsUpdate = true;
    F.mask0 = [Math.floor(W.OX / 1000) - 64, Math.floor(W.OY / 1000) - 64];
    const seaC = new THREE.Color(0x3f86b0).convertSRGBToLinear();
    const U = { uOv: { value: ovT }, uReg: { value: regT }, uMask: { value: F.mask }, uMask0: { value: new THREE.Vector2(F.mask0[0], F.mask0[1]) }, uOrg: { value: new THREE.Vector2(W.OX, W.OY) },
      uSeaBox: { value: new THREE.Vector3(0, 0, 0) }, uSea: { value: new THREE.Vector3(seaC.r, seaC.g, seaC.b) }, uRef: { value: new THREE.Vector3(REF[0], REF[1], REF[2]) }, uLand: { value: new THREE.Vector3(0.75, 0.75, 0.75) },
      uGlFoc: { value: new THREE.Vector4(0, 0, 0, 0) } };   // מוקד הכיפה (x, z), רוחב הרצועה, ומשקל "מבט מהחלל"
    F.U = U;
    const m = new THREE.MeshLambertMaterial({ color: 0xffffff, fog: true });
    m.onBeforeCompile = sh => { Object.assign(sh.uniforms, U); const gl = GLOOK(); F.gl = !!gl; if (gl) return capLook(sh, gl);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aOv; attribute vec2 aReg; varying vec2 vOv; varying vec2 vReg; varying vec3 vWp;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvOv = aOv; vReg = aReg; vWp = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D uOv, uReg, uMask; uniform vec2 uMask0, uOrg; uniform vec3 uSeaBox, uSea, uRef, uLand; varying vec2 vOv; varying vec2 vReg; varying vec3 vWp;`)
        .replace('#include <map_fragment>', `
  vec2 en = vec2(vWp.x + uOrg.x, uOrg.y - vWp.z); vec2 cell = floor(en / 1000.0) - uMask0;
  float inTile = 0.0; if (cell.x >= 0.0 && cell.y >= 0.0 && cell.x < 128.0 && cell.y < 128.0) inTile = texture2D(uMask, (cell + 0.5) / 128.0).r;
  vec4 ov = texture2D(uOv, vOv); vec3 cr = texture2D(uReg, vReg).rgb;
  float inOv = 1.0 - smoothstep(0.44, 0.5, length(vOv - 0.5));          // בתוך עיגול הסקירה (100 ק"מ)
  float rsea = smoothstep(0.02, 0.08, cr.b - cr.r);                      // ים לפי NASA
  float land = mix(1.0 - rsea, smoothstep(0.35, 0.65, ov.g), inOv);      // קו חוף: OSM 100 מ' בעיגול, NASA מחוצה לו
  vec3 lc = mix(cr, uRef, rsea);                                         // NASA אומר ים והסקירה אומרת יבשה → צבע יבשה ממוצע
  vec2 nq = floor(vWp.xz / 180.0); float nz = fract(sin(dot(nq, vec2(12.9898, 78.233))) * 43758.5453);
  lc *= 0.93 + 0.14 * nz;                                                // פרטים עדינים מתחת לפיקסל של NASA
  lc = mix(lc, vec3(0.19, 0.18, 0.17), clamp(ov.r * inOv, 0.0, 0.6));   // שטח בנוי (אפור)
  vec3 c = mix(mix(uSea, cr, rsea * mix(1.0, 0.45, inOv)), lc, land);
  float sea = 1.0 - land;
  bool inBox = abs(vWp.x - uSeaBox.x) < uSeaBox.z && abs(vWp.z - uSeaBox.y) < uSeaBox.z;
  if (inTile > 0.5 && sea < 0.5) discard;          // יבשה של אריח טעון — האריח מצייר
  if (sea > 0.5 && inBox) discard;                 // ים בתוך מישור הים של המשחק — המשחק מצייר (גלים, השתקפות)
  diffuseColor.rgb *= c;`);
    };
    m.customProgramCacheKey = () => { const g = GLOOK(); return g ? 'yz-far-cap-gl1-' + (g.rev || 1) : 'yz-far-cap'; };
    F.cap = new THREE.Mesh(new THREE.BufferGeometry(), m); F.cap.name = 'far-cap'; F.cap.frustumCulled = false; F.cap.renderOrder = -2; F.cap.receiveShadow = false;
    const gm = new THREE.MeshLambertMaterial({ map: earthT, fog: false });
    F.globe = new THREE.Mesh(new THREE.SphereGeometry(RE - 250, 128, 64), gm); F.globe.name = 'far-globe'; F.globe.visible = false; F.globe.renderOrder = -3;
    F.grp.add(F.cap, F.globe);
  }

  // גובה הכיפה כשהיא צריכה לעבור מתחת לשולי האריחים: בתוך אריח טעון — הנקודה הנמוכה בסביבה פחות 1.5 מ'; מחוץ לאריחים — גובה הקצה הקרוב,
  // ממוצע לפי מרחק מ-8 האריחים השכנים, ויורד ל-0 על פני 2 ק"מ. תאי מינימום של 125 מ' לכל אריח נשמרים (WeakMap) כדי שבנייה מחדש תהיה זולה.
  const LOWG = new WeakMap();
  function lowGround(W) {
    const tile = (tx, ty) => { const t = W.tiles.get(tx + '_' + ty); return t && t.terrain && !t.empty && t.hgt && t.hgt.length === 1681 ? t : null; };
    const grid = t => { let g = LOWG.get(t.hgt); if (g) return g; g = new Float32Array(64); for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { let m = Infinity; for (let i = r * 5; i <= r * 5 + 5; i++) for (let j = c * 5; j <= c * 5 + 5; j++) { const h = t.hgt[i * 41 + j]; if (h < m) m = h; } g[r * 8 + c] = m; } LOWG.set(t.hgt, g); return g; };
    const cellMin = (t, u, v, rad) => { const g = grid(t), a = Math.max(0, Math.floor((u - rad) / 125)), b = Math.min(7, Math.floor((u + rad) / 125)), c = Math.max(0, Math.floor((v - rad) / 125)), d = Math.min(7, Math.floor((v + rad) / 125)); let m = Infinity; for (let r = c; r <= d; r++) for (let q = a; q <= b; q++) if (g[r * 8 + q] < m) m = g[r * 8 + q]; return m; };
    return (x, z, rad) => {
      const E = x + W.OX, N = W.OY - z, tx = Math.floor(E / 1000), ty = Math.floor(N / 1000), u = E - tx * 1000, v = (ty + 1) * 1000 - N, here = tile(tx, ty);
      if (here) { let m = cellMin(here, u, v, rad);   // גם השכנים שבטווח: משולש של הכיפה יכול לחצות גבול
        for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { if (!i && !j) continue; if ((i < 0 && u > rad) || (i > 0 && u < 1000 - rad) || (j < 0 && v < 1000 - rad) || (j > 0 && v > rad)) continue; const t = tile(tx + i, ty + j); if (t) m = Math.min(m, cellMin(t, u - i * 1000, v + j * 1000, rad)); }
        return m - 1.5; }
      let s = 0, w = 0, dn = Infinity;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const t = tile(tx + i, ty + j); if (!t) continue; const uu = u - i * 1000, vv = v + j * 1000, pu = Math.max(0, Math.min(1000, uu)), pv = Math.max(0, Math.min(1000, vv)), d = Math.hypot(uu - pu, vv - pv), h = cellMin(t, pu, pv, 1), k = 1 / (d * d + 25); s += h * k; w += k; if (d < dn) dn = d; }
      if (!w) return 0.15; const h = s / w - 1, q = Math.min(1, dn / 2000); return h + (0.15 - h) * q * q * (3 - 2 * q);
    };
  }

  // כיפה סביב המוקד (tx,tz): טבעות גאומטריות 40 מ' → 400 ק"מ
  function buildCap(world, cx, cz) {
    const W = world.data.W, C = world.coords, R = W.radius, n = NR * NS + 1;
    const pos = new Float32Array(n * 3), aOv = new Float32Array(n * 2), aReg = new Float32Array(n * 2), idx = [];
    const edgeH = (x, z) => { const h = W.H(x, z); return h > 0.6 ? h : 0.15; };
    const low = GLOOK() ? lowGround(W) : null;
    const put = (k, x, z) => {
      const dx = x - cx, dz = z - cz, d = Math.hypot(dx, dz);
      if (low) { const y1 = d < R + 3600 ? low(x, z, Math.min(260, 14 + d * 0.11)) : 0.15; pos[k * 3] = x; pos[k * 3 + 1] = Math.max(y1, 0.15) - drop(d); pos[k * 3 + 2] = z; return uvs(k, x, z); }
      let y = 0.15; if (d < R + 2600) { const kk = Math.min(1, (R - 40) / Math.max(d, 1)); const h0 = edgeH(cx + dx * kk, cz + dz * kk); const t = Math.min(1, Math.max(0, (d - R) / 2000)); y = h0 + (0.15 - h0) * t * t * (3 - 2 * t) - 0.35; }
      pos[k * 3] = x; pos[k * 3 + 1] = Math.max(y, 0.15) - drop(d); pos[k * 3 + 2] = z; uvs(k, x, z);
    };
    const uvs = (k, x, z) => {
      const t = C.toRealITM(x, z); aOv[k * 2] = (t.E - OV.o[0]) / OV.size; aOv[k * 2 + 1] = 1 - (OV.o[1] - t.N) / OV.size;
      const g = C.itmToWgs84 ? C.itmToWgs84(t.E, t.N) : { lat: 31.8, lon: 34.65 }; aReg[k * 2] = (g.lon - REG.lon[0]) / (REG.lon[1] - REG.lon[0]); aReg[k * 2 + 1] = (g.lat - REG.lat[0]) / (REG.lat[1] - REG.lat[0]);
    };
    put(0, cx, cz);
    for (let i = 0; i < NR; i++) { const r = 40 * Math.pow(RMAX / 40, i / (NR - 1));
      for (let j = 0; j < NS; j++) { const a = j / NS * Math.PI * 2; put(1 + i * NS + j, cx + Math.cos(a) * r, cz + Math.sin(a) * r); } }
    for (let j = 0; j < NS; j++) idx.push(0, 1 + (j + 1) % NS, 1 + j);
    for (let i = 0; i < NR - 1; i++) for (let j = 0; j < NS; j++) { const a = 1 + i * NS + j, b = 1 + i * NS + (j + 1) % NS, c = a + NS, d = b + NS; idx.push(a, b, c, b, d, c); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aOv', new THREE.BufferAttribute(aOv, 2)); g.setAttribute('aReg', new THREE.BufferAttribute(aReg, 2));
    g.setIndex(idx); g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }

  // כדור משיק למוקד: נקודת המוקד (lat,lon) למעלה, צפון אמיתי → צפון הרשת של המשחק (כולל התכנסות המרידיאנים)
  function placeGlobe(world, cx, cz) {
    const C = world.coords; if (!C.itmToWgs84) return;
    const t = C.toRealITM(cx, cz), g = C.itmToWgs84(t.E, t.N), la = g.lat * Math.PI / 180, lo = g.lon * Math.PI / 180;
    // מערכת הכדור של three: lon0 → +x, lon90 → −z, צפון → +y
    const P = new THREE.Vector3(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo));
    const E = new THREE.Vector3(-Math.sin(lo), 0, -Math.cos(lo)), N = new THREE.Vector3().crossVectors(P, E);
    const S = new THREE.Matrix4().makeBasis(E, P, N.clone().negate()), Rm = S.clone().transpose();   // מפה E→x, P→y, N→−z
    // התכנסות: כיוון הצפון האמיתי בסצנה
    const n2 = C.wgs84ToItm(g.lat + 0.05, g.lon), s2 = C.fromRealITM(n2.E, n2.N), gam = Math.atan2(s2.x - cx, -(s2.z - cz));
    const q = new THREE.Quaternion().setFromRotationMatrix(Rm), qy = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -gam);
    F.globe.quaternion.copy(qy.multiply(q)); F.globe.position.set(cx, -RE - drop(R1 + 1), cz);
  }

  function updMask(world) {
    const W = world.data.W, d = F.mask.image.data; d.fill(0); let n = 0;
    if (W.root && W.root.visible) for (const t of W.tiles.values()) { if (!t.terrain || !t.grp || !t.grp.parent || t.empty) continue; fixSeaBorderSpikes(t); const c = t.tx - F.mask0[0], r = t.ty - F.mask0[1]; if (c < 0 || r < 0 || c >= 128 || r >= 128) continue; d[(r * 128 + c) * 4] = 255; n++; }
    F.mask.needsUpdate = true; F.stats.maskTiles = n; let h = n; for (let i = 0; i < d.length; i += 4) if (d[i]) h = (Math.imul(h, 31) + i) | 0; if (h !== F.sig) { F.sig = h; F.sigT = 0; }   // אילו אריחים טעונים (לגובה הכיפה בשוליים)
  }
  // המסכה משותפת עם חומר הקרקע של 48b: דיונות ליד אריח חסר דוהות לשדה פתוח על פני ~400 מ' (רק כשהכיפה מצוירת)
  function edgeFade(on) { const g = GLOOK() || (window.YZGroundLook && window.YZGroundLook.U ? window.YZGroundLook : null); if (!g) return; const m = g.U.uGlM.value; if (on && F.mask) { g.U.uGlMask.value = F.mask; m.set(F.mask0[0], F.mask0[1], 0, 1); } else { m.w = 0; if (g.one) g.U.uGlMask.value = g.one; } }
  function look(v) {
    const gl = GLOOK(), want = gl ? gl.rev || 1 : 0; if ((F.lookOn || 0) !== want) { F.lookOn = want; F.at = null; F.cap.material.needsUpdate = true; F.mask.magFilter = F.mask.minFilter = want ? THREE.LinearFilter : THREE.NearestFilter; F.mask.needsUpdate = true; }
    if (!want) return;
    F.U.uGlFoc.value.set(F.at ? F.at[0] : v.tx, F.at ? F.at[1] : v.tz, v.alt > 150 ? STRIP : 0, Math.max(0, Math.min(1, (v.alt - 9000) / 30000))); edgeFade(true);
  }
  function hideFlat(world, hide) { if (!world || !world.data || !world.data.W || !world.data.W.tiles) return; for (const t of world.data.W.tiles.values()) if (t.empty && t.grp) t.grp.visible = !hide; F.flatHidden = hide; }

  const nowMs = () => (typeof performance !== 'undefined' && performance && typeof performance.now === 'function') ? performance.now() : Date.now();

  if (typeof YZW === 'undefined' || !YZW.register) return;
  const spec = {
    id: 'far', name: 'העין הגדולה: קרקע רחוקה וכדור הארץ (בלי וילונות וזיגזג)', dept: 'integration (eyecam)', order: 41, late: true,
    init(world, api) {
      if (!world || !api || !world.data || !world.data.W) return;
      if (F.cap || F.globe || F.mask || F.grp) spec.dispose(F.world || world);
      const myGen = ++F.gen; F.err = null; F.ready = false; F.loading = false;
      F.grp = api.group(); F.grp.visible = false; F.world = world;
      if (world.data.W.tiles) for (const t of world.data.W.tiles.values()) fixSeaBorderSpikes(t);
      api.on('tile', ev => { if (myGen !== F.gen) return; if (ev && ev.tile) fixSeaBorderSpikes(ev.tile); });
    },
    update(dt, world) {
      let pl = null, dw = null;
      try { pl = world && world.player; dw = world && world.data && world.data.W; } catch (_) { return; }
      if (!pl || !dw) return;
      if (!Number.isFinite(dt) || dt < 0) dt = 0;
      const v = F.view, on = !!(v && Number.isFinite(v.alt) && Number.isFinite(v.tx) && Number.isFinite(v.tz) && pl.mode === 'dev' && v.alt > 90);
      if (!on) { if (F.on) { if (F.grp) F.grp.visible = false; F.on = false; edgeFade(false); if (F.oceanHidden && F.ocean) { F.ocean.visible = true; F.oceanHidden = false; } hideFlat(world, false); if (world.sky) world.sky.visible = true; if (F.bg !== undefined && world.scene) { world.scene.background = F.bg; F.bg = undefined; } } return; }
      if (!F.ready) { if (!F.loading && !F.err) load(world); return; }
      F.on = true; F.grp.visible = true;
      const t0 = nowMs();
      if (!F.at || Math.hypot(v.tx - F.at[0], v.tz - F.at[1]) > Math.max(300, v.alt * 0.08) || F.at[2] !== world.data.W.radius) {
        const b0 = nowMs(); F.cap.geometry.dispose(); F.cap.geometry = buildCap(world, v.tx, v.tz); F.stats.capMs = +(nowMs() - b0).toFixed(1); placeGlobe(world, v.tx, v.tz); F.at = [v.tx, v.tz, world.data.W.radius]; F.stats.rebuilds = (F.stats.rebuilds || 0) + 1; }
      if (GLOOK() && F.capSig !== F.sig && F.maskT !== undefined) { F.sigT = (F.sigT || 0) + dt; if (F.sigT > 1) { F.capSig = F.sig; F.at = null; } }   // נטענו אריחים: גובה הכיפה בשוליים נבנה שוב, שנייה אחרי שנרגע
      if (world.data.W.root && F.rootVis !== world.data.W.root.visible) { F.rootVis = world.data.W.root.visible; F.maskT = 0; }
      F.maskT -= dt; if (F.maskT <= 0) { F.maskT = 0.25; updMask(world); hideFlat(world, true); }
      if (!F.ocean && world.scene && typeof world.scene.getObjectByName === 'function') F.ocean = world.scene.getObjectByName('maritime-ocean') || null;
      if (F.ocean) { const hide = v.alt > 1500; if (hide && F.ocean.visible) { F.ocean.visible = false; F.oceanHidden = true; } else if (!hide && F.oceanHidden) { F.ocean.visible = true; F.oceanHidden = false; } }
      const sb = computeSeaBox(world.data.W.sea, F.ocean, world.camera && world.camera.position);
      F.U.uSeaBox.value.set(sb[0], sb[1], sb[2]);
      F.cap.visible = v.alt < 2.5e6; F.globe.visible = v.alt > 30000;
      // חלל: מעל 60 ק"מ בלי כיפת השמיים, רקע כהה
      const space = v.alt > 60000;
      if (world.sky) world.sky.visible = !space;
      if (space && world.scene) { if (F.bg === undefined) { F.bg = world.scene.background; F.space = new THREE.Color(0x03060d); } world.scene.background = F.space; }   // כל פריים: תוספים אחרים (אווירה/יופי) קובעים רקע משלהם
      else if (!space && F.bg !== undefined && world.scene) { world.scene.background = F.bg; F.bg = undefined; }
      look(v);
      F.stats.ms = +(nowMs() - t0).toFixed(2);
    },
    dispose(world) {
      F.gen++; world = world || F.world; edgeFade(false);
      if (F.oceanHidden && F.ocean) { try { F.ocean.visible = true; } catch (_) {} F.oceanHidden = false; }
      if (F.on) try { if (world && world.data && world.data.W) hideFlat(world, false); } catch (_) {}
      try { if (world && world.sky) world.sky.visible = true; } catch (_) {}
      if (F.bg !== undefined) try { if (world && world.scene) world.scene.background = F.bg; } catch (_) {}
      F.bg = undefined;
      if (F.cap) {
        try { if (F.cap.parent && F.cap.parent.remove) F.cap.parent.remove(F.cap); } catch (_) {}
        try { if (F.cap.geometry && F.cap.geometry.dispose) F.cap.geometry.dispose(); } catch (_) {}
        try { if (F.cap.material && F.cap.material.dispose) F.cap.material.dispose(); } catch (_) {}
      }
      if (F.globe) {
        try { if (F.globe.parent && F.globe.parent.remove) F.globe.parent.remove(F.globe); } catch (_) {}
        try { if (F.globe.geometry && F.globe.geometry.dispose) F.globe.geometry.dispose(); } catch (_) {}
        if (F.globe.material) {
          try { if (F.globe.material.map && F.globe.material.map.dispose) F.globe.material.map.dispose(); } catch (_) {}
          try { if (F.globe.material.dispose) F.globe.material.dispose(); } catch (_) {}
        }
      }
      try { if (F.grp && F.grp.parent && F.grp.parent.remove) F.grp.parent.remove(F.grp); } catch (_) {}
      try { if (F.mask && F.mask.dispose) F.mask.dispose(); } catch (_) {}
      if (F.U) {
        try { if (F.U.uOv && F.U.uOv.value && F.U.uOv.value.dispose) F.U.uOv.value.dispose(); } catch (_) {}
        try { if (F.U.uReg && F.U.uReg.value && F.U.uReg.value.dispose) F.U.uReg.value.dispose(); } catch (_) {}
      }
      F.on = false; F.ready = false; F.loading = false; F.err = null;
      F.cap = null; F.globe = null; F.mask = null; F.U = null; F.at = null; F.space = null; F.lookOn = undefined; F.sig = F.capSig = undefined; F.sigT = 0;
      F.grp = null; F.ocean = null; F.world = null; F.rootVis = undefined; F.maskT = 0;
    },
  };
  try { YZW.register(spec); } catch (_) {}
})();
