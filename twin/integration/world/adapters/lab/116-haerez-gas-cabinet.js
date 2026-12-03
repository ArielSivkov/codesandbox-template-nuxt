// ארון גז צהוב קטן על בסיס בטון ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-gas-cabinet), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-gas-cabinet', order: 116,
    init(world) {
      const T = THREE, X = 2.1, Z = -22; /* משוער */
      const base = new T.Mesh(new T.BoxGeometry(0.7, 0.1, 0.4), new T.MeshStandardMaterial({ color: 0x9a9a96, roughness: 0.95 })); /* משוער */
      base.position.set(X, 0.05, Z); /* משוער */
      const box = new T.Mesh(new T.BoxGeometry(0.6, 0.9, 0.3), new T.MeshStandardMaterial({ color: 0xe8c21a, roughness: 0.6, metalness: 0.3 })); /* משוער */
      box.position.set(X, 0.55, Z); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-gas-cabinet'; g.add(base, box);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
