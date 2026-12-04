// אדנית בטון על המדרכה בין חלונות הקרקע ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-window-planter), תוקן ע"י קלוד (let בתוך const – שגיאת תחביר). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-window-planter', order: 159,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const box = new T.Mesh(new T.BoxGeometry(0.4, 0.4, 0.8), new T.MeshStandardMaterial({ color: 0xa9a49a, roughness: 0.95, metalness: 0 })); /* משוער */
      box.position.set(X + 0.35, 0.2, 11.5); /* משוער */
      const shrub = new T.Mesh(new T.SphereGeometry(0.25, 12, 12), new T.MeshStandardMaterial({ color: 0x4f6b3a, roughness: 0.9, metalness: 0 })); /* משוער */
      shrub.position.set(X + 0.35, 0.6, 11.5); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-window-planter'; g.add(box, shrub);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
