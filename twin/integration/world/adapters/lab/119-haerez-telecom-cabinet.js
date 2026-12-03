// ארון תקשורת אפור בהיר על בסיס בטון ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-telecom-cabinet), תוקן ונבדק ע"י קלוד. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-telecom-cabinet', order: 119,
    init(world) {
      const T = THREE, X = 2.1, Z = -26; /* משוער */
      const base = new T.Mesh(new T.BoxGeometry(0.6, 0.08, 0.45), new T.MeshStandardMaterial({ color: 0x9a9a96, roughness: 0.95, metalness: 0 })); /* משוער */
      base.position.set(X, 0.04, Z); /* משוער */
      const box = new T.Mesh(new T.BoxGeometry(0.5, 1.1, 0.35), new T.MeshStandardMaterial({ color: 0xc9c9c4, roughness: 0.6, metalness: 0.3 })); /* משוער */
      box.position.set(X, 0.08 + 0.55, Z); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-telecom-cabinet'; g.add(base, box);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
