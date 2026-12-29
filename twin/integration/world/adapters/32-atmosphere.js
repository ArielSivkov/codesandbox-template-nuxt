/* מתאם: מחלקת האווירה (swarm/atmosphere/dist/esh27-atmosphere.mjs — קובץ אחד): מערך תאורה יום/לילה פיזיקלי, שמיים, עננים,
 * פנסי רחוב כמפת אור אפויה, אורות רכב, אובך לפי איכות אוויר, דירוג צבע (LUT ים־תיכוני) ועיבוד-אחרי. "משתלט": אורות, שמיים ו-render.
 * תיקון המסך השחור (03:13, לפי מחלקת האווירה): patchMaterial לכל חומר עם KIND (קיר/קרקע + גובה קומה), כי השיידר שלהם מחשב
 * חלונות/ערפל/תאורה לפי סוג המשטח; בלי זה החומרים יוצאים שחורים. + איכות אוויר: sharav / smog / clean.
 * כשפעיל: atmo-lite מושבת זמנית; עדכון היופי משאיר רק צללים/אנאיזוטרופיה (בלי חשיפה/עננים כפולים). ?atmosphere=0 לכיבוי.
 * נכשל → המארח חוזר לציור הרגיל באותו פריים, atmo-lite חוזר.
 */
(function () {
  'use strict';
  const Z = { atmo: null, world: null, lampT: 0, lp: null, liteWasOn: false, rs: null, gen: 0, restoreT: 0, focus: null };
  const TIER = { low: 'low', medium: 'mid', high: 'high' };
  const tierOf = t => (typeof t === 'string' && Object.prototype.hasOwnProperty.call(TIER, t)) ? TIER[t] : 'mid';
  const KIND = { wall: { kind: 0, floorHeight: 3.1 }, ind: { kind: 0, floorHeight: 4.5 }, lo: { kind: 0, floorHeight: 3.1 }, roof: { kind: 0 }, tile: { kind: 0 }, terrain: { kind: 1 }, road: { kind: 1 }, walk: { kind: 1 } };
  function lamps(world) {
    if (!world) return [];
    if (world.providers && world.providers.lamps && world.providers.lamps.length) {
      return world.providers.lamps.filter(l => l && Number.isFinite(l.x) && Number.isFinite(l.z)).slice(0, 1500).map(l => ({ x: l.x, z: l.z, y: Number.isFinite(l.y) ? l.y : 0, type: l.type === 'sodium' ? 'sodium' : undefined, street: '' }));
    }
    if (!world.player || !world.player.pos || !world.data || !world.data.tiles) return [];
    const P = world.player.pos, out = [], R2 = 700 * 700;
    if (!Number.isFinite(P.x) || !Number.isFinite(P.z)) return [];
    for (const t of world.data.tiles.values()) { if (!t) continue; for (const r of t.roads || []) { if (!r || !r.p || r.p.length < 4) continue; const p = r.p, off = (r.w || 6) / 2 + 1.2; let acc = 0, side = 1;
      for (let i = 0; i < p.length / 2 - 1; i++) { const ax = p[i * 2], az = p[i * 2 + 1], dx = p[i * 2 + 2] - ax, dz = p[i * 2 + 3] - az, L = Math.hypot(dx, dz) || 1;
        for (let s = 30 - acc; s < L; s += 30) { const x = ax + dx * s / L, z = az + dz * s / L; side = -side; if ((x - P.x) ** 2 + (z - P.z) ** 2 > R2) continue;
          const lx = x - dz / L * side * off, lz = z + dx / L * side * off; out.push({ x: lx, z: lz, y: Math.max(0, typeof world.data.H === 'function' ? world.data.H(lx, lz) : 0), street: r.name || '' }); }
        acc = (acc + L) % 30; } } }
    return out.slice(0, 1500); }
  function patchAll(world) { if (!world || !world.data || !world.data.MAT || !Z.atmo) return; const M = world.data.MAT; for (const k of Object.keys(KIND)) { const m = M[k]; if (!m) continue; try { m.userData = m.userData || {}; if (m.userData.atmoPatched) continue;
    // שרשור מפתח התוכנית: בלי זה three ממחזר תוכנית של חומר אחר (חלונות נעלמים בחזית של תוסף הבניינים)
    const prevKey = m.customProgramCacheKey; Z.atmo.patchMaterial(m, KIND[k]); const newKey = m.customProgramCacheKey;
    m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + ':' + (newKey ? newKey.call(this) : '') + ':atmo-' + k; };
    m.userData.atmoPatched = true; m.needsUpdate = true; } catch (_) {} } }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  const spec = {
    id: 'atmosphere', name: 'אווירה וכיוון אמנותי (מחלקת האווירה)', dept: 'atmosphere', order: 31, timeoutMs: 40000, defaultOff: true,   // שער האיכות 03:40: עם האווירה הציון 0.502 (שמיים חומים בלילה) מול 0.422 בלעדיה — כבוי עד כיול
    async init(world, api) {
      if (!world || !api || typeof api.on !== 'function') return;
      if (Z.atmo) spec.dispose(world);
      if (Z.restoreT) { try { clearTimeout(Z.restoreT); } catch (_) {} Z.restoreT = 0; }
      const myGen = ++Z.gen;
      Z.world = world;
      const mod = await import(new URL('mods/atmosphere/esh27-atmosphere.mjs', location.href).href);
      if (myGen !== Z.gen) return;
      let plist = null;
      try { plist = typeof YZW.plugins === 'function' ? YZW.plugins() : null; } catch (_) { plist = null; }
      if (Array.isArray(plist) && plist.find(p => p && p.id === 'atmo-lite' && p.state === 'on') && typeof YZW.enable === 'function') {
        try { YZW.enable('atmo-lite', false, true); Z.liteWasOn = true; } catch (_) { /* */ }
      }
      Z.atmo = mod.createAtmosphere({ THREE, renderer: world.renderer, scene: world.scene, camera: world.camera, tier: tierOf(world.quality && world.quality.tier), profile: 'phone' });
      if (world.sky) try { world.sky.visible = false; } catch (_) {}
      patchAll(world); if (world.providers) try { world.providers.atmosphere = Z.atmo; } catch (_) {}
      const sync = () => { if (myGen !== Z.gen || !Z.atmo) return; try { const w = world.weather || {}; if (world.clock && world.clock.date) Z.atmo.setTime(world.clock.date); Z.atmo.setWeather({ cloud: w.cloud, rain: Math.min(1, (w.rain || 0) / 10), visibility_m: w.visibility });
        const a = w.aqi || 0; Z.atmo.setAirQuality(a > 150 ? 'sharav' : a > 90 ? 'smog' : 'clean'); } catch (_) {} };
      api.on('env', sync); api.on('quality', q => { if (myGen !== Z.gen || !Z.atmo) return; try { Z.atmo.setQualityTier(tierOf(q && q.tier)); } catch (_) {} }); api.on('tile', () => { if (myGen !== Z.gen || !Z.atmo) return; patchAll(world); });
      api.on('lamps', () => { if (myGen !== Z.gen) return; Z.lampT = 0; Z.lp = null; }); sync();
      try { if (Z.atmo.nightLights && typeof Z.atmo.nightLights.setLamps === 'function') Z.atmo.nightLights.setLamps(lamps(world)); } catch (_) {}
      Z.lp = world.player && world.player.pos ? { ...world.player.pos } : null;
      Z.rs = () => { if (Z.atmo) try { Z.atmo.setSize(innerWidth, innerHeight); } catch (_) {} }; try { if (typeof addEventListener === 'function') addEventListener('resize', Z.rs); } catch (_) {} Z.rs();
    },
    update(dt, world) {
      if (!Z.atmo || !world) return;
      let P = null;
      try { P = world.player && world.player.pos; } catch (_) { return; }
      if (!P) return;
      if (!Number.isFinite(dt) || dt < 0) dt = 0;
      let px = NaN, py = NaN, pz = NaN;
      try { px = P.x; py = P.y; pz = P.z; } catch (_) { return; }
      if (!Number.isFinite(px) || !Number.isFinite(py) || !Number.isFinite(pz)) return;
      if (!Z.focus && typeof THREE !== 'undefined' && typeof THREE.Vector3 === 'function') { try { Z.focus = new THREE.Vector3(); } catch (_) {} }
      if (Z.focus) { try { Z.focus.set(px, py, pz); Z.atmo.setFocus(Z.focus, 120); } catch (_) {} }
      Z.lampT -= dt;
      if (Z.lampT <= 0 && (!Z.lp || Math.hypot(px - Z.lp.x, pz - Z.lp.z) > 250)) {
        Z.lampT = 3; Z.lp = { x: px, y: py, z: pz };
        try { if (Z.atmo.nightLights && typeof Z.atmo.nightLights.setLamps === 'function') Z.atmo.nightLights.setLamps(lamps(world)); } catch (_) {}
      }
      try { Z.atmo.update(dt); } catch (_) {}
    },
    render(world) { if (!Z.atmo) return; try { Z.atmo.render(); } catch (_) {} },
    dispose(world) {
      const dispGen = ++Z.gen;
      if (Z.rs) {
        try { if (typeof removeEventListener === 'function') removeEventListener('resize', Z.rs); } catch (_) {}
        Z.rs = null;
      }
      if (Z.atmo) { try { Z.atmo.dispose(); } catch (e) { /* */ } }
      world = world || Z.world; Z.world = null;
      try {
        if (world && world.scene && typeof world.scene.traverse === 'function') {
          world.scene.traverse(o => { if (o && o.isLight && !(o.userData && o.userData.esh27atmo)) try { o.visible = true; } catch (_) {} });
        }
      } catch (_) {}
      try { if (world && world.sky) world.sky.visible = true; } catch (_) {}
      Z.atmo = null; Z.lp = null; Z.lampT = 0;
      try { if (world && world.providers) world.providers.atmosphere = null; } catch (_) {}
      if (Z.restoreT) { try { clearTimeout(Z.restoreT); } catch (_) {} Z.restoreT = 0; }
      if (Z.liteWasOn) { Z.liteWasOn = false; Z.restoreT = setTimeout(() => { Z.restoreT = 0; if (dispGen === Z.gen && !Z.atmo && typeof YZW !== 'undefined' && YZW && typeof YZW.enable === 'function') { try { YZW.enable('atmo-lite', true, true); } catch (_) { /* */ } } }, 0); }
    },
  };
  try { YZW.register(spec); } catch (_) {}
})();
