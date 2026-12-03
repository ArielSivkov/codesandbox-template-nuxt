// שני מזגנים חיצוניים (מעבים) על מדפים בחזית בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-ac-units), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-ac-units', order: 121,
    init(world) {
      const T = THREE, X = -6.0, ZS = [-4, -1], YB = 2.6; /* משוער – YB = ראש המדף */
      const units = new T.InstancedMesh(new T.BoxGeometry(0.28, 0.55, 0.8), new T.MeshStandardMaterial({ color: 0xe6e4dc, roughness: 0.6, metalness: 0.05 }), 2); /* משוער – העומק 0.28 לאורך x, מול החזית */
      const brackets = new T.InstancedMesh(new T.BoxGeometry(0.35, 0.04, 0.8), new T.MeshStandardMaterial({ color: 0x4a4a4a, roughness: 0.6, metalness: 0.4 }), 2); /* משוער */
      const m = new T.Matrix4();
      ZS.forEach((z, i) => {
        brackets.setMatrixAt(i, m.makeTranslation(X + 0.175, YB - 0.02, z)); /* משוער – המדף בולט מהקיר לכיוון +x */
        units.setMatrixAt(i, m.makeTranslation(X + 0.175, YB + 0.275, z)); /* משוער – על המדף */
      });
      g = new T.Group(); g.name = 'lab-haerez-ac-units'; g.add(brackets, units);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
