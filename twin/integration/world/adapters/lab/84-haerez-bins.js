// 4 פחי אשפה ירוקים עירוניים ליד השער ברחוב הארז – טיוטת qwen2.5-coder (מודל ענן), תוקנה ע"י קלוד (גלגלים, InstancedMesh).
// ראיה: פח ירוק בצילום הלילה של אריאל (night-2026-11-30-4). כל המידות משוער · המיקום משוער (ליד השער, לא נמדד).
(function () {
  'use strict';
  const E = 168140, N = 632705, COUNT = 4, GAP = 0.8;
  let g = null;
  function getPlaceFn() { try { return (typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function') ? window.YZW_placeITM : null; } catch (_) { return null; } }
  function hasThree(T) { return !!(T && typeof T.Group === 'function' && typeof T.InstancedMesh === 'function' && typeof T.BoxGeometry === 'function' && typeof T.CylinderGeometry === 'function' && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function'); }
  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({ id: 'lab-haerez-bins', order: 84,
      init(world) {
        free(g); g = null;
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE)) return;
        // כל המידות משוער
        const owned = [];
        const track = o => { if (o) owned.push(o); return o; };
        let built = null;
        try {
          const T = THREE;
          built = new T.Group(); built.name = 'lab-haerez-bins';
          const m = new T.Matrix4();
          const body = track(new T.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.8 }));
          const lid = track(new T.MeshStandardMaterial({ color: 0x24532d, roughness: 0.8 }));
          const black = track(new T.MeshStandardMaterial({ color: 0x111111, roughness: 0.9 }));
          const bodies = track(new T.InstancedMesh(track(new T.BoxGeometry(0.6, 1.0, 0.7)), body, COUNT));
          const lids = track(new T.InstancedMesh(track(new T.BoxGeometry(0.64, 0.05, 0.74)), lid, COUNT));
          const wheelGeo = track(new T.CylinderGeometry(0.1, 0.1, 0.06, 12));
          wheelGeo.rotateZ(Math.PI / 2);
          const wheels = track(new T.InstancedMesh(wheelGeo, black, COUNT * 2));
          for (let i = 0; i < COUNT; i++) {
            const x = i * GAP;
            bodies.setMatrixAt(i, m.makeTranslation(x, 0.5, 0));
            lids.setMatrixAt(i, m.makeTranslation(x, 1.025, 0));
            wheels.setMatrixAt(i * 2, m.makeTranslation(x - 0.25, 0.1, -0.3));
            wheels.setMatrixAt(i * 2 + 1, m.makeTranslation(x + 0.25, 0.1, -0.3));
          }
          const inner = new T.Group(); inner.add(bodies, lids, wheels);
          built.add(inner);
          built.traverse(c => { if (c && c.isInstancedMesh) { c.frustumCulled = false; if (c.instanceMatrix) c.instanceMatrix.needsUpdate = true; } });
          if (placeFn) placeFn(built, E, N); else if (hasScene) world.scene.add(built);
          g = built;
        } catch (_) { free(built, owned); g = null; }
      },
      dispose() { free(g); g = null; } });
  } catch (_) {}
  function free(root, extra) {
    const seen = new Set();
    const disp = o => {
      if (!o || seen.has(o)) return;
      seen.add(o);
      if (o.map && !seen.has(o.map)) { seen.add(o.map); try { if (typeof o.map.dispose === 'function') o.map.dispose(); } catch (_) {} }
      try { if (typeof o.dispose === 'function') o.dispose(); } catch (_) {}
    };
    if (root) {
      try { if (!root.userData) root.userData = {}; root.userData.__disposed = true; } catch (_) {}
      try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
      if (typeof root.traverse === 'function') {
        try {
          root.traverse(c => {
            if (!c) return;
            if (c.isMesh || c.isInstancedMesh) {
              if (c.geometry) disp(c.geometry);
              const mats = Array.isArray(c.material) ? c.material : (c.material ? [c.material] : []);
              for (const m of mats) disp(m);
            }
            if (c.isInstancedMesh) disp(c);
          });
        } catch (_) {}
      }
    }
    if (Array.isArray(extra)) for (const x of extra) disp(x);
  }
})();
