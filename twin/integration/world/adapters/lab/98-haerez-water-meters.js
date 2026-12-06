// גומחת מוני מים בקיר עם 4 מונים כחולים, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-water-meters), נבדק ע"י קלוד; נכתב מחדש: T.Quaternion.Euler לא קיים (קריסה) והגומחה שקעה מתחת לקרקע.
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168133, N = 632711;
  let g = null;
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-haerez-water-meters', order: 98,
    init(world) {
      if (g) this.dispose();
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || (!hasPlace && !hasScene)) return;
      // כל המידות משוער
      const T = THREE, m = new T.Matrix4();
      const niche = new T.Mesh(new T.BoxGeometry(1.6, 0.9, 0.35), new T.MeshStandardMaterial({ color: 0xb9b4aa, roughness: 0.9 }));
      niche.position.y = 0.45;
      const meters = new T.InstancedMesh(new T.CylinderGeometry(0.07, 0.07, 0.1, 16), new T.MeshStandardMaterial({ color: 0x2f5fa8, roughness: 0.5 }), 4);
      const rot = new T.Matrix4().makeRotationX(Math.PI / 2);
      [-0.5, -0.17, 0.17, 0.5].forEach((x, i) => meters.setMatrixAt(i, m.makeTranslation(x, 0.5, 0.2).multiply(rot)));
      g = new T.Group(); g.name = 'lab-haerez-water-meters'; g.add(niche, meters);
      g.traverse(c => { if (c.isInstancedMesh) { c.frustumCulled = false; if (c.instanceMatrix) c.instanceMatrix.needsUpdate = true; } });
      if (hasPlace) window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (!g.userData) g.userData = {};
      g.userData.__disposed = true;
      if (g.parent) g.parent.remove(g);
      const gs = new Set(), ms = new Set(), ts = new Set();
      g.traverse(c => {
        if (c.isMesh) {
          if (c.geometry) gs.add(c.geometry);
          const mats = Array.isArray(c.material) ? c.material : (c.material ? [c.material] : []);
          for (const mat of mats) if (mat) { ms.add(mat); if (mat.map) ts.add(mat.map); }
        }
        if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose();
      });
      gs.forEach(x => x.dispose && x.dispose());
      ts.forEach(x => x.dispose && x.dispose());
      ms.forEach(x => x.dispose && x.dispose());
      g = null;
    } });
})();
