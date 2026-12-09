// מתקן שקיות לכלבים: עמוד ירוק 1.2 מ' + קופסת שקיות + פח קטן תלוי · גבעת יונה · כל המידות משוער.
// טיוטת qwen2.5-coder (t:lab-givat-yona-dog-bag-dispenser-20261209h), תוקן ע"י קלוד: id/order, קופסה בראש העמוד, פח תלוי בצד.
(function () {
  'use strict';
  const E = 163598, N = 635915; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-givat-yona-dog-bag-dispenser', order: 411,
    init(world) {
      const T = THREE;
      const green = new T.MeshStandardMaterial({ color: 0x2e6b3a, roughness: 0.6, metalness: 0.3 });
      const grey = new T.MeshStandardMaterial({ color: 0x6f7377, roughness: 0.6, metalness: 0.4 });
      const pole = new T.Mesh(new T.CylinderGeometry(0.04, 0.04, 1.2, 10), green); /* משוער */
      pole.position.y = 0.6;
      const box = new T.Mesh(new T.BoxGeometry(0.22, 0.3, 0.12), green); /* משוער */
      box.position.set(0, 1.05, 0.08);
      const bin = new T.Mesh(new T.CylinderGeometry(0.14, 0.12, 0.4, 14, 1, true), grey); /* משוער */
      bin.position.set(0, 0.6, -0.18);
      g = new T.Group(); g.name = 'lab-givat-yona-dog-bag-dispenser'; g.add(pole, box, bin);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const mats = new Set();
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); mats.add(c.material); } });
      mats.forEach(m => m.dispose());
      g = null;
    } });
})();
