/* מתאם: מחלקת הקול (swarm/audio/audio.js — ES module, Web Audio, הכול מסונתז).
 * צליל נפתח אחרי הנגיעה הראשונה (מדיניות autoplay). מקשיב = המצלמה. רכב השחקן לפי המצב הפעיל.
 * סביבה: מזג אוויר מהמקור האחד, מרחק לחוף (דגימה מערבה עד שהקרקע ים), צפיפות תנועה לפי כביש קרוב, שבת → setShabbat.
 * מיפוי מצבים: walk/car/heli→helicopter/jetpack/drone/jet/spaceship/boat ; dev/present → אווירה בלבד.
 */
(function () {
  'use strict';
  const A = { au: null, veh: null, vehMode: null, envT: 0, last: null, btn: null, muted: false, gen: 0, world: null };
  const MAP = { walk: 'walk', car: 'car', heli: 'helicopter', jetpack: 'jetpack', drone: 'drone', jet: 'jet', spaceship: 'spaceship', boat: 'boat' };
  function shoreDist(world, x, z) { const H = world && world.data && world.data.H; if (typeof H !== 'function' || !Number.isFinite(x) || !Number.isFinite(z)) return 3000; for (let d = 60; d <= 3000; d += 60) { try { const hv = H(x - d, z); if (Number.isFinite(hv) && hv <= 0.05) return d; } catch (_) { break; } } return 3000; }
  function stateFn(world) {
    return () => { const G = world && world.G27, S = G && G.S, m = world && world.player && world.player.mode, p = (world && world.player && world.player.pos) || { x: 0, y: 0, z: 0 };
      const o = (m === 'car' && S && S.car) ? S.car : (m === 'heli' && S && S.heli) ? S.heli : p; const sp = (world && world.player && world.player.speed) || 0;
      const inp = (G && G.input) || {};
      return { x: Number.isFinite(o.x) ? o.x : 0, y: Number.isFinite(o.y) ? o.y : 0, z: Number.isFinite(o.z) ? o.z : 0, speed: Number.isFinite(sp) ? sp : 0, throttle: inp.y > 0.1 || inp.up ? 1 : 0.15, collective: inp.up ? 1 : inp.down ? -0.5 : 0.2, thrust: inp.up ? 1 : 0.2, running: true, onGround: S ? S.grounded : true, surface: 'asphalt' }; };
  }
  function bindVehicle(world) {
    if (!A.au || !world || !world.player) return;
    const mode = world.player.mode;
    const m = (typeof mode === 'string' && Object.prototype.hasOwnProperty.call(MAP, mode)) ? MAP[mode] : null; if (m === A.vehMode) return;
    if (A.veh) { try { A.veh.detach(); } catch (e) { /* */ } A.veh = null; } A.vehMode = m;
    if (m && typeof A.au.attachToVehicle === 'function') { try { A.veh = A.au.attachToVehicle(m, stateFn(world), { player: true }); } catch (e) { A.veh = null; } }
  }
  function cleanup() {
    if (A.veh) { try { A.veh.detach(); } catch (e) { /* */ } A.veh = null; }
    if (A.au) { try { A.au.setMuted(true); } catch (e) { /* */ } try { if (A.au.dispose) A.au.dispose(); } catch (e) { /* */ } A.au = null; }
    if (A.btn) { try { A.btn.remove(); } catch (e) { /* */ } A.btn = null; }
    let stray = null;
    try { stray = typeof document !== 'undefined' && document && typeof document.getElementById === 'function' ? document.getElementById('yzSnd') : null; } catch (_) { stray = null; }
    if (stray) { try { stray.remove(); } catch (_) {} }
    A.vehMode = null; A.pushEnv = null; A.vol = 0; A.muted = false; A.envT = 0;
  }
  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({
    id: 'audio', name: 'קול: עיר, ים, רוח, מנועים', dept: 'audio', order: 60,
    async init(world, api) {
      cleanup();
      if (!world || !api || typeof api.on !== 'function' || typeof location === 'undefined') return;
      const gen = ++A.gen; A.world = world;
      const mod = await import(new URL('mods/audio/audio.js', location.href).href);
      if (gen !== A.gen) return;
      A.au = mod.createAudio({ shabbat: !!(world && world.shabbat && world.shabbat.active) });
      if (typeof document !== 'undefined' && A.au && typeof A.au.installUnlock === 'function') A.au.installUnlock(document);
      api.on('user-gesture', () => { if (gen !== A.gen) return; try { A.au && A.au.unlock && A.au.unlock(); } catch (e) { /* */ } });
      api.on('mode', () => { if (gen !== A.gen) return; bindVehicle(world); }); api.on('shabbat', s => { if (gen !== A.gen) return; if (A.au && s) A.au.setShabbat(!!s.active); });
      // יום/לילה לפי גובה השמש בעולם: בלי זה מנוע הקול הניח תמיד "יום" והציפורים צייצו גם בלילה (עד 01.12.2026)
      const pushEnv = () => { if (!A.au) return null; if (gen !== A.gen) return null; if (!world || !world.weather) return null; const w = world.weather, rawEl = world.sun && world.sun.elevation, el = Number.isFinite(rawEl) ? rawEl : 30; const ws = Number.isFinite(w.windSpeed) ? w.windSpeed : 0; const wg = Number.isFinite(w.gust) ? w.gust : 1; const wx = { wind_10m_ms: ws, gust_ms: ws * wg, precip_mm: Number.isFinite(w.rain) ? w.rain : 0, day: !(el < 0), daylight: mod.daylightOf ? mod.daylightOf(el) : (el < 0 ? 0 : 1) }; if (typeof A.au.setEnvironment === 'function') A.au.setEnvironment({ weather: wx }); return wx; };
      A.pushEnv = pushEnv; api.on('env', () => { if (gen !== A.gen) return; pushEnv(); }); pushEnv(); world.audio = { env: () => pushEnv() };   // לבדיקות: מה שנמסר למנוע הקול
      bindVehicle(world);
      A.vol = 0; A.muted = false;
      const top = typeof document !== 'undefined' ? document.getElementById('top') : null; if (top) { const b = document.createElement('button'); b.className = 'btn'; b.id = 'yzSnd'; b.setAttribute('aria-label', 'קול'); b.textContent = '🔊';
        // שלושה מצבים: רגיל → שקט → מושתק
        b.onclick = () => { if (!A.au) return; A.vol = ((A.vol || 0) + 1) % 3; A.muted = A.vol === 2; A.au.setMuted(A.muted); if (!A.muted) A.au.setVolume(A.vol === 1 ? 0.25 : 0.55); b.textContent = ['🔊', '🔉', '🔇'][A.vol]; };
        const bm = document.getElementById('bMenu');
        top.insertBefore(b, bm && bm.parentNode === top ? bm : null); A.btn = b; }
    },
    update(dt, world) {
      if (!A.au || !world) return;
      const safeDt = Number.isFinite(dt) && dt >= 0 ? Math.min(dt, 0.25) : 0;
      let cp = null;
      try { cp = world.camera && world.camera.position; } catch (_) { cp = null; }
      if (cp && typeof A.au.setListenerFromCamera === 'function') {
        try {
          if (typeof cp.x === 'number' && typeof cp.y === 'number' && typeof cp.z === 'number' && isFinite(cp.x) && isFinite(cp.y) && isFinite(cp.z)) {
            A.au.setListenerFromCamera(world.camera, safeDt || 1 / 60);
          }
        } catch (_) {}
      }
      A.envT -= safeDt; if (A.envT <= 0) {
        A.envT = 1;
        if (A.pushEnv) { try { A.pushEnv(); } catch (_) {} }
        let p = null;
        try { p = world.player && world.player.pos; } catch (_) { p = null; }
        let px = NaN, pz = NaN;
        try { if (p) { px = p.x; pz = p.z; } } catch (_) {}
        if (Number.isFinite(px) && Number.isFinite(pz)) {
          let road = false;
          try { if (world.data && typeof world.data.onRoad === 'function') { try { road = world.data.onRoad(px, pz); } catch (_) { road = false; } } } catch (_) { road = false; }
          if (typeof A.au.setEnvironment === 'function') { try { A.au.setEnvironment({ shoreDist: shoreDist(world, px, pz), areaDist: { mainRoad: road ? 10 : 60, park: 300, port: Math.hypot(px - 600, pz + 2600) } }); } catch (_) {} }
        }
      }
      if (typeof A.au.update === 'function') { try { A.au.update(safeDt); } catch (_) {} }
    },
    dispose(world) { A.gen++; cleanup(); A.pushEnv = null; const w = world || A.world; try { if (w && w.audio) w.audio = null; } catch (_) {} A.world = null; },
  });
  } catch (_) {}
})();
