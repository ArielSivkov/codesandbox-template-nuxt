// שני מגדלי מים בגבעת יונה – טיוטת qwen2.5-coder (מודל ענן), תוקנה ונבדקה ע"י קלוד
(function () {
  'use strict';
  const R = 5, D = 6, H_EST = 14; // גובה משוער – לא נמדד
  const BAND = 1.4, E = 166590, N = 635810;
  function build() {
    const T = THREE, g = new T.Group(); g.name = 'lab-water-towers';
    const mC = new T.MeshStandardMaterial({ color: 0xd9cfb8, roughness: 0.9, metalness: 0 });
    const mB = new T.MeshStandardMaterial({ color: 0xa99b85, roughness: 0.9, metalness: 0 });
    const body = new T.CylinderGeometry(R, R, H_EST - BAND, 32); body.translate(0, (H_EST - BAND) / 2, 0);
    const band = new T.CylinderGeometry(R + 0.05, R + 0.05, BAND, 32); band.translate(0, H_EST - BAND / 2, 0);
    // המפרט: "6 מ' זה מזה" – מרווח בין הקירות; מרכזים 2R+D
    for (const x of [-(R + D / 2), R + D / 2]) {
      const a = new T.Mesh(body, mC), b = new T.Mesh(band, mB);
      a.position.x = b.position.x = x; a.castShadow = b.castShadow = true; a.receiveShadow = true; g.add(a, b);
    }
    return g;
  }
  let grp = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.Mesh === 'function'
      && typeof T.CylinderGeometry === 'function' && typeof T.MeshStandardMaterial === 'function');
  }
  function free(root) {
    if (!root) return;
    try {
      if (!root.userData) root.userData = {};
      if (!Object.isFrozen(root.userData)) root.userData.__disposed = true;
    } catch (_) {}
    try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
    const seen = new Set();
    try {
      if (typeof root.traverse === 'function') root.traverse(o => {
        if (!o) return;
        if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); try { if (typeof o.geometry.dispose === 'function') o.geometry.dispose(); } catch (_) {} }
        const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        for (const m of ms) if (m && !seen.has(m)) {
          seen.add(m);
          if (m.map && !seen.has(m.map)) { seen.add(m.map); try { if (typeof m.map.dispose === 'function') m.map.dispose(); } catch (_) {} }
          try { if (typeof m.dispose === 'function') m.dispose(); } catch (_) {}
        }
        if (o.isInstancedMesh && typeof o.dispose === 'function') try { o.dispose(); } catch (_) {}
      });
    } catch (_) {}
  }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-water-towers', order: 72,
    init(world) {
      free(grp); grp = null;
      const placeFn = getPlaceFn();
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
      let built = null;
      try {
        built = build();
        if (placeFn) placeFn(built, E, N); else world.scene.add(built);
        grp = built;
      } catch (_) {
        free(built); grp = null;
      }
    },
    update() {}, dispose() { free(grp); grp = null; } });
})();
