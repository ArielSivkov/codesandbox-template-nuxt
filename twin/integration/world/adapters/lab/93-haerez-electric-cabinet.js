// ארון חשמל אפור על בסיס בטון, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-electric-cabinet), נבדק ע"י קלוד (תוקנה הערה משובשת).
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168138, N = 632706;
  let g = null;
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-haerez-electric-cabinet', order: 93,
    init(world) {
      if (g) this.dispose();
      const hasPlace = typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function';
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || (!hasPlace && !hasScene)) return;
      // כל המידות משוער
      const T = THREE;
      const plinth = new T.Mesh(new T.BoxGeometry(1.3, 0.15, 0.5), new T.MeshStandardMaterial({ color: 0xa8a39a, roughness: 0.7 }));
      plinth.position.y = 0.075;
      const body = new T.Mesh(new T.BoxGeometry(1.2, 1.4, 0.4), new T.MeshStandardMaterial({ color: 0x9ea3a1, roughness: 0.7 }));
      body.position.y = 0.15 + 0.7;
      g = new T.Group(); g.name = 'lab-haerez-electric-cabinet'; g.add(plinth, body);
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
          for (const m of mats) if (m) { ms.add(m); if (m.map) ts.add(m.map); }
          if (c.isInstancedMesh && typeof c.dispose === 'function') c.dispose();
        }
      });
      gs.forEach(x => x.dispose && x.dispose());
      ts.forEach(x => x.dispose && x.dispose());
      ms.forEach(x => x.dispose && x.dispose());
      g = null;
    } });
})();
