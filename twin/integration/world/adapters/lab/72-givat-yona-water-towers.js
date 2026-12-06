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
  function free(root) {
    if (!root) return;
    if (!root.userData) root.userData = {};
    root.userData.__disposed = true;
    if (root.parent) root.parent.remove(root);
    const seen = new Set();
    root.traverse(o => {
      if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); if (typeof o.geometry.dispose === 'function') o.geometry.dispose(); }
      const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      for (const m of ms) if (m && !seen.has(m)) { seen.add(m); if (m.map && !seen.has(m.map)) { seen.add(m.map); if (typeof m.map.dispose === 'function') m.map.dispose(); } if (typeof m.dispose === 'function') m.dispose(); }
      if (o.isInstancedMesh && typeof o.dispose === 'function') o.dispose();
    });
  }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-water-towers', order: 72,
    init(world) {
      free(grp); grp = null;
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || (!hasPlace && !hasScene)) return;
      grp = build(); if (hasPlace) window.YZW_placeITM(grp, E, N); else world.scene.add(grp);
    },
    update() {}, dispose() { free(grp); grp = null; } });
})();
