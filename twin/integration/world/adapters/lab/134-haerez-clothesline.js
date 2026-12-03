// מתקן תליית כביסה מתחת לחלון בחזית בניין ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-clothesline), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-clothesline', order: 134,
    init(world) {
      const T = THREE, X = -6.0, ZS = [-10.6, -9.4], YA = 2.85; /* משוער – YA = מרכז הזרועות */
      const arms = new T.InstancedMesh(new T.BoxGeometry(0.6, 0.03, 0.03), new T.MeshStandardMaterial({ color: 0x8a8a8a, roughness: 0.6, metalness: 0.4 }), 2); /* משוער */
      const lines = new T.InstancedMesh(new T.BoxGeometry(0.01, 0.01, 1.2), new T.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.7, metalness: 0 }), 3); /* משוער */
      const m = new T.Matrix4();
      ZS.forEach((z, i) => arms.setMatrixAt(i, m.makeTranslation(X + 0.3, YA, z))); /* משוער – בולטות מהקיר לכיוון +x */
      [0.15, 0.3, 0.45].forEach((dx, i) => lines.setMatrixAt(i, m.makeTranslation(X + dx, YA + 0.015 + 0.005, -10.0))); /* משוער – החבלים על הזרועות */
      g = new T.Group(); g.name = 'lab-haerez-clothesline'; g.add(arms, lines);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
