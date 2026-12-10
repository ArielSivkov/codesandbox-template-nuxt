// תמרור אזהרה "פס האטה" · הארז · עמוד 2.4 מ', משולש אדום-לבן קודקוד למעלה, צללית במפר שחורה. כל המידות והמיקום משוער.
// טיוטת qwen2.5-coder (t:lab-haerez-speed-bump-sign-20261210c), תוקן ע"י קלוד (המשולש היה הפוך, שכבות באותו מישור).
(function () {
  'use strict';
  const E = 168088, N = 636622; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-speed-bump-sign', order: 423,
    init(world) {
      const T = THREE;
      const mk = (c, r) => new T.MeshStandardMaterial({ color: c, roughness: r });
      g = new T.Group(); g.name = 'lab-haerez-speed-bump-sign';
      const post = new T.Mesh(new T.CylinderGeometry(0.035, 0.035, 2.4, 10), new T.MeshStandardMaterial({ color: 0xa0a4a8, roughness: 0.6, metalness: 0.4 }));
      post.position.y = 1.2; g.add(post);
      const tri = (r, z, mat) => { const m = new T.Mesh(new T.CylinderGeometry(r, r, 0.02, 3), mat); m.rotation.x = -Math.PI / 2; m.position.set(0, 2.15, z); g.add(m); };
      tri(0.42, 0.05, mk(0xc8102e, 0.7)); tri(0.31, 0.065, mk(0xffffff, 0.7));
      const bump = new T.Mesh(new T.BoxGeometry(0.3, 0.06, 0.01), mk(0x111111, 0.7)); bump.position.set(0, 2.09, 0.08); g.add(bump);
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
