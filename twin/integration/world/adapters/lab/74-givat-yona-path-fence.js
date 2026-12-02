// גדר מתכת אפורה לאורך השביל בגבעת יונה – גדר נראית ב-6 מתוך 12 צילומים (085–096, data/photo-analysis/photo-085-096.json).
// טיוטת qwen2.5-coder (מודל ענן, t:lab-givat-yona-path-fence), נבדק ע"י קלוד. מיקום ומידות משוער – אין GPS בצילומים.
(function () {
  'use strict';
  const E = 166560, N = 635770; // משוער, 20 מ' דרומית לפרגולה (lab/71)
  let g = null;
  YZW.register({ id: 'lab-givat-yona-path-fence', order: 74,
    init(world) {
      const T = THREE, m = new T.Matrix4();
      const mat = new T.MeshStandardMaterial({ color: 0x808080, metalness: 0.6, roughness: 0.5 });
      const posts = new T.InstancedMesh(new T.BoxGeometry(0.06, 1.1, 0.06), mat, 7); // משוער
      for (let i = 0; i < 7; i++) posts.setMatrixAt(i, m.makeTranslation(-6 + i * 2, 0.55, 0));
      const rails = new T.InstancedMesh(new T.BoxGeometry(12, 0.04, 0.04), mat, 2); // משוער
      rails.setMatrixAt(0, m.makeTranslation(0, 0.5, 0));
      rails.setMatrixAt(1, m.makeTranslation(0, 1.05, 0));
      g = new T.Group(); g.name = 'lab-givat-yona-path-fence'; g.add(posts, rails);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const seen = new Set();
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); if (!seen.has(c.material)) { seen.add(c.material); c.material.dispose(); } } });
      g = null;
    } });
})();
