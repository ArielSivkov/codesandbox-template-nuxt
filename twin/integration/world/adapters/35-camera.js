/* מצלמה בסגנון F5 של מיינקראפט — כפתור 🎥 / מקש V / F5 מחליף: (1) גוף ראשון בגובה עיניים, (2) מאחור, (3) מלפנים מביט אחורה.
 * חל על רגלי/תרמיל (עיניים 1.6 מ׳), רכב (תא נהג), מסוק (תא טייס), רחפן (מצלמת גימבל).
 * (2) = המצלמה המקורית של המשחק (לא נוגעים). (1)/(3) נכתבות אחרי המשחק, עם ריכוך ומניעת כניסה לקירות.
 * שדה ראייה בגוף ראשון: 68° אנכי בפורטרט, 56° בנוף (≈ 90° אופקי) — לכיול מול תמונות הרחוב של אריאל (fieldphotos/).
 */
(function () {
  'use strict';
  const NAMES = ['גוף ראשון', 'מאחור', 'מלפנים'], ICONS = ['👁', '🎥', '🤳'];
  const C = { view: 0, pos: null, look: null, blend: 1, hidden: false, fov0: null, gen: 0, world: null };
  const EYE = 1.6;
  function normView(v) { if (typeof v === 'symbol') return 0; try { const n = Number(v); return Number.isFinite(n) ? (((Math.floor(n) % 3) + 3) % 3) : 0; } catch (_) { return 0; } }
  function isPortrait() { return (typeof innerWidth === 'number' && typeof innerHeight === 'number') ? innerWidth < innerHeight : false; }
  function syncIcon() { try { if (typeof document === 'undefined' || !document || typeof document.getElementById !== 'function') return; const b = document.getElementById('yzCam'); if (b) b.textContent = ICONS[C.view] || ICONS[0]; } catch (_) {} }
  function restoreNearFov(cam) {
    if (!C.fov0 || !cam) return;
    const portrait = isPortrait();
    try {
      cam.fov = portrait ? 72 : 60;
      if (cam.near < 0.2) cam.near = 0.3;
      if (typeof cam.updateProjectionMatrix === 'function') cam.updateProjectionMatrix();
    } catch (_) {}
    C.fov0 = null;
  }
  function overlayBlocked(world) {
    const G = world && world.G27, S = G && G.S;
    if (S && S.inside) return true;
    if (window.YZW && YZW.paused) return true;
    if (window.YZChess && YZChess.seated) return true;
    const cl = document.body && document.body.classList;
    if (cl && (cl.contains('yz-map-open') || cl.contains('yz-ovl') || cl.contains('yz-cmp') || cl.contains('yz-acct-open') || cl.contains('yz-card-open'))) return true;
    for (const id of ['menu', 'env', 'mine', 'yzSheet', 'yzMpP', 'npcDlg', 'card', 'yzw-version-panel', 'yzw-spacex-a27-drawer']) {
      const e = document.getElementById(id);
      if (e && (typeof getComputedStyle === 'function' ? getComputedStyle(e).display !== 'none' : e.style && e.style.display !== 'none')) return true;
    }
    const mr = document.getElementById('yzMore');
    if (mr && mr.classList.contains('open')) return true;
    const ac = document.getElementById('yzAcctP');
    if (ac && !ac.hidden) return true;
    return false;
  }
  function cycle() { C.view = (normView(C.view) + 1) % 3; C.blend = 0; syncIcon(); try { if (window.YZW && typeof YZW.notice === 'function') YZW.notice('מצלמה: ' + NAMES[C.view], { kind: 'info', ms: 1200 }); } catch (_) {} }
  function target(world) {
    const G = world && world.G27, S = G && G.S, m = world && world.player && world.player.mode;
    if (!S || !m) return null;
    if (m === 'car' && S.car) return { x: S.car.x, y: S.car.y, z: S.car.z, h: S.car.h, eye: 1.25, fwd: 0.1, side: 0.38, back: 9, kind: 'car' }   /* נהג משמאל (ישראל) */;
    if (m === 'heli' && S.heli) return { x: S.heli.x, y: S.heli.y, z: S.heli.z, h: S.heli.h, eye: 1.7, fwd: 1.6, side: -0.3, back: 19, kind: 'heli' };
    if (m === 'drone' && G.drone && G.drone.position && S.cam) { const d = G.drone; return { x: d.position.x, y: d.position.y, z: d.position.z, h: S.cam.yaw, eye: -0.08, fwd: 0.15, side: 0, back: 3.4, kind: 'drone' }; }
    if ((m === 'walk' || m === 'jetpack') && S.p && S.cam) return { x: S.p.x, y: S.p.y, z: S.p.z, h: S.cam.yaw, eye: EYE, fwd: 0.12, side: 0, back: 5.2, kind: 'foot' };
    return null;   // מצבי תוספים אחרים (מטוס/סירה/יזם) מנהלים מצלמה משלהם
  }
  function clearOf(world, x, y, z, pad) { let b = null; if (world && world.data && typeof world.data.buildingAt === 'function') { try { b = world.data.buildingAt(x, z, pad == null ? 0.3 : pad); } catch (_) { b = null; } } return !(b && y < b.top + 0.4 && y > b.base - 1); }
  // שומר אחרון (מבט 1/2): אחרי שהמשחק/הריכוך/הסנכרון זזו, הקטע מהמטרה לעיניים חייב להיות פנוי. אם לא – מושכים את המצלמה פנימה לאורך הקרן עד המכה הראשונה פחות שוליים.
  function guard(world, t, cam, look) {
    const W27 = world && world.data && world.data.W; if (!W27 || typeof W27.camClip !== 'function' || !t || !cam || !cam.position) return;
    try {
    const p = cam.position; let k = 1;
    for (const ty of [t.y + 0.25, t.y + (t.kind === 'foot' ? 1.5 : t.eye), t.y + 1.3, t.y + 1.6]) k = Math.min(k, W27.camClip(t.x, ty, t.z, p.x, p.y, p.z, 0.3));
    if (k >= 1) return;
    const ty = t.y + (t.kind === 'foot' ? 1.5 : t.eye), dx = p.x - t.x, dy = p.y - ty, dz = p.z - t.z, L = Math.hypot(dx, dy, dz);
    if (k * L < 0.4) p.set(t.x, ty, t.z); else p.set(t.x + dx * k, ty + dy * k, t.z + dz * k);
    if (look) cam.lookAt(look); if (world.sky && world.sky.position) world.sky.position.copy(p);
    } catch (_) {}
  }
  function setPlayerVisible(world, v) { const pl = world && world.scene && typeof world.scene.getObjectByName === 'function' ? world.scene.getObjectByName('player') : null; if (pl) pl.visible = v; C.hidden = !v; }
  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({
    id: 'camera', name: 'מצלמה: גוף ראשון / מאחור / מלפנים', dept: 'integration', order: 35, late: true,
    init(world, api) {
      if (C.key) { if (typeof removeEventListener === 'function') removeEventListener('keydown', C.key); C.key = null; }
      if (!world) return;
      const myGen = ++C.gen;
      C.world = world;
      const top = typeof document !== 'undefined' ? document.getElementById('top') : null;
      if (top && !document.getElementById('yzCam')) { const b = document.createElement('button'); b.className = 'btn'; b.id = 'yzCam'; b.setAttribute('aria-label', 'החלפת מבט מצלמה'); b.textContent = ICONS[C.view]; b.onclick = cycle; const bm = document.getElementById('bMine'); top.insertBefore(b, bm && bm.parentNode === top ? bm : null); }
      C.key = e => { if (!e) return; const t = e.target; if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable)) return; if (overlayBlocked(world)) return; if (!target(world)) return; if (e.code === 'KeyV' || e.code === 'F5') { if (typeof e.preventDefault === 'function') e.preventDefault(); cycle(); } };
      if (typeof addEventListener === 'function') addEventListener('keydown', C.key);
      if (api && typeof api.on === 'function') api.on('mode', () => { if (myGen !== C.gen) return; C.blend = 0; if (C.hidden) setPlayerVisible(world, true); });
    },
    update(dt, world) {
      let G = null, S = null, cam = null;
      try { G = world && world.G27; S = G && G.S; cam = world && world.camera; } catch (_) { return; }
      if (!S || !cam) return;
      const safeDt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0.016;
      if (!S.started || S.inside || (window.YZW && YZW.intro && YZW.intro.on) || (window.YZW && YZW.paused) || (window.YZChess && YZChess.seated)) { if (C.hidden && !(window.YZChess && YZChess.seated)) setPlayerVisible(world, true); restoreNearFov(cam); C.pos = null; return; }   // אחרי מעוף הבית / פנים / שחמט: משחזרים near+fov ומנקים C.pos
      if (typeof THREE === 'undefined' || typeof THREE.Vector3 !== 'function' || !cam.position) return;
      const t = target(world);
      const portrait = isPortrait();
      if (!t || C.view === 1) { if (C.hidden && world.player && world.player.mode !== 'drone') setPlayerVisible(world, true); restoreNearFov(cam); C.pos = null; if (t && C.view === 1 && typeof THREE !== 'undefined') guard(world, t, cam, new THREE.Vector3(t.x, t.y + (t.kind === 'foot' ? 1.5 : t.eye), t.z)); return; }
      const h = Number.isFinite(t.h) ? t.h : 0, fx = Math.sin(h), fz = Math.cos(h), rx = Math.cos(h), rz = -Math.sin(h);
      let pos, look;
      if (C.view === 0) {
        const pitch = t.kind === 'foot' || t.kind === 'drone' ? -(((S.cam && S.cam.pitch) || 0) - 0.3) * 1.3 : -0.05;
        pos = new THREE.Vector3(t.x + fx * t.fwd + rx * t.side, t.y + t.eye, t.z + fz * t.fwd + rz * t.side);
        if (t.kind === 'foot') { const st = Number.isFinite(S.t) ? S.t : 0, sp = Number.isFinite(S.speed) ? Math.max(0, Math.min(S.speed, 6)) : 0; pos.y += Math.sin(st * 9) * sp * 0.006; }   // נדנוד הליכה עדין
        look = new THREE.Vector3(pos.x + fx * 10 * Math.cos(pitch), pos.y + Math.sin(pitch) * 10, pos.z + fz * 10 * Math.cos(pitch));
        if (t.kind === 'foot' && !C.hidden) setPlayerVisible(world, false);
        // גוף ראשון: העין לא נכנסת לקיר (רחפן/רכב שנצמדו לבניין → מסך שחור עד שזזים אחורה, באג 02.12): נסוגים לאורך ציר הרכב עד שיש 0.3 מ' מהקיר
        for (let i = 0; i < 10 && !clearOf(world, pos.x, pos.y, pos.z, 0.3); i++) { pos.x -= fx * 0.2; pos.z -= fz * 0.2; }
        cam.near = 0.08; cam.fov = portrait ? 68 : 56; C.fov0 = true;
      } else {
        // מלפנים: המצלמה מול הדמות ומביטה עליה, עם קיצור מרחק מול קירות
        const camPitch = (S.cam && Number.isFinite(S.cam.pitch)) ? S.cam.pitch : 0.3;
        const cp = Math.cos(camPitch), sp = Math.sin(camPitch); let d = Math.min(t.back, (S.cam && Number.isFinite(S.cam.dist) && S.cam.dist > 0) ? S.cam.dist : t.back);
        const ty = t.y + (t.kind === 'foot' ? 1.5 : t.eye);
        const W27 = world.data && world.data.W; let kc = 1; if (W27 && typeof W27.camClip === 'function') { try { kc = W27.camClip(t.x, ty, t.z, t.x + fx * cp * d, ty + sp * d, t.z + fz * cp * d, 0.35); } catch (_) { kc = 1; } }
        if (Number.isFinite(kc) && kc < 1) d = Math.max(d * kc, 0.5);   // כל הקטע, לא רק הקצה (ag/q4-offset)
        else if (!(W27 && typeof W27.camClip === 'function')) { let hitF = false;
        for (let s = 1; s <= 10; s++) { const sd = d * (s / 10), px = t.x + fx * cp * sd, pz = t.z + fz * cp * sd, py = ty + sp * sd; if (!clearOf(world, px, py, pz)) { d = Math.max(0.45, sd - 0.45); hitF = true; break; } }
        if (!hitF) d = Math.max(d, 1.2); }
        pos = new THREE.Vector3(t.x + fx * cp * d, ty + sp * d, t.z + fz * cp * d);
        let rawH = 0; if (world.data && typeof world.data.H === 'function') { try { rawH = world.data.H(pos.x, pos.z); } catch (_) { rawH = 0; } }
        const g = Math.max(Number.isFinite(rawH) ? rawH : 0, 0) + 0.4; if (pos.y < g) pos.y = g;
        look = new THREE.Vector3(t.x, ty, t.z);
        if (C.hidden) setPlayerVisible(world, true);
        if (C.fov0) { cam.fov = portrait ? 72 : 60; if (cam.near < 0.2) cam.near = 0.3; C.fov0 = null; }
      }
      if (!Number.isFinite(pos.x) || !Number.isFinite(pos.y) || !Number.isFinite(pos.z)) return;
      // מעבר רך: 0.35 ש׳ מהמבט הקודם
      C.blend = Math.min(1, (Number.isFinite(C.blend) ? C.blend : 0) + safeDt / 0.35); const k = C.blend < 1 ? 1 - Math.exp(-safeDt * 10) : (C.view === 0 ? 1 : 1 - Math.exp(-safeDt * 16));
      if (!C.pos) { C.pos = cam.position.clone(); C.look = look.clone(); }
      C.pos.lerp(pos, k); C.look.lerp(look, C.view === 0 && C.blend >= 1 ? 1 : k);
      if (C.view === 2 && world.data && world.data.W && typeof world.data.W.camClip === 'function') { try { const ty2 = t.y + (t.kind === 'foot' ? 1.5 : t.eye), k2 = world.data.W.camClip(t.x, ty2, t.z, C.pos.x, C.pos.y, C.pos.z, 0.25); if (k2 < 1) C.pos.set(t.x + (C.pos.x - t.x) * k2, ty2 + (C.pos.y - ty2) * k2, t.z + (C.pos.z - t.z) * k2);  } catch (_) {} }
      else if (!clearOf(world, C.pos.x, C.pos.y, C.pos.z, C.view === 0 ? 0.15 : 0.3)) C.pos.copy(pos);   // הריכוך לא משאיר את העין בתוך קיר
      cam.position.copy(C.pos); cam.lookAt(C.look); if (C.view === 2) guard(world, t, cam, C.look); if (typeof cam.updateProjectionMatrix === 'function') { try { cam.updateProjectionMatrix(); } catch (_) {} }
      if (world.sky && world.sky.position && typeof world.sky.position.copy === 'function') world.sky.position.copy(cam.position);
    },
    dispose(world) {
      C.gen++;
      if (C.key) { try { if (typeof removeEventListener === 'function') removeEventListener('keydown', C.key); } catch (_) {} C.key = null; }
      try { const b = typeof document !== 'undefined' ? document.getElementById('yzCam') : null; if (b) b.remove(); } catch (_) {}
      world = world || C.world; C.world = null;
      if (C.hidden) { try { setPlayerVisible(world, true); } catch (_) {} }
      try { restoreNearFov(world && world.camera); } catch (_) {}
      C.pos = null; C.look = null;
    },
    settings: [{ id: 'view', label: 'מבט מצלמה', type: 'select', options: [['0', 'גוף ראשון'], ['1', 'מאחור'], ['2', 'מלפנים']], get: () => String(C.view), set: v => { C.view = normView(v); C.blend = 0; syncIcon(); } }],
  });
  } catch (_) {}
  if (typeof window !== 'undefined') { try { window.YZCam = { cycle, get view() { return C.view; }, set view(v) { C.view = normView(v); C.blend = 0; syncIcon(); } }; } catch (_) {} }
})();
