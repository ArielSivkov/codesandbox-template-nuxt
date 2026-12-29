// 5 אדניות בטון מרובעות עם שיח על המדרכה, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן), נכתב מחדש ע"י קלוד (10 במקום 5, כל המופעים נפלו לאותה נקודה).
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168110, N = 632716, COUNT = 5, GAP = 3;
  let g = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.InstancedMesh === 'function'
      && typeof T.BoxGeometry === 'function' && typeof T.SphereGeometry === 'function'
      && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function');
  }
  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({ id: 'lab-haerez-planters', order: 89,
      init(world) {
        free(g); g = null;
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        // כל המידות משוער
        let built = null;
        const owned = [];
        const track = o => { if (o) owned.push(o); return o; };
        try {
          const T = THREE, m = new T.Matrix4();
          const box = track(new T.InstancedMesh(track(new T.BoxGeometry(0.8, 0.5, 0.8)), track(new T.MeshStandardMaterial({ color: 0xb8b2a6, roughness: 0.95 })), COUNT));
          const soil = track(new T.InstancedMesh(track(new T.BoxGeometry(0.7, 0.02, 0.7)), track(new T.MeshStandardMaterial({ color: 0x3b2b1e, roughness: 1 })), COUNT));
          const shrubGeo = track(new T.SphereGeometry(0.35, 10, 8));
          shrubGeo.scale(1, 0.7, 1);
          const shrub = track(new T.InstancedMesh(shrubGeo, track(new T.MeshStandardMaterial({ color: 0x3f6b2a, roughness: 1 })), COUNT));
          for (let i = 0; i < COUNT; i++) {
            const x = i * GAP;
            box.setMatrixAt(i, m.makeTranslation(x, 0.25, 0));
            soil.setMatrixAt(i, m.makeTranslation(x, 0.5, 0));
            shrub.setMatrixAt(i, m.makeTranslation(x, 0.75, 0));
          }
          const inner = new T.Group(); inner.add(box, soil, shrub);
          built = new T.Group(); built.name = 'lab-haerez-planters'; built.add(inner);
          built.traverse(c => { if (c.isInstancedMesh) { c.frustumCulled = false; if (c.instanceMatrix) c.instanceMatrix.needsUpdate = true; } });
          if (placeFn) placeFn(built, E, N); else world.scene.add(built);
          g = built;
        } catch (_) {
          free(built, owned); g = null;
        }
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
      try {
        if (!root.userData) root.userData = {};
        if (!Object.isFrozen(root.userData)) root.userData.__disposed = true;
      } catch (_) {}
      try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
      try {
        if (typeof root.traverse === 'function') root.traverse(c => {
          if (!c || !c.isMesh) return;
          if (c.geometry) disp(c.geometry);
          const mats = Array.isArray(c.material) ? c.material : (c.material ? [c.material] : []);
          for (const mat of mats) disp(mat);
          if (c.isInstancedMesh && !seen.has(c)) { seen.add(c); try { if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose(); } catch (_) {} }
        });
      } catch (_) {}
    }
    if (Array.isArray(extra)) for (const x of extra) disp(x);
  }
})();
