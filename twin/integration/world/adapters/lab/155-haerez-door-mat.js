// שטיח כניסה חום לפני מדרגות הכניסה (143) ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-door-mat), תוקן ע"י קלוד (בוטלו 8×8×8 חלוקות מיותרות בגיאומטריה). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-door-mat', order: 155,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const mat = new T.Mesh(new T.BoxGeometry(0.5, 0.01, 0.8), new T.MeshStandardMaterial({ color: 0x5a4632, roughness: 1 })); /* משוער */
      mat.position.set(X + 0.85, 0.005, 6.0); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-door-mat'; g.add(mat);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
