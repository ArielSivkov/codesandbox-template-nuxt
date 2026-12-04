/* מתאם: מחלקת התעופה (swarm/aviation/src/modes.js): מצבי "מטוס סילון" ו"חללית" (createJetMode / createShipMode).
 * מסגרת: LocalFrame ברירת מחדל = ראשית המשחק (166265, 634406 ITM, מסגרת הדגימה) → אותו מרחב סצנה. העיר = W27 (H, collide, bounds).
 * גרסה ראשונה: בלי השדה הרחוק (FarField: ישראל/גלובוס) — מחוץ לעיר "ים". גלובוס אחד בתיאום עם מחלקת הכיסוי הארצי — בשלב הבא.
 * קלט: ג׳ויסטיק = הגה (קדימה = אף למטה), ▲/▼ = מצערת למעלה/למטה (נשמרת), מקשים כמו במשחק. מתחילים באוויר מעל המיקום הנוכחי.
 * מסלול ההמראה במודול שלהם בדיוני (מסומן) ולכן לא מוצב כאן. ריצה נמוכה מעל העיר = ~433 אלף משולשים → בטלפון מגבילים את רדיוס הטעינה.
 */
(function (root) {
  'use strict';
  const A = { mod: null, geo: null, frame: null, wphys: null, root: null, jet: null, ship: null, thr: 0.8, gen: 0 };
  function mapInput(key, state, inp, dt, speedMs) {
    inp = inp || {};
    dt = Number.isFinite(dt) && dt >= 0 ? dt : 0;
    if (!state || typeof state !== 'object') state = { thr: 0.5 };
    if (!Number.isFinite(state.thr)) state.thr = 0.5;
    const ix = Number.isFinite(inp.x) ? inp.x : 0;
    const iy = Number.isFinite(inp.y) ? inp.y : 0;
    const spd = Number.isFinite(speedMs) ? speedMs : null;
    const keys = inp.keys;
    const shipBrakeKey = key === 'ship' && !!(inp.down || (keys && typeof keys.has === 'function' && (keys.has('KeyS') || keys.has('ArrowDown'))));
    if (inp.up) state.thr = Math.min(1, state.thr + dt * 0.5);
    if (shipBrakeKey) {
      state.thr = Math.max(0, state.thr - dt * 1.5);
      // Active reverse braking while moving fast, smoothly clamping to 0 (hover stop) below 15 m/s
      const brakeThrust = (spd == null || spd > 15) ? -0.35 : 0;
      return { pitch: 0, roll: ix, yaw: (inp.yawR ? 1 : 0) - (inp.yawL ? 1 : 0), throttle: state.thr, thrust: brakeThrust, boost: false, brake: true, edges: new Set() };
    }
    if (inp.down) state.thr = Math.max(0, state.thr - dt * 0.5);
    return { pitch: -iy, roll: ix, yaw: (inp.yawR ? 1 : 0) - (inp.yawL ? 1 : 0), throttle: state.thr, thrust: state.thr, boost: false, brake: !!inp.down && state.thr <= 0.05, edges: new Set() };
  }
  function saveEnv(state, world) {
    if (!state || !world) return;
    if (state.camFar0 == null && world.camera) state.camFar0 = world.camera.far;
    const f = world.scene && world.scene.fog;
    if (f && state.fogFar0 == null) {
      const bf = world.weather && world.weather._baseFog;
      state.fogNear0 = bf ? bf.near : f.near;
      state.fogFar0 = bf ? bf.far : f.far;
    }
  }
  function restoreEnv(state, world) {
    if (!state || !world) return;
    if (state.camFar0 != null && world.camera) { world.camera.far = state.camFar0; if (world.camera.updateProjectionMatrix) world.camera.updateProjectionMatrix(); state.camFar0 = null; }
    const f = world.scene && world.scene.fog;
    if (f && state.fogFar0 != null) {
      const v = world.weather && world.weather.visibility;
      if (Number.isFinite(v) && v > 0 && v < 15000) { const far = Math.min(state.fogFar0, Math.max(120, v * 1.0)); f.far = far; f.near = far * 0.25; }
      else { f.near = state.fogNear0; f.far = state.fogFar0; }
      state.fogNear0 = null; state.fogFar0 = null;
    }
  }
  if (typeof module !== 'undefined' && module.exports) { module.exports = { mapInput, saveEnv, restoreEnv }; return; }
  if (!root.YZW) return;
  function mkMode(id, name, icon, key) {
    return { id, name, icon, sub: key === 'jet' ? 'F-16 (פיזיקה)' : 'מסלול',
      enter(world, from, pos) { const m = A[key]; if (!m || !world || !pos || !world.G27 || !world.data) return;
        const G = world.G27; A.thr = key === 'jet' ? 0.85 : 0.3;
        saveEnv(A, world);
        const px = Number.isFinite(pos.x) ? pos.x : 0, pz = Number.isFinite(pos.z) ? pos.z : 0;
        const yaw = Number.isFinite(G.S && G.S.cam && G.S.cam.yaw) ? G.S.cam.yaw : 0;
        const hd = (180 - yaw * 180 / Math.PI + 360) % 360, gy = Math.max(0, typeof world.data.H === 'function' ? world.data.H(px, pz) : 0);
        const rad = hd * Math.PI / 180, spd = key === 'jet' ? 190 : 400;
        const vel = key === 'ship' ? { vx: Math.sin(rad) * spd, vy: 0, vz: -Math.cos(rad) * spd } : {};
        m.enter(Object.assign({ x: px, y: gy + (key === 'jet' ? 450 : 1500), z: pz, heading: hd, speed: spd, onGround: false, throttle: A.thr }, vel));
        const W = world.data.W; if (W) { A.radius0 = W.hiRadius; if (world.quality && world.quality.tier !== 'high') W.hiRadius = Math.min(W.hiRadius, 400); }   // תקציב משולשים בטיסה נמוכה
        YZW.notice((key === 'jet' ? '✈ מטוס' : '🚀 חללית') + ': ג׳ויסטיק = הגה · ▲/▼ או S = מצערת/בלימה', { kind: 'info', ms: 3000 }); },
      exit(world) { if (A[key]) A[key].exit(); if (A.radius0 && world && world.data && world.data.W) { world.data.W.hiRadius = A.radius0; A.radius0 = null; } restoreEnv(A, world); },
      update(dt, world, inp) { const m = A[key]; if (!m || !m.sim || !world) return null; dt = Number.isFinite(dt) && dt >= 0 ? dt : 0; const v0 = m.sim.vel || { x: 0, y: 0, z: 0 }; m.update(dt, mapInput(key, A, inp, dt, Math.hypot(v0.x, v0.y, v0.z))); if (world.camera) m.updateCamera(dt, world.camera);
        const cam = world.camera; if (cam && cam.far < 8000) { cam.far = 8000; cam.updateProjectionMatrix(); } const f = world.scene && world.scene.fog; if (f && f.far < 6000) { f.far = 6000; f.near = 2000; }
        const p = m.sim.pos, v = m.sim.vel || { x: 0, y: 0, z: 0 }; return { x: p.x, y: p.y, z: p.z, speed: Math.hypot(v.x, v.y, v.z), alt: Math.max(0, p.y - Math.max(0, world.data && typeof world.data.H === 'function' ? world.data.H(p.x, p.z) : 0)) }; } };
  }
  YZW.register({
    id: 'aviation', name: 'תעופה: מטוס סילון וחללית', dept: 'aviation', order: 55, provides: ['jet', 'spaceship'],
    async init(world, api) {
      if (!world || !api || !world.data || !world.data.W) return;
      if (A.jet || A.ship) this.dispose(world);
      const myGen = ++A.gen;
      A.mod = await import(new URL('mods/aviation/src/modes.js', location.href).href);
      A.geo = await import(new URL('mods/aviation/src/geo.js', location.href).href);
      if (myGen !== A.gen) return;
      const W = world.data.W; A.frame = new A.geo.LocalFrame(W.OX, W.OY);
      A.wphys = A.mod.makeWorld({ frame: A.frame, far: null, city: W, runway: null });
      const g = A.root = api.group();
      A.jet = A.mod.createJetMode({ THREE, scene: g, world: A.wphys, frame: A.frame });
      A.ship = A.mod.createShipMode({ THREE, scene: g, world: A.wphys, frame: A.frame });
    },
    dispose(world) {
      A.gen++;
      if (A.jet && typeof A.jet.dispose === 'function') try { A.jet.dispose(); } catch (e) { /* */ }
      if (A.ship && typeof A.ship.dispose === 'function') try { A.ship.dispose(); } catch (e) { /* */ }
      if (A.root && A.root.parent) A.root.parent.remove(A.root);
      A.root = null;
      if (A.radius0 && world && world.data && world.data.W) { world.data.W.hiRadius = A.radius0; A.radius0 = null; }
      restoreEnv(A, world);
      A.jet = A.ship = A.frame = A.wphys = null;
    },
    modes: [mkMode('jet', 'מטוס סילון', '✈', 'jet'), mkMode('spaceship', 'חללית', '🚀', 'ship')],
    hudPanels: [{ id: 'av', render(el, world) { if (!el || !world || !world.player) return; const m = world.player.mode === 'jet' ? A.jet : world.player.mode === 'spaceship' ? A.ship : null; if (!m) return;
      let h = {}; try { h = m.hudData() || {}; } catch (e) { /* */ } el.textContent = `${world.player.mode === 'jet' ? '✈' : '🚀'} מצערת ${(A.thr * 100) | 0}%` + (h.G != null && Number.isFinite(+h.G) ? ` · G ${(+h.G).toFixed(1)}` : '') + (h.stall ? ' · ⚠ הזדקרות' : ''); } }],
  });
})(typeof window !== 'undefined' ? window : globalThis);
