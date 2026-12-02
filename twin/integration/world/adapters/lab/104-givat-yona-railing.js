// מעקה מתכת ליד מדרגות העץ בגבעת יונה – צילומים 085-096 (data/photo-analysis/photo-085-096.json).
// טיוטת qwen2.5-coder (מודל ענן, t:lab-givat-yona-railing), נבדק ע"י קלוד: כותרת משובשת תוקנה, פחות פאות לגליל. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 166555, N = 635790; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-givat-yona-railing', order: 104,
    init(world) {
      const T = THREE, m = new T.Matrix4();
      const mat = new T.MeshStandardMaterial({ color: 0x6e6e6e, roughness: 0.6, metalness: 0.4 });
      const posts = new T.InstancedMesh(new T.CylinderGeometry(0.025, 0.025, 0.9, 8), mat, 5); /* משוער */
      for (let i = 0; i < 5; i++) posts.setMatrixAt(i, m.makeTranslation(0.9, 0.45, -i * 1.2)); /* משוער */
      const rail = new T.Mesh(new T.BoxGeometry(0.04, 0.04, 4.8), mat); /* משוער */
      rail.position.set(0.9, 0.9, -2.4); /* משוער */
      g = new T.Group(); g.name = 'lab-givat-yona-railing'; g.add(posts, rail);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const mats = new Set();
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); mats.add(c.material); } });
      mats.forEach(x => x.dispose());
      g = null;
    } });
})();
