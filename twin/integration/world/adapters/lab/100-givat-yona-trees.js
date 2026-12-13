// שלושה עצים ליד הפרגולה בגבעת יונה – נראים ב-6 מתוך 12 הצילומים 085-096 (data/photo-analysis/photo-085-096.json, עלווה #228B22).
// טיוטת qwen2.5-coder (מודל ענן, t:lab-givat-yona-trees), נבדק ע"י קלוד: כותרת משובשת תוקנה, גוון אקראי הוחלף בגוון קבוע. מין, מידות ומיקום משוער.
(function () {
  'use strict';
  const E = 166560, N = 635800; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-givat-yona-trees', order: 100,
    init(world) {
      const T = THREE, m = new T.Matrix4();
      const xs = [-8, 0, 9]; /* משוער */
      const shades = [0x228b22, 0x2e8b3a, 0x1f7a1f];
      const trunkMat = new T.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.8 });
      const canopyMat = new T.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
      const trunkGeo = new T.CylinderGeometry(0.18, 0.18, 2.8, 10); trunkGeo.translate(0, 1.4, 0); /* משוער */
      const canopyGeo = new T.SphereGeometry(2.2, 14, 10); canopyGeo.translate(0, 4, 0); /* משוער */
      const trunks = new T.InstancedMesh(trunkGeo, trunkMat, 3);
      const canopies = new T.InstancedMesh(canopyGeo, canopyMat, 3);
      const c = new T.Color();
      xs.forEach((x, i) => {
        trunks.setMatrixAt(i, m.makeTranslation(x, 0, 6)); /* משוער */
        canopies.setMatrixAt(i, m.makeTranslation(x, 0, 6));
        canopies.setColorAt(i, c.setHex(shades[i]));
      });
      g = new T.Group(); g.name = 'lab-givat-yona-trees'; g.add(trunks, canopies);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
