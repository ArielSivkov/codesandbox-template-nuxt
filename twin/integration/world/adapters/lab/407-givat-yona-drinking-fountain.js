// ברזיית שתייה ציבורית: עמוד נירוסטה 0.9 מ' + קערה עגולה + ברז · גבעת יונה ליד הספסלים · כל המידות משוער.
// טיוטת qwen2.5-coder (t:lab-givat-yona-drinking-fountain-20261209h), תוקן ע"י קלוד: ברז נמוך (היה 1.5 מ'), נירוסטה, id/order.
(function () {
  'use strict';
  const E = 163610, N = 635905; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-givat-yona-drinking-fountain', order: 407,
    init(world) {
      const T = THREE;
      const steel = new T.MeshStandardMaterial({ color: 0xb8bcc0, roughness: 0.35, metalness: 0.8 });
      const pole = new T.Mesh(new T.CylinderGeometry(0.06, 0.07, 0.9, 12), steel); /* משוער */
      pole.position.y = 0.45;
      const bowl = new T.Mesh(new T.CylinderGeometry(0.2, 0.12, 0.08, 20), steel); /* משוער */
      bowl.position.y = 0.94;
      const spout = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 0.08, 8), steel);
      spout.position.set(0, 1.0, -0.1);
      g = new T.Group(); g.name = 'lab-givat-yona-drinking-fountain'; g.add(pole, bowl, spout);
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
