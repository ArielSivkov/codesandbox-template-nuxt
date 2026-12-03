/* מתאם: מחלקת הקול (swarm/audio/audio.js — ES module, Web Audio, הכול מסונתז).
 * צליל נפתח אחרי הנגיעה הראשונה (מדיניות autoplay). מקשיב = המצלמה. רכב השחקן לפי המצב הפעיל.
 * סביבה: מזג אוויר מהמקור האחד, מרחק לחוף (דגימה מערבה עד שהקרקע ים), צפיפות תנועה לפי כביש קרוב, שבת → setShabbat.
 * מיפוי מצבים: walk/car/heli→helicopter/jetpack/drone/jet/spaceship/boat ; dev/present → אווירה בלבד.
 */
(function () {
  'use strict';
  const A = { au: null, veh: null, vehMode: null, envT: 0, last: null, btn: null, muted: false, gen: 0, world: null };
  const MAP = { walk: 'walk', car: 'car', heli: 'helicopter', jetpack: 'jetpack', drone: 'drone', jet: 'jet', spaceship: 'spaceship', boat: 'boat' };
  function shoreDist(world, x, z) { const H = world.data.H; for (let d = 0; d <= 3000; d += 60) if (H(x - d, z) <= 0.05 && d > 0) return d; return 3000; }
  function stateFn(world) {
    return () => { const G = world.G27, S = G.S, m = world.player.mode, p = world.player.pos;
      const o = m === 'car' ? S.car : m === 'heli' ? S.heli : p; const sp = world.player.speed || 0;
      return { x: o.x, y: o.y, z: o.z, speed: sp, throttle: G.input.y > 0.1 || G.input.up ? 1 : 0.15, collective: G.input.up ? 1 : G.input.down ? -0.5 : 0.2, thrust: G.input.up ? 1 : 0.2, running: true, onGround: S.grounded, surface: 'asphalt' }; };
  }
  function bindVehicle(world) {
    if (!A.au) return;
    const m = MAP[world.player.mode] || null; if (m === A.vehMode) return;
    if (A.veh) { try { A.veh.detach(); } catch (e) { /* */ } A.veh = null; } A.vehMode = m;
    if (m) A.veh = A.au.attachToVehicle(m, stateFn(world), { player: true });
  }
  YZW.register({
    id: 'audio', name: 'קול: עיר, ים, רוח, מנועים', dept: 'audio', order: 60,
    async init(world, api) {
      const gen = ++A.gen; A.world = world;
      const mod = await import(new URL('mods/audio/audio.js', location.href).href);
      if (gen !== A.gen) return;
      A.au = mod.createAudio({ shabbat: world.shabbat.active }); A.au.installUnlock(document);
      api.on('user-gesture', () => { try { A.au && A.au.unlock && A.au.unlock(); } catch (e) { /* */ } });
      api.on('mode', () => bindVehicle(world)); api.on('shabbat', s => { if (A.au) A.au.setShabbat(s.active); });
      // יום/לילה לפי גובה השמש בעולם: בלי זה מנוע הקול הניח תמיד "יום" והציפורים צייצו גם בלילה (עד 01.12.2026)
      const pushEnv = () => { if (!A.au) return null; const w = world.weather, el = world.sun && world.sun.elevation; const wx = { wind_10m_ms: w.windSpeed, gust_ms: w.windSpeed * w.gust, precip_mm: w.rain, day: !(el < 0), daylight: mod.daylightOf ? mod.daylightOf(el) : (el < 0 ? 0 : 1) }; A.au.setEnvironment({ weather: wx }); return wx; };
      A.pushEnv = pushEnv; api.on('env', pushEnv); pushEnv(); world.audio = { env: () => pushEnv() };   // לבדיקות: מה שנמסר למנוע הקול
      bindVehicle(world);
      A.vol = 0; A.muted = false;
      const top = document.getElementById('top'); if (top) { const b = document.createElement('button'); b.className = 'btn'; b.id = 'yzSnd'; b.setAttribute('aria-label', 'קול'); b.textContent = '🔊';
        // שלושה מצבים: רגיל → שקט → מושתק
        b.onclick = () => { if (!A.au) return; A.vol = ((A.vol || 0) + 1) % 3; A.muted = A.vol === 2; A.au.setMuted(A.muted); if (!A.muted) A.au.setVolume(A.vol === 1 ? 0.25 : 0.55); b.textContent = ['🔊', '🔉', '🔇'][A.vol]; }; top.insertBefore(b, document.getElementById('bMenu')); A.btn = b; }
    },
    update(dt, world) {
      if (!A.au) return;
      const cp = world.camera && world.camera.position;
      if (cp && isFinite(cp.x) && isFinite(cp.y) && isFinite(cp.z)) A.au.setListenerFromCamera(world.camera, dt);
      A.envT -= dt; if (A.envT <= 0) { A.envT = 1; if (A.pushEnv) A.pushEnv(); const p = world.player.pos, road = world.data.onRoad(p.x, p.z);
        A.au.setEnvironment({ shoreDist: shoreDist(world, p.x, p.z), areaDist: { mainRoad: road ? 10 : 60, park: 300, port: Math.hypot(p.x - 600, p.z + 2600) } }); }
      A.au.update(dt);
    },
    dispose() { A.gen++; if (A.veh) try { A.veh.detach(); } catch (e) { /* */ } if (A.au) try { A.au.setMuted(true); } catch (e) { /* */ } if (A.btn) A.btn.remove(); A.au = null; A.veh = null; A.vehMode = null; A.btn = null; A.pushEnv = null; A.vol = 0; A.muted = false; if (A.world && A.world.audio) A.world.audio = null; A.world = null; },
  });
})();
