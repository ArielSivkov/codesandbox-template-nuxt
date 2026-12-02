// מדרכה ואבני שפה לאורך רחוב הארז – צילומי לילה night-2026-11-30-1 עד 3.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-sidewalk), נבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-sidewalk', order: 103,
    init(world) {
      const T = THREE, m = new T.Matrix4();
      const slab = new T.Mesh(new T.BoxGeometry(2.5, 0.12, 60), new T.MeshStandardMaterial({ color: 0x9e9a92, roughness: 0.95 })); /* משוער */
      slab.position.y = 0.06; /* משוער */
      const curbs = new T.InstancedMesh(new T.BoxGeometry(0.15, 0.15, 60), new T.MeshStandardMaterial({ color: 0xc8c4bc, roughness: 0.95 }), 2); /* משוער */
      curbs.setMatrixAt(0, m.makeTranslation(-1.3, 0.075, 0)); /* משוער */
      curbs.setMatrixAt(1, m.makeTranslation(1.3, 0.075, 0)); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-sidewalk'; g.add(slab, curbs);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
