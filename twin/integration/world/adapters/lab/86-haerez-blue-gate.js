// שער הולכי רגל כחול בין שני עמודי טיח שמנת, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן), נכתב מחדש ע"י קלוד (המסגרת והמוטות היו במקום שגוי, בלי InstancedMesh).
// ראיה: צילום הלילה של אריאל (night-2026-11-30-4). כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168145, N = 632708;
  let g = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.InstancedMesh === 'function'
      && typeof T.BoxGeometry === 'function' && typeof T.CylinderGeometry === 'function'
      && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function');
  }
  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({ id: 'lab-haerez-blue-gate', order: 86,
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
          const plaster = track(new T.MeshStandardMaterial({ color: 0xefe4cc, roughness: 0.9 }));
          const blue = track(new T.MeshStandardMaterial({ color: 0x1f4fa8, metalness: 0.5, roughness: 0.5 }));
          const pillars = track(new T.InstancedMesh(track(new T.BoxGeometry(0.4, 2.0, 0.4)), plaster, 2));
          pillars.setMatrixAt(0, m.makeTranslation(-0.7, 1.0, 0));
          pillars.setMatrixAt(1, m.makeTranslation(0.7, 1.0, 0));
          // כנף: 1.0 רוחב × 1.8 גובה, תחתית 0.05 מ'
          const sides = track(new T.InstancedMesh(track(new T.BoxGeometry(0.04, 1.8, 0.04)), blue, 2));
          sides.setMatrixAt(0, m.makeTranslation(-0.48, 0.95, 0));
          sides.setMatrixAt(1, m.makeTranslation(0.48, 0.95, 0));
          const rails = track(new T.InstancedMesh(track(new T.BoxGeometry(1.0, 0.04, 0.04)), blue, 2));
          rails.setMatrixAt(0, m.makeTranslation(0, 0.07, 0));
          rails.setMatrixAt(1, m.makeTranslation(0, 1.83, 0));
          const bars = track(new T.InstancedMesh(track(new T.CylinderGeometry(0.012, 0.012, 1.72, 6)), blue, 9));
          for (let i = 0; i < 9; i++) bars.setMatrixAt(i, m.makeTranslation(-0.4 + i * 0.1, 0.95, 0));
          const inner = new T.Group(); inner.add(pillars, sides, rails, bars);
          built = new T.Group(); built.name = 'lab-haerez-blue-gate'; built.add(inner);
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
