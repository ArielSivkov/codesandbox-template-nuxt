// ארגזי תריס מעל ארבעת חלונות הקומה השנייה (144) ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-upper-shutter-boxes), תוקן ע"י קלוד (אוחד למבנה הקבוע, Group; תחתית הארגז על ראש החלון). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-upper-shutter-boxes', order: 152,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const boxes = new T.InstancedMesh(new T.BoxGeometry(0.18, 0.2, 1.0), new T.MeshStandardMaterial({ color: 0xdedbd2, roughness: 0.7, metalness: 0.1 }), 4); /* משוער */
      const m = new T.Matrix4();
      [8.0, 10.5, 12.5, 15.0].forEach((z, i) => boxes.setMatrixAt(i, m.makeTranslation(X + 0.09, 5.3, z))); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-upper-shutter-boxes'; g.add(boxes);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
