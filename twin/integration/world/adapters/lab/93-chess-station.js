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
  let g = null, men = null, ui = null, api = null, world = null, prompt = null, seated = null, keyFn = null, loading = null, near = false, tmp = null;

  function setPieces(list, flip) {                 // הכלים על השולחן = העמדה שעל המסך. הצד של השחקן קרוב למושב שלו (+z)
    if (!men || !tmp) return; const k = flip ? -1 : 1;
    for (let i = 0; i < 32; i++) {
      const p = list && list[i];
      if (p) { const hgt = [0, 0.6, 0.8, 0.9, 0.8, 1.15, 1.3][p.t] || 1; tmp.p.set(k * (p.f - 3.5) * CELL, TOP + 0.034 * hgt, k * (3.5 - p.r) * CELL); tmp.s.set(1, hgt, 1); if (men.setColorAt) men.setColorAt(i, tmp.c.setHex(p.c ? 0x2a2622 : 0xf2ead8)); }
      else { tmp.p.set(0, -5, 0); tmp.s.set(0.001, 0.001, 0.001); }
      men.setMatrixAt(i, tmp.m.compose(tmp.p, tmp.q, tmp.s));
    }
    if (men.instanceMatrix) men.instanceMatrix.needsUpdate = true; if (men.instanceColor) men.instanceColor.needsUpdate = true;
  }
  const START = (() => { const o = [], back = [4, 2, 3, 5, 6, 3, 2, 4]; for (let f = 0; f < 8; f++) { o.push({ f, r: 0, t: back[f], c: 0 }, { f, r: 1, t: 1, c: 0 }, { f, r: 6, t: 1, c: 1 }, { f, r: 7, t: back[f], c: 1 }); } return o; })();

  function load() {                                // טעינה עצלה של מודול השחמט (קבצים מקומיים בלבד)
    if (loading) return loading;
    const ls = (api && api.loadScript) || (src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('לא נטען: ' + src)); document.head.appendChild(s); }));
    loading = FILES.reduce((p, f) => p.then(() => ls(f)), Promise.resolve()).then(() => {
      ui = window.ESH27Chess.UI.create({ store: (api && api.store) || undefined, onPosition: setPieces, onClose: leave });
    }).catch(e => { loading = null; if (window.YZW && YZW.notice) YZW.notice('♟ השחמט לא נטען: ' + e.message, { kind: 'warn' }); throw e; });
    return loading;
  }
  function seatCam(cam) {                          // המצלמה בגובה העיניים של יושב, מביטה אל הלוח ואל המושב שממול
    const c = Math.cos(ROT), s = Math.sin(ROT), lx = 0, lz = SEAT + 0.3, P = g.position;
    cam.position.set(P.x + lx * c + lz * s, P.y + 1.3, P.z - lx * s + lz * c); cam.lookAt(P.x - 0.3 * s, P.y + TOP + 0.1, P.z - 0.3 * c);
  }
  function sit() {
    if (seated || !g || !world) return Promise.resolve(false);
    return load().then(() => {
      if (seated) return true;
      const G = world.G27, S = G.S, cam = world.camera, pl = world.scene.getObjectByName('player');
      if (S.mode !== 'foot' || S.inside) return false;
      seated = { override: G.input.override, yaw: S.cam.yaw, pitch: S.cam.pitch, dist: S.cam.dist, p: S.p.clone(), heading: S.heading, camPos: cam.position.clone(), camQuat: cam.quaternion.clone(), pl, plVis: pl ? pl.visible : null };
      G.input.override = ZERO; G.input.keys.clear(); showPrompt(false); document.body.classList.add('yz-chess');
      ui.open(); return true;
    });
  }
  function leave() {                               // חוזרים לעולם בדיוק כמו שהיה: קלט, מצלמה, מיקום, נראות הדמות
    if (!seated) return; const st = seated, G = world.G27, S = G.S, cam = world.camera; seated = null;
    if (ui) ui.close(); document.body.classList.remove('yz-chess');
    G.input.override = st.override; S.cam.yaw = st.yaw; S.cam.pitch = st.pitch; S.cam.dist = st.dist; S.p.copy(st.p); S.heading = st.heading; S.vy = 0;
    cam.position.copy(st.camPos); cam.quaternion.copy(st.camQuat); if (st.pl && st.plVis != null) st.pl.visible = st.plVis;
  }
  function showPrompt(on) {
    if (!HAS_DOM) return;
    if (on && !prompt) {
      prompt = document.createElement('button'); prompt.id = 'yzChessSit'; prompt.dir = 'rtl'; prompt.textContent = '♟ לשבת לשחק שחמט';
      prompt.style.cssText = 'position:fixed;z-index:25;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom) + 236px);white-space:nowrap;padding:10px 16px;min-height:44px;border-radius:12px;border:1px solid #5b96f0;background:#1d2a3dee;color:#fff;font:600 15px system-ui,Arial,sans-serif;display:none';
      prompt.onclick = () => { sit(); }; document.body.appendChild(prompt);
    }
    if (prompt) prompt.style.display = on ? 'block' : 'none';
  }

  // 4 רשתות (InstancedMesh) – בתוך תקציב 4 רשתות של lab: רחבה מרוצפת+עמודונים (משוער), שולחן וספסלים מעוצבים, 32 משבצות כהות, 32 כלים.
  // כל המידות והרחבה המרוצפת מסומנות "משוער" (השולחן החיצוני לא צולם ישירות; הגוונים מותאמים לפלטת הארז המדודה מ-night-2026-11-30-4.jpg).
  YZW.register({ id: 'lab-chess-station', name: 'עמדת שחמט והמנטור', dept: 'lab', order: 93, late: true,
    init(w, a) {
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
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else w.scene.add(g);
      if (HAS_DOM) {
        keyFn = e => { if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
          if (seated) { if (e.code === 'Escape') leave(); e.stopImmediatePropagation(); return; }   // בזמן המשחק מקשי העולם (F, 1–5, E) לא פעילים
          if (e.code === 'KeyG' && near) { e.stopImmediatePropagation(); sit(); } };
        addEventListener('keydown', keyFn, true);
        window.YZChess = { sit, leave, E, N, get seated() { return !!seated; }, get near() { return near; }, get ui() { return ui; }, get group() { return g; } };
      }
    },
    update(dt, w) {
      if (!g || !HAS_DOM || !w.G27) return;
      const S = w.G27.S;
      if (seated) {
        if (S.mode !== 'foot' || S.inside || YZW.paused) { leave(); return; }   // העולם החליף מצב מתחתינו – קמים
        if (seated.pl) seated.pl.visible = false;
        seatCam(w.camera); if (w.sky) w.sky.position.copy(w.camera.position); return;
      }
      const dx = S.p.x - g.position.x, dz = S.p.z - g.position.z, d2 = dx * dx + dz * dz;
      near = !!S.started && w.player.mode === 'walk' && !S.inside && d2 < NEAR * NEAR;
      if (d2 < 144 && !loading && S.started) load().catch(() => {});   // טעינה מוקדמת רק מ-12 מ' – בנקודת הפתיחה (כ-29 מ') המודול לא נטען
      if (near || prompt) showPrompt(near);
    },
    dispose() {
      if (seated) leave();
      if (HAS_DOM && keyFn) { removeEventListener('keydown', keyFn, true); keyFn = null; if (window.YZChess) delete window.YZChess; }
      if (prompt) { prompt.remove(); prompt = null; }
      if (ui) { ui.destroy(); ui = null; } loading = null; near = false;
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null; men = null; tmp = null;
    } });
})();
