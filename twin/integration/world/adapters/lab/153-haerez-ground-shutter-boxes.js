// ארגזי תריס מעל שני חלונות הקרקע (133) ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-ground-shutter-boxes), תוקן ע"י קלוד (הארגזים ריחפו 9 סמ מהקיר – הוצמדו). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-ground-shutter-boxes', order: 153,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const boxes = new T.InstancedMesh(new T.BoxGeometry(0.18, 0.2, 1.0), new T.MeshStandardMaterial({ color: 0xdedbd2, roughness: 0.7, metalness: 0.1 }), 2); /* משוער */
      const m = new T.Matrix4();
      [10.5, 12.5].forEach((z, i) => boxes.setMatrixAt(i, m.makeTranslation(X + 0.09, 2.3, z))); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-ground-shutter-boxes'; g.add(boxes);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
