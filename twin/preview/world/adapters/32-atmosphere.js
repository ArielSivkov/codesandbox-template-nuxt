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
  function patchAll(world) { if (!world || !world.data || !world.data.MAT || !Z.atmo) return; const M = world.data.MAT; for (const k of Object.keys(KIND)) { const m = M[k]; if (!m) continue; m.userData = m.userData || {}; if (m.userData.atmoPatched) continue;
    // שרשור מפתח התוכנית: בלי זה three ממחזר תוכנית של חומר אחר (חלונות נעלמים בחזית של תוסף הבניינים)
    const prevKey = m.customProgramCacheKey; Z.atmo.patchMaterial(m, KIND[k]); const newKey = m.customProgramCacheKey;
    m.customProgramCacheKey = function () { return (prevKey ? prevKey.call(this) : '') + ':' + (newKey ? newKey.call(this) : '') + ':atmo-' + k; };
    m.userData.atmoPatched = true; m.needsUpdate = true; } }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({
    id: 'atmosphere', name: 'אווירה וכיוון אמנותי (מחלקת האווירה)', dept: 'atmosphere', order: 31, timeoutMs: 40000, defaultOff: true,   // שער האיכות 03:40: עם האווירה הציון 0.502 (שמיים חומים בלילה) מול 0.422 בלעדיה — כבוי עד כיול
    async init(world, api) {
      if (!world || !api || typeof api.on !== 'function') return;
      if (Z.atmo) this.dispose(world);
      if (Z.restoreT) { clearTimeout(Z.restoreT); Z.restoreT = 0; }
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
      if (world.sky) world.sky.visible = false;
      patchAll(world); if (world.providers) world.providers.atmosphere = Z.atmo;
      const sync = () => { if (myGen !== Z.gen || !Z.atmo) return; const w = world.weather || {}; if (world.clock && world.clock.date) Z.atmo.setTime(world.clock.date); Z.atmo.setWeather({ cloud: w.cloud, rain: Math.min(1, (w.rain || 0) / 10), visibility_m: w.visibility });
        const a = w.aqi || 0; Z.atmo.setAirQuality(a > 150 ? 'sharav' : a > 90 ? 'smog' : 'clean'); };
      api.on('env', sync); api.on('quality', q => { if (myGen !== Z.gen || !Z.atmo) return; Z.atmo.setQualityTier(tierOf(q && q.tier)); }); api.on('tile', () => { if (myGen !== Z.gen || !Z.atmo) return; patchAll(world); });
      api.on('lamps', () => { if (myGen !== Z.gen) return; Z.lampT = 0; Z.lp = null; }); sync();
      Z.atmo.nightLights.setLamps(lamps(world)); Z.lp = world.player && world.player.pos ? { ...world.player.pos } : null;
      Z.rs = () => Z.atmo && Z.atmo.setSize(innerWidth, innerHeight); if (typeof addEventListener === 'function') addEventListener('resize', Z.rs); Z.rs();
    },
    update(dt, world) { if (!Z.atmo || !world || !world.player || !world.player.pos) return; if (!Number.isFinite(dt) || dt < 0) dt = 0; const P = world.player.pos; if (!Number.isFinite(P.x) || !Number.isFinite(P.y) || !Number.isFinite(P.z)) return; if (!Z.focus && typeof THREE !== 'undefined' && typeof THREE.Vector3 === 'function') Z.focus = new THREE.Vector3(); if (Z.focus) { Z.focus.set(P.x, P.y, P.z); Z.atmo.setFocus(Z.focus, 120); }
      Z.lampT -= dt; if (Z.lampT <= 0 && (!Z.lp || Math.hypot(P.x - Z.lp.x, P.z - Z.lp.z) > 250)) { Z.lampT = 3; Z.lp = { ...P }; Z.atmo.nightLights.setLamps(lamps(world)); }
      Z.atmo.update(dt); },
    render(world) { if (!Z.atmo) return; Z.atmo.render(); },
    dispose(world) { const dispGen = ++Z.gen; if (Z.rs) { if (typeof removeEventListener === 'function') removeEventListener('resize', Z.rs); Z.rs = null; } if (Z.atmo) { try { Z.atmo.dispose(); } catch (e) { /* */ } }
      world = world || Z.world; Z.world = null;
      if (world && world.scene) world.scene.traverse(o => { if (o.isLight && !o.userData.esh27atmo) o.visible = true; });
      if (world && world.sky) world.sky.visible = true;
      Z.atmo = null; Z.lp = null; Z.lampT = 0;
      if (world && world.providers) world.providers.atmosphere = null;
      if (Z.restoreT) { clearTimeout(Z.restoreT); Z.restoreT = 0; }
      if (Z.liteWasOn) { Z.liteWasOn = false; Z.restoreT = setTimeout(() => { Z.restoreT = 0; if (dispGen === Z.gen && !Z.atmo && typeof YZW !== 'undefined' && YZW && typeof YZW.enable === 'function') { try { YZW.enable('atmo-lite', true, true); } catch (_) { /* */ } } }, 0); } },
  });
})();
