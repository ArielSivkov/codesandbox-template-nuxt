// גן שעשועים קטן (מתמונות הלילה של אריאל) – טיוטת qwen2.5-coder (מודל ענן), תוקנה ע"י קלוד:
// מגלשה יורדת מהמשטח לקרקע (לא חותכת את הסולם), מסגרת נדנדה כ-2 משולשי A + קורה, חבלים, dispose. כל המידות משוער.
(function () {
  'use strict';
  const E = 167983, N = 632578, TILT = 35 * Math.PI / 180, CH = 2.6;
  let g = null;
  function getPlaceFn() { try { return (typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function') ? window.YZW_placeITM : null; } catch (_) { return null; } }
  function hasThree(T) { return !!(T && typeof T.Group === 'function' && typeof T.Mesh === 'function' && typeof T.BoxGeometry === 'function' && typeof T.CylinderGeometry === 'function' && typeof T.SphereGeometry === 'function' && typeof T.PlaneGeometry === 'function' && typeof T.MeshStandardMaterial === 'function'); }
  function free(root) {
    if (!root) return;
    try { if (!root.userData) root.userData = {}; root.userData.__disposed = true; } catch (_) {}
    try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
    const seen = new Set();
    if (typeof root.traverse === 'function') {
      try {
        root.traverse(o => {
          if (!o) return;
          if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); try { if (typeof o.geometry.dispose === 'function') o.geometry.dispose(); } catch (_) {} }
          const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
          for (const m of ms) if (m && !seen.has(m)) { seen.add(m); if (m.map && !seen.has(m.map)) { seen.add(m.map); try { if (typeof m.map.dispose === 'function') m.map.dispose(); } catch (_) {} } try { if (typeof m.dispose === 'function') m.dispose(); } catch (_) {} }
          try { if (o.isInstancedMesh && typeof o.dispose === 'function') o.dispose(); } catch (_) {}
        });
      } catch (_) {}
    }
  }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  try {
    YZW.register({ id: 'lab-home-playground', order: 80,
      init(world) {
        free(g); g = null;
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        const T = THREE; g = new T.Group(); g.name = 'lab-home-playground';
        const created = [];
        const track = x => { if (x) created.push(x); return x; };
        try {
          const green = track(new T.MeshStandardMaterial({ color: 0x2e8b3a, roughness: 0.6 })), yellow = track(new T.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.5 }));
          const ladderG = track(new T.BoxGeometry(0.6, 1.5, 0.4)), platG = track(new T.BoxGeometry(1.2, 0.1, 1.2)), chuteG = track(new T.BoxGeometry(0.6, 0.05, CH));
          for (const x of [-3, 1]) {
            const s = new T.Group(); s.position.x = x;
            const lad = new T.Mesh(ladderG, green); lad.position.set(0, 0.75, -0.6);
            const pl = new T.Mesh(platG, green); pl.position.y = 1.5;
            const ch = new T.Mesh(chuteG, yellow); ch.rotation.x = TILT; // יורדת לכיוון +z
            ch.position.set(0, 1.5 - Math.sin(TILT) * CH / 2, 0.6 + Math.cos(TILT) * CH / 2);
            for (const o of [lad, pl, ch]) { o.castShadow = true; s.add(o); }
            g.add(s);
          }
          // נדנדה: שני משולשי A בגובה 2.2 מ', 3 מ' זה מזה, קורה עליונה ושני מושבים
          const blue = track(new T.MeshStandardMaterial({ color: 0x2050c0, metalness: 0.4, roughness: 0.5 }));
          const sw = new T.Group(); sw.position.x = 5;
          const legL = Math.hypot(2.2, 0.8), legG = track(new T.CylinderGeometry(0.05, 0.05, legL, 8)), ang = Math.atan2(0.8, 2.2);
          for (const x of [-1.5, 1.5]) for (const sz of [-1, 1]) { const l = new T.Mesh(legG, blue); l.position.set(x, 1.1, sz * 0.4); l.rotation.x = -sz * ang; l.castShadow = true; sw.add(l); }
          const bar = new T.Mesh(track(new T.CylinderGeometry(0.05, 0.05, 3, 8)), blue); bar.rotation.z = Math.PI / 2; bar.position.y = 2.2; bar.castShadow = true; sw.add(bar);
          const rope = track(new T.MeshStandardMaterial({ color: 0x222222 })), ropeG = track(new T.CylinderGeometry(0.01, 0.01, 1.75, 4)), seatG = track(new T.BoxGeometry(0.45, 0.04, 0.2));
          for (const x of [-0.6, 0.6]) {
            const seat = new T.Mesh(seatG, blue); seat.position.set(x, 0.45, 0); seat.castShadow = true; sw.add(seat);
            for (const dx of [-0.2, 0.2]) { const r = new T.Mesh(ropeG, rope); r.position.set(x + dx, 1.325, 0); sw.add(r); }
          }
          g.add(sw);
          // 4 עמודי תאורה בפינות
          const postG = track(new T.CylinderGeometry(0.06, 0.06, 4, 10)), headG = track(new T.SphereGeometry(0.2, 12, 8));
          const postM = track(new T.MeshStandardMaterial({ color: 0x3a3a3a })), headM = track(new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2cc, emissiveIntensity: 1 }));
          for (const x of [-7, 7]) for (const z of [-5, 5]) {
            const p = new T.Mesh(postG, postM); p.position.set(x, 2, z); p.castShadow = true;
            const h = new T.Mesh(headG, headM); h.position.set(x, 4, z); g.add(p, h);
          }
          const floor = new T.Mesh(track(new T.PlaneGeometry(14, 10)), track(new T.MeshStandardMaterial({ color: 0x7a3b2e, roughness: 0.95 })));
          floor.rotation.x = -Math.PI / 2; floor.position.y = 0.02; floor.receiveShadow = true; g.add(floor);
          if (placeFn) placeFn(g, E, N); else world.scene.add(g);
        } catch (_) {
          free(g); g = null;
          for (const x of created) { try { if (typeof x.dispose === 'function') x.dispose(); } catch (_2) {} }
        }
      },
      update() {},
      dispose() { free(g); g = null; } });
  } catch (_) {}
})();
