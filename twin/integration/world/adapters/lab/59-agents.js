// סוכני העיר בתוך העולם (מעבדה, 24.11.2026, קַו). פועל כברירת מחדל באישור אריאל (24.11: "כן, לעלות לחיים"), כחריגה מההקפאה. לכיבוי: ?agents=0
// הנתונים: mods/agents/run.json, ריצה של esh27-core/lab/world/sim.py. כל סוכן גר בבניין אמיתי, הולך בגרף הרחובות
// האמיתי של אשדוד (1.4 מ'/ש'), ועושה עבודות בדיקה דרך חוזה העולם. רק הבודק משלם CRD, והפנקס שרשרת hash.
// צבע: אפור = 0 CRD, זהב = הכי הרבה. המסלול חוזר כל שעה לפי שעון העולם.
// דמויות (28.12.2026): בגובה הרחוב כל סוכן הוא דמות הולכת של מחלקת הדמויות (אותו המון, אותן קריאות ציור), מוסטת מציר הכביש למדרכה הימנית
// (חצי רוחב הכביש + 1.4 מ'), עם צל רך מתחתיה. מלמעלה (מצלמה מעל 45 מ') נשארים הסמנים הצבעוניים. לכיבוי הדמויות וחזרה לגלילים: ?agentsfig=0
(function () {
  'use strict';
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  let agentsOff = false, figOff = false;
  try {
    const qs = new URLSearchParams(typeof location !== 'undefined' && location ? (location.search || '') : '');
    agentsOff = qs.get('agents') === '0'; figOff = qs.get('agentsfig') === '0';
  } catch (_) {}
  if (agentsOff) return;
  const S = { run: null, mesh: null, n: 0, ticks: 0, tickS: 10, cols: null, ready: false, gen: 0 };
  function safeMatrix4() {
    try { if (typeof window !== 'undefined' && window && window.THREE && typeof window.THREE.Matrix4 === 'function') return new window.THREE.Matrix4(); } catch (_) {}
    try { if (typeof THREE !== 'undefined' && THREE && typeof THREE.Matrix4 === 'function') return new THREE.Matrix4(); } catch (_) {}
    return null;
  }
  function hasThree(T) { return !!(T && typeof T.CylinderGeometry === 'function' && typeof T.MeshStandardMaterial === 'function' && typeof T.InstancedMesh === 'function' && typeof T.Color === 'function' && typeof T.Matrix4 === 'function'); }
  function setGlobal(val) { try { if (typeof window !== 'undefined' && window) { if (val === null) { if (window.YZW_AGENTS === S) window.YZW_AGENTS = null; } else window.YZW_AGENTS = val; } } catch (_) {} }
  let M = safeMatrix4();

  // ---- דמויות: פריטים להמון של מחלקת הדמויות (window.YZCrowdExtra, נקרא מ-58-npc.js בכל פריים)
  const FIG = { R: 130, side: 1.4, lift: 0.075 /* המדרכה של העולם מצוירת 6 ס"מ מעל הקרקע: בלי זה הצל הרך נקבר מתחתיה */, items: [], st: [], out: [], on: false, reg: null, near: 0 };
  S.fig = FIG;
  const hash = id => { let h = 2166136261; const t = String(id); for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
  function crowdUp() { try { return !figOff && typeof window !== 'undefined' && !!(window.G27NPC && window.G27NPC.crowd && window.G27NPC.sim); } catch (_) { return false; } }
  function figReg(on) {
    try {
      if (typeof window === 'undefined' || !window) return;
      if (on) { if (FIG.reg) return; FIG.reg = () => (FIG.on ? FIG.out : null); if (!Array.isArray(window.YZCrowdExtra)) window.YZCrowdExtra = []; window.YZCrowdExtra.push(FIG.reg); }
      else if (FIG.reg) { const a = window.YZCrowdExtra, i = Array.isArray(a) ? a.indexOf(FIG.reg) : -1; if (i >= 0) a.splice(i, 1); FIG.reg = null; FIG.out.length = 0; FIG.items.length = 0; FIG.st.length = 0; FIG.on = false; }
    } catch (_) {}
  }
  /** קטע המסלול שבו הסוכן נמצא: [ax, ay, bx, by] במטרים מקומיים, או null כשהוא עומד */
  function segAt(track, tick) {
    if (!Array.isArray(track)) return null;
    for (let i = 1; i < track.length; i++) { const a = track[i - 1], b = track[i]; if (!Array.isArray(a) || !Array.isArray(b)) continue;
      if (tick <= b[0]) { if (tick < a[0]) return null; const dx = b[1] - a[1], dy = b[2] - a[2]; return (Number.isFinite(dx) && Number.isFinite(dy) && dx * dx + dy * dy > 0.25) ? [a[1], a[2], b[1], b[2], (b[0] - a[0])] : null; } }
    return null;
  }
  /** סוכן i בנקודה s (ציר הכביש): פריט להמון, מוסט למדרכה. dt בשניות אמת */
  function figure(i, tr, tick, s, W, o, dt, rate) {
    let st = FIG.st[i]; if (!st) st = FIG.st[i] = { ox: 0, oz: 0, hw: 3.5, t: 0, h: 0, init: false };
    let it = FIG.items[i]; if (!it) { const seed = hash(tr.id != null ? tr.id : i); it = FIG.items[i] = { x: 0, y: 0, z: 0, heading: 0, anim: 'idle', speed: 0, seed, agent: tr.id, look: null };
      // מראה אקראי מהזרע, בלי חולצה בצבע עור (הגוף הבסיסי שרירי, וחולצה בהירה נראית כמו גוף חשוף) ועם מכנסיים ארוכים
      try { const C = window.NPCCrowd, L = C && typeof C.randomLook === 'function' ? C.randomLook(seed) : null; if (L) { const t = L.top || [0, 0, 0]; if (t[0] > 0.8 && t[1] > 0.6 && t[2] < 0.8 && !L.vest) L.top = [[0.2, 0.35, 0.62], [0.22, 0.45, 0.3], [0.55, 0.12, 0.15], [0.3, 0.55, 0.65]][seed % 4]; L.longBottom = true; L.umbrella = false; it.look = L; } } catch (_) {} }
    const sg = segAt(tr.t, tick); let moving = false, tx = st.ox, tz = st.oz;
    if (sg) {
      let a = null, b = null; try { a = W.toScene(o[0] + sg[0], o[1] + sg[1]); b = W.toScene(o[0] + sg[2], o[1] + sg[3]); } catch (_) {}
      if (a && b) { const dx = b.x - a.x, dz = b.z - a.z, L = Math.hypot(dx, dz);
        if (L > 0.5) { moving = true; st.t -= dt; if (st.t <= 0) { st.t = 0.7 + (i % 7) * 0.05; let r = null; try { r = typeof W.onRoad === 'function' ? W.onRoad(s.x, s.z) : null; } catch (_) {} if (r && Number.isFinite(r.w)) st.hw = Math.max(1, Math.min(14, r.w / 2));
            // הצד: ימין לכיוון ההליכה, אלא אם מעבר לו יש עוד מסלול (אי תנועה בשדרה) והצד השמאלי פנוי
            try { if (typeof W.roadClear === 'function') { const f = st.hw + 8, R = W.roadClear(s.x - dz / L * f, s.z + dx / L * f, 0.5), Lf = W.roadClear(s.x + dz / L * f, s.z - dx / L * f, 0.5); st.sd = (!R && Lf) ? -1 : 1; } } catch (_) {} }
          const d = (st.hw + FIG.side) * (st.sd || 1); tx = -dz / L * d; tz = dx / L * d; st.h = Math.atan2(dx, dz); it.speed = Math.min(3, L / Math.max(1e-3, sg[4] * S.tickS) * Math.max(0, rate)); } }
    }
    if (!st.init) { st.ox = tx; st.oz = tz; st.init = true; } else { const k = Math.min(1, dt * 2.2); st.ox += (tx - st.ox) * k; st.oz += (tz - st.oz) * k; }
    let x = s.x + st.ox, z = s.z + st.oz;
    try { if (typeof W.buildingAt === 'function' && W.buildingAt(x, z)) { const d = Math.hypot(st.ox, st.oz) || 1, q = (st.hw + 0.5) / d; x = s.x + st.ox * q; z = s.z + st.oz * q; } } catch (_) {}
    let y = 0; try { y = typeof W.H === 'function' ? W.H(x, z) : 0; } catch (_) { y = 0; }
    it.x = x; it.z = z; it.y = (Number.isFinite(y) ? Math.max(y, 0) : 0) + FIG.lift;
    const walk = moving && it.speed > 0.2; it.anim = walk ? 'walk' : 'idle'; if (!walk) it.speed = 0;
    let dh = st.h - it.heading; dh = Math.atan2(Math.sin(dh), Math.cos(dh)); it.heading += dh * Math.min(1, dt * 5);
    return it;
  }

  function posAt(track, tick) {
    // track: [[tick, x, y], ...] ascending; local metres from run.o (twin tile frame)
    if (!Array.isArray(track) || !track.length || typeof tick !== 'number' || !Number.isFinite(tick)) return null;
    const t0 = track[0];
    if (!Array.isArray(t0) || typeof t0[0] !== 'number' || !Number.isFinite(t0[0]) || typeof t0[1] !== 'number' || !Number.isFinite(t0[1]) || typeof t0[2] !== 'number' || !Number.isFinite(t0[2])) return null;
    if (tick <= t0[0]) return t0;
    for (let i = 1; i < track.length; i++) {
      const a = track[i - 1], b = track[i];
      if (!Array.isArray(a) || !Array.isArray(b)) continue;
      if (typeof a[0] !== 'number' || typeof b[0] !== 'number' || typeof a[1] !== 'number' || typeof b[1] !== 'number' || typeof a[2] !== 'number' || typeof b[2] !== 'number') continue;
      if (tick <= b[0]) {
        const dt = b[0] - a[0];
        const f = (!Number.isFinite(dt) || dt === 0) ? 0 : (tick - a[0]) / dt;
        const x = a[1] + (b[1] - a[1]) * f, y = a[2] + (b[2] - a[2]) * f;
        return (Number.isFinite(x) && Number.isFinite(y)) ? [tick, x, y] : null;
      }
    }
    const last = track[track.length - 1];
    return (Array.isArray(last) && typeof last[1] === 'number' && Number.isFinite(last[1]) && typeof last[2] === 'number' && Number.isFinite(last[2])) ? last : null;
  }

  try {
    YZW.register({
      id: 'lab-agents', name: 'סוכני העיר (מעבדה)', dept: 'world-lab', order: 59, timeoutMs: 30000,
      async init(world, api) {
        if (this && typeof this.dispose === 'function') { if (S.mesh) this.dispose(); } else cleanup();
        if (!world || !world.scene || typeof world.scene.add !== 'function' || typeof THREE === 'undefined' || !hasThree(THREE) || typeof fetch !== 'function') return;
        const gen = ++S.gen;
        const r = await fetch('mods/agents/run.json'); if (!r || !r.ok) throw new Error('run.json HTTP ' + (r ? r.status : 'no-response'));
        const run = await r.json();
        if (gen !== S.gen) return;
        if (!run || typeof run !== 'object') return;
        if (S.mesh) cleanup();
        S.run = run;
        const tracks = Array.isArray(run.agents_tracks) ? run.agents_tracks.slice(0, 2000) : [];
        S.n = tracks.length;
        S.ticks = (typeof run.ticks === 'number' && Number.isFinite(run.ticks) && run.ticks > 0) ? run.ticks : 1;
        S.tickS = (typeof run.tick_s === 'number' && Number.isFinite(run.tick_s) && run.tick_s > 0) ? run.tick_s : 10;
        if (!S.n) { S.ready = true; setGlobal(S); return; }
        const T = THREE; if (!M) M = safeMatrix4();
        let geo = null, mat = null, mesh = null;
        try {
          geo = new T.CylinderGeometry(0.35, 0.35, 1.7, 8).translate(0, 0.85, 0);
          mat = new T.MeshStandardMaterial({ roughness: 0.6 });
          mesh = new T.InstancedMesh(geo, mat, S.n); mesh.castShadow = true; mesh.frustumCulled = false;
          S.mesh = mesh;
          let max = 1;
          for (let i = 0; i < tracks.length; i++) {
            const crd = tracks[i] && tracks[i].crd;
            if (typeof crd === 'number' && Number.isFinite(crd) && crd > max) max = crd;
          }
          const c = new T.Color();
          tracks.forEach((a, i) => { const crd = (a && typeof a.crd === 'number' && Number.isFinite(a.crd) && a.crd > 0) ? a.crd : 0; const k = crd / max; if (typeof c.setRGB === 'function') c.setRGB(0.55 + 0.45 * k, 0.55 + 0.25 * k, 0.55 - 0.45 * k); if (S.mesh.setColorAt) S.mesh.setColorAt(i, c); });
          if (S.mesh.instanceColor) S.mesh.instanceColor.needsUpdate = true;
          const target = (api && typeof api.group === 'function' ? api.group() : world.scene);
          if (target && typeof target.add === 'function') target.add(S.mesh);
          else { cleanup(); return; }
        } catch (_) {
          if (!S.mesh) {
            try { if (geo && typeof geo.dispose === 'function') geo.dispose(); } catch (_2) {}
            try { if (mat && typeof mat.dispose === 'function') mat.dispose(); } catch (_2) {}
          }
          cleanup(); return;
        }
        S.ready = true; setGlobal(S); if (!figOff) figReg(true);
      },
      update(dt, world) {
        if (!M && typeof THREE !== 'undefined' && THREE && typeof THREE.Matrix4 === 'function') M = new THREE.Matrix4();
        if (!S.ready || !S.mesh || !(S.ticks > 0) || !S.run || !world || !M) return;
        let W = null;
        try { W = typeof window !== 'undefined' ? window.W27 : null; } catch (_) {}
        if (!W || typeof W.toScene !== 'function') return;
        const d = (world.clock && world.clock.date) || new Date();
        let ms = NaN;
        try { ms = d && typeof d.getTime === 'function' ? d.getTime() : (typeof d === 'number' ? d : NaN); } catch (_) {}
        if (!Number.isFinite(ms)) return;
        const tick = ((ms / 1000 / S.tickS) % S.ticks + S.ticks) % S.ticks;
        const o = S.run.o; if (!Array.isArray(o) || o.length < 2 || typeof o[0] !== 'number' || !Number.isFinite(o[0]) || typeof o[1] !== 'number' || !Number.isFinite(o[1])) return;
        const cam = world.camera;
        // seen from above, agents grow into markers (1x at street level, up to 12x from the Big Eye)
        const k = (cam && cam.position && Number.isFinite(cam.position.y)) ? Math.min(12, Math.max(1, (cam.position.y - 20) / 25)) : 1;
        // בגובה הרחוב: דמויות (אם ההמון של מחלקת הדמויות חי). מלמעלה, או בלי ההמון: הסמנים
        const fig = k <= 1 && !!FIG.reg && crowdUp(); FIG.on = fig; FIG.out.length = 0; S.mesh.visible = !fig; S.figures = fig;
        const fdt = Number.isFinite(dt) && dt > 0 ? Math.min(dt, 0.25) : 0.016, rate = (world.clock && Number.isFinite(world.clock.rate)) ? world.clock.rate : 1;
        const cx = fig ? cam.position.x : 0, cz = fig ? cam.position.z : 0;
        for (let i = 0; i < S.n; i++) {
          const tr = S.run.agents_tracks[i]; if (!tr || !Array.isArray(tr.t)) continue;
          const p = posAt(tr.t, tick); if (!p) continue;
          let s = null;
          try { s = W.toScene(o[0] + p[1], o[1] + p[2]); } catch (_) { continue; }
          if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.z)) continue;
          if (fig) { const ddx = s.x - cx, ddz = s.z - cz; if (ddx * ddx + ddz * ddz < FIG.R * FIG.R) { try { const it = figure(i, tr, tick, s, W, o, fdt, rate); if (it) FIG.out.push(it); } catch (_) {} } else if (FIG.st[i]) FIG.st[i].init = false; continue; }
          let hVal = 0;
          try { hVal = typeof W.H === 'function' ? W.H(s.x, s.z) : 0; } catch (_) { hVal = 0; }
          const y = Number.isFinite(hVal) ? Math.max(hVal, 0) : 0;
          M.makeScale(k, k, k).setPosition(s.x, y, s.z); S.mesh.setMatrixAt(i, M);
        }
        FIG.near = FIG.out.length;
        if (!fig && S.mesh.instanceMatrix) S.mesh.instanceMatrix.needsUpdate = true;
      },
      hudPanels: [{ id: 'agents', render(el) {
        if (!el) return;
        if (!S.run) { el.textContent = 'סוכנים: נטען…'; return; }
        let crdTot = 0, brain = 'מקומי', ledgerOk = false;
        try { crdTot = (typeof S.run.crd_total === 'number' && Number.isFinite(S.run.crd_total)) ? S.run.crd_total : 0; } catch (_) {}
        try { brain = typeof S.run.brain === 'string' ? (S.run.brain || 'מקומי') : 'מקומי'; } catch (_) {}
        try { ledgerOk = !!S.run.ledger_ok; } catch (_) {}
        // ניסוח כן (1.1.2027): זו הקלטה של ריצת סימולציה, לא סוכנים חיים ולא מטבע; ה-✓ שיקף שדה בקובץ (ledger_ok) ולא בדיקה בדפדפן.
        // הערכים עדיין נקראים למעלה (crdTot, brain, ledgerOk) ורק לא מוצגים. הטקסט הקודם: `🤖 ${S.n} סוכנים · ${crdTot} CRD · פנקס ${ledgerOk ? '✓' : '✗'} · מוח: ${brain}`
        el.textContent = `🤖 ${S.n} דמויות · הקלטה של סימולציה`;
      } }],
      dispose() { cleanup(); },
    });
  } catch (_) {}
  function cleanup() {
    S.gen++; figReg(false);
    if (S.mesh) {
      try { if (S.mesh.parent && typeof S.mesh.parent.remove === 'function') S.mesh.parent.remove(S.mesh); } catch (_) {}
      try { if (S.mesh.geometry && typeof S.mesh.geometry.dispose === 'function') S.mesh.geometry.dispose(); } catch (_) {}
      try { if (S.mesh.material && typeof S.mesh.material.dispose === 'function') S.mesh.material.dispose(); } catch (_) {}
      try { if (typeof S.mesh.dispose === 'function') S.mesh.dispose(); } catch (_) {}
      S.mesh = null;
    }
    S.run = null; S.n = 0; S.ready = false;
    setGlobal(null);
  }
})();
