// 10 עמודוני מדרכה צהובים מפלסטיק ברחוב הארז – טיוטת qwen2.5-coder (מודל ענן), תוקנה ע"י קלוד (dispose, גובה הפס).
// ראיה: עמודונים צהובים בסריקת ההליכה (scan-2026-11-23-17-15). כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168120, N = 632720, COUNT = 10, GAP = 1.5;
  let g = null;
  YZW.register({ id: 'lab-haerez-bollards', order: 85,
    init(world) {
      if (g) this.dispose();
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      if (!hasPlace && (!world || !world.scene || typeof world.scene.add !== 'function')) return;
      // כל המידות משוער
      const T = THREE, m = new T.Matrix4();
      const posts = new T.InstancedMesh(new T.CylinderGeometry(0.06, 0.06, 0.9, 12), new T.MeshStandardMaterial({ color: 0xf2c200, roughness: 0.6 }), COUNT);
      const bands = new T.InstancedMesh(new T.CylinderGeometry(0.062, 0.062, 0.08, 12), new T.MeshStandardMaterial({ color: 0x111111, roughness: 0.6 }), COUNT);
      for (let i = 0; i < COUNT; i++) {
        posts.setMatrixAt(i, m.makeTranslation(i * GAP, 0.45, 0));
        bands.setMatrixAt(i, m.makeTranslation(i * GAP, 0.75, 0));
      }
      const inner = new T.Group(); inner.add(posts, bands);
      g = new T.Group(); g.name = 'lab-haerez-bollards'; g.add(inner);
      g.traverse(c => { if (c.isInstancedMesh) c.frustumCulled = false; });
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const gs = new Set(), ms = new Set();
      g.traverse(c => { if (c.isMesh) { if (c.geometry) gs.add(c.geometry); if (c.material) ms.add(c.material); if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose(); } });
      gs.forEach(x => x.dispose && x.dispose());
      ms.forEach(x => x.dispose && x.dispose());
      g = null;
    } });
})();
