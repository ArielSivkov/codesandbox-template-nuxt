/* מתאם: המחלקה הימית (swarm/maritime/maritime.js — ES module): ים עם גלים לפי הרוח, נמל, מרינה, אוניות, חוף, ומצב "סירה".
 * מסגרות: מאפייני הים (fixtures) ב-ITM אמיתי → toScene מזיז למסגרת הדגימה (אמיתי = דגימה + 1507.82/757.76), כמו בהדגמה שלהם.
 * סיווג יבשה/ים: W27.H (אותו מקור קרקע של העולם). הים הפשוט של המשחק מוסתר כשהמודול פעיל ומוחזר אם נכשל.
 * שמש/שמיים/ערפל/רוח – ממקור האמת האחד (אירוע env).
 */
(function () {
  'use strict';
  const SHIFT = { dE: 1507.82, dN: 757.76 };
  const X = { M: null, root: null, boat: null, mod: null, seaWas: true, gen: 0, world: null, skySig: '' };
  const angDiff = (a, b) => { if (!Number.isFinite(a) || !Number.isFinite(b)) return 0; const tau = 2 * Math.PI; return ((b - a + Math.PI) % tau + tau) % tau - Math.PI; };
  function disposeBoatMesh(b) {
    if (!b || !b.mesh) return;
    try { if (b.mesh.parent && b.mesh.parent.remove) b.mesh.parent.remove(b.mesh); } catch (_) {}
    try { if (b.mesh.geometry && typeof b.mesh.geometry.dispose === 'function') b.mesh.geometry.dispose(); } catch (_) {}
    try { if (b.mesh.material && typeof b.mesh.material.dispose === 'function') b.mesh.material.dispose(); } catch (_) {}
  }
  function skySig(world) {
    try {
      const u = world && world.sky && world.sky.material && world.sky.material.uniforms;
      const f = world && world.scene && world.scene.fog;
      const th = u && u.top && u.top.value && typeof u.top.value.getHex === 'function' ? u.top.value.getHex() : -1;
      const hh = u && u.hor && u.hor.value && typeof u.hor.value.getHex === 'function' ? u.hor.value.getHex() : -1;
      const fh = f && f.color && typeof f.color.getHex === 'function' ? f.color.getHex() : -1;
      const fn = f && Number.isFinite(f.near) ? Math.round(f.near) : -1;
      const ff = f && Number.isFinite(f.far) ? Math.round(f.far) : -1;
      return th + '|' + hh + '|' + fh + '|' + fn + '|' + ff;
    } catch (_) { return ''; }
  }
  function sky(world) { const M = X.M; if (!M || !world) return; const u = world.sky && world.sky.material && world.sky.material.uniforms, f = world.scene && world.scene.fog;
    if (world.weather) M.setWind(world.weather.wind); if (world.sun) M.setSun(world.sun.dir);
    M.setSky({ top: u && u.top && u.top.value, hor: u && u.hor && u.hor.value, fogColor: f && f.color, fogNear: f && f.near, fogFar: f && f.far });
    X.skySig = skySig(world); }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  const spec = {
    id: 'maritime', name: 'ים, נמל, מרינה, אוניות, סירה', dept: 'maritime', order: 45, provides: ['boat'], timeoutMs: 40000,
    async init(world, api) {
      if (!world || !api || !world.data || !world.data.W) return;
      if (X.M || X.boat) spec.dispose(world);
      const myGen = ++X.gen;
      X.world = world;
      const W = world.data, WW = W.W;
      const mod = await import(new URL('mods/maritime/maritime.js', location.href).href);
      if (myGen !== X.gen) return;
      const resp = await fetch('mods/maritime/fixtures/ashdod_maritime_fixture.json');
      if (!resp.ok) throw new Error('maritime fixture HTTP ' + resp.status);
      const fx = await resp.json();
      if (myGen !== X.gen) return;
      X.mod = mod;
      const tileFrame = { toITM: (x, z) => WW.toITM(x, z), toScene: (E, N) => WW.toScene(E, N) };
      X.root = api.group();
      X.M = X.mod.createMaritime(THREE, { scene: X.root, toScene: (E, N) => WW.toScene(E - SHIFT.dE, N - SHIFT.dN), tileFrame, bboxITM: WW.manifest.bbox_itm, features: fx.features,
        // טלפון חלש: אותו כיסוי (80/320/960/3840/15360 מ'), תאים כפולים → ~רבע מהמשולשים (שער התקציב, 0.7.6)
        oceanLevels: (world.quality && world.quality.tier === 'low') ? [{ s: 5, n: 32 }, { s: 20, n: 32 }, { s: 80, n: 24 }, { s: 320, n: 24 }, { s: 1280, n: 24 }] : undefined,
        classify: (x, z) => { const h = W.H(x, z); return { land: h > 0.3, h }; }, isBuilding: (x, z, pad) => !!W.buildingAt(x, z, pad || 0) });
      if (WW.sea) { X.seaWas = WW.sea.visible; WW.sea.visible = false; }
      api.on('env', () => { if (myGen !== X.gen) return; sky(world); }); sky(world);
    },
    update(dt, world) { if (!X.M || !world) return; const safeDt = Number.isFinite(dt) && dt >= 0 ? dt : 0; if (world.data && world.data.W && world.data.W.sea) try { world.data.W.sea.visible = false; } catch (_) {} const cam = world.camera; if (cam && cam.far < 4500) { try { cam.far = 4500; if (typeof cam.updateProjectionMatrix === 'function') cam.updateProjectionMatrix(); } catch (_) {} }   // ים עד האופק (המשחק חותך ב-fog+600)
      try { const sig = skySig(world); if (sig && sig !== X.skySig) sky(world); } catch (_) {}
      try { X.M.update(safeDt, cam, { boats: X.boat ? [X.boat] : [] }); } catch (_) {} },
    dispose(world) {
      X.gen++;
      world = world || X.world;
      X.world = null;
      try {
        const WW = world && world.data && world.data.W;
        if (WW && WW.sea) WW.sea.visible = X.seaWas;
      } catch (_) {}
      if (X.boat) { disposeBoatMesh(X.boat); X.boat = null; }
      try { if (X.M && typeof X.M.dispose === 'function') X.M.dispose(); } catch (_) {}
      try { if (X.root && X.root.parent && X.root.parent.remove) X.root.parent.remove(X.root); } catch (_) {}
      X.root = null; X.M = null; X.skySig = '';
    },
    modes: [{
      id: 'boat', name: 'סירה', icon: '🚤', sub: 'מהמרינה',
      enter(world, from, pos) {
        const M = X.M; if (!M || !world || !pos) return;
        let x = Number.isFinite(pos.x) ? pos.x : 0, z = Number.isFinite(pos.z) ? pos.z : 0;
        const lights = (M.features || []).filter(f => f && f.kind === 'light' && Array.isArray(f.pts) && f.pts.length && Array.isArray(f.pts[0])).slice(-2);
        if (lights.length === 2) { x = (lights[0].pts[0][0] + lights[1].pts[0][0]) / 2 + 25; z = (lights[0].pts[0][1] + lights[1].pts[0][1]) / 2 + 70; }
        if (!M.isWater(x, z)) { const ox = x, oz = z; for (let d = 20; d < 4000; d += 20) if (M.isWater(ox - d, oz)) { x = ox - d - 30; z = oz; break; } }
        if (X.boat) { disposeBoatMesh(X.boat); X.boat = null; }
        X.boat = M.createBoat(x, z, Math.PI * 0.9); if (world.G27 && world.G27.S && world.G27.S.cam) { world.G27.S.cam.yaw = Math.PI * 0.9; world.G27.S.cam.pitch = 0.25; }
        const by = (X.boat && X.boat.state && Number.isFinite(X.boat.state.y)) ? X.boat.state.y : 0;
        if (world.G27 && world.G27.S && world.G27.S.p && world.G27.S.p.set) world.G27.S.p.set(x, by, z);
        if (world.player) world.player.pos = { x, y: by, z };
        if (typeof document !== 'undefined') { const al = document.getElementById('hAlt'); if (al) al.textContent = '0'; }
        if (world.camera && world.camera.position && world.camera.position.set) {
          world.camera.position.set(x - Math.sin(Math.PI * 0.9) * 12, by + 5, z - Math.cos(Math.PI * 0.9) * 12);
          world.camera.lookAt(x, by + 1.4, z);
        }
        if (typeof YZW.notice === 'function') YZW.notice('🚤 סירה: ג׳ויסטיק = מצערת והגה · ▲ טורבו · ▼ אחורה', { kind: 'info', ms: 3000 });
      },
      exit(world) { if (X.boat) { disposeBoatMesh(X.boat); X.boat = null; } },
      update(dt, world, inp) {
        const b = X.boat; if (!b || !b.state || !world || !world.G27 || !world.G27.S || !world.G27.S.cam) return null;
        const safeDt = Number.isFinite(dt) && dt >= 0 ? dt : 0;
        inp = inp || {};
        const s = b.state, G = world.G27, c = G.S && G.S.cam, cam = world.camera;
        const ix = Number.isFinite(inp.x) ? inp.x : 0, iy = Number.isFinite(inp.y) ? inp.y : 0;
        b.step(safeDt, { throttle: inp.down ? -1 : iy, steer: ix, boost: inp.up });
        if (Math.abs(s.u) > 1.5) c.yaw += angDiff(c.yaw, s.h) * Math.min(1, safeDt * 2.2);
        const cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), d = 13, tx = s.x, ty = s.y + 1.4, tz = s.z;
        if (cam && typeof THREE !== 'undefined' && typeof THREE.Vector3 === 'function') {
          const want = new THREE.Vector3(tx - Math.sin(c.yaw) * cp * d, ty + sp * d, tz - Math.cos(c.yaw) * cp * d); if (want.y < 1) want.y = 1;
          if (cam.position.distanceTo(want) > 80) cam.position.copy(want); else cam.position.lerp(want, 1 - Math.exp(-safeDt * 10)); cam.lookAt(tx, ty, tz);
        }
        const sv = world.sky && world.sky.material && world.sky.material.uniforms && world.sky.material.uniforms.sun && world.sky.material.uniforms.sun.value;
        if (world.sunLight && world.sunLight.target && world.sunLight.target.position && world.sunLight.position && sv) { world.sunLight.target.position.set(tx, ty, tz); world.sunLight.position.set(tx + sv.x * 400, ty + sv.y * 400, tz + sv.z * 400); }
        return { x: s.x, y: s.y, z: s.z, speed: Math.abs(s.u), alt: 0 };
      },
    }],
    hudPanels: [{ id: 'boat', render(el, world) { try { if (!el || !world || !world.player || world.player.mode !== 'boat' || !X.boat || !X.mod) return; const s = X.boat.state; if (!s) return; let kts = 0; try { const v = typeof X.mod.knots === 'function' ? X.mod.knots(Math.abs(s.u || 0)) : 0; kts = Number.isFinite(v) ? v : 0; } catch (_) {} el.textContent = `⚓ ${kts.toFixed(0)} קשר${s.planing ? ' · גלישה' : ''}`; } catch (_) {} } }],
  };
  try { YZW.register(spec); } catch (_) {}
})();
