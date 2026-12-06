// עמודי מחסום בטיילת הלידו – טיוטת qwen2.5-coder (מודל ענן), נבדקה ותוקנה ע"י קלוד
(function () {
  'use strict';
  const COUNT = 24, GAP = 1.6, R = 0.12, H = 0.8, CAP = 0.05; // מרווח 1.6 משוער
  const E = 166420, N = 636150;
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
  YZW.register({ id: 'lab-promenade-bollards', order: 75,
    init(world) {
      free(grp); grp = null;
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || (!hasPlace && !hasScene)) return;
      const T = THREE, g = new T.Group(); g.name = 'lab-promenade-bollards'; grp = g;
      const body = new T.CylinderGeometry(R, R, H, 12); body.translate(0, H / 2, 0);
      const cap = new T.CylinderGeometry(R * 0.85, R, CAP, 12); cap.translate(0, H + CAP / 2, 0);
      const mB = new T.MeshStandardMaterial({ color: 0xc8c4bc, roughness: 0.9 });
      const mC = new T.MeshStandardMaterial({ color: 0x5a5852, roughness: 0.8 });
      const a = new T.InstancedMesh(body, mB, COUNT), b = new T.InstancedMesh(cap, mC, COUNT), m = new T.Matrix4();
      const x0 = -(COUNT - 1) * GAP / 2;
      for (let i = 0; i < COUNT; i++) { m.makeTranslation(x0 + i * GAP, 0, 0); a.setMatrixAt(i, m); b.setMatrixAt(i, m); }
      a.castShadow = b.castShadow = true; a.receiveShadow = true; a.frustumCulled = b.frustumCulled = false;
      if (a.instanceMatrix) a.instanceMatrix.needsUpdate = true;
      if (b.instanceMatrix) b.instanceMatrix.needsUpdate = true;
      g.add(a, b);
      if (hasPlace) window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    update() {}, dispose() { free(grp); grp = null; } });
})();
