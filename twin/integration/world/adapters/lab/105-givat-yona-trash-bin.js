// פח אשפה ירוק ליד הפרגולה בגבעת יונה – צילומים 085-096.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-givat-yona-trash-bin), נבדק ע"י קלוד: כותרת משובשת תוקנה. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 166562, N = 635798; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-givat-yona-trash-bin', order: 105,
    init(world) {
      const T = THREE;
      const bin = new T.Mesh(new T.CylinderGeometry(0.3, 0.3, 0.9, 16), new T.MeshStandardMaterial({ color: 0x2f5d3a, roughness: 0.8 })); /* משוער */
      bin.position.y = 0.45; /* משוער */
      const lid = new T.Mesh(new T.CylinderGeometry(0.32, 0.32, 0.05, 16), new T.MeshStandardMaterial({ color: 0x24482d, roughness: 0.8 })); /* משוער */
      lid.position.y = 0.925; /* משוער */
      const post = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 1.0, 8), new T.MeshStandardMaterial({ color: 0x555555, roughness: 0.9 })); /* משוער */
      post.position.set(0.4, 0.5, 0); /* משוער */
      g = new T.Group(); g.name = 'lab-givat-yona-trash-bin'; g.add(bin, lid, post);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
