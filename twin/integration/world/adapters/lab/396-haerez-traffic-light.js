// רמזורים בפינות הצומת (עמוד 3.2 מ', ראש 3 פנסים + פנס הולכי רגל) · הארז · כל המידות משוער.
(function () {
  'use strict';
  const E = 168100, N = 636600; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-traffic-light', order: 396,
    init(world) {
      const T = THREE;
      const poleMat = new T.MeshStandardMaterial({ color: 0xd3d3d3, roughness: 0.4, metalness: 0.2 });
      const boxMat = new T.MeshStandardMaterial({ color: 0x111111, roughness: 0.3, metalness: 0.1 });
      const cols = [0xff2200, 0xffbb00, 0x00dd55];
      const lightMats = cols.map(c => new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 0.3, roughness: 0.1 }));
      const poleGeo = new T.CylinderGeometry(0.05, 0.05, 3.2, 10);
      const boxGeo = new T.BoxGeometry(0.3, 0.9, 0.25);
      const lightGeo = new T.SphereGeometry(0.08, 12, 12);
      const pedGeo = new T.BoxGeometry(0.3, 0.6, 0.25);
      g = new T.Group(); g.name = 'lab-haerez-traffic-light';
      [0, 12].forEach(x => {
        const pole = new T.Mesh(poleGeo, poleMat); pole.position.set(x, 1.6, 0);
        const box = new T.Mesh(boxGeo, boxMat); box.position.set(x, 2.75, 0.15);
        g.add(pole, box);
        lightMats.forEach((m, i) => { const l = new T.Mesh(lightGeo, m); l.position.set(x, 3.03 - i * 0.28, 0.28); g.add(l); });
        const ped = new T.Mesh(pedGeo, boxMat); ped.position.set(x, 1.9, 0.15); g.add(ped);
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
