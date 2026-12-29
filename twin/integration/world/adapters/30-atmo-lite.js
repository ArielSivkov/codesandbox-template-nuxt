/* אווירה (גרסת גישור של מחלקת האינטגרציה) — עד שמחלקת האווירה (swarm/atmosphere) תמסור מודול.
 * עונה למשוב של אריאל "אין צבע, אין יום/לילה, אין אורות, אין זיהום אוויר":
 *  · דירוג צבע לפי השמש: שעת זהב חמה, צהריים נייטרלי, לילה כחול-כהה (חשיפה, צבע שמש/שמיים/קרקע)
 *  · לילה: חלונות דולקים (מסכת חלונות מתוך טקסטורת החזית של המשחק), פנסי רחוב עם כתמי אור חמים על האספלט
 *    (זוהר ראש הפנס לפי צילומי הלילה של אריאל 30.11 – לד לבן־חם, לא נתרן; כתמי הקרקע כתומים – פער ידוע), כוכבים
 *  · זיהום אוויר: AQI → אובך חום-אפרפר וקיצור טווח ראייה
 * הכול נגזר ממקור האמת האחד (world.sun / world.weather). 3 קריאות ציור בלילה, 0 ביום.
 */
(function () {
  'use strict';
  // פרמטרי לילה – מכוילים מול תמונות השטח של אריאל (סבבי שימור-שיפור, rounds/*.json)
  const WIN = typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : null);
  const NIGHT = Object.assign({ amb: 0.95, sky: 0x8c8678, gnd: 0x6e5c48, ev: 0.25, pool: 26, poolOp: 0.85, win: 0.9, lamp: 4.5, lampY: 8, ground: 0x3a3022 }, (WIN && WIN.YZNight) || {});
  try { if (WIN) WIN.YZNight = NIGHT; } catch (_) {}
  // זוהר ראש הפנס (01.12, משימה 8 ②): נמדד בצילומי הלילה של אריאל (data/photo-analysis/night-2026-11-30.json → lamp_core,
  // tools/night_halo.py): טבעת 40–80 פיקס' ממוצע 1/0.949/0.838, טבעת 80–120 ‏1/0.905/0.756 (ליניארי, כולל איזון לבן של המצלמה –
  // משוער, 2 צילומים). היה 255,245,220 → 255,190,110 (כתום, ΔE 51 בטבעת החיצונית). הטבעת החיצונית מוקטנת לבהירות הקודמת (Y 0.575).
  // כתמי הקרקע: נוסה לצבוע אותם ב-lampC (גוון אור הפנס בשיידר) באותה בהירות – בוטל: הכתם הלבן־חם נרווה לבן אחרי מיפוי הטונים
  // (פיקסלים לבנים במבט 60 מ' ‏522→1,294 – בדיוק הגליץ' שאריאל דיווח), וגוון הקרקע המוארת ברינדור התרחק מהאספלט ב-097.
  // לכן הכתמים נשארים כתומים (1.8/1.4/1.0 × טקסטורה) – פער ידוע: גוון הכתם הרחוק ≠ גוון אור השיידר הקרוב; תיקון דורש כיול עוצמה מול צילום.
  const HALO = { inner: [255, 249, 236], outer: [207, 199, 184] };   // sRGB 0–255
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
  const A = { night: 0, golden: 0, lamps: null, pools: null, stars: null, lampT: 0, mask: null, wallE: null, cnt: 0, gen: 0, root: null, world: null };
  const clamp = (x, a, b) => !Number.isFinite(x) ? a : x < a ? a : x > b ? b : x;
  const C = (h) => new THREE.Color(h);
  function glowTex(inner, outer) {
    if (typeof document === 'undefined' || typeof THREE === 'undefined') return null;
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    if (x) { const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, inner); g.addColorStop(0.35, outer); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  function windowMask(map) {
    if (typeof document === 'undefined' || typeof THREE === 'undefined') return null;
    const img = map && map.image; if (!img || !img.width) return null;
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); if (!x) return null; x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height), p = d.data, w = c.width, h = c.height;
    const cellOn = [0.9, 0, 0.35, 0],   // 01:00 בלילה: מעט חלונות דולקים (תמונות השטח)
      _u = 0, warm = [[255, 214, 150], [255, 236, 200], [255, 190, 120], [200, 220, 255]];
    for (let i = 0; i < w * h; i++) { const r = p[i * 4], g = p[i * 4 + 1], b = p[i * 4 + 2]; const win = b > r + 18 && b > 40;
      const cx = (i % w) * 2 / w | 0, cy = (i / w | 0) * 2 / h | 0, k = cy * 2 + cx, on = cellOn[k] * (win ? 1 : 0);
      p[i * 4] = warm[k][0] * on; p[i * 4 + 1] = warm[k][1] * on; p[i * 4 + 2] = warm[k][2] * on; p[i * 4 + 3] = 255; }
    x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.repeat.copy(map.repeat); t.offset.copy(map.offset); return t;
  }
  function lampPositions(world, max) {
    if (!world || !world.player || !world.player.pos || !world.data || !world.data.tiles) return [];
    const P = world.player.pos, cand = [], R2 = 520 * 520;
    if (world.providers && world.providers.lamps && world.providers.lamps.length) {   // פנסים אמיתיים-בסגנון מהריהוט הנגזר (procgen)
      const L = world.providers.lamps.filter(l => l && Number.isFinite(l.x) && Number.isFinite(l.z)).map(l => [(l.x - P.x) ** 2 + (l.z - P.z) ** 2, l.x, l.z]).filter(a => a[0] < R2).sort((a, b) => a[0] - b[0]);
      const out = []; for (let i = 0; i < Math.min(max, L.length); i++) out.push(L[i][1], L[i][2]); return out; }
    for (const t of world.data.tiles.values()) if (t) for (const r of t.roads || []) {
      if (!r || !r.p || r.p.length < 4) continue;
      const p = r.p, off = (Number.isFinite(r.w) ? r.w : 6) / 2 + 1.2; let acc = 0, side = 1;
      for (let i = 0; i < p.length / 2 - 1; i++) { const ax = p[i * 2], az = p[i * 2 + 1], dx = p[i * 2 + 2] - ax, dz = p[i * 2 + 3] - az, L = Math.hypot(dx, dz) || 1;
        for (let s = (28 - acc); s < L; s += 28) { const x = ax + dx * s / L, z = az + dz * s / L, d2 = (x - P.x) ** 2 + (z - P.z) ** 2; side = -side; if (d2 > R2) continue;
          cand.push([d2, x - dz / L * side * off, z + dx / L * side * off]); }
        acc = (acc + L) % 28; } }
    cand.sort((a, b) => a[0] - b[0]); const out = []; for (let i = 0; i < Math.min(max, cand.length); i++) out.push(cand[i][1], cand[i][2]); return out;
  }
  // דעיכה רכה בטבעת החיצונית של הפנסים המצוירים (75%–100% מקצה הבחירה): משקל 1 בפנים → 0 בקצה (smoothstep).
  // לא אור פיזיקלי – הכתמים והזוהר הם קירוב (מסומנים כך); הדעיכה רק מסירה את הקפיצה המלאכותית 1→0 בגבול הבחירה.
  function lampFade(d, edge) { const a = 0.75 * edge, t = clamp((d - a) / Math.max(1e-6, edge - a), 0, 1); return 1 - t * t * (3 - 2 * t); }
  A.lampFade = lampFade;
  const TIER_MAX = { low: 220, medium: 420, high: 700 };
  function rebuildLamps(world) {
    if (!A.pools || !A.lamps) return;
    if (!world || !world.player || !world.player.pos) return;
    const tk = world.quality && typeof world.quality.tier === 'string' ? world.quality.tier : 'medium';
    const max = Object.prototype.hasOwnProperty.call(TIER_MAX, tk) ? TIER_MAX[tk] : 300;
    const pos = lampPositions(world, max), n = pos.length / 2, H = (world.data && typeof world.data.H === 'function') ? world.data.H : () => 0;
    const m = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2), s = new THREE.Vector3(1, 1, 1), v = new THREE.Vector3();
    // הכתם מונח על שיפוע הקרקע (נורמל מארבעה גבהים, ‎±5 מ' סביב הפנס): ריבוע אופקי של 26 מ' נחתך כשהכביש עולה מעליו (צורות שחורות עם קצה חד).
    // ועוד סיבה: הכביש נמשך אל המצלמה (polygonOffset ‎−2/−4 ב-js/world.js), ולכן הסתיר את האור מ-70–85 מ' והלאה (חישוב, מסך בגובה 800 פיקסלים) – הכתם נמשך קצת יותר ממנו.
    // ?evening=0 = הכתם האופקי הקודם, בלי משיכה.
    const up = new THREE.Vector3(), nv = new THREE.Vector3(), nq = new THREE.Quaternion(), hh = (x, z) => Math.max(0, H(x, z)); up.set(0, 0, 1);
    const tilt = !!(WIN && WIN.YZEvening && WIN.YZEvening.on) && typeof nq.setFromUnitVectors === 'function' && typeof nv.normalize === 'function';
    const lie = (x, z) => { const a = hh(x - 5, z), b = hh(x + 5, z), c0 = hh(x, z - 5), d0 = hh(x, z + 5); if (a === b && c0 === d0) return q; nv.set((a - b) / 10, 1, (c0 - d0) / 10).normalize(); return nq.setFromUnitVectors(up, nv); };
    const pm = A.pools.material; if (pm) { pm.polygonOffset = tilt; pm.polygonOffsetFactor = tilt ? -4 : 0; pm.polygonOffsetUnits = tilt ? -8 : 0; }
    A.pools.count = n; const lp = A.lamps.geometry.attributes.position, lc = A.lamps.geometry.attributes.color, P = world.player.pos, c = new THREE.Color();
    // קצה הבחירה = המרחק של הפנס הרחוק שנבחר (התקרה כאן, התקרה של הספק – procgen ‏400 בבינונית – או סוף האריחים שנטענו).
    // בלי דעיכה – גבול חד בין "האזור המואר" לשאר העיר (תצפית אריאל מהטלפון, 30.11)
    const edge = n ? Math.min(520, Math.hypot(pos[(n - 1) * 2] - P.x, pos[(n - 1) * 2 + 1] - P.z)) : 520; let wSum = 0;
    for (let i = 0; i < n; i++) { const x = pos[i * 2], z = pos[i * 2 + 1], g = Math.max(0, H(x, z)), w = lampFade(Math.hypot(x - P.x, z - P.z), edge); wSum += w;
      v.set(x, g + 0.4, z); m.compose(v, tilt ? lie(x, z) : q, s); A.pools.setMatrixAt(i, m); A.pools.setColorAt(i, c.setScalar(w)); lp.setXYZ(i, x, g + NIGHT.lampY, z); lc.setXYZ(i, w, w, w); }
    A.pools.instanceMatrix.needsUpdate = true; if (A.pools.instanceColor) A.pools.instanceColor.needsUpdate = true; lp.needsUpdate = true; lc.needsUpdate = true; A.edge = edge; A.wSum = wSum; A.lamps.geometry.setDrawRange(0, n); A.lamps.geometry.computeBoundingSphere(); A.pools.computeBoundingSphere(); A.cnt = n;
    if (typeof A.onRebuild === 'function') try { A.onRebuild(world); } catch (_) {}   // 53-materials-hd: פנסים שמוארים בשיידר – הכתם שלהם מוחלש (בלי ספירה כפולה)
  }
  function grade(world) {
    if (!world) return;
    const el = world.sun && Number.isFinite(world.sun.elevation) ? world.sun.elevation : 30, r = world.renderer;
    const weather = world.weather || { cloud: 0, aqi: 0, visibility: 20000 }, cloud = clamp(weather.cloud, 0, 1);
    A.night = clamp((2 - el) / 8, 0, 1); A.golden = clamp(1 - Math.abs(el - 6) / 9, 0, 1) * (1 - cloud * 0.8);
    if (r) try { r.toneMappingExposure = 1.05 + A.golden * 0.18 + A.night * NIGHT.ev; } catch (_) {}   // מצב לילה של טלפון: חשיפה ארוכה
    if (world.sunLight) { if (A.golden > 0.05) world.sunLight.color.lerp(C(0xff9a48), A.golden * 0.85); world.sunLight.intensity *= 1 + A.golden * 0.45; }
    if (world.hemi) { world.hemi.color.set(0xdcecff).lerp(C(0xffc08a), A.golden * 0.65).lerp(C(0x3a4c7a), A.night); world.hemi.groundColor.set(0xa08f70).lerp(C(0x6a4a3a), A.golden * 0.4).lerp(C(0x2a2018), A.night);
      world.hemi.intensity = Math.max(world.hemi.intensity, NIGHT.amb * A.night + 0.18);   // אור עירוני מוחזר בלילה (לפי תמונות השטח: קירות טיח מוארים)
      if (A.night > 0.3) { world.hemi.color.lerp(C(NIGHT.sky), A.night * 0.8); world.hemi.groundColor.lerp(C(NIGHT.gnd), A.night * 0.8); } }
    // זיהום אוויר → אובך: גוון חום-אפור + הגבלת טווח
    const prevHaze = A.haze || 0;
    const aqi = Number.isFinite(weather.aqi) ? weather.aqi : 0, hz = clamp((aqi - 25) / 200, 0, 0.8); A.haze = hz;
    if (prevHaze > 0 && hz === 0 && world.scene && world.scene.fog && (!world.player || world.player.mode !== 'dev') && !(weather.visibility < 15000)) {
      const camY = world.camera && world.camera.position && Number.isFinite(world.camera.position.y) ? world.camera.position.y : 30;
      const base = Math.min(3000, 1150 + Math.max(0, camY - 30) * 7);
      if (world.scene.fog.far < base) { world.scene.fog.far = base; world.scene.fog.near = base * 0.2; }
    }
    if (world.scene && world.scene.fog && hz > 0) { const hc = A.night > 0.5 ? C(0x3a3640) : C(0xb8a58c); world.scene.fog.color.lerp(hc, hz * 0.6); world.scene.background && world.scene.background.lerp && world.scene.background.lerp(hc, hz * 0.4);
      const u = world.sky && world.sky.material && world.sky.material.uniforms; if (u && u.hor) u.hor.value.lerp(hc, hz * 0.5); }
    // חלונות דולקים
    const MAT = world.data && world.data.MAT; if (MAT && MAT.wall) { if (!A.mask) { A.mask = windowMask(MAT.wall.map); }
      if (A.mask) { if (A.night > 0.05) { MAT.wall.emissiveMap = A.mask; MAT.wall.emissive.set(0xffffff); MAT.wall.emissiveIntensity = A.night * NIGHT.win; } else { MAT.wall.emissiveMap = null; MAT.wall.emissive.set(0x000000); }
        MAT.wall.needsUpdate = true; } }
    // קרקע מוארת בלילה (אספלט ומדרכות בהירים בתמונות — פנסים צפופים); לא אור אמיתי, הארה עצמית חלשה
    for (const k of ['road', 'walk', 'terrain']) { const m = MAT && MAT[k]; if (!m || !m.emissive) continue; m.emissive.setHex(NIGHT.ground).multiplyScalar(A.night * (k === 'terrain' ? 0.6 : 1)); }
    const vis = A.night > 0.05;
    if (!A.lamps || !A.pools || !A.stars) return;
    A.lamps.visible = A.pools.visible = vis; A.stars.visible = !(world.providers && world.providers.starsReal) && A.night > 0.5 && cloud < 0.8;   // מחלקת השמיים מציירת כוכבים אמיתיים
    A.pools.material.opacity = NIGHT.poolOp * A.night; A.lamps.material.opacity = A.night; A.stars.material.opacity = (1 - cloud) * A.night * (1 - hz);
    if (vis && !A.cnt) rebuildLamps(world);
  }
  A.rebuild = rebuildLamps;   // לבדיקה (integration/tools/test-night-fade.js)
  A.HALO = HALO;              // לבדיקה (integration/tools/test-night-color.js)
  if (WIN) try { WIN.YZAtmoLite = A; } catch (_) {}
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  const spec = {
    id: 'atmo-lite', name: 'אווירה: יום/לילה, אורות עיר, אובך (גישור)', dept: 'integration → atmosphere', order: 30,
    init(world, api) {
      if (!world || !api || typeof THREE === 'undefined' || typeof THREE.PlaneGeometry !== 'function' || typeof THREE.InstancedMesh !== 'function' || typeof THREE.BufferGeometry !== 'function' || typeof THREE.Points !== 'function' || typeof THREE.Color !== 'function') return;
      spec.dispose(world);
      const gen = ++A.gen;
      A.world = world;
      let pg = null, pTex = null, pMat = null, lg = null, lTex = null, lMat = null, sg = null, sMat = null;
      try {
        const g = api.group(); A.root = g; const MAX = 700;
        pg = new THREE.PlaneGeometry(NIGHT.pool, NIGHT.pool);
        pTex = glowTex('rgba(255,214,150,1)', 'rgba(255,186,110,0.5)');
        pMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 1.4, 1.0), map: pTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: true });
        pTex = null;
        A.pools = new THREE.InstancedMesh(pg, pMat, MAX);
        pg = null; pMat = null;
        { const w = new THREE.Color(1, 1, 1); for (let i = 0; i < MAX; i++) A.pools.setColorAt(i, w); }   // משקל דעיכה לכל כתם (instanceColor × צבע החומר)
        A.pools.count = 0; A.pools.frustumCulled = false; A.pools.renderOrder = 1; g.add(A.pools);
        lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3)); lg.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 3).fill(1), 3)); lg.setDrawRange(0, 0);
        lTex = glowTex(rgba(HALO.inner, 1), rgba(HALO.outer, 0.6));
        lMat = new THREE.PointsMaterial({ size: NIGHT.lamp, vertexColors: true, map: lTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true, fog: true });
        lTex = null;
        A.lamps = new THREE.Points(lg, lMat);
        lg = null; lMat = null;
        A.lamps.frustumCulled = false; g.add(A.lamps);
        const sp = new Float32Array(900 * 3); for (let i = 0; i < 900; i++) { const u = Math.random(), v = Math.random() * 0.9 + 0.1, th = u * Math.PI * 2, y = v, r = Math.sqrt(1 - y * y); sp[i * 3] = Math.cos(th) * r * 1800; sp[i * 3 + 1] = y * 1800; sp[i * 3 + 2] = Math.sin(th) * r * 1800; }
        sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
        sMat = new THREE.PointsMaterial({ color: 0xffffff, size: 1.6, sizeAttenuation: false, transparent: true, depthWrite: false, fog: false });
        A.stars = new THREE.Points(sg, sMat);
        sg = null; sMat = null;
        A.stars.frustumCulled = false; A.stars.renderOrder = -1; g.add(A.stars);
        api.on('env', () => { if (gen !== A.gen) return; grade(world); }); api.on('quality', () => { if (gen !== A.gen) return; A.cnt = 0; }); api.on('tile', () => { if (gen !== A.gen) return; A.lampDirty = true; }); api.on('lamps', () => { if (gen !== A.gen) return; A.lampDirty = true; A.lampT = 0; });
        grade(world);
      } catch (_) {
        spec.dispose(world);
        for (const r of [pg, pTex, pMat && pMat.map, pMat, lg, lTex, lMat && lMat.map, lMat, sg, sMat]) {
          try { if (r && typeof r.dispose === 'function') r.dispose(); } catch (__) {}
        }
      }
    },
    update(dt, world) {
      try {
        if (!world || !A.stars || !world.camera || !world.camera.position) return;
        const safeDt = Number.isFinite(dt) && dt >= 0 ? Math.min(dt, 0.25) : 0;
        const cp = world.camera.position;
        if (Number.isFinite(cp.x) && Number.isFinite(cp.y) && Number.isFinite(cp.z)) A.stars.position.copy(cp);
        if (A.night > 0.05 && world.player && world.player.pos && Number.isFinite(world.player.pos.x) && Number.isFinite(world.player.pos.z)) { A.lampT -= safeDt; const P = world.player.pos; const moved = !A.lp || Math.hypot(P.x - A.lp.x, P.z - A.lp.z) > 150;
          if (A.lampT <= 0 && (moved || A.lampDirty)) { A.lampT = 2; A.lampDirty = false; A.lp = { x: P.x, z: P.z }; rebuildLamps(world); } }
        if (A.haze > 0 && world.scene && world.scene.fog && (!world.player || world.player.mode !== 'dev')) { const f = world.scene.fog; // תקרה (אידמפוטנטית – לא מצטברת מול הריכוך של המשחק)
          const camY = Number.isFinite(cp.y) ? cp.y : 30;
          const cap = Math.min(3000, 1150 + Math.max(0, camY - 30) * 7) / (1 + A.haze * 1.6); if (f.far > cap) { f.far = cap; f.near = cap * 0.2; } }
      } catch (_) {}
    },
    dispose(world) {
      A.gen++;
      world = world || A.world;
      A.world = null;
      let MAT = null;
      try { MAT = world && world.data && world.data.MAT; } catch (_) { MAT = null; }
      if (MAT && MAT.wall) { try { MAT.wall.emissiveMap = null; if (MAT.wall.emissive && MAT.wall.emissive.set) MAT.wall.emissive.set(0); MAT.wall.needsUpdate = true; } catch (_) {} }
      for (const k of ['road', 'walk', 'terrain']) { const m = MAT && MAT[k]; if (m && m.emissive) try { m.emissive.setHex(0); } catch (_) {} }
      if (A.mask) { try { if (A.mask.dispose) A.mask.dispose(); } catch (_) {} A.mask = null; }
      if (A.pools) {
        try { if (A.pools.parent && A.pools.parent.remove) A.pools.parent.remove(A.pools); } catch (_) {}
        try { if (A.pools.geometry && A.pools.geometry.dispose) A.pools.geometry.dispose(); } catch (_) {}
        if (A.pools.material) {
          try { if (A.pools.material.map && A.pools.material.map.dispose) A.pools.material.map.dispose(); } catch (_) {}
          try { if (A.pools.material.dispose) A.pools.material.dispose(); } catch (_) {}
        }
        try { if (A.pools.dispose) A.pools.dispose(); } catch (_) {}
      }
      if (A.lamps) {
        try { if (A.lamps.parent && A.lamps.parent.remove) A.lamps.parent.remove(A.lamps); } catch (_) {}
        try { if (A.lamps.geometry && A.lamps.geometry.dispose) A.lamps.geometry.dispose(); } catch (_) {}
        if (A.lamps.material) {
          try { if (A.lamps.material.map && A.lamps.material.map.dispose) A.lamps.material.map.dispose(); } catch (_) {}
          try { if (A.lamps.material.dispose) A.lamps.material.dispose(); } catch (_) {}
        }
      }
      if (A.stars) {
        try { if (A.stars.parent && A.stars.parent.remove) A.stars.parent.remove(A.stars); } catch (_) {}
        try { if (A.stars.geometry && A.stars.geometry.dispose) A.stars.geometry.dispose(); } catch (_) {}
        try { if (A.stars.material && A.stars.material.dispose) A.stars.material.dispose(); } catch (_) {}
      }
      try { if (A.root && A.root.parent && A.root.parent.remove) A.root.parent.remove(A.root); } catch (_) {}
      A.root = null; A.pools = null; A.lamps = null; A.stars = null; A.lp = null; A.lampT = 0; A.lampDirty = false; A.haze = 0;
      try { if (world && world.renderer) world.renderer.toneMappingExposure = 1.05; } catch (_) {}
      A.cnt = 0;
    },
    hudPanels: [{ id: 'aqi', render(el, world) { try { if (!el || !world || !world.weather) return; const a = world.weather.aqi; if (a > 100) el.textContent = `😷 איכות אוויר ${Math.round(a)} — אובך`; } catch (_) {} } }],
  };
  try { YZW.register(spec); } catch (_) {}
})();
