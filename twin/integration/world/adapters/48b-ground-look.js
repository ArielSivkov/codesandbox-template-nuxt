/* 48b-ground-look — מראה הקרקע: שטח פתוח שבור לחול, עשב יבש (בז') וירוק עונתי; חצרות בין הבתים באפור-בז' בהיר; גרעין עדין ליד המצלמה.
 * משוער: כל הצבעים נבחרו בעין לפי התמונות של אשדוד (לא מדידה, לא אורתופוטו). הכתמים הם רעש קבוע לפי מיקום — לא מיפוי של שדות אמיתיים.
 * לא משנה גבהים, אריחים או מחלקות כיסוי קרקע: רק עוטף את חומר הקרקע אחרי מחלקת הצמחייה (48) ומחליף צבעים ב-SPECIES_DB.ground (מוחזרים בכיבוי).
 * עונה: חלק הירוק בשדה לפי טבלת meadow.green (ינואר ירוק חלקי, קיץ כמעט אפס). אפס קריאות ציור ואפס משולשים; מרקם רעש אחד 256×256 שנוצר בקוד.
 * 41-far.js משתמש באותם צבעים ובאותו רעש (window.YZGroundLook), כדי שלא יהיה תפר בין האריחים לקרקע הרחוקה. כיבוי: ?groundlook=0
 */
(function () {
  'use strict';
  const N = 256, TAG = '|yz-gl1';
  // ---------- צבעים (ליניאריים, 0..1; משוער). הערכים כוונו כך שעל המסך בצהרי ינואר יתקבל בערך הגוון שבהערה
  const COL = {
    sand: [0.600, 0.465, 0.265],    // חול                  ~ (196,184,154)
    dry: [0.385, 0.306, 0.168],     // עשב יבש, בז'         ~ (170,158,122)
    green: [0.185, 0.207, 0.090],   // עשבייה ירוקה עמומה   ~ (118,127,80)
    bush: [0.110, 0.130, 0.064],    // שיחים                ~ (82,94,60)
    lawn: [0.135, 0.213, 0.068],    // מדשאה                ~ (98,128,68)
    dormant: [0.240, 0.255, 0.105], // מדשאה רדומה בחורף    ~ (136,144,96)
    yardA: [0.600, 0.538, 0.425],   // חצר: ריצוף בהיר (מוכפל בטקסטורת הקרקע הקיימת, ממוצע ליניארי 0.71)
    yardB: [0.520, 0.450, 0.330],   // חצר: אדמה
    yardC: [0.360, 0.365, 0.240],   // חצר: ירק דליל
  };
  const GREEN_MAX = 0.50, SAND_SHARE = 0.24;   // חלק הירוק בשיא (מרץ) וחלק החול בשטח פתוח — משוער

  // ---------- רעש: כתמים מחזוריים בכמה גדלים, מפולג אחיד (דטרמיניסטי — אותה תמונה בכל טעינה)
  function rng(a) { return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
  const M = N - 1;
  function blur(v, r) {   // טשטוש תיבה מחזורי (x ואז y) בסכום רץ; שלושה כאלה ≈ גאוס — רעש בלי כיוון ובלי קווי סריג
    const t = new Float32Array(N * N), w = 1 / (2 * r + 1);
    for (let y = 0; y < N; y++) { const o = y * N; let s = 0; for (let i = -r; i <= r; i++) s += v[o + (i & M)]; for (let x = 0; x < N; x++) { t[o + x] = s * w; s += v[o + ((x + r + 1) & M)] - v[o + ((x - r) & M)]; } }
    for (let x = 0; x < N; x++) { let s = 0; for (let i = -r; i <= r; i++) s += t[(i & M) * N + x]; for (let y = 0; y < N; y++) { v[y * N + x] = s * w; s += t[((y + r + 1) & M) * N + x] - t[((y - r) & M) * N + x]; } }
  }
  function channel(out, k, seed, radii, gain) {   // כותב ערוץ k של out (RGBA): סכום כתמים בגדלים יורדים, ואז השוואת היסטוגרמה
    const v = new Float32Array(N * N); let amp = 1;
    radii.forEach((r, o) => {
      const R = rng(seed * 7919 + o * 104729), u = new Float32Array(N * N); for (let i = 0; i < u.length; i++) u[i] = R() - 0.5;
      if (r > 0) for (let p = 0; p < 3; p++) blur(u, r);
      let q = 0; for (let i = 0; i < u.length; i++) q += u[i] * u[i]; const g = amp / Math.sqrt(q / u.length + 1e-12); for (let i = 0; i < u.length; i++) v[i] += u[i] * g; amp *= gain;
    });
    let lo = Infinity, hi = -Infinity; for (let i = 0; i < v.length; i++) { if (v[i] < lo) lo = v[i]; if (v[i] > hi) hi = v[i]; }
    const B = 4096, h = new Uint32Array(B + 1), s = (B - 1) / Math.max(1e-6, hi - lo); for (let i = 0; i < v.length; i++) h[((v[i] - lo) * s | 0) + 1]++;
    for (let i = 1; i <= B; i++) h[i] += h[i - 1];
    for (let i = 0; i < v.length; i++) { const b = (v[i] - lo) * s | 0; out[i * 4 + k] = Math.min(255, Math.floor((h[b] + h[b + 1]) * 128 / v.length)); }
  }
  function noiseBytes() { const d = new Uint8Array(N * N * 4), big = [18, 9, 4, 2, 1]; channel(d, 0, 11, big, 0.60); channel(d, 1, 23, big, 0.62); channel(d, 2, 37, [14, 7, 3, 1], 0.62); channel(d, 3, 51, [2, 1, 0], 1.05); return d; }
  // ספים: איזה ערך של שדה הרעש משאיר חלק q של השטח מתחתיו (אותם משקלות כמו ב-glOpen)
  const WT = [0.44, 0.36, 0.20];
  let QT = null;
  function quantile(q) { if (!QT) { const R = rng(977); QT = new Float32Array(4096); for (let i = 0; i < QT.length; i++) QT[i] = R() * WT[0] + R() * WT[1] + R() * WT[2]; QT.sort(); } return QT[Math.max(0, Math.min(QT.length - 1, Math.round(q * (QT.length - 1))))]; }
  function season(green) { const g = Math.max(0, Math.min(1, Number.isFinite(green) ? green : 0)); return [g < 0.02 ? 2 : quantile(1 - GREEN_MAX * g), quantile(SAND_SHARE), 0.52 + 0.38 * g]; }

  // ---------- GLSL
  const HEAD = `
uniform sampler2D uGlN, uGlMask; uniform vec4 uGlQ, uGlM; uniform vec2 uGlOrg; uniform vec3 uGlSand, uGlDry, uGlGreen, uGlBush, uGlYardA, uGlYardB, uGlYardC;
vec4 glA, glB, glC; float glSandK = 0.0;   // glSandK: כמה מהפיקסל הוא חול ים או דיונה (שם אין גרעין, נשארים גלי החול של הבסיס)
void glNoise(vec2 p) {   // שלוש סקאלות: 2.6 ק"מ, 610 מ', 170 מ' (כתמים של ~600, ~140, ~35 מ' ומטה), כל אחת בכיוון אחר
  glB = texture2D(uGlN, vec2(0.8 * p.x + 0.6 * p.y, 0.8 * p.y - 0.6 * p.x) * 0.00163934 + 0.37);
  glA = texture2D(uGlN, (p + (glB.gb - 0.5) * 240.0) * 0.000384615);
  glC = texture2D(uGlN, vec2(0.28 * p.x + 0.96 * p.y, 0.28 * p.y - 0.96 * p.x) * 0.00588235 + 0.71);
}
vec3 glOpen() {   // שדה: ירוק עונתי – בז' יבש – חול, מעברים רחבים, ומעט שיחים
  float t = glA.r * ${WT[0].toFixed(2)} + glB.g * ${WT[1].toFixed(2)} + glC.b * ${WT[2].toFixed(2)};
  float gr = smoothstep(uGlQ.x - 0.16, uGlQ.x + 0.16, t + (glC.r - 0.5) * 0.10), sa = 1.0 - smoothstep(uGlQ.y - 0.20, uGlQ.y + 0.20, t + (glC.g - 0.5) * 0.08);
  vec3 c = mix(mix(uGlDry, uGlSand, sa), mix(uGlGreen, uGlDry, 0.30 * glC.g), gr * uGlQ.z);
  c = mix(c, uGlBush, smoothstep(0.70, 0.95, glC.r * 0.62 + glB.b * 0.38) * 0.42);
  return c * (0.85 + 0.30 * (glB.r * 0.35 + glC.g * 0.40 + glA.b * 0.25));
}
vec3 glDune() {   // דיונה מיוצבת: חול, בז' וכתמי שיחים
  vec3 c = mix(uGlSand * 1.10, uGlDry, smoothstep(0.35, 0.90, glB.g * 0.6 + glC.b * 0.4) * 0.55);
  c = mix(c, uGlBush * 1.3, smoothstep(0.60, 0.90, glC.r * 0.6 + glB.b * 0.4) * 0.45);
  return c * (0.90 + 0.20 * glC.g);
}
vec3 glLawn(vec3 g) { return mix(g, uGlDry, smoothstep(0.50, 0.92, glB.r * 0.5 + glC.b * 0.5) * 0.34) * (0.86 + 0.28 * glC.g); }
vec3 glYard() {   // בין הבתים: ריצוף בהיר, אדמה, ומעט ירק דליל
  vec3 c = mix(uGlYardA, uGlYardB, smoothstep(0.25, 0.75, glC.g * 0.55 + glB.b * 0.45));
  c = mix(c, uGlYardC, smoothstep(0.62, 0.90, glC.b * 0.6 + glB.r * 0.4) * 0.45);
  return c * (0.93 + 0.14 * glC.r);
}
`;
  const V_HEAD = 'varying vec3 vGlW;\n', V_ANCHOR = '#include <worldpos_vertex>', V_BODY = V_ANCHOR + '\nvGlW = (modelMatrix * vec4(transformed, 1.0)).xyz;';
  const F_COLOR = '#include <color_fragment>', F_DETAIL = '#include <alphamap_fragment>';
  // חצרות: צבע הקודקוד ה"עירוני" (r ≤ 0.60) הופך לאפור-בז'; חול וחוף (r ≥ 0.74) נשארים כמו שהם. לכן גם שולי החוף עוברים מחול לחצר ולא לירוק
  const F_YARD = F_COLOR + `
glNoise(vGlW.xz);
#ifdef USE_COLOR
{ vec3 glV = max(vColor.rgb, vec3(1e-3)); glSandK = smoothstep(0.60, 0.74, glV.r); diffuseColor.rgb *= mix(glYard(), glV, glSandK) / glV; }
#endif`;
  // גרעין עדין: שתי דגימות (פרטים של ~1 ס"מ ושל ~5–20 ס"מ) רק עד 20 מ' מהמצלמה, ומעט אבנים ועלים. הנגזרות מחושבות מחוץ לתנאי
  const F_GRAIN = `{ float glD = distance(vGlW, cameraPosition); vec2 g1 = vGlW.xz * 0.61, g2 = vec2(0.6 * vGlW.x + 0.8 * vGlW.z, 0.6 * vGlW.z - 0.8 * vGlW.x) * 0.155, d1 = dFdx(g1), e1 = dFdy(g1), d2 = dFdx(g2), e2 = dFdy(g2);
  if (glD < 20.0) { float n1 = textureGrad(uGlN, g1, d1, e1).a,
    #ifdef YZ_LITE
    n2 = 0.5,
    #else
    n2 = textureGrad(uGlN, g2, d2, e2).a,
    #endif
    gk = (1.0 - smoothstep(8.0, 20.0, glD)) * (1.0 - glSandK);
    diffuseColor.rgb *= 1.0 + ((n1 - 0.5) * 0.55 + (n2 - 0.5) * 0.45) * uGlQ.w * gk;
    diffuseColor.rgb *= (1.0 - 0.40 * gk * smoothstep(0.86, 0.95, n1 * 0.8 + n2 * 0.2)) * (1.0 + 0.32 * gk * smoothstep(0.88, 0.96, (1.0 - n1) * 0.85 + n2 * 0.15)); } }
` + F_DETAIL;
  // עוגנים בשיידר של מחלקת הצמחייה (mods/vegetation/vegetation.js GROUND_FRAG); הבדיקה test-ground-look.js שומרת שהם קיימים
  const VEG = [
    // הקווים הבהירים המנוקדים לאורך גבולות האריחים: בפיקסל קצה (MSAA) המיקום נופל שבריר מחוץ לאריח, כיסוי הקרקע מדולג ונראה צבע הקודקוד. סובלנות של 50 מ' (המרקם ממילא נעצר בקצה)
    ['if (tuv.x >= 0.0 && tuv.x <= 1.0 && tuv.y >= 0.0 && tuv.y <= 1.0) {', 'if (min(tuv.x, tuv.y) >= -0.05 && max(tuv.x, tuv.y) <= 1.05) {'],
    ['vec4 w = texture2D(uSplat, tuv);', `vec4 w = texture2D(uSplat, tuv);
    { vec2 gb = min(tuv, 1.0 - tuv), gw = (vec2(glB.r, glC.r) - 0.5) * 0.20 * smoothstep(0.0, 0.12, min(gb.x, gb.y));   // גבול דיונה/שדה: שבור (עד 100 מ') ורך, במקום קו ישר
      #ifdef YZ_LITE
      vec4 w1 = texture2D(uSplat, tuv + gw);
      #else
      vec4 w1 = (texture2D(uSplat, tuv + gw) + texture2D(uSplat, tuv + gw.yx * 0.55) + texture2D(uSplat, tuv - gw * 0.45)) / 3.0;
      #endif
      w = mix(w, w1, smoothstep(0.70, 0.98, min(w.b + w.a, w1.b + w1.a)));
      if (uGlM.w > 0.5) { float ge = smoothstep(0.5, 0.92, texture2D(uGlMask, (vec2(vGlW.x + uGlOrg.x, uGlOrg.y - vGlW.z) / 1000.0 - uGlM.xy) / 128.0).r); w.a += w.b * (1.0 - ge); w.b *= ge; } }`],
    ['vec3 g = uGrassC * texture2D(uGrassT, duv).rgb * 1.25;', 'vec3 g = glLawn(uGrassC) * texture2D(uGrassT, duv).rgb * 1.95;'],
    ['vec3 d = uDuneC * texture2D(uDuneT, duv * 0.5).rgb * 1.22;', 'float glT = w.r + w.g + w.b + w.a; glSandK = mix(glSandK, (w.g + w.b) / max(glT, 1e-3), clamp(glT, 0.0, 1.0));\n    vec3 d = glDune() * texture2D(uDuneT, duv * 0.5).rgb * 1.9;'],
    ['vec3 me = uMeadowC * texture2D(uGrassT, duv * 0.6).rgb * 1.2;', 'vec3 me = glOpen() * texture2D(uGrassT, duv * 0.6).rgb * 1.95;'],
  ];
  function patch(sh, U, warn, lite) {   // lite = שכבת "low" (טלפון חלש): פחות דגימות מרקם. sh = שיידר של three אחרי הצמחייה (ואולי גם אחרי 53-hd): מוסיף, לא מחליף
    const miss = [];
    if (sh.vertexShader.indexOf(V_ANCHOR) < 0 || sh.fragmentShader.indexOf(F_COLOR) < 0) { miss.push('color/worldpos'); if (warn) warn(miss); return miss; }
    if (sh.uniforms && U) Object.assign(sh.uniforms, U);
    sh.vertexShader = V_HEAD + sh.vertexShader.replace(V_ANCHOR, V_BODY);
    let f = sh.fragmentShader; const cover = f.indexOf('uSplat') >= 0;
    f = f.replace(F_COLOR, F_YARD);
    if (f.indexOf(F_DETAIL) >= 0) f = f.replace(F_DETAIL, F_GRAIN); else miss.push('grain');
    if (cover) for (const [a, b] of VEG) { if (f.indexOf(a) < 0) { miss.push(a.slice(0, 24)); continue; } f = f.replace(a, b); }
    sh.fragmentShader = (lite ? '#define YZ_LITE\n' : '') + V_HEAD + HEAD + f; if (miss.length && warn) warn(miss); return miss;
  }
  const hexOf = c => '#' + c.map(v => { const s = v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055; return Math.round(Math.max(0, Math.min(1, s)) * 255).toString(16).padStart(2, '0'); }).join('');
  if (typeof module !== 'undefined' && module.exports) { module.exports = Object.freeze({ N, TAG, COL, VEG, HEAD, noiseBytes, season, quantile, patch, hexOf, GREEN_MAX, SAND_SHARE }); return; }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function' || typeof window === 'undefined') return;

  // ---------- תוסף
  const S = { on: false, ready: false, lite: false, gen: 0, rev: 0, t: 0, dateT: -1, U: null, tex: null, one: null, db: null, saved: null, wrapped: new WeakSet(), mats: new Set(), stats: { mats: 0, ms: 0 }, HEAD, TAG, COL, season };
  try { window.YZGroundLook = S; } catch (_) {}
  const own = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  let seen = null;
  function isWrapped(mat) { if (!S.wrapped.has(mat)) return false; const s = new Set(); seen = s; try { mat.customProgramCacheKey(); } catch (_) {} seen = null; return s.has(mat); }   // 53-hd יכול להחזיר חומר למצב שלפנינו → עוטפים שוב
  let warned = false; const warn = m => { if (!warned) { warned = true; console.warn('[groundlook] shader', m); } };
  let cur = new Set();
  function wrap(mat) {
    if (!mat || !mat.isMeshLambertMaterial) return; cur.add(mat);
    if (isWrapped(mat)) { if (!S.mats.has(mat)) mat.needsUpdate = true; return; }   // כבר עטוף; אם חזר אחרי כיבוי — מהדרים שוב
    const prev = own(mat, 'onBeforeCompile') ? mat.onBeforeCompile : null, prevK = own(mat, 'customProgramCacheKey') ? mat.customProgramCacheKey : null;
    mat.onBeforeCompile = function (sh, r) { if (prev) prev.call(this, sh, r); if (S.on) patch(sh, S.U, warn, S.lite); };
    mat.customProgramCacheKey = function () { if (seen) seen.add(mat); return (prevK ? prevK.call(this) : prev ? prev.toString() : '') + (S.on ? TAG + '-' + S.rev + (S.lite ? 'L' : '') : ''); };   // rev: אחרי כיבוי והדלקה three חייב להדר שוב, אחרת התוכנית הישנה מקבלת uniforms בלי שלנו
    S.wrapped.add(mat); mat.needsUpdate = true;
  }
  function palette(db) {   // המקור האחד לצבעי הקרקע: SPECIES_DB.ground — מוחלף כאן ונשמר לשחזור
    const g = db && db.ground; if (!g || S.saved || !g.lawn || !g.meadow || !g.dune) return;
    S.db = db; S.saved = { lawn: [g.lawn.c, g.lawn.c_dormant], meadow: [g.meadow.c, g.meadow.c_dry], dune: g.dune.c };
    try { g.lawn.c = hexOf(COL.lawn); g.lawn.c_dormant = hexOf(COL.dormant); g.meadow.c = hexOf(COL.green); g.meadow.c_dry = hexOf(COL.dry); g.dune.c = hexOf(COL.sand); } catch (_) { /* קפוא */ }
  }
  function restore() { const g = S.db && S.db.ground, s = S.saved; if (g && s) try { g.lawn.c = s.lawn[0]; g.lawn.c_dormant = s.lawn[1]; g.meadow.c = s.meadow[0]; g.meadow.c_dry = s.meadow[1]; g.dune.c = s.dune; } catch (_) {} S.saved = null; S.db = null; }
  function refreshDate(veg, monthly) {
    const d = veg && veg.date ? veg.date : new Date(), t = Math.floor(+d / 36e5); if (t === S.dateT) return; S.dateT = t;
    const g = S.db && S.db.ground && S.db.ground.meadow, q = season(monthly && g && Array.isArray(g.green) ? monthly(g.green, d) : 0.7);
    S.U.uGlQ.value.set(q[0], q[1], q[2], S.U.uGlQ.value.w);
  }
  YZW.register({
    id: 'groundlook', name: 'קרקע: חול, עשב יבש וירוק, חצרות בהירות (צבעים משוערים לפי תמונות)', dept: 'integration (olam)', order: 48.2, deferBoot: true,
    async init(world) {
      if (!world || !world.data || !world.data.W || typeof THREE === 'undefined' || typeof THREE.DataTexture !== 'function') return;
      const gen = ++S.gen, W = world.data.W, t0 = performance.now(), V3 = c => ({ value: new THREE.Vector3(c[0], c[1], c[2]) });
      const tex = S.tex = new THREE.DataTexture(noiseBytes(), N, N, THREE.RGBAFormat); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
      tex.anisotropy = Math.min(4, world.renderer && world.renderer.capabilities ? world.renderer.capabilities.getMaxAnisotropy() : 1); tex.needsUpdate = true;
      S.one = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1, THREE.RGBAFormat); S.one.needsUpdate = true;
      const q = season(0.7);
      S.U = { uGlN: { value: tex }, uGlMask: { value: S.one }, uGlQ: { value: new THREE.Vector4(q[0], q[1], q[2], 0.60) }, uGlM: { value: new THREE.Vector4(0, 0, 0, 0) }, uGlOrg: { value: new THREE.Vector2(W.OX, W.OY) },
        uGlSand: V3(COL.sand), uGlDry: V3(COL.dry), uGlGreen: V3(COL.green), uGlBush: V3(COL.bush), uGlYardA: V3(COL.yardA), uGlYardB: V3(COL.yardB), uGlYardC: V3(COL.yardC) };
      S.stats.ms = Math.round(performance.now() - t0); S.lite = !!(world.quality && world.quality.tier === 'low'); S.rev = gen; S.on = true; S.ready = true; S.world = world;
      let mod = null; try { mod = await import(new URL('mods/vegetation/vegetation.js', location.href).href); } catch (_) { /* בלי צמחייה: רק חצרות וגרעין */ }
      if (gen !== S.gen || !mod) return; S.monthly = mod.monthly; palette(mod.SPECIES_DB); S.dateT = -1; S.recolor = true;
    },
    update(dt, world) {
      if (!S.on || !world || !world.data || !world.data.W) return;
      S.t -= Number.isFinite(dt) ? dt : 0.02; if (S.t > 0) return; S.t = 0.4;
      const W = world.data.W, veg = window.YZVeg && window.YZVeg.veg;
      if (veg && S.recolor) { S.recolor = false; try { veg.setDate(veg.date); } catch (_) {} }
      refreshDate(veg, S.monthly);
      const lite = !!(world.quality && world.quality.tier === 'low'); if (lite !== S.lite) { S.lite = lite; for (const m of S.mats) m.needsUpdate = true; }
      cur = new Set(); if (W.MAT && W.MAT.terrain) wrap(W.MAT.terrain);
      for (const t of W.tiles.values()) if (t && t.terrain && t.terrain.material) wrap(t.terrain.material);
      S.mats = cur; S.stats.mats = cur.size;   // רק חומרים של אריחים טעונים (בלי להחזיק אריחים שהוסרו)
    },
    dispose() {
      S.gen++; S.on = false; S.ready = false; restore();
      const veg = window.YZVeg && window.YZVeg.veg; if (veg) try { veg.setDate(veg.date); } catch (_) {}
      for (const m of S.mats) m.needsUpdate = true; S.mats.clear();   // העטיפה נשארת אבל ריקה (S.on=false): אותו שיידר כמו לפני
      if (S.tex) S.tex.dispose(); if (S.one) S.one.dispose(); S.tex = S.one = null; S.dateT = -1; S.recolor = false;
    },
  });
})();
