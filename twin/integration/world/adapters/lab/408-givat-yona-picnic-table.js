// 2 שולחנות פיקניק עץ עם ספסלים מחוברים (שולחן 1.8×0.8 מ' בגובה 0.75) · גבעת יונה · כל המידות משוער.
// טיוטת qwen2.5-coder (t:lab-givat-yona-picnic-table-20261209h), נכתב מחדש ע"י קלוד: גובה שולחן 0.75 (היה 0.375), ספסלים, InstancedMesh.
(function () {
  'use strict';
  const E = 163590, N = 635890; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-givat-yona-picnic-table', order: 408,
    init(world) {
      const T = THREE, m = new T.Matrix4(), q = new T.Quaternion(), one = new T.Vector3(1, 1, 1), p = new T.Vector3();
      const wood = new T.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.8 });
      const top = new T.InstancedMesh(new T.BoxGeometry(1.8, 0.05, 0.8), wood, 2);      /* משוער */
      const bench = new T.InstancedMesh(new T.BoxGeometry(1.8, 0.04, 0.28), wood, 4);   /* משוער */
      const leg = new T.InstancedMesh(new T.BoxGeometry(0.08, 0.725, 0.08), wood, 8);
      const blg = new T.InstancedMesh(new T.BoxGeometry(0.08, 0.43, 0.08), wood, 8);
      const set = (im, i, x, y, z) => im.setMatrixAt(i, m.compose(p.set(x, y, z), q, one));
      [-2, 2].forEach((ox, t) => {
        set(top, t, ox, 0.725, 0);
        [-0.6, 0.6].forEach((oz, b) => set(bench, t * 2 + b, ox, 0.43, oz));
        [-0.75, 0.75].forEach((lx, a) => [-0.3, 0.3].forEach((lz, c) => {
          set(leg, t * 4 + a * 2 + c, ox + lx, 0.3625, lz);
          set(blg, t * 4 + a * 2 + c, ox + lx, 0.215, lz < 0 ? -0.6 : 0.6);
        }));
      });
      g = new T.Group(); g.name = 'lab-givat-yona-picnic-table'; g.add(top, bench, leg, blg);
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
