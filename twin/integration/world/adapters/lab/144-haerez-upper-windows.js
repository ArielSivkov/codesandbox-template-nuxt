// ארבעה חלונות בקומה השנייה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-upper-windows), אושר כמו שהוא. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-upper-windows', order: 144,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const ZS = [8.0, 10.5, 12.5, 15.0], Y = 4.6; /* משוער */
      const frames = new T.InstancedMesh(new T.BoxGeometry(0.06, 1.2, 1.0), new T.MeshStandardMaterial({ color: 0xeeeeee, roughness: 0.5, metalness: 0.3 }), 4); /* משוער */
      const glass = new T.InstancedMesh(new T.BoxGeometry(0.02, 1.1, 0.9), new T.MeshStandardMaterial({ color: 0x3a4a55, roughness: 0.1, metalness: 0.3 }), 4); /* משוער */
      const m = new T.Matrix4();
      ZS.forEach((z, i) => {
        frames.setMatrixAt(i, m.makeTranslation(X + 0.03, Y, z));
        glass.setMatrixAt(i, m.makeTranslation(X + 0.07, Y, z));
      });
      g = new T.Group(); g.name = 'lab-haerez-upper-windows'; g.add(frames, glass);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
