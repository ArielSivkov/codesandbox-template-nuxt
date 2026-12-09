// קַו בעולם (30.11.2026, באישור אריאל: "כן, תגשים"). קורא את המצב מ-esh27-kav-agent, ורק קורא.
// קַו: עמוד זהב גבוה. ה"ילדים": עמודים כחולים. הבית מסומן בטבעת. כיבוי: ?kav=0
(function () {
  'use strict';
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  let skipKav = false;
  try {
    const QS = new URLSearchParams(typeof location !== 'undefined' && location ? (location.search || '') : '');
    skipKav = QS.get('kav') === '0' || QS.has('auto');   // ?auto = ריצת בדיקה: בלי רשת חיצונית
  } catch (_) {}
  if (skipKav) return;
  const URL_STATE = 'https://esh27-kav-agent.ariel-sivkov.workers.dev/state';
  const O = [162358, 629696];          // מוצא city_v0 (מטרים מקומיים), כמו 59-agents
  const S = { st: null, g: null, marks: [], last: 0, gen: 0, pulling: false };
  function hasThree(T) { return !!(T && typeof T.Mesh === 'function' && typeof T.CylinderGeometry === 'function' && typeof T.TorusGeometry === 'function' && typeof T.MeshStandardMaterial === 'function'); }
  function setGlobal(val) { try { if (typeof window !== 'undefined' && window) { if (val === null) { if (window.YZW_KAV === S) window.YZW_KAV = null; } else window.YZW_KAV = val; } } catch (_) {} }
  function mk(T, color, h) { const m = new T.Mesh(new T.CylinderGeometry(0.6, 0.6, h, 10).translate(0, h / 2, 0), new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35 })); m.castShadow = true; return m; }
  async function pull(gen) {
    if (typeof fetch !== 'function' || S.pulling) return;
    S.pulling = true;
    try { const r = await fetch(URL_STATE, { cache: 'no-store' }); if (!r) return; if (!r.ok) return; const j = await r.json(); if (j && j.ok && (gen == null || gen === S.gen)) S.st = j; } catch (e) { /* בלי רשת: נשאר המצב הקודם */ }
    finally { S.pulling = false; }
  }
  try {
    YZW.register({
      id: 'lab-kav', name: 'קַו בעולם', dept: 'world-lab', order: 60, timeoutMs: 20000,
      async init(world, api) {
        if (this && typeof this.dispose === 'function') { if (S.kav || S.home) this.dispose(world); } else cleanup(world);
        if (!world || !world.scene || typeof world.scene.add !== 'function' || typeof THREE === 'undefined' || !hasThree(THREE)) return;
        const gen = ++S.gen;
        await pull(gen);
        if (gen !== S.gen) return;
        if (S.kav || S.home) cleanup(world);
        try {
          S.g = (api && typeof api.group === 'function' ? api.group('kav') : world.scene);
          if (!S.g || typeof S.g.add !== 'function') { cleanup(world); return; }
          const T = THREE; S.kav = mk(T, 0xe8b931, 4); S.home = new T.Mesh(new T.TorusGeometry(6, 0.4, 8, 32).rotateX(Math.PI / 2), new T.MeshStandardMaterial({ color: 0xe8b931 }));
          S.g.add(S.kav, S.home); setGlobal(S);
        } catch (_) { cleanup(world); }
      },
      update(dt, world) {
        let W = null;
        try { W = typeof window !== 'undefined' ? window.W27 : null; } catch (_) {}
        if (!W || typeof W.toScene !== 'function' || !world || !S.st || !S.st.kav || !S.kav || !S.home || !S.g || typeof THREE === 'undefined' || !hasThree(THREE)) return;
        if (typeof dt === 'number' && Number.isFinite(dt) && dt > 0) S.last += Math.min(dt, 5);
        if (S.last > 300) { S.last = 0; pull(S.gen); }
        const cam = world.camera, k = (cam && cam.position && Number.isFinite(cam.position.y)) ? Math.min(12, Math.max(1, (cam.position.y - 20) / 25)) : 1;
        const put = (o, x, y) => {
          if (!o || typeof x !== 'number' || !Number.isFinite(x) || typeof y !== 'number' || !Number.isFinite(y) || Math.abs(x) > 1e7 || Math.abs(y) > 1e7) return;
          let s = null;
          try { s = W.toScene(O[0] + x, O[1] + y); } catch (_) { return; }
          if (!s || !Number.isFinite(s.x) || !Number.isFinite(s.z)) return;
          let hVal = 0;
          try { hVal = typeof W.H === 'function' ? W.H(s.x, s.z) : 0; } catch (_) { hVal = 0; }
          if (o.position && typeof o.position.set === 'function') o.position.set(s.x, Number.isFinite(hVal) ? Math.max(hVal, 0) : 0, s.z);
          if (o.scale && typeof o.scale.setScalar === 'function') o.scale.setScalar(k);
        };
        put(S.kav, S.st.kav.x, S.st.kav.y); if (S.st.home) put(S.home, S.st.home.x, S.st.home.y);
        let kids = [];
        try { kids = Array.isArray(S.st.children) ? S.st.children : []; } catch (_) { kids = []; }
        const nKids = Math.min(kids.length, 200);
        while (S.marks.length < nKids) {
          let m = null;
          try {
            m = mk(THREE, 0x3a8fd8, 2.6);
            S.g.add(m);
            S.marks.push(m);
          } catch (_) {
            freeMesh(m);
            break;
          }
        }
        while (S.marks.length > nKids) { freeMesh(S.marks.pop()); }
        for (let i = 0; i < S.marks.length; i++) { const c = kids[i]; if (c) put(S.marks[i], c.x, c.y); }
      },
      hudPanels: [{ id: 'kav', render(el) {
        if (!el) return;
        const s = S.st; if (!s) { el.textContent = '📏 קַו: מתחבר…'; return; }
        let last = '', jobs = 0, kids = 0;
        try {
          const rawMsg = Array.isArray(s.log) && s.log.length && s.log[s.log.length - 1] ? s.log[s.log.length - 1].msg : '';
          last = (Array.isArray(s.log) && s.log.length && typeof rawMsg !== 'symbol') ? String((s.log[s.log.length - 1] && s.log[s.log.length - 1].msg) || '') : '';
        } catch (_) { last = ''; }
        try { jobs = Array.isArray(s.open_jobs) ? s.open_jobs.length : 0; } catch (_) { jobs = 0; }
        try { kids = Array.isArray(s.children) ? s.children.length : 0; } catch (_) { kids = 0; }
        el.textContent = `📏 קַו · ${jobs} עבודות מדידה · ${kids} ילדים · ${last.slice(0, 70)}`;
      } }],
      dispose(world) { cleanup(world); },
    });
  } catch (_) {}
  function freeMesh(m) {
    if (!m) return;
    try { if (m.parent && typeof m.parent.remove === 'function') m.parent.remove(m); } catch (_) {}
    try { if (m.geometry && typeof m.geometry.dispose === 'function') m.geometry.dispose(); } catch (_) {}
    try { if (m.material && typeof m.material.dispose === 'function') m.material.dispose(); } catch (_) {}
  }
  function cleanup(world) {
    S.gen++;
    freeMesh(S.kav); freeMesh(S.home);
    if (Array.isArray(S.marks)) S.marks.forEach(freeMesh);
    try { if (S.g && S.g.parent && typeof S.g.parent.remove === 'function' && (!world || S.g !== world.scene)) S.g.parent.remove(S.g); } catch (_) {}
    S.marks = []; S.kav = null; S.home = null; S.g = null; S.last = 0; S.st = null;
    setGlobal(null);
  }
})();
