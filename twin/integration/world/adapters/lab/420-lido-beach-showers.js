// מקלחות חוף · טיילת הלידו · 2 עמודי נירוסטה 2.3 מ' במרווח 3 מ', זרוע 0.3 עם ראש מקלחת, משטח עץ 1×1 מ'. כל המידות והמיקום משוער.
// טיוטת qwen2.5-coder (t:lab-lido-beach-showers-20261210b), תוקן ע"י קלוד (חומר נירוסטה, משטח שוכב, זרוע אופקית).
(function () {
  'use strict';
  const E = 164285, N = 636585; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-lido-beach-showers', order: 420,
    init(world) {
      const T = THREE;
      const steel = new T.MeshStandardMaterial({ color: 0xc4c8cc, roughness: 0.3, metalness: 0.85 });
      const wood = new T.MeshStandardMaterial({ color: 0x8b6a4a, roughness: 0.9 });
      const poleGeo = new T.CylinderGeometry(0.05, 0.05, 2.3, 12);
      const armGeo = new T.CylinderGeometry(0.02, 0.02, 0.3, 8);
      const headGeo = new T.CylinderGeometry(0.08, 0.05, 0.04, 16);
      const baseGeo = new T.BoxGeometry(1, 0.05, 1);
      g = new T.Group(); g.name = 'lab-lido-beach-showers';
      [-1.5, 1.5].forEach(x => {
        const base = new T.Mesh(baseGeo, wood); base.position.set(x, 0.025, 0);
        const pole = new T.Mesh(poleGeo, steel); pole.position.set(x, 1.2, 0);
        const arm = new T.Mesh(armGeo, steel); arm.rotation.x = Math.PI / 2; arm.position.set(x, 2.3, 0.15);
        const head = new T.Mesh(headGeo, steel); head.position.set(x, 2.27, 0.3);
        g.add(base, pole, arm, head);
      });
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const geos = new Set(), mats = new Set();
      g.traverse(c => { if (c.isMesh) { geos.add(c.geometry); mats.add(c.material); } });
      geos.forEach(o => o.dispose()); mats.forEach(m => m.dispose());
      g = null;
    } });
})();
