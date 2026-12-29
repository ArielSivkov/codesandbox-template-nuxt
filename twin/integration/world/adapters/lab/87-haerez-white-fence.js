// גדר מוטות לבנה 12 מ' על קיר נמוך שמנת, רחוב הארז (ממשיכה מהשער הכחול) – טיוטת qwen2.5-coder (מודל ענן), תוקנה ע"י קלוד (הקיר והמוטות לא היו מיושרים, dispose לא שחרר).
// ראיה: צילום הלילה של אריאל (night-2026-11-30-4). כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168146, N = 632708, L = 12;
  let g = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.Mesh === 'function' && typeof T.InstancedMesh === 'function'
      && typeof T.BoxGeometry === 'function' && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function');
  }
  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({ id: 'lab-haerez-white-fence', order: 87,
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
          const cream = track(new T.MeshStandardMaterial({ color: 0xefe4cc, roughness: 0.9 }));
          const white = track(new T.MeshStandardMaterial({ color: 0xf2f2f2, metalness: 0.4, roughness: 0.5 }));
          const wall = new T.Mesh(track(new T.BoxGeometry(L, 0.4, 0.25)), cream); wall.position.set(L / 2, 0.2, 0);
          const rail = new T.Mesh(track(new T.BoxGeometry(L, 0.04, 0.04)), white); rail.position.set(L / 2, 1.4, 0);
          const bars = track(new T.InstancedMesh(track(new T.BoxGeometry(0.02, 1.0, 0.02)), white, 120));
          for (let i = 0; i < 120; i++) bars.setMatrixAt(i, m.makeTranslation(0.05 + i * 0.1, 0.9, 0));
          const posts = track(new T.InstancedMesh(track(new T.BoxGeometry(0.06, 1.0, 0.06)), white, 7));
          for (let i = 0; i < 7; i++) posts.setMatrixAt(i, m.makeTranslation(Math.min(i * 2, L - 0.03) + (i === 0 ? 0.03 : 0), 0.9, 0));
          const inner = new T.Group(); inner.add(wall, rail, bars, posts);
          built = new T.Group(); built.name = 'lab-haerez-white-fence'; built.add(inner);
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
