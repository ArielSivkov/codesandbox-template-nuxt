// גדר מוטות לבנה 12 מ' על קיר נמוך שמנת, רחוב הארז (ממשיכה מהשער הכחול) – טיוטת qwen2.5-coder (מודל ענן), תוקנה ע"י קלוד (הקיר והמוטות לא היו מיושרים, dispose לא שחרר).
// ראיה: צילום הלילה של אריאל (night-2026-11-30-4). כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168146, N = 632708, L = 12;
  let g = null;
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-haerez-white-fence', order: 87,
    init(world) {
      if (g) this.dispose();
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || (!hasPlace && !hasScene)) return;
      // כל המידות משוער
      const T = THREE, m = new T.Matrix4();
      const cream = new T.MeshStandardMaterial({ color: 0xefe4cc, roughness: 0.9 });
      const white = new T.MeshStandardMaterial({ color: 0xf2f2f2, metalness: 0.4, roughness: 0.5 });
      const wall = new T.Mesh(new T.BoxGeometry(L, 0.4, 0.25), cream); wall.position.set(L / 2, 0.2, 0);
      const rail = new T.Mesh(new T.BoxGeometry(L, 0.04, 0.04), white); rail.position.set(L / 2, 1.4, 0);
      const bars = new T.InstancedMesh(new T.BoxGeometry(0.02, 1.0, 0.02), white, 120);
      for (let i = 0; i < 120; i++) bars.setMatrixAt(i, m.makeTranslation(0.05 + i * 0.1, 0.9, 0));
      const posts = new T.InstancedMesh(new T.BoxGeometry(0.06, 1.0, 0.06), white, 7);
      for (let i = 0; i < 7; i++) posts.setMatrixAt(i, m.makeTranslation(Math.min(i * 2, L - 0.03) + (i === 0 ? 0.03 : 0), 0.9, 0));
      const inner = new T.Group(); inner.add(wall, rail, bars, posts);
      g = new T.Group(); g.name = 'lab-haerez-white-fence'; g.add(inner);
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
          if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose();
        }
      });
      gs.forEach(x => x.dispose && x.dispose());
      ts.forEach(x => x.dispose && x.dispose());
      ms.forEach(x => x.dispose && x.dispose());
      g = null;
    } });
})();
