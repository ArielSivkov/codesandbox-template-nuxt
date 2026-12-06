// סוכני העיר בתוך העולם (מעבדה, 24.11.2026, קַו). פועל כברירת מחדל באישור אריאל (24.11: "כן, לעלות לחיים"), כחריגה מההקפאה. לכיבוי: ?agents=0
// הנתונים: mods/agents/run.json, ריצה של esh27-core/lab/world/sim.py. כל סוכן גר בבניין אמיתי, הולך בגרף הרחובות
// האמיתי של אשדוד (1.4 מ'/ש'), ועושה עבודות בדיקה דרך חוזה העולם. רק הבודק משלם CRD, והפנקס שרשרת hash.
// צבע: אפור = 0 CRD, זהב = הכי הרבה. המסלול חוזר כל שעה לפי שעון העולם.
(function () {
  'use strict';
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  const qs = new URLSearchParams(typeof location !== 'undefined' && location ? (location.search || '') : '');
  if (qs.get('agents') === '0') return;
  const S = { run: null, mesh: null, n: 0, ticks: 0, tickS: 10, cols: null, ready: false, gen: 0 };
  let M = (typeof window !== 'undefined' && window.THREE && window.THREE.Matrix4) ? new window.THREE.Matrix4()
    : (typeof THREE !== 'undefined' && THREE && THREE.Matrix4 ? new THREE.Matrix4() : null);

  function posAt(track, tick) {
    // track: [[tick, x, y], ...] ascending; local metres from run.o (twin tile frame)
    if (!Array.isArray(track) || !track.length || !Number.isFinite(tick)) return null;
    const t0 = track[0];
    if (!Array.isArray(t0) || !Number.isFinite(t0[0]) || !Number.isFinite(t0[1]) || !Number.isFinite(t0[2])) return null;
    if (tick <= t0[0]) return t0;
    for (let i = 1; i < track.length; i++) {
      const a = track[i - 1], b = track[i];
      if (!Array.isArray(a) || !Array.isArray(b)) continue;
      if (tick <= b[0]) {
        const dt = b[0] - a[0];
        const f = (!Number.isFinite(dt) || dt === 0) ? 0 : (tick - a[0]) / dt;
        const x = a[1] + (b[1] - a[1]) * f, y = a[2] + (b[2] - a[2]) * f;
        return (Number.isFinite(x) && Number.isFinite(y)) ? [tick, x, y] : null;
      }
    }
    const last = track[track.length - 1];
    return (Array.isArray(last) && Number.isFinite(last[1]) && Number.isFinite(last[2])) ? last : null;
  }

  YZW.register({
    id: 'lab-agents', name: 'סוכני העיר (מעבדה)', dept: 'world-lab', order: 59, timeoutMs: 30000,
    async init(world, api) {
      if (S.mesh) this.dispose();
      if (!world || !world.scene || typeof THREE === 'undefined' || typeof fetch !== 'function') return;
      const gen = ++S.gen;
      const r = await fetch('mods/agents/run.json'); if (!r.ok) throw new Error('run.json HTTP ' + r.status);
      const run = await r.json();
      if (gen !== S.gen) return;
      if (!run || typeof run !== 'object') return;
      if (S.mesh) this.dispose();
      S.run = run;
      const tracks = Array.isArray(run.agents_tracks) ? run.agents_tracks.slice(0, 2000) : [];
      S.n = tracks.length; S.ticks = (Number.isFinite(run.ticks) && run.ticks > 0) ? run.ticks : 1; S.tickS = (Number.isFinite(run.tick_s) && run.tick_s > 0) ? run.tick_s : 10;
      if (!S.n) { S.ready = true; if (typeof window !== 'undefined') window.YZW_AGENTS = S; return; }
      const T = THREE; if (!M && T && T.Matrix4) M = new T.Matrix4();
      const geo = new T.CylinderGeometry(0.35, 0.35, 1.7, 8).translate(0, 0.85, 0);
      const mat = new T.MeshStandardMaterial({ roughness: 0.6 });
      S.mesh = new T.InstancedMesh(geo, mat, S.n); S.mesh.castShadow = true; S.mesh.frustumCulled = false;
      let max = 1;
      for (let i = 0; i < tracks.length; i++) {
        const crd = tracks[i] && tracks[i].crd;
        if (Number.isFinite(crd) && crd > max) max = crd;
      }
      const c = new T.Color();
      tracks.forEach((a, i) => { const crd = (a && Number.isFinite(a.crd) && a.crd > 0) ? a.crd : 0; const k = crd / max; c.setRGB(0.55 + 0.45 * k, 0.55 + 0.25 * k, 0.55 - 0.45 * k); if (S.mesh.setColorAt) S.mesh.setColorAt(i, c); });
      if (S.mesh.instanceColor) S.mesh.instanceColor.needsUpdate = true;
      (api && api.group ? api.group() : world.scene).add(S.mesh);
      S.ready = true; if (typeof window !== 'undefined') window.YZW_AGENTS = S;
    },
    update(dt, world) {
      if (!M && typeof THREE !== 'undefined' && THREE && THREE.Matrix4) M = new THREE.Matrix4();
      if (!S.ready || !S.mesh || !(S.ticks > 0) || !S.run || !world || !M) return;
      const W = typeof window !== 'undefined' ? window.W27 : null; if (!W || !W.toScene) return;
      const d = (world.clock && world.clock.date) || new Date();
      const ms = d && typeof d.getTime === 'function' ? d.getTime() : Number(d);
      if (!Number.isFinite(ms)) return;
      const tick = ((ms / 1000 / S.tickS) % S.ticks + S.ticks) % S.ticks;
      const o = S.run.o; if (!Array.isArray(o) || o.length < 2 || !Number.isFinite(o[0]) || !Number.isFinite(o[1])) return;
      const cam = world.camera;
      // seen from above, agents grow into markers (1x at street level, up to 12x from the Big Eye)
      const k = (cam && cam.position && Number.isFinite(cam.position.y)) ? Math.min(12, Math.max(1, (cam.position.y - 20) / 25)) : 1;
      for (let i = 0; i < S.n; i++) {
        const tr = S.run.agents_tracks[i]; if (!tr || !Array.isArray(tr.t)) continue;
        const p = posAt(tr.t, tick); if (!p) continue;
        const s = W.toScene(o[0] + p[1], o[1] + p[2]);
        if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.z)) continue;
        const hVal = W.H ? W.H(s.x, s.z) : 0;
        const y = Number.isFinite(hVal) ? Math.max(hVal, 0) : 0;
        M.makeScale(k, k, k).setPosition(s.x, y, s.z); S.mesh.setMatrixAt(i, M);
      }
      S.mesh.instanceMatrix.needsUpdate = true;
    },
    hudPanels: [{ id: 'agents', render(el) {
      if (!el) return;
      if (!S.run) { el.textContent = 'סוכנים: נטען…'; return; }
      const crdTot = Number.isFinite(S.run.crd_total) ? S.run.crd_total : 0;
      const brain = S.run.brain || 'מקומי';
      el.textContent = `🤖 ${S.n} סוכנים · ${crdTot} CRD · פנקס ${S.run.ledger_ok ? '✓' : '✗'} · מוח: ${brain}`;
    } }],
    dispose() { S.gen++; if (S.mesh) { S.mesh.parent && S.mesh.parent.remove(S.mesh); S.mesh.geometry.dispose(); S.mesh.material.dispose(); if (typeof S.mesh.dispose === 'function') S.mesh.dispose(); S.mesh = null; } S.run = null; S.n = 0; S.ready = false; if (typeof window !== 'undefined' && window.YZW_AGENTS === S) window.YZW_AGENTS = null; },
  });
})();
