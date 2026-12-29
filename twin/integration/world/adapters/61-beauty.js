/* עדכון היופי הגדול (מחלקת האינטגרציה) — קובץ אחד, ניתן להסרה: ?beauty=0 להשוואה. look-pro של מחלקת השיידרים יחליף אותו.
 * פרמטרים פשוטים ומתועדים (window.YZBeauty, אפשר לשנות בזמן ריצה):
 *   exposure.day/golden/night   חשיפה לפי גובה השמש (ACES Filmic, צבע sRGB)
 *   golden.sun / golden.sky     כמה חום בשעת זהב (צבע השמש / האופק) — היה "לבן מדי"
 *   shadow.size{tier} / extent{tier}   מפת צל השמש (PCF רך) ורדיוס סביב המצלמה; בשכבה נמוכה הצל כבוי
 *   clouds.min / speed / scale  שכבת עננים חיה (fbm 5 אוקטבות): כיסוי מהמזג (לעולם לא שמיים ריקים), מוארת בשמש ביום,
 *                               ירח וזוהר עירוני כתום בלילה
 *   aniso                       סינון אנאיזוטרופי לטקסטורות העולם
 * אין כאן גאומטריה חדשה מלבד כיפת עננים אחת (קריאת ציור אחת).
 */
(function () {
  'use strict';
  const WIN = typeof window !== 'undefined' ? window : globalThis;
  const B = Object.assign({
    exposure: { day: 1.0, golden: 1.16, night: 1.32 },
    golden: { sun: 0.9, sky: 0.55 },
    shadow: { size: { low: 0, medium: 1536, high: 2048 }, extent: { low: 85, medium: 110, high: 150 } },
    clouds: { min: 0.28, speed: 0.012, scale: 1.0, domeLow: true },   // domeLow=false: בשכבה החסכונית בלי כיפת העננים (חוסך מעבר מסך מלא) — העננים הזולים של המשחק נשארים
    aniso: 8, anisoLow: 4,   // בשכבה החסכונית נשארים על 4 של המשחק (עלות סינון בטלפון)
    // יום בצהריים (13:30) — כיול מול תמונות השטח 054–065 (23.11.2026): שמיים כחולים עמוקים בלי עננים, אופק תכלת, קירות טיח לבנים, אספלט אפור-בהיר.
    // פועל רק כש-dayK>0 (שמש מעל 4°) — הלילה ושעת הזהב לא משתנים. ?beautyday=0 מכבה להשוואה.
    // דמדומים (24.11.2026, לולאת "כמו בתמונות" – photomatch על 14 צילומים מגבעת יונה 17:09–17:11, שמש ‎−6.8° עד ‎−7.2°):
    // בצילום השמיים עוד בהירים (L* 50.6) – ברינדור כבר לילה (L* 29.7, ΔE2000 20.6). לילה מלא רק ב-‎−14°; צבעים = חציון הצילומים
    // (מערב: למעלה #6e7b95 / אופק #c1ada6 · מזרח: #515d78 / #8f8c97). ?twilight=0 מכבה להשוואה.
    twilight: { on: true, top: 0x5d6a86, horSun: 0xc1ada6, horAway: 0x8f8c97, exposure: 1.34, glow: 0.8, glowColor: 0xd9a58a },
    day: { on: true, only: false, top: 0x2c6cc4, hor: 0x9ec6ee, fog: 0xbcd3ea, clearCloud: 0.25, exposure: 1.55, road: [1.45, 1.41, 1.32], walk: [1.0, 0.80, 0.70], hemi: 0.9, sun: 1.1 },   // walk: גוון מרצפות אדומות (055/062/064: ~190,150,135 sRGB)
    // כיול יום שני (היה ב-preview; צילום 044: טיח לא נשרף, אובך חופי מתון, החזר חם מהחול) + שמיים פחות לילך (Lab a: בצילומי היום ‎−5…−11, היה 0).
    // נכנס במקום הערכים של day רק כשהמודול 61b-evening.js דולק; ?evening=0 או עולם בלי המודול = day כמו שהיה.
    dayNew: { top: 0x36a0d2, hor: 0xbfdce8, fog: 0xc6d2e0, ground: 0xb5a388, exposure: 1.32 },
  }, WIN.YZBeauty || {});
  try { WIN.YZBeauty = B; } catch (_) { /* frozen window */ }
  try {
    if (typeof location !== 'undefined' && typeof location.search === 'string') {
      const q = new URLSearchParams(location.search);
      if (q.get('beautyday') === '0' && B.day) B.day.on = false;
      if (q.get('twilight') === '0' && B.twilight) B.twilight.on = false;
      for (const k of ['exposure', 'hemi', 'sun', 'clearCloud']) if (q.has('bd_' + k) && B.day) { const v = Number(q.get('bd_' + k)); if (Number.isFinite(v) && v > 0 && (k !== 'clearCloud' || v <= 1) && v <= 20) { B.day[k] = v; if (B.dayNew && k in B.dayNew) B.dayNew[k] = v; } }
    }
  } catch (e) { /* */ }
  const Z = { dome: null, mat: null, golden: 0, night: 0, twi: 0, glow: null, gen: 0, root: null };
  const clamp = (x, a, b) => (!Number.isFinite(x) ? a : x < a ? a : x > b ? b : x);
  const ss = x => { const t = clamp(x, 0, 1); return t * t * (3 - 2 * t); };
  const ownNum = (obj, k, fb) => (obj && typeof k === 'string' && Object.prototype.hasOwnProperty.call(obj, k) && Number.isFinite(obj[k]) ? obj[k] : fb);
  const VS = 'varying vec3 vD; void main(){ vD = position; vec4 p = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * p; gl_Position.z = gl_Position.w * 0.99985; }';
  const FS = `uniform float uTime, uCover, uNight, uGolden, uScale, uClear; uniform vec3 uSun, uMoon, uMoonOn, uGlow; uniform vec2 uWind, uEve; varying vec3 vD;
float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n2(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
void main(){
  vec3 d = normalize(vD); float dn = 1.0;
  if (d.y < 0.0) { if (uEve.y <= 0.0 || d.y < -0.15) discard; dn = smoothstep(-0.15, -0.02, d.y); d.y = 0.0; }   // מתחת לאופק: רק המשך של פס השקיעה (בלעדיו נשאר קו בהיר בין השמיים לים)
  vec2 uv = d.xz / (d.y + 0.10) * 0.9 * uScale + uWind * uTime;
  float n = fbm(uv), cov = mix(mix(0.56, 0.20, uCover), mix(0.66, 0.26, uCover), uNight) + uClear * 0.32;   // יום בהיר (תמונות 054–065): כמעט בלי עננים   // ביום יותר עננים נראים ("אין עננים")
  float a = smoothstep(cov, cov + 0.20, n) * smoothstep(0.0, 0.18, d.y);
  vec2 sdir = normalize(uSun.xz + 1e-4); float side = smoothstep(0.35, 0.9, 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), sdir)), veil = 0.9 * uEve.y * (1.0 - uNight) * side * dn * pow(1.0 - d.y, 5.0) * (1.0 - 0.8 * smoothstep(0.5, 0.9, uCover));   // דמדומים: פס כתום ליד האופק בצד השקיעה (091.jpg, 092.jpg), כמעט נעלם מתחת לכיסוי כבד
  if (max(a, veil) < 0.003) discard;
  float thick = smoothstep(cov, cov + 0.42, n);
  float nl = fbm(uv + sdir * 0.06); float lit = clamp(0.55 + (n - nl) * 3.0, 0.0, 1.0);   // צד מואר מול צד מוצל
  float sd = max(dot(d, normalize(uSun)), 0.0);
  vec3 day = mix(vec3(0.62, 0.66, 0.73), vec3(1.0), lit * (1.0 - thick * 0.55)) + vec3(1.0, 0.95, 0.85) * pow(sd, 10.0) * (1.0 - thick) * 0.6;
  day = mix(day, day * vec3(1.0, 0.70, 0.48) + vec3(0.18, 0.06, 0.0) * (1.0 - thick), uGolden);
  if (uEve.x > 0.0) {   // אחר הצהריים ודמדומים (61b-evening.js): uEve.x = שמש נמוכה (0 ב-‎+12°, 1 ב-‎+3°), uEve.y = אחרי השקיעה (0 ב-‎+2°, 1 ב-‎−5°). הצבעים = הפוך של מיפוי הטונים לצבעים שנדגמו בצילומים
    float low = pow(1.0 - d.y, 5.0), th = smoothstep(0.10, 0.80, thick);
    vec3 deck = mix(mix(vec3(0.293, 0.508, 0.681), vec3(0.449, 0.393, 0.368), side), mix(vec3(0.058, 0.080, 0.096), vec3(0.160, 0.160, 0.165), side), th) * (0.82 + 0.36 * lit);   // כיסוי כבד: כחול-אפור, בטן כהה, חמים יותר בצד השמש
    deck = mix(deck, vec3(0.309, 0.555, 0.742), low * 0.65);   // רצועה בהירה ליד האופק
    vec3 dusk = mix(mix(vec3(0.192, 0.170, 0.217), vec3(0.350, 0.192, 0.192), side), mix(vec3(0.088, 0.099, 0.154), vec3(0.125, 0.112, 0.162), side), th) * (0.80 + 0.35 * lit) + vec3(0.42, 0.16, 0.07) * ((1.0 - th) * side * low);   // 23.11 ‏17:10 ‏(089–096.jpg): סגול-כחול כהה, ורוד-סלמון בצד השקיעה, כתום ליד האופק
    day = mix(day, deck, uEve.x * smoothstep(0.35, 0.80, uCover)); day = mix(day, dusk, uEve.y);
  }
  float md = max(dot(d, normalize(uMoon)), 0.0);
  vec3 night = vec3(0.045, 0.055, 0.095) * (0.55 + 0.45 * lit) + uMoonOn * (vec3(0.30, 0.34, 0.42) * pow(md, 6.0) * (1.2 - thick) + vec3(0.03, 0.035, 0.05) * lit);   // כיול מול תמונות הלילה: עננים כהים-כחולים, מוארים רק סביב הירח
  night += uGlow * pow(1.0 - d.y, 5.0) * (0.25 + 0.45 * thick);   // זוהר עירוני כתום על תחתית העננים
  vec3 col = mix(day, night, uNight); float ca = a * mix(0.93, 0.78, uNight);
  if (veil > 0.0) { float A = ca + veil * (1.0 - ca); col = mix(vec3(0.180, 0.062, 0.020), col, ca / max(A, 1e-4)); ca = A; }
  gl_FragColor = vec4(col, ca);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}`;
  function env(world) {
    if (!world || !world.renderer || !world.scene || typeof THREE === 'undefined' || typeof THREE.Color !== 'function') return;
    const prov = world.providers || {};
    if (prov.atmosphere) { if (Z.dome) Z.dome.visible = false; return; }   // מחלקת האווירה פעילה: בלי חשיפה/עננים/זהב כפולים
    const CL = (B.clouds && typeof B.clouds === 'object') ? B.clouds : { min: 0.28, speed: 0.012, scale: 1.0, domeLow: true };
    const EX = (B.exposure && typeof B.exposure === 'object') ? B.exposure : { day: 1.0, golden: 1.16, night: 1.32 };
    const GO = (B.golden && typeof B.golden === 'object') ? B.golden : { sun: 0.9, sky: 0.55 };
    const TW = (B.twilight && typeof B.twilight === 'object') ? B.twilight : { on: false, top: 0x5d6a86, horSun: 0xc1ada6, horAway: 0x8f8c97, exposure: 1.34, glow: 0.8 };
    const D = (B.day && typeof B.day === 'object') ? B.day : { on: false, only: false, top: 0x2c6cc4, hor: 0x9ec6ee, fog: 0xbcd3ea, clearCloud: 0.25, exposure: 1.55, road: [1, 1, 1], walk: [1, 1, 1], hemi: 1, sun: 1 };
    const eve = !!(WIN.YZEvening && WIN.YZEvening.on), DN = eve && D.on && B.dayNew && typeof B.dayNew === 'object' ? Object.assign({}, D, B.dayNew) : D;   // ערכי היום: day, או dayNew כשמודול הערב דולק
    const domeOK = !(world.quality && world.quality.tier === 'low') || CL.domeLow;
    if (Z.dome) Z.dome.visible = domeOK;
    const el = world.sun && Number.isFinite(world.sun.elevation) ? world.sun.elevation : 30;
    const w = world.weather || { cloud: 0, wind: { x: 0, z: 0 } }, r = world.renderer;
    const cloud = clamp(w.cloud, 0, 1);
    if (D.only && el < 4) { if (Z.dome) Z.dome.visible = false; if (Z.mat) Z.mat.uniforms.uClear.value = 0; roadTone(world, 0); return; }   // "יום בלבד" (בסיס סבב 3): לילה ושעת זהב כמו בסבב 3
    Z.night = TW.on ? clamp((-4 - el) / 10, 0, 1) : clamp((2 - el) / 8, 0, 1);   // דמדומים: לילה מתחיל ב-‎−4° ומלא ב-‎−14° (היה: מלא כבר ב-‎−6°)
    Z.twi = TW.on ? clamp(1 - Math.abs(el + 5) / 7, 0, 1) * (1 - cloud * 0.5) : 0;   // שיא ב-‎−5°, אפס ב-‎+2° ו-‎−12°
    Z.golden = clamp(1 - Math.abs(el - 6) / 9, 0, 1) * (1 - cloud * 0.7);
    Z.day = D.on ? clamp((el - 4) / 12, 0, 1) * (1 - Z.golden) : 0; const dk = Z.day;
    try {
      r.toneMappingExposure = Z.night > 0.5 ? EX.night : EX.day + (EX.golden - EX.day) * Z.golden + (DN.exposure - EX.day) * dk;
      if (Z.twi > 0) r.toneMappingExposure += (TW.exposure - r.toneMappingExposure) * Z.twi;
    } catch (_) {}
    if (eve && world.hemi && world.hemi.groundColor && world.hemi.groundColor.set && !(WIN.YZAtmoLite && WIN.YZAtmoLite.root)) world.hemi.groundColor.set(0xa08f70);   // אטמו-לייט מאפס את הצבע בכל env; כשהוא כבוי – מאפסים כאן, אחרת ההחזר החם היה מצטבר
    if (dk > 0) { const clr = clamp(1 - cloud / Math.max(0.05, D.clearCloud), 0, 1) * dk;   // יום בהיר: צבעי השמיים מהתמונות
      const u0 = world.sky && world.sky.material && world.sky.material.uniforms;
      if (u0 && u0.top && u0.top.value && u0.top.value.lerp) u0.top.value.lerp(new THREE.Color(DN.top), dk * (0.4 + 0.6 * clr));
      if (u0 && u0.hor && u0.hor.value && u0.hor.value.lerp) u0.hor.value.lerp(new THREE.Color(DN.hor), dk * (0.4 + 0.6 * clr));
      if (world.scene.fog && world.scene.fog.color && world.scene.fog.color.lerp) world.scene.fog.color.lerp(new THREE.Color(DN.fog), dk * 0.8 * clr);
      if (world.scene.background && world.scene.background.lerp) world.scene.background.lerp(new THREE.Color(DN.hor), dk * clr);
      if (world.sunLight) world.sunLight.intensity *= 1 + (D.sun - 1) * dk;
      if (world.hemi) world.hemi.intensity *= 1 + (D.hemi - 1) * dk;
      if (DN.ground != null && world.hemi && world.hemi.groundColor && world.hemi.groundColor.lerp) world.hemi.groundColor.lerp(new THREE.Color(DN.ground), dk * 0.7);
      if (Z.mat) Z.mat.uniforms.uClear.value = clr; if (Z.dome && clr > 0.85) Z.dome.visible = false; }   // יום בהיר: בלי מעבר כיפת העננים (חוסך מעבר מסך מלא)
    else if (Z.mat) Z.mat.uniforms.uClear.value = 0;
    roadTone(world, dk);
    if (world.sunLight && world.sunLight.color && world.sunLight.color.lerp && Z.golden > 0.02) { world.sunLight.color.lerp(new THREE.Color(1.0, 0.60, 0.33), Z.golden * GO.sun); }
    const u = world.sky && world.sky.material && world.sky.material.uniforms;
    if (u) { if (domeOK && u.cloud) u.cloud.value = 0;   // העננים של כיפת המשחק כבויים — שכבת העננים כאן מחליפה אותם (בשכבה החסכונית: נשארים)
      if (Z.golden > 0.02) { if (u.hor && u.hor.value && u.hor.value.lerp) u.hor.value.lerp(new THREE.Color(1.0, 0.66, 0.38), Z.golden * GO.sky); if (world.scene.fog && world.scene.fog.color && world.scene.fog.color.lerp) world.scene.fog.color.lerp(new THREE.Color(0.98, 0.72, 0.50), Z.golden * GO.sky * 0.8); }
      if (Z.night > 0.3 && u.hor && u.hor.value && u.hor.value.lerp) { u.hor.value.lerp(new THREE.Color(0.20, 0.15, 0.13), Z.night * 0.35); }
      if (Z.twi > 0.02) { const k = Z.twi * 0.85; if (u.top && u.top.value && u.top.value.lerp) u.top.value.lerp(new THREE.Color(TW.top), k); if (u.hor && u.hor.value && u.hor.value.lerp) u.hor.value.lerp(new THREE.Color(TW.horAway).lerp(new THREE.Color(TW.horSun), 0.5), k);
        if (world.scene.fog && world.scene.fog.color && world.scene.fog.color.lerp) world.scene.fog.color.lerp(new THREE.Color(TW.horAway), k * 0.6); } }
    if (Z.glow) { Z.glow.material.opacity = Z.twi * TW.glow; Z.glow.visible = Z.twi > 0.02 && !prov.atmosphere; }   // זוהר האופק בצד השמש (בצילומים: ורוד-כתום במערב)   // אופק עירוני חמים בלילה (נבדק בשער: 0.422 עם / 0.443 בלי)
    if (Z.mat) { const U = Z.mat.uniforms, sd = world.sun && world.sun.dir; if (sd) U.uSun.value.set(sd.x, Math.max(sd.y, 0.02), sd.z); U.uNight.value = Z.night; U.uGolden.value = Z.golden; if (U.uEve) U.uEve.value.set(eve ? ss((12 - el) / 9) : 0, eve ? ss((2 - el) / 7) : 0);
      U.uCover.value = clamp(Math.max(CL.min, cloud), 0, 1); const wv = w.wind || { x: 0, z: 0 }; U.uWind.value.set(wv.x * CL.speed * 0.05 + 0.004, wv.z * CL.speed * 0.05 + 0.002);
      let mo = null; try { mo = prov.moon && prov.moon(); } catch (e) { /* */ }
      if (mo && mo.vec) { U.uMoon.value.set(mo.vec.x, mo.vec.y, mo.vec.z); const up = (mo.altApparent != null ? mo.altApparent : mo.alt || 0) > 0 ? 1 : 0; U.uMoonOn.value.setScalar(up * (mo.phase != null ? 0.3 + 0.7 * mo.phase : 1)); } else U.uMoonOn.value.setScalar(0); }
  }
  function roadTone(world, dk) {   // אספלט: בצהריים בתמונות אפור בהיר (~125 sRGB) — ברינדור כהה מדי. רק ביום; בלילה הצבע המקורי.
    const M = world && world.data && world.data.MAT, m = M && M.road; if (!m || !m.color || !B.day) return;
    if (!Z.road0) Z.road0 = m.color.clone();
    if (Array.isArray(B.day.road)) { const t = B.day.road; m.color.copy(Z.road0).multiply(new THREE.Color(1 + (t[0] - 1) * dk, 1 + (t[1] - 1) * dk, 1 + (t[2] - 1) * dk)); }   // בהיר ופחות כחלחל (אספלט אפור ניטרלי בתמונות)
    const wk = M.walk; if (wk && wk.color && Array.isArray(B.day.walk)) { if (!Z.walk0) Z.walk0 = wk.color.clone(); const t = B.day.walk; wk.color.copy(Z.walk0).multiply(new THREE.Color(1 + (t[0] - 1) * dk, 1 + (t[1] - 1) * dk, 1 + (t[2] - 1) * dk)); }
  }
  function shadows(world) {
    const L = world && world.sunLight, t = world && world.quality && world.quality.tier; if (!L || !L.shadow) return; const n = ownNum(B.shadow && B.shadow.size, t, 0);
    if (n && L.shadow.mapSize && L.shadow.mapSize.x !== n) { try { L.shadow.mapSize.set(n, n); } catch (_) {} if (L.shadow.map) { try { if (typeof L.shadow.map.dispose === 'function') L.shadow.map.dispose(); } catch (_) {} try { L.shadow.map = null; } catch (_) {} } }
    L.shadow.radius = 2.5; L.shadow.bias = -0.0003; L.shadow.normalBias = 0.5;
  }
  function aniso(world) { if (!world || !world.renderer || !world.data || !world.data.MAT) return; const low = !!(world.quality && world.quality.tier === 'low'); const cap = world.renderer.capabilities; const mx = Math.min(low ? B.anisoLow : B.aniso, cap && cap.getMaxAnisotropy ? cap.getMaxAnisotropy() : 1); const M = world.data.MAT;
    for (const k in M) { if (!Object.prototype.hasOwnProperty.call(M, k)) continue; const m = M[k]; if (m && m.map && m.map.anisotropy !== mx) { try { m.map.anisotropy = mx; m.map.needsUpdate = true; } catch (_) { /* frozen texture */ } } } }
  function freeGpu() {
    if (Z.glow) {
      const gl = Z.glow; Z.glow = null;
      try { if (gl.parent && typeof gl.parent.remove === 'function') gl.parent.remove(gl); } catch (_) {}
      try { if (gl.material && gl.material.map && typeof gl.material.map.dispose === 'function') gl.material.map.dispose(); } catch (_) {}
      try { if (gl.material && typeof gl.material.dispose === 'function') gl.material.dispose(); } catch (_) {}
    }
    if (Z.dome) {
      const dm = Z.dome; Z.dome = null;
      try { if (dm.parent && typeof dm.parent.remove === 'function') dm.parent.remove(dm); } catch (_) {}
      try { if (dm.geometry && typeof dm.geometry.dispose === 'function') dm.geometry.dispose(); } catch (_) {}
    }
    if (Z.mat) {
      const mt = Z.mat; Z.mat = null;
      try { if (typeof mt.dispose === 'function') mt.dispose(); } catch (_) {}
    }
  }
  if (typeof YZW === 'undefined' || !YZW.register) return;
  try {
  YZW.register({
    id: 'beauty', name: 'עדכון היופי: עננים חיים, שעת זהב, צללים רכים, חשיפה', dept: 'integration (→ look-pro)', order: 61,
    init(world, api) {
      if (!world || !world.renderer || !api || typeof THREE === 'undefined' ||
          typeof THREE.ShaderMaterial !== 'function' || typeof THREE.SphereGeometry !== 'function' ||
          typeof THREE.Mesh !== 'function' || typeof THREE.Vector3 !== 'function' ||
          typeof THREE.Vector2 !== 'function' || typeof THREE.Color !== 'function') return;
      freeGpu();
      const myGen = ++Z.gen;
      let tmpTex = null, tmpSmat = null, tmpSph = null;
      try {
        const g = api.group(); Z.root = g;
        const r = world.renderer; try { r.outputColorSpace = THREE.SRGBColorSpace; r.toneMapping = THREE.ACESFilmicToneMapping; } catch (_) {}
        if (r.shadowMap && r.shadowMap.type !== THREE.PCFSoftShadowMap) { try { r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.needsUpdate = true; } catch (_) {} }
        Z.mat = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
          uniforms: { uTime: { value: 0 }, uClear: { value: 0 }, uCover: { value: 0.4 }, uNight: { value: 0 }, uGolden: { value: 0 }, uScale: { value: B.clouds.scale }, uSun: { value: new THREE.Vector3(0, 1, 0) },
            uMoon: { value: new THREE.Vector3(0, 1, 0) }, uMoonOn: { value: new THREE.Vector3() }, uGlow: { value: new THREE.Color(0.42, 0.22, 0.10) }, uWind: { value: new THREE.Vector2(0.004, 0.002) }, uEve: { value: new THREE.Vector2(0, 0) } } });
        if (typeof document !== 'undefined') { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext && c.getContext('2d');
          if (x) { const gr = x.createRadialGradient(128, 128, 4, 128, 128, 128);
            gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.45)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 128);
            tmpTex = new THREE.CanvasTexture(c); tmpTex.colorSpace = THREE.SRGBColorSpace;
            tmpSmat = new THREE.SpriteMaterial({ map: tmpTex, color: new THREE.Color(B.twilight.glowColor || B.twilight.horSun), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, opacity: 0 });
            tmpTex = null;
            Z.glow = new THREE.Sprite(tmpSmat);
            tmpSmat = null;
            Z.glow.scale.set(2600, 650, 1); Z.glow.renderOrder = -0.45; Z.glow.visible = false; Z.glow.frustumCulled = false; g.add(Z.glow); } }   // קריאת ציור אחת, רק בדמדומים
        tmpSph = new THREE.SphereGeometry(1350, 32, 14, 0, Math.PI * 2, 0, Math.PI / 2 + 0.16);   // 9° מתחת לאופק: השיידר משתמש בזה רק בשקיעה (אותו מספר משולשים)
        Z.dome = new THREE.Mesh(tmpSph, Z.mat); tmpSph = null; Z.dome.frustumCulled = false; Z.dome.renderOrder = -0.4; g.add(Z.dome);
        api.on('env', () => { if (myGen !== Z.gen) return; env(world); }); api.on('quality', () => { if (myGen !== Z.gen) return; shadows(world); aniso(world); if (world.quality && world.quality.tier === 'low' && !B.clouds.domeLow && Z.dome) { Z.dome.visible = false; const u = world.sky && world.sky.material && world.sky.material.uniforms; if (u && u.cloud && world.weather) u.cloud.value = clamp(world.weather.cloud, 0, 1); } });   // בלי env() כאן: env מכפיל עוצמות ורק אחרי applyEnv api.on('tile', () => aniso(world));
        env(world); shadows(world); aniso(world);
      } catch (_) {
        freeGpu();
        try { if (tmpTex && typeof tmpTex.dispose === 'function') tmpTex.dispose(); } catch (__) {}
        try { if (tmpSmat && tmpSmat.map && typeof tmpSmat.map.dispose === 'function') tmpSmat.map.dispose(); } catch (__) {}
        try { if (tmpSmat && typeof tmpSmat.dispose === 'function') tmpSmat.dispose(); } catch (__) {}
        try { if (tmpSph && typeof tmpSph.dispose === 'function') tmpSph.dispose(); } catch (__) {}
        if (Z.root && Z.root.parent && typeof Z.root.parent.remove === 'function') { try { Z.root.parent.remove(Z.root); } catch (__) {} }
        Z.root = null;
      }
    },
    update(dt, world) {
      try {
        if (!world || !Z.dome || !Z.mat || !world.camera || !world.camera.position) return;
        if (world.providers && world.providers.atmosphere && Z.dome.visible) Z.dome.visible = false;
        const safeDt = typeof dt === 'number' && Number.isFinite(dt) && dt > 0 ? Math.min(dt, 1) : 0;
        Z.dome.position.copy(world.camera.position); Z.mat.uniforms.uTime.value += safeDt;
        if (Z.glow && Z.glow.visible && world.sun && world.sun.dir) { const sd = world.sun.dir, h = Math.hypot(sd.x, sd.z) || 1, cp = world.camera.position; Z.glow.position.set(cp.x + sd.x / h * 1200, cp.y + 300, cp.z + sd.z / h * 1200); }   // תחתית הספרייט (החלק הבהיר) על קו האופק
        const L = world.sunLight, t = world.quality && world.quality.tier, E = ownNum(B.shadow && B.shadow.extent, t, 85);
        if (L && L.shadow && L.shadow.camera && world.player && world.player.mode !== 'dev') { const sc = L.shadow.camera; if (sc.right !== E) { try { sc.left = sc.bottom = -E; sc.right = sc.top = E; if (typeof sc.updateProjectionMatrix === 'function') sc.updateProjectionMatrix(); } catch (_) {} } }
      } catch (_) {}
    },
    dispose(world) {
      Z.gen++;
      if (Z.glow) {
        try { if (Z.glow.parent && typeof Z.glow.parent.remove === 'function') Z.glow.parent.remove(Z.glow); } catch (_) {}
        try { if (Z.glow.material && Z.glow.material.map && typeof Z.glow.material.map.dispose === 'function') Z.glow.material.map.dispose(); } catch (_) {}
        try { if (Z.glow.material && typeof Z.glow.material.dispose === 'function') Z.glow.material.dispose(); } catch (_) {}
        Z.glow = null;
      }
      if (Z.dome) {
        try { if (Z.dome.parent && typeof Z.dome.parent.remove === 'function') Z.dome.parent.remove(Z.dome); } catch (_) {}
        try { if (Z.dome.geometry && typeof Z.dome.geometry.dispose === 'function') Z.dome.geometry.dispose(); } catch (_) {}
        Z.dome = null;
      }
      if (Z.mat) { try { if (typeof Z.mat.dispose === 'function') Z.mat.dispose(); } catch (_) {} Z.mat = null; }
      if (Z.root && Z.root.parent && typeof Z.root.parent.remove === 'function') { try { Z.root.parent.remove(Z.root); } catch (_) {} }
      Z.root = null;
      if (!world) { Z.road0 = null; Z.walk0 = null; return; }
      try { const r = world.renderer; if (r) r.toneMappingExposure = 1.05; } catch (_) {}
      try { if (Z.road0 && world.data && world.data.MAT && world.data.MAT.road && world.data.MAT.road.color) world.data.MAT.road.color.copy(Z.road0); } catch (_) {}
      try { if (Z.walk0 && world.data && world.data.MAT && world.data.MAT.walk && world.data.MAT.walk.color) world.data.MAT.walk.color.copy(Z.walk0); } catch (_) {}
      Z.road0 = null; Z.walk0 = null;
      try { const u = world.sky && world.sky.material && world.sky.material.uniforms; if (u && u.cloud && world.weather) u.cloud.value = clamp(world.weather.cloud, 0, 1); } catch (_) {}
      try { const L = world.sunLight; if (L && L.shadow && L.shadow.camera) { const sc = L.shadow.camera; sc.left = sc.bottom = -85; sc.right = sc.top = 85; if (typeof sc.updateProjectionMatrix === 'function') sc.updateProjectionMatrix(); } } catch (_) {}
    },
  });
  } catch (_) {}
})();
