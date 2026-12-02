// מתקן אופניים: 5 קשתות מתכת, רחוב הארז – טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-bike-rack), נבדק ע"י קלוד (תוקנה הערה משובשת).
// כל המידות משוער · המיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168150, N = 632704;
  let g = null;
  YZW.register({ id: 'lab-haerez-bike-rack', order: 96,
    init(world) {
      // כל המידות משוער
      const T = THREE, m = new T.Matrix4();
      const mat = new T.MeshStandardMaterial({ color: 0x6d7072, metalness: 0.5, roughness: 0.5 });
      const posts = new T.InstancedMesh(new T.BoxGeometry(0.05, 0.8, 0.05), mat, 10);
      const bars = new T.InstancedMesh(new T.BoxGeometry(0.55, 0.05, 0.05), mat.clone(), 5);
      for (let k = 0; k < 5; k++) {
        posts.setMatrixAt(k * 2, m.makeTranslation(k * 0.8, 0.4, 0));
        posts.setMatrixAt(k * 2 + 1, m.makeTranslation(k * 0.8 + 0.5, 0.4, 0));
        bars.setMatrixAt(k, m.makeTranslation(k * 0.8 + 0.25, 0.825, 0));
      }
      g = new T.Group(); g.name = 'lab-haerez-bike-rack'; g.add(posts, bars);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
