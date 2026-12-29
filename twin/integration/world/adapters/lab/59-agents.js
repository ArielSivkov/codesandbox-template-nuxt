// סוכני העיר בתוך העולם (מעבדה, 24.11.2026, קַו). פועל כברירת מחדל באישור אריאל (24.11: "כן, לעלות לחיים"), כחריגה מההקפאה. לכיבוי: ?agents=0
// הנתונים: mods/agents/run.json, ריצה של esh27-core/lab/world/sim.py. כל סוכן גר בבניין אמיתי, הולך בגרף הרחובות
// האמיתי של אשדוד (1.4 מ'/ש'), ועושה עבודות בדיקה דרך חוזה העולם. רק הבודק משלם CRD, והפנקס שרשרת hash.
// צבע: אפור = 0 CRD, זהב = הכי הרבה. המסלול חוזר כל שעה לפי שעון העולם.
(function () {
  'use strict';
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  let agentsOff = false;
  try {
    const qs = new URLSearchParams(typeof location !== 'undefined' && location ? (location.search || '') : '');
    agentsOff = qs.get('agents') === '0';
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
        S.ready = true; setGlobal(S);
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
        for (let i = 0; i < S.n; i++) {
          const tr = S.run.agents_tracks[i]; if (!tr || !Array.isArray(tr.t)) continue;
          const p = posAt(tr.t, tick); if (!p) continue;
          let s = null;
          try { s = W.toScene(o[0] + p[1], o[1] + p[2]); } catch (_) { continue; }
          if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.z)) continue;
          let hVal = 0;
          try { hVal = typeof W.H === 'function' ? W.H(s.x, s.z) : 0; } catch (_) { hVal = 0; }
          const y = Number.isFinite(hVal) ? Math.max(hVal, 0) : 0;
          M.makeScale(k, k, k).setPosition(s.x, y, s.z); S.mesh.setMatrixAt(i, M);
        }
        if (S.mesh.instanceMatrix) S.mesh.instanceMatrix.needsUpdate = true;
      },
      hudPanels: [{ id: 'agents', render(el) {
        if (!el) return;
        if (!S.run) { el.textContent = 'סוכנים: נטען…'; return; }
        let crdTot = 0, brain = 'מקומי', ledgerOk = false;
        try { crdTot = (typeof S.run.crd_total === 'number' && Number.isFinite(S.run.crd_total)) ? S.run.crd_total : 0; } catch (_) {}
        try { brain = typeof S.run.brain === 'string' ? (S.run.brain || 'מקומי') : 'מקומי'; } catch (_) {}
        try { ledgerOk = !!S.run.ledger_ok; } catch (_) {}
        el.textContent = `🤖 ${S.n} סוכנים · ${crdTot} CRD · פנקס ${ledgerOk ? '✓' : '✗'} · מוח: ${brain}`;
      } }],
      dispose() { cleanup(); },
    });
  } catch (_) {}
  function cleanup() {
    S.gen++;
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
