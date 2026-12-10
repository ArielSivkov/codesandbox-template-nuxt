// עמודי חשמל 9 מ' עם זרוע עליונה ו-3 מבודדים, 3 עמודים במרחק 35 מ' לאורך הרחוב · הארז · כל המידות משוער.
(function () {
  'use strict';
  const E = 168104, N = 636603; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-utility-poles', order: 397,
    init(world) {
      const T = THREE, m = new T.Matrix4();
      const grey = new T.MeshStandardMaterial({ color: 0x8a8d90, roughness: 0.8 });
      const ins = new T.MeshStandardMaterial({ color: 0xe8e4dc, roughness: 0.4 });
      const posts = new T.InstancedMesh(new T.CylinderGeometry(0.1, 0.14, 9, 8), grey, 3);
      const arms = new T.InstancedMesh(new T.BoxGeometry(2.4, 0.1, 0.1), grey, 3);
      const insul = new T.InstancedMesh(new T.CylinderGeometry(0.05, 0.05, 0.2, 8), ins, 9);
      for (let i = 0; i < 3; i++) {
        const x = i * 35; /* משוער */
        posts.setMatrixAt(i, m.makeTranslation(x, 4.5, 0));
        arms.setMatrixAt(i, m.makeTranslation(x, 8.6, 0));
        [[-1.1, 8.75], [0, 9.1], [1.1, 8.75]].forEach(([dx, y], k) => insul.setMatrixAt(i * 3 + k, m.makeTranslation(x + dx, y, 0)));
      }
      g = new T.Group(); g.name = 'lab-haerez-utility-poles'; g.add(posts, arms, insul);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const mats = new Set();
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); mats.add(c.material); } });
      mats.forEach(x => x.dispose());
      g = null;
    } });
})();
