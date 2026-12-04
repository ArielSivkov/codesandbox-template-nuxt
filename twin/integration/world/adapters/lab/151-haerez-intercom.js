// אינטרקום על הקיר ליד דלת הכניסה (142) ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-intercom), תוקן ע"י קלוד (הלוח ריחף 2 סמ מהקיר – הוצמד). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-door-intercom', order: 151,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const panel = new T.Mesh(new T.BoxGeometry(0.04, 0.3, 0.15), new T.MeshStandardMaterial({ color: 0x9a9a9a, roughness: 0.4, metalness: 0.6 })); /* משוער */
      const keys = new T.Mesh(new T.BoxGeometry(0.01, 0.2, 0.1), new T.MeshStandardMaterial({ color: 0x222222, roughness: 0.5, metalness: 0.2 })); /* משוער */
      panel.position.set(X + 0.02, 1.4, 6.75); /* משוער */
      keys.position.set(X + 0.045, 1.4, 6.75); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-door-intercom'; g.add(panel, keys);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
