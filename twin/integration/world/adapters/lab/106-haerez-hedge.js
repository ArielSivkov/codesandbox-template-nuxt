// גדר חיה נמוכה וגזומה מול הבניינים ברחוב הארז – צילום לילה night-2026-11-30-2.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-hedge), נבדק ע"י קלוד: כותרת משובשת תוקנה. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168100, N = 632705; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-hedge', order: 106,
    init(world) {
      const T = THREE, m = new T.Matrix4(), c = new T.Color();
      const hedge = new T.InstancedMesh(new T.BoxGeometry(2.0, 0.8, 0.7), new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95 }), 6); /* משוער */
      const shades = [0x2d5a27, 0x33652b, 0x285022];
      for (let i = 0; i < 6; i++) {
        hedge.setMatrixAt(i, m.makeTranslation(-3, 0.4, i * 2.1)); /* משוער */
        hedge.setColorAt(i, c.setHex(shades[i % 3]));
      }
      g = new T.Group(); g.name = 'lab-haerez-hedge'; g.add(hedge);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
