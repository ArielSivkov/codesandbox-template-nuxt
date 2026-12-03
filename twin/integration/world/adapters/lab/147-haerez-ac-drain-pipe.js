// צינור ניקוז מזגן לבן לאורך הקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-ac-drain-pipe), תוקן ע"י קלוד (גליל פתוח ומיקום דרך applyMatrix4). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-ac-drain-pipe', order: 147,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const pipe = new T.Mesh(new T.CylinderGeometry(0.012, 0.012, 6.0, 12), new T.MeshStandardMaterial({ color: 0xf0f0f0, roughness: 0.5, metalness: 0.1 })); /* משוער */
      pipe.position.set(X + 0.012, 3.0, 4.3); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-ac-drain-pipe'; g.add(pipe);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
