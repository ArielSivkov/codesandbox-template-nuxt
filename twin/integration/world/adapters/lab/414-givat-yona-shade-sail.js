// מפרש צל משולש בד בז' על 3 עמודים · גבעת יונה · כל המידות משוער.
(function () {
  'use strict';
  const E = 163595, N = 635895; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-givat-yona-shade-sail', order: 414,
    init(world) {
      const T = THREE;
      const brown = new T.MeshStandardMaterial({ color: 0x5a3e2b, roughness: 0.6, metalness: 0.4 });
      const height = 3.5, side = 5; /* משוער */
      const postGeo = new T.CylinderGeometry(0.035, 0.035, height, 10);
      const r = side / Math.sqrt(3);
      g = new T.Group(); g.name = 'lab-givat-yona-shade-sail';
      [0, 1, 2].forEach(k => { const a = k * 2 * Math.PI / 3; const p = new T.Mesh(postGeo, brown); p.position.set(r * Math.sin(a), height / 2, r * Math.cos(a)); g.add(p); });
      const sail = new T.Mesh(new T.CylinderGeometry(r, r, 0.02, 3), new T.MeshStandardMaterial({ color: 0xefe9da, side: T.DoubleSide, roughness: 0.7 }));
      sail.position.y = height - 0.25;
      g.add(sail);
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
