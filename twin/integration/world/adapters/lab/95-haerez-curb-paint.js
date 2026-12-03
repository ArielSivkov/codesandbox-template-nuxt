// אבן שפה צבועה אדום-לבן (12 מ'), רחוב הארז – טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-curb-paint), נבדק ע"י קלוד (תוקנה הערה משובשת).
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168120, N = 632712;
  let g = null;
  YZW.register({ id: 'lab-haerez-curb-paint', order: 95,
    init(world) {
      if (g) this.dispose();
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      if (!hasPlace && (!world || !world.scene || typeof world.scene.add !== 'function')) return;
      // כל המידות משוער
      const T = THREE, m = new T.Matrix4();
      const geo = new T.BoxGeometry(1.0, 0.15, 0.2);
      const red = new T.InstancedMesh(geo, new T.MeshStandardMaterial({ color: 0xb8312f, roughness: 0.8 }), 6);
      const white = new T.InstancedMesh(geo.clone(), new T.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.8 }), 6);
      for (let i = 0; i < 12; i++) (i % 2 ? white : red).setMatrixAt(i >> 1, m.makeTranslation(i * 1.0, 0.075, 0));
      g = new T.Group(); g.name = 'lab-haerez-curb-paint'; g.add(red, white);
      g.traverse(c => { if (c.isInstancedMesh) c.frustumCulled = false; });
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const gs = new Set(), ms = new Set();
      g.traverse(c => { if (c.isMesh) { if (c.geometry) gs.add(c.geometry); if (c.material) ms.add(c.material); if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose(); } });
      gs.forEach(x => x.dispose && x.dispose());
      ms.forEach(x => x.dispose && x.dispose());
      g = null;
    } });
})();
