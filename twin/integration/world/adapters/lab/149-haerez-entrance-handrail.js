// מעקה יד מתכתי ליד מדרגות הכניסה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-entrance-handrail), תוקן ע"י קלוד (שורות ההערה בלי // – שגיאת תחביר). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-entrance-handrail', order: 149,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const mat = new T.MeshStandardMaterial({ color: 0x9a9a96, roughness: 0.4, metalness: 0.7 }); /* משוער */
      const posts = new T.InstancedMesh(new T.CylinderGeometry(0.025, 0.025, 0.9, 12), mat, 2); /* משוער */
      const rail = new T.Mesh(new T.BoxGeometry(0.5, 0.04, 0.04), mat.clone()); /* משוער */
      const m = new T.Matrix4();
      [0.1, 0.55].forEach((dx, i) => posts.setMatrixAt(i, m.makeTranslation(X + dx, 0.45, 6.85))); /* משוער */
      rail.position.set(X + 0.325, 0.9, 6.85); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-entrance-handrail'; g.add(posts, rail);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
