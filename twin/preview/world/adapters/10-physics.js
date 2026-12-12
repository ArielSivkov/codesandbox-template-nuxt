/* מתאם: מחלקת הפיזיקה (swarm/physics → mods/physics/esh27-physics.js, window.ESH27Physics)
 * 1) מקור אמת יחיד לשמש: providers.sun / sunTimes / sunVector (γ = itmConvergence, ≈ −0.29° באשדוד).
 * 2) מחליף את מצב "רחפן" של המשחק ברחפן 6 דרגות חופש (createDrone + createStepper + createWind, Dryden).
 * המרת כיוונים: במשחק yaw=0 מביט דרומה (+z), ובפיזיקה heading נמדד מצפון עם השעון → ψ = π − yaw.
 */
(function () {
  'use strict';
  const LAT = 31.8014, LON = 34.6435;
  let PH = null, GAMMA = 0;
  const angDiff = (a, b) => { if (!Number.isFinite(a) || !Number.isFinite(b)) return 0; const tau = 2 * Math.PI; let d = ((b - a + Math.PI) % tau + tau) % tau - Math.PI; return d; };
  const D = { drone: null, stepper: null, wind: null, windT: 0, mesh: null, camD: 3.4, hitT: 0, world: null };

  function safeH(W, x, z) { if (!W || typeof W.H !== 'function') return 0; try { const v = W.H(x, z); return Number.isFinite(v) ? v : 0; } catch (_) { return 0; } }
  function safeFloor(W, x, z, y) { if (!W) return 0; if (typeof W.floorAt === 'function') { try { const v = W.floorAt(x, z, y); if (Number.isFinite(v)) return v; } catch (_) {} } return safeH(W, x, z); }
  function nearBoxes(world, x, z, r) {
    if (!world || !world.data || typeof world.data.near !== 'function' || !Number.isFinite(x) || !Number.isFinite(z)) return [];
    const out = []; let n = 0;
    let list = null;
    try { list = world.data.near(x, z, r); } catch (_) { list = null; }
    for (const b of list || []) { if (!b || n++ > 60) break;
      out.push({ x: (b.minx + b.maxx) / 2, z: (b.minz + b.maxz) / 2, sx: b.maxx - b.minx, sz: b.maxz - b.minz, h: Math.max(3, b.top - Math.max(0, safeH(world.data, b.cx, b.cz))), rot: 0 }); }
    return out;
  }
  function buildWind(world, x, z) {
    if (!world || !world.weather || !PH) return;
    const w = world.weather, B = nearBoxes(world, x, z, 160);
    const prev = D.wind; D.wind = PH.createWind({ speed10: w.windSpeed, fromDeg: w.windFrom, buildings: B, gusts: true, seed: 2711, gammaDeg: GAMMA, groundY: Math.max(0, safeH(world.data, x, z)), turbulenceScale: Math.max(1, (Number.isFinite(w.gust) ? w.gust : 1) - 0.3) });
    if (D.stepper && prev) D.stepper = PH.createStepper(D.drone, { wind: D.wind, collide: D.collide });
  }
  function collider(world) {
    return (p, r, v) => {
      const W = world && world.data; if (!W || typeof W.collide !== 'function' || !p || !v) return null;
      const c = W.collide(p.x, p.z, r, p.y - r, p.y + r);
      if (!c || (Math.abs(c.x - p.x) < 1e-6 && Math.abs(c.z - p.z) < 1e-6)) return null;
      let nx = c.x - p.x, nz = c.z - p.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const vn = v.x * nx + v.z * nz; const nv = vn < 0 ? { x: v.x - 1.3 * vn * nx, y: v.y, z: v.z - 1.3 * vn * nz } : v;
      return { p: { x: c.x, y: p.y, z: c.z }, v: nv, impact: vn < 0 ? -vn : 0 };
    };
  }

  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({
    id: 'physics', name: 'פיזיקה (שמש NOAA, רחפן, רוח)', dept: 'physics', order: 10, provides: [],
    scripts: ['mods/physics/esh27-physics.js'],
    requires: () => typeof window !== 'undefined' && !!window.ESH27Physics,
    init(world) {
      if (!world || !world.providers || typeof window === 'undefined' || !window.ESH27Physics) return;
      D.world = world;
      PH = window.ESH27Physics; GAMMA = typeof PH.itmConvergence === 'function' ? PH.itmConvergence(LAT, LON) : 0;
      try {
        world.providers.sun = (date, lat, lon, o) => PH.sunPosition(date, lat, lon, o);   // o = {pressure, temperature} מהמארח – שבירה לפי מזג האוויר
        world.providers.sunVector = sp => PH.sunVector(sp && Number.isFinite(sp.elevation) ? sp.elevation : 0, sp && Number.isFinite(sp.azimuth) ? sp.azimuth : 0, GAMMA);
        world.providers.sunTimes = (y, mo, d, lat, lon) => PH.sunTimes(y, mo + 1, d, lat, lon);
        world.providers.gammaDeg = GAMMA;
      } catch (_) {}
      if (world.sun) try { world.sun.source = 'physics ' + (PH.VERSION || '') + ' (NOAA, ±0.005°)'; } catch (_) {}
      // בדיקת עקביות מול המשחק (מתועד ביומן)
      if (world.G27 && world.G27.SIM && typeof world.G27.SIM.sunPosition === 'function' && typeof PH.sunPosition === 'function' && world.sun) {
        try {
          const d = new Date(), a = PH.sunPosition(d, LAT, LON), b = world.G27.SIM.sunPosition(d, LAT, LON);
          if (a && b && Number.isFinite(a.elevation) && Number.isFinite(b.elevation)) {
            world.sun.crossCheck = { dEl: +(a.elevation - b.elevation).toFixed(4), dAz: +(a.azimuth - b.azimuth).toFixed(4) };
          }
        } catch (_) { /* ignore cross-check errors */ }
      }
      D.collide = collider(world);
      if (world.clock && world.clock.date && typeof YZW.setTime === 'function') { try { YZW.setTime({ date: world.clock.date }); } catch (_) {} }  // מחשב מחדש עם המקור החדש
    },
    dispose(world) {
      if (D.mesh) { try { D.mesh.visible = false; } catch (_) {} D.mesh = null; }
      D.drone = null; D.stepper = null; D.wind = null; D.collide = null; D.windT = 0; D.hitT = 0;
      const w = world || D.world; D.world = null;
      if (!w) return;
      try { if (w.providers) { w.providers.sun = null; w.providers.sunVector = null; w.providers.sunTimes = null; } } catch (_) {}
      try { if (w.sun) w.sun.source = 'game/sim.js (NOAA)'; } catch (_) {}
    },
    modes: [{
      id: 'drone', name: 'רחפן', icon: '🛸', sub: 'DJI פיזיקלי',
      enter(world, from, pos) {
        if (!world || !world.G27 || !world.data || !pos || !PH) return;
        const G = world.G27, W = world.data; const yaw = Number.isFinite(G.S && G.S.heading) ? G.S.heading : 0;
        const px = Number.isFinite(pos.x) ? pos.x : 0, py = Number.isFinite(pos.y) ? pos.y : 0, pz = Number.isFinite(pos.z) ? pos.z : 0;
        let x = px + Math.sin(yaw) * 2, z = pz + Math.cos(yaw) * 2;
        const gTry = Math.max(safeH(W, x, z), 0);
        if (typeof W.collide === 'function') { try { const col = W.collide(x, z, 0.55, gTry + 0.1, gTry + 1.2); if (col) { x = col.x; z = col.z; } } catch (_) {} }
        if (typeof W.buildingAt === 'function') { try { if (W.buildingAt(x, z, 0)) { x = px; z = pz; } } catch (_) {} }
        const gy = Math.max(safeFloor(W, x, z, py + 0.5), 0);
        D.drone = PH.createDrone({ position: [x, gy + 0.2, z], yaw: Math.PI - yaw, mode: 'gps', groundY: gy });
        buildWind(world, x, z); D.stepper = PH.createStepper(D.drone, { wind: D.wind, collide: D.collide });
        D.mesh = G.drone; if (D.mesh) { try { D.mesh.position.set(x, gy + 0.2, z); D.mesh.visible = true; } catch (_) {} } if (G.S && G.S.cam) G.S.cam.yaw = yaw; D.camD = 3.4; D.windT = 0; D.hitT = 0;
        if (world.player) world.player.pos = { x, y: gy + 0.2, z };
        if (typeof YZW.notice === 'function') try { YZW.notice('🛸 רחפן פיזיקלי (DJI Phantom 4): ▲ המראה · ג׳ויסטיק תנועה · גרירה לסיבוב · רוח אמיתית עם משבים', { kind: 'info', ms: 3500 }); } catch (_) {}
      },
      exit(world) { if (D.mesh) { try { D.mesh.visible = false; } catch (_) {} } D.drone = null; D.stepper = null; },
      update(dt, world, inp) {
        if (!world || !D.drone || !D.stepper || !world.G27 || !world.data) return null;
        const safeDt = Number.isFinite(dt) && dt >= 0 ? dt : 0;
        inp = inp || {};
        const G = world.G27, W = world.data, s = D.drone.s, cam = world.camera;
        const ww = world.weather; if (D.wind && ww) { D.wind.speed10 = ww.windSpeed; D.wind.fromDeg = ww.windFrom; }
        if (!Number.isFinite(D.windT)) D.windT = 0;
        D.windT -= safeDt; if (D.windT <= 0) { D.windT = 2; if (D.wind) D.wind.buildings = nearBoxes(world, s.p.x, s.p.z, 160); }
        D.drone.groundY = Math.max(safeFloor(W, s.p.x, s.p.z, s.p.y + 0.3), 0);
        const camYaw = Number.isFinite(G.S.cam.yaw) ? G.S.cam.yaw : 0, hd = D.drone.heading ? D.drone.heading() : 0;   // heading מצפון
        let yawIn = Math.max(-1, Math.min(1, angDiff(hd, Math.PI - camYaw) * 2.5)); if (inp.yawL) yawIn = -1; if (inp.yawR) yawIn = 1;
        const ix = Number.isFinite(inp.x) ? inp.x : 0, iy = Number.isFinite(inp.y) ? inp.y : 0;
        const sticks = { throttle: inp.up ? 1 : inp.down ? -1 : 0, pitch: iy, roll: ix, yaw: yawIn };
        const al = D.stepper.advance(safeDt, sticks), pose = D.stepper.pose(al);
        if (D.mesh) { try { D.mesh.position.set(pose.p.x, pose.p.y, pose.p.z); D.mesh.quaternion.set(pose.q.x, pose.q.y, pose.q.z, pose.q.w);
          for (const pr of (D.mesh.userData && D.mesh.userData.props) || []) pr.visible = !s.landed; } catch (_) {} }
        if (!Number.isFinite(D.hitT)) D.hitT = 0;
        if (s.collided > 3 && D.hitT <= 0) { if (typeof YZW.notice === 'function') try { YZW.notice('💥 פגיעה במבנה (' + s.collided.toFixed(1) + ' מ׳/ש׳)', { ms: 1500 }); } catch (_) {} D.hitT = 1.5; } D.hitT -= safeDt;
        // מצלמה עוקבת מאחור
        const pitch = (G.S && G.S.cam && Number.isFinite(G.S.cam.pitch)) ? G.S.cam.pitch : 0.3;
        const cp = Math.cos(pitch), sp = Math.sin(pitch), d = D.camD;
        const tx = pose.p.x, ty = pose.p.y + 0.25, tz = pose.p.z;
        const wx = tx - Math.sin(camYaw) * cp * d, wz = tz - Math.cos(camYaw) * cp * d;
        const g = Math.max(safeH(W, wx, wz), 0) + 0.5, wy = Math.max(ty + sp * d, g);
        // מצלמה לא נכנסת לבניין (ag/q4-offset, באג 02.12: רחפן בבניין → מסך שחור): הקטע מהרחפן למצלמה, לפני ואחרי ההחלקה
        const CW = W && W.W && typeof W.W.camClip === 'function' ? W.W.camClip : null, pull = (v, pad) => { let k = 1; try { k = CW(tx, ty, tz, v.x, v.y, v.z, pad); } catch (_) { return; } if (!(k < 1)) return;
          if (k * Math.hypot(v.x - tx, v.y - ty, v.z - tz) < 0.4) v.set(tx, ty + 0.8, tz); else v.set(tx + (v.x - tx) * k, ty + (v.y - ty) * k, tz + (v.z - tz) * k); };
        if (cam && typeof THREE !== 'undefined' && typeof THREE.Vector3 === 'function') { const want = new THREE.Vector3(wx, wy, wz); if (CW) pull(want, 0.35); cam.position.lerp(want, 1 - Math.exp(-safeDt * 12)); if (CW) pull(cam.position, 0.25); cam.lookAt(tx, ty, tz); }
        const sd = world.sky && world.sky.material && world.sky.material.uniforms && world.sky.material.uniforms.sun && world.sky.material.uniforms.sun.value;
        if (world.sunLight && world.sunLight.target && world.sunLight.target.position && world.sunLight.position && sd) { world.sunLight.target.position.set(tx, ty, tz); world.sunLight.position.set(tx + sd.x * 400, ty + sd.y * 400, tz + sd.z * 400); }
        const lw = D.drone.lastWind || { x: 0, z: 0 }; const wh = G.windHere; if (wh) { wh.x = lw.x || 0; wh.z = lw.z || 0; wh.speed = Math.hypot(wh.x, wh.z); }
        const sp2 = Math.hypot(s.v.x, s.v.z);
        return { x: pose.p.x, y: pose.p.y, z: pose.p.z, speed: sp2, alt: Math.max(0, pose.p.y - D.drone.groundY), soc: D.drone.soc ? D.drone.soc() : null };
      },
    }],
    hudPanels: [{ id: 'drone', render(el, world) { try { if (!el || !world || !world.player || world.player.mode !== 'drone' || !D.drone) return; const rawSoc = D.drone.soc ? D.drone.soc() : 1; const soc = Number.isFinite(rawSoc) ? rawSoc : 1;
      el.textContent = `🔋 ${(soc * 100).toFixed(0)}% · ${D.drone.mode === 'atti' ? 'ATTI' : 'GPS'} · רוח מקומית ${(D.drone.lastWind ? Math.hypot(D.drone.lastWind.x, D.drone.lastWind.z) : 0).toFixed(1)} מ׳/ש׳`; } catch (_) {} } }],
  });
  } catch (_) {}
})();
