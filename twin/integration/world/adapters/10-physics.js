/* מתאם: מחלקת הפיזיקה (swarm/physics → mods/physics/esh27-physics.js, window.ESH27Physics)
 * 1) מקור אמת יחיד לשמש: providers.sun / sunTimes / sunVector (γ = itmConvergence, ≈ −0.29° באשדוד).
 * 2) מחליף את מצב "רחפן" של המשחק ברחפן 6 דרגות חופש (createDrone + createStepper + createWind, Dryden).
 * המרת כיוונים: במשחק yaw=0 מביט דרומה (+z), ובפיזיקה heading נמדד מצפון עם השעון → ψ = π − yaw.
 */
(function () {
  'use strict';
  const LAT = 31.8014, LON = 34.6435;
  let PH = null, GAMMA = 0;
  const angDiff = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  const D = { drone: null, stepper: null, wind: null, windT: 0, mesh: null, camD: 3.4, hitT: 0 };

  function nearBoxes(world, x, z, r) {
    const out = []; let n = 0;
    for (const b of world.data.near(x, z, r) || []) { if (n++ > 60) break;
      out.push({ x: (b.minx + b.maxx) / 2, z: (b.minz + b.maxz) / 2, sx: b.maxx - b.minx, sz: b.maxz - b.minz, h: Math.max(3, b.top - Math.max(0, world.data.H(b.cx, b.cz))), rot: 0 }); }
    return out;
  }
  // משטר הרוח מתחת לרחפן (07.12.2026): 'sea' = אין בניינים ב-160 מ' והקרקע ≤ 0.3 מ' (אותו מסווג יבשה/ים של 45-maritime.js)
  // → פרופיל צ'רנוק (wind.js [W7]); 'urban' = יש בניינים (H, z0, d מצפיפות הבנייה – Macdonald 1998, ראו morphAt); 'open' = יבשה בלי בניינים.
  // עד היום העולם לא העביר sea:true, ו-H/z0/d נקבעו פעם אחת בכניסה: מעל הים ב-10 מ' ורוח 6 מ'/ש' הרחפן קיבל 4.42 במקום 6.83,
  // ואחרי טיסה ממגדלים לים 0.89 (חיספוס עירוני ישן מעל מים). מקורב: ים בשיווי משקל, בלי שכבת גבול פנימית בקו החוף (wind.js [W7]).
  // 07.12.2026 (א, ריצה שנייה): גם בתוך העיר החיספוס נשאר של נקודת ההמראה (רק רשימת הבניינים הוחלפה) – עכשיו setBuildings מחשב H/z0/d מחדש כל 2 ש'.
  function windRegime(world, x, z, B) { return B.length ? 'urban' : (world.data.H(x, z) > 0.3 ? 'open' : 'sea'); }
  // שכבת גבול פנימית בקו החוף (07.12.2026, wind.js [W9]): כשהרוח מגיעה מהים, צועדים נגד הרוח בצעדי 10 מ' עד zb/0.1
  // (מעבר לזה δ ≥ zb ואין השפעה) ומוצאים את קו החוף באותו מסווג (קרקע ≤ 0.3 מ'). המרחק = fetch; מעל δ = 0.1·fetch הרוח עדיין ימית.
  // מקורב: δ ליניארי, ניטרלי, רוח מהיבשה לים לא מדומה (setCoast(null)).
  function coastFetch(world, x, z, wind) {
    if (!wind || !wind.setCoast || wind.regime === 'sea') return null;
    const a = ((wind.fromDeg + 180) - GAMMA) * Math.PI / 180, ux = -Math.sin(a), uz = Math.cos(a);   // נגד כיוון הזרימה
    const max = wind.zb / (PH.IBL_SLOPE || 0.1);
    for (let s = 10; s <= max; s += 10) if (world.data.H(x + ux * s, z + uz * s) <= 0.3) return s;
    return null;
  }
  // חיספוס מצפיפות הבנייה (07.12.2026 ערב, wind.js [W10]): λp (שטח גגות/שטח) ו-λf (שטח חזיתות מול הרוח/שטח) מכל הטביעות
  // האמיתיות שמרכזן בדיסק של 160 מ' (בלי התקרה של 61 הקופסאות), ומהן d ו-z0 לפי Macdonald et al. 1998 במקום 0.7H/0.1H.
  // מתעדכן כל 2 ש' עם כיוון הרוח הנוכחי. מקורב: נוסחה לקוביות בגובה אחיד (שונות הגבהים לא נכנסת), גובה מעל הקרקע במרכז הטביעה.
  function morphAt(world, x, z, fromDeg) {
    if (!PH.urbanMorphometry) return null;
    const a = ((fromDeg + 180) - GAMMA) * Math.PI / 180, W = world.data, F = [];
    for (const b of W.near(x, z, 160) || []) if (b.p && b.n >= 3) F.push({ p: b.p, n: b.n, h: Math.max(3, b.top - Math.max(0, W.H(b.cx, b.cz))) });
    return PH.urbanMorphometry(F, x, z, 160, Math.sin(a), -Math.cos(a));
  }
  function updateCoast(world, x, z) { if (D.wind && D.wind.setCoast) D.wind.setCoast(coastFetch(world, x, z, D.wind)); }
  function buildWind(world, x, z, B) {
    const w = world.weather; B = B || nearBoxes(world, x, z, 160); const regime = windRegime(world, x, z, B);
    const prev = D.wind; D.wind = PH.createWind({ speed10: w.windSpeed, fromDeg: w.windFrom, buildings: B, sea: regime === 'sea', morph: regime === 'urban' ? morphAt(world, x, z, w.windFrom) : null, gusts: true, seed: 2711, gammaDeg: GAMMA, groundY: Math.max(0, world.data.H(x, z)), turbulenceScale: Math.max(1, w.gust - 0.3) });
    D.wind.regime = regime; updateCoast(world, x, z);
    if (D.stepper && prev) D.stepper = PH.createStepper(D.drone, { wind: D.wind, collide: D.collide });
  }
  function collider(world) {
    return (p, r, v) => {
      const W = world.data; const c = W.collide(p.x, p.z, r, p.y - r, p.y + r);
      if (!c || (Math.abs(c.x - p.x) < 1e-6 && Math.abs(c.z - p.z) < 1e-6)) return null;
      let nx = c.x - p.x, nz = c.z - p.z; const l = Math.hypot(nx, nz) || 1; nx /= l; nz /= l;
      const vn = v.x * nx + v.z * nz; const nv = vn < 0 ? { x: v.x - 1.3 * vn * nx, y: v.y, z: v.z - 1.3 * vn * nz } : v;
      return { p: { x: c.x, y: p.y, z: c.z }, v: nv, impact: vn < 0 ? -vn : 0 };
    };
  }

  YZW.register({
    id: 'physics', name: 'פיזיקה (שמש NOAA, רחפן, רוח)', dept: 'physics', order: 10, provides: [],
    scripts: ['mods/physics/esh27-physics.js'],
    requires: () => !!window.ESH27Physics,
    init(world) {
      PH = window.ESH27Physics; GAMMA = PH.itmConvergence(LAT, LON);
      world.providers.sun = (date, lat, lon, o) => PH.sunPosition(date, lat, lon, o);   // o = {pressure, temperature} מהמארח – שבירה לפי מזג האוויר
      world.providers.sunVector = sp => PH.sunVector(sp.elevation, sp.azimuth, GAMMA);
      world.providers.sunTimes = (y, mo, d, lat, lon) => PH.sunTimes(y, mo + 1, d, lat, lon);
      world.providers.gammaDeg = GAMMA; world.sun.source = 'physics ' + (PH.VERSION || '') + ' (NOAA, ±0.005°)';
      // בדיקת עקביות מול המשחק (מתועד ביומן)
      const d = new Date(), a = PH.sunPosition(d, LAT, LON), b = world.G27.SIM.sunPosition(d, LAT, LON);
      world.sun.crossCheck = { dEl: +(a.elevation - b.elevation).toFixed(4), dAz: +(a.azimuth - b.azimuth).toFixed(4) };
      D.collide = collider(world);
      YZW.setTime({ date: world.clock.date });  // מחשב מחדש עם המקור החדש
    },
    dispose(world) { world.providers.sun = null; world.providers.sunVector = null; world.providers.sunTimes = null; world.sun.source = 'game/sim.js (NOAA)'; },
    modes: [{
      id: 'drone', name: 'רחפן', icon: '🛸', sub: 'DJI פיזיקלי',
      enter(world, from, pos) {
        const G = world.G27, W = world.data; const yaw = G.S.heading;
        const x = pos.x + Math.sin(yaw) * 2, z = pos.z + Math.cos(yaw) * 2, gy = Math.max(W.floorAt(x, z, pos.y + 0.5), 0);
        D.drone = PH.createDrone({ position: [x, gy + 0.2, z], yaw: Math.PI - yaw, mode: 'gps', groundY: gy });
        buildWind(world, x, z); D.stepper = PH.createStepper(D.drone, { wind: D.wind, collide: D.collide });
        D.mesh = G.drone; D.mesh.position.set(x, gy + 0.2, z); D.mesh.visible = true; G.S.cam.yaw = yaw; D.camD = 3.4;
        world.player.pos = { x, y: gy + 0.2, z };
        YZW.notice('🛸 רחפן פיזיקלי (DJI Phantom 4): ▲ המראה · ג׳ויסטיק תנועה · גרירה לסיבוב · רוח אמיתית עם משבים', { kind: 'info', ms: 3500 });
      },
      exit(world) { if (D.mesh) D.mesh.visible = false; D.drone = null; D.stepper = null; },
      update(dt, world, inp) {
        const G = world.G27, W = world.data, s = D.drone.s, cam = world.camera;
        const ww = world.weather; if (D.wind) { D.wind.speed10 = ww.windSpeed; D.wind.fromDeg = ww.windFrom; }
        D.windT -= dt; if (D.windT <= 0) { D.windT = 2; if (D.wind) { const B = nearBoxes(world, s.p.x, s.p.z, 160);
          if (windRegime(world, s.p.x, s.p.z, B) !== D.wind.regime) buildWind(world, s.p.x, s.p.z, B);   // מעבר יבשה↔ים↔עיר: חיספוס וגובה ממוצע מחדש
          else { D.wind.setBuildings ? D.wind.setBuildings(B, undefined, morphAt(world, s.p.x, s.p.z, D.wind.fromDeg)) : (D.wind.buildings = B); updateCoast(world, s.p.x, s.p.z); } } }   // בתוך העיר: H/z0/d מהבניינים של המקום הנוכחי, המשבים נמשכים (wind.js [W8])
        D.drone.groundY = Math.max(W.floorAt(s.p.x, s.p.z, s.p.y + 0.3), 0);
        const camYaw = G.S.cam.yaw, hd = D.drone.heading ? D.drone.heading() : 0;   // heading מצפון
        let yawIn = Math.max(-1, Math.min(1, angDiff(hd, Math.PI - camYaw) * 2.5)); if (inp.yawL) yawIn = -1; if (inp.yawR) yawIn = 1;
        const sticks = { throttle: inp.up ? 1 : inp.down ? -1 : 0, pitch: inp.y, roll: inp.x, yaw: yawIn };
        const al = D.stepper.advance(dt, sticks), pose = D.stepper.pose(al);
        D.mesh.position.set(pose.p.x, pose.p.y, pose.p.z); D.mesh.quaternion.set(pose.q.x, pose.q.y, pose.q.z, pose.q.w);
        for (const pr of D.mesh.userData.props || []) pr.visible = !s.landed;
        if (s.collided > 3 && D.hitT <= 0) { YZW.notice('💥 פגיעה במבנה (' + s.collided.toFixed(1) + ' מ׳/ש׳)', { ms: 1500 }); D.hitT = 1.5; } D.hitT -= dt;
        // מצלמה עוקבת מאחור
        const cp = Math.cos(G.S.cam.pitch), sp = Math.sin(G.S.cam.pitch), d = D.camD;
        const tx = pose.p.x, ty = pose.p.y + 0.25, tz = pose.p.z;
        const want = new THREE.Vector3(tx - Math.sin(camYaw) * cp * d, ty + sp * d, tz - Math.cos(camYaw) * cp * d);
        const g = Math.max(W.H(want.x, want.z), 0) + 0.5; if (want.y < g) want.y = g;
        // מצלמה לא נכנסת לבניין (באג משחק 02.12: רחפן שפגע בבניין → כל המסך שחור עד שטסים אחורה): הקטע מהרחפן למצלמה, לפני ואחרי הריכוך
        const CW = W.W && W.W.camClip ? W.W.camClip : null, pull = (v, pad) => { const k = CW(tx, ty, tz, v.x, v.y, v.z, pad); if (k >= 1) return;
          if (k * Math.hypot(v.x - tx, v.y - ty, v.z - tz) < 0.4) v.set(tx, ty + 0.8, tz); else v.set(tx + (v.x - tx) * k, ty + (v.y - ty) * k, tz + (v.z - tz) * k); };
        if (CW) pull(want, 0.35);
        cam.position.lerp(want, 1 - Math.exp(-dt * 12)); if (CW) pull(cam.position, 0.25); cam.lookAt(tx, ty, tz);
        if (world.sunLight) { const sd = world.sky.material.uniforms.sun.value; world.sunLight.target.position.set(tx, ty, tz); world.sunLight.position.set(tx + sd.x * 400, ty + sd.y * 400, tz + sd.z * 400); }
        const lw = D.drone.lastWind || { x: 0, z: 0 }; const wh = G.windHere; if (wh) { wh.x = lw.x || 0; wh.z = lw.z || 0; wh.speed = Math.hypot(wh.x, wh.z); }
        const sp2 = Math.hypot(s.v.x, s.v.z);
        return { x: pose.p.x, y: pose.p.y, z: pose.p.z, speed: sp2, alt: Math.max(0, pose.p.y - D.drone.groundY), soc: D.drone.soc ? D.drone.soc() : null };
      },
    }],
    hudPanels: [{ id: 'drone', render(el, world) { if (world.player.mode !== 'drone' || !D.drone) return; const soc = D.drone.soc ? D.drone.soc() : 1;
      el.textContent = `🔋 ${(soc * 100).toFixed(0)}% · ${D.drone.mode === 'atti' ? 'ATTI' : 'GPS'} · רוח מקומית ${(D.drone.lastWind ? Math.hypot(D.drone.lastWind.x, D.drone.lastWind.z) : 0).toFixed(1)} מ׳/ש׳${D.wind && D.wind.regime === 'sea' ? ' (מעל הים, משוער)' : D.wind && D.wind.coastFetch != null ? ' (רוח מהים, משוער)' : ''}`; } }],
  });
})();
