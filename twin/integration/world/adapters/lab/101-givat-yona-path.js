// שביל אספלט בגבעת יונה – צילומים 085-096 (data/photo-analysis/photo-085-096.json, צבע #786C3B).
// טיוטת qwen2.5-coder (מודל ענן, t:lab-givat-yona-path), נבדק ע"י קלוד: כותרת משובשת תוקנה. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 166560, N = 635780; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-givat-yona-path', order: 101,
    init(world) {
      const T = THREE, m = new T.Matrix4();
      const pathMaterial = new T.MeshStandardMaterial({ color: 0x786c3b, roughness: 0.95 });
      const path = new T.Mesh(new T.BoxGeometry(2.0, 0.03, 30), pathMaterial); /* משוער */
      path.position.y = 0.015; /* משוער */
      const edgeMaterial = new T.MeshStandardMaterial({ color: 0xb5b0a6, roughness: 0.9 });
      const edges = new T.InstancedMesh(new T.BoxGeometry(0.1, 0.08, 30), edgeMaterial, 2); /* משוער */
      edges.setMatrixAt(0, m.makeTranslation(-1.05, 0.04, 0)); /* משוער */
      edges.setMatrixAt(1, m.makeTranslation(1.05, 0.04, 0)); /* משוער */
      g = new T.Group(); g.name = 'lab-givat-yona-path'; g.add(path, edges);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
