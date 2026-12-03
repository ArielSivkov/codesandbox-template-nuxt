// סורגים לבנים על שני חלונות הקרקע (lab/133) בחזית בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-window-bars), נכתב מחדש ע"י קלוד (הסורגים פוזרו בניצב לקיר וחרגו ממספר המופעים). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-window-bars', order: 136,
    init(world) {
      const T = THREE, X = -6.0, ZS = [10.5, 12.5], YC = 1.6, BX = X + 0.12; /* משוער – לפני הזכוכית של lab/133 */
      const mat = new T.MeshStandardMaterial({ color: 0xe8e8e8, roughness: 0.4, metalness: 0.5 });
      const vert = new T.InstancedMesh(new T.CylinderGeometry(0.01, 0.01, 1.2, 8), mat, 10); /* משוער */
      const hor = new T.InstancedMesh(new T.BoxGeometry(0.02, 0.02, 1.0), mat, 4); /* משוער */
      const m = new T.Matrix4();
      ZS.forEach((z, w) => {
        [-0.4, -0.2, 0, 0.2, 0.4].forEach((dz, i) => vert.setMatrixAt(w * 5 + i, m.makeTranslation(BX, YC, z + dz)));
        hor.setMatrixAt(w * 2, m.makeTranslation(BX, YC - 0.5, z));
        hor.setMatrixAt(w * 2 + 1, m.makeTranslation(BX, YC + 0.5, z));
      });
      g = new T.Group(); g.name = 'lab-haerez-window-bars'; g.add(vert, hor);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
