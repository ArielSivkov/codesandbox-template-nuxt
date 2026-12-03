// שתי מדרגות בטון לפני דלת הכניסה ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-entrance-steps), אושר אחרי איחוד למבנה הקבוע. כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-entrance-steps', order: 143,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const mat = new T.MeshStandardMaterial({ color: 0xbdb8ae, roughness: 0.9, metalness: 0 }); /* משוער */
      const s1 = new T.Mesh(new T.BoxGeometry(0.6, 0.15, 1.6), mat); /* משוער */
      const s2 = new T.Mesh(new T.BoxGeometry(0.3, 0.15, 1.6), mat.clone()); /* משוער */
      s1.position.set(X + 0.3, 0.075, 6.0); /* משוער */
      s2.position.set(X + 0.15, 0.225, 6.0); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-entrance-steps'; g.add(s1, s2);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
