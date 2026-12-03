// חיפוי אבן כהה בבסיס החזית ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-facade-plinth), תוקן ע"י קלוד (שורות ההערה בלי // – שגיאת תחביר; מיקום דרך matrix ידני). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-facade-plinth', order: 146,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const plinth = new T.Mesh(new T.BoxGeometry(0.01, 0.5, 26.0), new T.MeshStandardMaterial({ color: 0x5f5a54, roughness: 0.9, metalness: 0 })); /* משוער */
      plinth.position.set(X + 0.005, 0.25, 5.0); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-facade-plinth'; g.add(plinth);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
