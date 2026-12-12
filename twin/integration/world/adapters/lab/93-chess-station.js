// עמדת שחמט ליד מועדון השחמט ברחוב הארז: שולחן בטון עם לוח, שני מושבים וכלים שמראים את המשחק. יושבים, משחקים מול המנוע, והמנטור מסביר.
// המיקום משוער (לא נמדד בשטח): נקודה פנויה מול חזית המועדון (בניין w543568895), נבחרה מנתוני הבניינים של העולם. כל המידות משוער.
// הקוד של המשחק עצמו ב-mods/chess (מנוע, מנטור, מסלול אימון, ממשק) ונטען רק כשמתקרבים לשולחן. 3 רשתות (InstancedMesh), בלי טקסטורות ובלי רשת.
(function () {
  'use strict';
  const E = 166280.1, N = 634943.7;                // ITM אמיתי (מסגרת הדגימה + ההיסט) – משוער: על הדשא, כ-10 מ' מול החזית הדרומית, מאחורי החניה
  const ROT = -0.405, SEAT = 0.85, NEAR = 3.5, CELL = 0.08, TOP = 0.75;
  const FILES = ['mods/chess/engine.js', 'mods/chess/mentor.js', 'mods/chess/lessons.js', 'mods/chess/ui.js'];
  const ZERO = Object.freeze({ x: 0, y: 0, up: false, down: false, sprint: false });
  const HAS_DOM = typeof document !== 'undefined';
  let g = null, men = null, ui = null, api = null, world = null, prompt = null, seated = null, keyFn = null, loading = null, near = false, tmp = null, gen = 0;

  function setPieces(list, flip) {                 // הכלים על השולחן = העמדה שעל המסך. הצד של השחקן קרוב למושב שלו (+z)
    if (!men || !tmp) return; const k = flip ? -1 : 1;
    const heights = [0, 0.6, 0.8, 0.9, 0.8, 1.15, 1.3];
    for (let i = 0; i < 32; i++) {
      const p = list && list[i];
      if (p && Number.isFinite(p.f) && Number.isFinite(p.r)) {
        const ti = Number.isInteger(p.t) && p.t >= 0 && p.t < heights.length ? p.t : 0;
        const hgt = heights[ti] || 1;
        tmp.p.set(k * (p.f - 3.5) * CELL, TOP + 0.034 * hgt, k * (3.5 - p.r) * CELL); tmp.s.set(1, hgt, 1);
        if (men.setColorAt) men.setColorAt(i, tmp.c.setHex(p.c ? 0x2a2622 : 0xf2ead8));
      } else { tmp.p.set(0, -5, 0); tmp.s.set(0.001, 0.001, 0.001); }
      men.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s));
    }
    if (men.instanceMatrix) men.instanceMatrix.needsUpdate = true; if (men.instanceColor) men.instanceColor.needsUpdate = true;
  }
  const START = (() => { const o = [], back = [4, 2, 3, 5, 6, 3, 2, 4]; for (let f = 0; f < 8; f++) { o.push({ f, r: 0, t: back[f], c: 0 }, { f, r: 1, t: 1, c: 0 }, { f, r: 6, t: 1, c: 1 }, { f, r: 7, t: back[f], c: 1 }); } return o; })();

  function load() {                                // טעינה עצלה של מודול השחמט (קבצים מקומיים בלבד)
    if (loading) return loading;
    const myGen = gen;
    const ls = (api && api.loadScript) || (src => new Promise((ok, no) => {
      if (!HAS_DOM || !document.head) return no(new Error('ללא DOM'));
      const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('לא נטען: ' + src)); document.head.appendChild(s);
    }));
    loading = FILES.reduce((p, f) => p.then(() => ls(f)), Promise.resolve()).then(() => {
      if (myGen !== gen) return;
      if (!window.ESH27Chess || !window.ESH27Chess.UI || typeof window.ESH27Chess.UI.create !== 'function') throw new Error('ממשק שחמט חסר');
      ui = window.ESH27Chess.UI.create({ store: (api && api.store) || undefined, onPosition: setPieces, onClose: leave });
    }).catch(e => { if (myGen === gen) loading = null; if (window.YZW && YZW.notice) YZW.notice('♟ השחמט לא נטען: ' + e.message, { kind: 'warn' }); throw e; });
    return loading;
  }
  function seatCam(cam) {                          // המצלמה בגובה העיניים של יושב, מביטה אל הלוח ואל המושב שממול
    if (!cam || !g) return;
    const c = Math.cos(ROT), s = Math.sin(ROT), lx = 0, lz = SEAT + 0.3, P = g.position;
    cam.position.set(P.x + lx * c + lz * s, P.y + 1.3, P.z - lx * s + lz * c); cam.lookAt(P.x - 0.3 * s, P.y + TOP + 0.1, P.z - 0.3 * c);
  }
  function closePanelsForChess() {
    if (!HAS_DOM) return;
    if (window.YZW && YZW.closeSheet) YZW.closeSheet();
    if (window.YZAcct && YZAcct.close) YZAcct.close();
    if (window.YZMP && YZMP.close) YZMP.close();
    if (window.YZW_VersionHUD && YZW_VersionHUD.closePanel) YZW_VersionHUD.closePanel();
    if (window.ESH27UnifiedSuite && ESH27UnifiedSuite.closeHud) ESH27UnifiedSuite.closeHud();
    if (window.G27NPC && G27NPC.ui && G27NPC.ui.close) G27NPC.ui.close();
    ['menu', 'mine', 'env', 'card', 'npcDlg'].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'none'; });
    if (document.body) document.body.classList.remove('yz-card-open');
    const mr = document.getElementById('yzMore'), mb = document.getElementById('yzMoreB');
    if (mr) mr.classList.remove('open');
    if (mb) { mb.classList.remove('on'); mb.setAttribute('aria-expanded', 'false'); }
  }
  function sit() {
    if (seated || !g || !world) return Promise.resolve(false);
    const myGen = gen;
    return load().then(() => {
      if (myGen !== gen) return false;
      if (seated) return true;
      if (!world || !world.G27 || !world.G27.S || !world.camera || !world.scene || !ui) return false;
      const G = world.G27, S = G.S, cam = world.camera, pl = world.scene.getObjectByName('player');
      if (S.mode !== 'foot' || S.inside || (window.YZW && YZW.mode && YZW.mode() !== 'walk')) return false;
      closePanelsForChess();
      seated = { override: G.input.override, yaw: S.cam.yaw, pitch: S.cam.pitch, dist: S.cam.dist, p: S.p.clone(), heading: S.heading, camPos: cam.position.clone(), camQuat: cam.quaternion.clone(), camNear: cam ? cam.near : null, camFov: cam ? cam.fov : null, pl, plVis: pl ? pl.visible : null };
      G.input.override = ZERO; G.input.keys.clear(); showPrompt(false); if (HAS_DOM && document.body) document.body.classList.add('yz-chess');
      if (cam && cam.near < 0.2) {
        cam.near = 0.3;
        const iw = typeof window !== 'undefined' && Number.isFinite(window.innerWidth) ? window.innerWidth : 1280;
        const ih = typeof window !== 'undefined' && Number.isFinite(window.innerHeight) ? window.innerHeight : 720;
        cam.fov = iw < ih ? 72 : 60;
        if (typeof cam.updateProjectionMatrix === 'function') cam.updateProjectionMatrix();
      }
      ui.open(); return true;
    });
  }
  function leave() {                               // חוזרים לעולם בדיוק כמו שהיה: קלט, מצלמה, מיקום, נראות הדמות
    if (!seated) return;
    const st = seated; seated = null;
    if (ui) ui.close();
    if (HAS_DOM && document.body) document.body.classList.remove('yz-chess');
    if (!world || !world.G27 || !world.G27.S || !world.camera) return;
    const G = world.G27, S = G.S, cam = world.camera;
    G.input.override = st.override; S.cam.yaw = st.yaw; S.cam.pitch = st.pitch; S.cam.dist = st.dist; S.p.copy(st.p); S.heading = st.heading; S.vy = 0;
    cam.position.copy(st.camPos); cam.quaternion.copy(st.camQuat);
    if (st.camNear != null && st.camFov != null) { cam.near = st.camNear; cam.fov = st.camFov; cam.updateProjectionMatrix(); }
    if (st.pl && st.plVis != null) st.pl.visible = st.plVis;
  }
  function overlayOpen() {
    if (!HAS_DOM) return false;
    const cl = document.body && document.body.classList;
    if (cl && (cl.contains('yz-map-open') || cl.contains('yz-ovl') || cl.contains('yz-clean') || cl.contains('yz-cmp') || cl.contains('yz-acct-open') || cl.contains('yz-card-open') || cl.contains('inside'))) return true;
    const gcs = typeof getComputedStyle === 'function' ? getComputedStyle : null;
    for (const id of ['menu', 'mine', 'env', 'yzSheet', 'yzMpP', 'card', 'npcDlg', 'yzw-version-panel', 'yzw-spacex-a27-drawer']) {
      const e = document.getElementById(id);
      if (e && gcs && gcs(e).display !== 'none') return true;
    }
    const mr = document.getElementById('yzMore');
    if (mr && mr.classList.contains('open')) return true;
    const ac = document.getElementById('yzAcctP');
    if (ac && !ac.hidden && gcs && gcs(ac).display !== 'none') return true;
    return false;
  }
  function showPrompt(on) {
    if (!HAS_DOM) return;
    if (on && !prompt) {
      if (!document.getElementById('yzChessSitCss')) {
        const st = document.createElement('style'); st.id = 'yzChessSitCss';
        st.textContent = '#yzChessSit{position:fixed;z-index:25;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 236px);white-space:nowrap;padding:10px 16px;min-height:44px;border-radius:12px;border:1px solid #5b96f0;background:#1d2a3dee;color:#fff;font:600 15px system-ui,Arial,sans-serif;display:none}' +
          '@media (max-height:480px){#yzChessSit{bottom:calc(env(safe-area-inset-bottom) + 64px)!important;padding:7px 14px;min-height:38px;font-size:13.5px}}' +
          'body.yz-chess #yzChessSit,body.yz-ovl #yzChessSit,body.yz-clean #yzChessSit,body.yz-map-open #yzChessSit,body.yz-cmp #yzChessSit,body.yz-acct-open #yzChessSit,body.yz-card-open #yzChessSit,body.inside #yzChessSit,body:has(#yzMore.open) #yzChessSit,body:has(#yzAcctP:not([hidden])) #yzChessSit{display:none!important}';
        document.head.appendChild(st);
      }
      prompt = document.createElement('button'); prompt.id = 'yzChessSit'; prompt.dir = 'rtl'; prompt.textContent = '♟ לשבת לשחק שחמט';
      prompt.onclick = () => { sit(); }; document.body.appendChild(prompt);
    }
    if (prompt) prompt.style.display = on ? 'block' : 'none';
  }

  // 4 רשתות (InstancedMesh) – בתוך תקציב 4 רשתות של lab: רחבה מרוצפת+עמודונים (משוער), שולחן וספסלים מעוצבים, 32 משבצות כהות, 32 כלים.
  // כל המידות והרחבה המרוצפת מסומנות "משוער" (השולחן החיצוני לא צולם ישירות; הגוונים מותאמים לפלטת הארז המדודה מ-night-2026-11-30-4.jpg).
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  try {
  YZW.register({ id: 'lab-chess-station', name: 'עמדת שחמט והמנטור', dept: 'lab', order: 93, late: true,
    init(w, a) {
      if (g) teardown();
      if (!w || !w.scene || typeof THREE === 'undefined') return;
      // כל המידות משוער
      const T = THREE; world = w; api = a || null;
      tmp = { m: new T.Matrix4(), p: new T.Vector3(), q: new T.Quaternion(), s: new T.Vector3(), c: new T.Color() };
      // 1) רחבה מרוצפת מוגבהת מאבן חמה + שפות בטון + 4 עמודוני הגנה פינתיים (משוער; מעל שיפוע החניה כדי שלא תיחתך)
      const plaza = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.90 }), 10);
      const pParts = [
        [0, 0.08, 0, 3.6, 0.12, 3.6, 0xc8bda8],       // רחבה מרוצפת אבן חמה
        [0, 0.145, 0, 1.35, 0.03, 1.35, 0xb5ac9b],    // אריח מרכזי תחת השולחן
        [0, 0.105, 1.84, 3.76, 0.17, 0.12, 0x9a948a], // אבן שפה קדמית
        [0, 0.105, -1.84, 3.76, 0.17, 0.12, 0x9a948a],// אבן שפה אחורית
        [1.84, 0.105, 0, 0.12, 0.17, 3.56, 0x9a948a], // אבן שפה ימנית
        [-1.84, 0.105, 0, 0.12, 0.17, 3.56, 0x9a948a],// אבן שפה שמאלית
        [1.62, 0.42, 1.62, 0.11, 0.58, 0.11, 0x3f454d],   // עמודון הגנה פינתי 1
        [-1.62, 0.42, 1.62, 0.11, 0.58, 0.11, 0x3f454d],  // עמודון הגנה פינתי 2
        [1.62, 0.42, -1.62, 0.11, 0.58, 0.11, 0x3f454d],  // עמודון הגנה פינתי 3
        [-1.62, 0.42, -1.62, 0.11, 0.58, 0.11, 0x3f454d], // עמודון הגנה פינתי 4
      ];
      pParts.forEach((b, i) => { tmp.p.set(b[0], b[1], b[2]); tmp.s.set(b[3], b[4], b[5]); plaza.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s)); if (plaza.setColorAt) plaza.setColorAt(i, tmp.c.setHex(b[6])); });
      // 2) שולחן בטון מדורג עם שפת מסגרת, משטח הלוח הבהיר, ושני ספסלי בטון עם מושבי עץ חמים (משוער)
      const body = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88 }), 13);
      const parts = [
        [0, 0.13, 0, 0.54, 0.14, 0.54, 0x9a9285],     // בסיס רגל רחב
        [0, 0.42, 0, 0.30, 0.54, 0.30, 0xa8a194],     // עמוד שולחן בטון
        [0, 0.705, 0, 1.06, 0.05, 1.06, 0x8d8578],    // שפת מסגרת מדורגת
        [0, 0.735, 0, 0.98, 0.03, 0.98, 0xbdb6a8],    // פלטת שולחן
        [0, TOP + 0.002, 0, CELL * 8, 0.006, CELL * 8, 0xeae0c8], // לוח משבצות בהירות
        // ספסל שחקן +Z (שתי רגלי בטון + פלטת בטון + חיפוי עץ חם)
        [-0.36, 0.22, SEAT, 0.14, 0.38, 0.38, 0x9c9589],
        [0.36, 0.22, SEAT, 0.14, 0.38, 0.38, 0x9c9589],
        [0, 0.43, SEAT, 1.02, 0.05, 0.44, 0xb8b0a2],
        [0, 0.468, SEAT, 0.96, 0.028, 0.38, 0x8e6340],
        // ספסל יריב -Z
        [-0.36, 0.22, -SEAT, 0.14, 0.38, 0.38, 0x9c9589],
        [0.36, 0.22, -SEAT, 0.14, 0.38, 0.38, 0x9c9589],
        [0, 0.43, -SEAT, 1.02, 0.05, 0.44, 0xb8b0a2],
        [0, 0.468, -SEAT, 0.96, 0.028, 0.38, 0x8e6340],
      ];
      parts.forEach((b, i) => { tmp.p.set(b[0], b[1], b[2]); tmp.s.set(b[3], b[4], b[5]); body.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s)); if (body.setColorAt) body.setColorAt(i, tmp.c.setHex(b[6])); });
      // 3) 32 המשבצות הכהות (a1 כהה)
      const dark = new T.InstancedMesh(new T.BoxGeometry(CELL, 0.004, CELL), new T.MeshStandardMaterial({ color: 0x6b472e, roughness: 0.78 }), 32);
      let k = 0; for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) if ((r + f) % 2 === 0) dark.setMatrixAt(k++, tmp.m.makeTranslation((f - 3.5) * CELL, TOP + 0.006, (3.5 - r) * CELL));
      // 4) עד 32 כלים: גליל פשוט, גובה לפי סוג הכלי, צבע לפי הצד
      men = new T.InstancedMesh(new T.CylinderGeometry(0.02, 0.026, 0.068, 8), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }), 32);
      setPieces(START);
      const inner = new T.Group(); inner.rotation.y = ROT; inner.add(plaza, body, dark, men);
      g = new T.Group(); g.name = 'lab-chess-station'; g.userData = { prov: 'משוער — עמדת השחמט והרחבה המרוצפת (גוונים מותאמים לפלטת הארז מ-night-2026-11-30-4.jpg)' }; g.add(inner);
      try {
        if (typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else w.scene.add(g);
      } catch (_) { teardown(); return; }
      if (HAS_DOM && typeof window !== 'undefined') {
        keyFn = e => { if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
          if (seated) { if (e.code === 'Escape') leave(); e.stopImmediatePropagation(); return; }   // בזמן המשחק מקשי העולם (F, 1–5, E) לא פעילים
          if (e.code === 'KeyG' && near && !overlayOpen()) { e.stopImmediatePropagation(); sit(); } };
        try { if (typeof window.addEventListener === 'function') window.addEventListener('keydown', keyFn, true); } catch (_) {}
        try { if (!Object.isFrozen(window)) window.YZChess = { sit, leave, E, N, get seated() { return !!seated; }, get near() { return near; }, get ui() { return ui; }, get group() { return g; } }; } catch (_) {}
      }
    },
    update(dt, w) {
      if (!g || !HAS_DOM || !w || !w.G27 || !w.G27.S || !w.G27.S.p) return;
      const S = w.G27.S;
      if (seated) {
        if (S.mode !== 'foot' || S.inside || (typeof YZW !== 'undefined' && YZW && (YZW.paused || (YZW.mode && YZW.mode() !== 'walk')))) { leave(); return; }   // העולם החליף מצב מתחתינו – קמים
        if (seated.pl) seated.pl.visible = false;
        seatCam(w.camera); if (w.sky && w.camera) w.sky.position.copy(w.camera.position); return;
      }
      const dx = S.p.x - g.position.x, dz = S.p.z - g.position.z, d2 = dx * dx + dz * dz;
      near = !!S.started && !!(w.player && w.player.mode === 'walk') && !S.inside && !overlayOpen() && d2 < NEAR * NEAR;
      if (d2 < 144 && !loading && S.started) load().catch(() => {});   // טעינה מוקדמת רק מ-12 מ' – בנקודת הפתיחה (כ-29 מ') המודול לא נטען
      if (near || prompt) showPrompt(near);
    },
    dispose() { teardown(); } });
  } catch (_) {}

  function teardown() {
    gen++;
    try { if (seated) leave(); } catch (_) { seated = null; }
    if (HAS_DOM && typeof window !== 'undefined' && keyFn) {
      try { if (typeof window.removeEventListener === 'function') window.removeEventListener('keydown', keyFn, true); } catch (_) {}
      keyFn = null;
      try { if (window.YZChess) delete window.YZChess; } catch (_) {}
    }
    if (prompt) { try { prompt.remove(); } catch (_) {} prompt = null; }
    try { const css = HAS_DOM && document.getElementById('yzChessSitCss'); if (css) css.remove(); } catch (_) {}
    if (ui) { try { ui.destroy(); } catch (_) {} ui = null; }
    loading = null; near = false;
    const grp = g;
    g = null; men = null; tmp = null; world = null; api = null;
    if (grp) {
      try { if (grp.parent && typeof grp.parent.remove === 'function') grp.parent.remove(grp); } catch (_) {}
      if (typeof grp.traverse === 'function') {
        try {
          grp.traverse(c => {
            if (!c) return;
            if (c.isMesh) {
              try { if (c.geometry && typeof c.geometry.dispose === 'function') c.geometry.dispose(); } catch (_) {}
              try { if (c.material && typeof c.material.dispose === 'function') c.material.dispose(); } catch (_) {}
            }
            try { if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose(); } catch (_) {}
          });
        } catch (_) {}
      }
    }
  }
})();
