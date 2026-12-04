// מרזב אנכי אפור בקצה החזית ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-rain-downpipe), תוקן ע"י קלוד (סיבוב 90° השכיב את הצינור לאורך הקיר – הוסר; dispose נפל כש-g ריק). כל המידות והמיקום משוער (לא נמדד).
(function () {
  'use strict';
  const E = 168112, N = 632718; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-haerez-rain-downpipe', order: 154,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const pipe = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 9.0, 12), new T.MeshStandardMaterial({ color: 0x8a8a86, roughness: 0.6, metalness: 0.3 })); /* משוער */
      pipe.position.set(X + 0.05, 4.5, 17.8); /* משוער */
      g = new T.Group(); g.name = 'lab-haerez-rain-downpipe'; g.add(pipe);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    } });
})();
