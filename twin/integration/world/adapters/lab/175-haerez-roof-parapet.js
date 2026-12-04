// מעקה בטון נמוך בקצה הגג ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-roof-parapet), נבדק ע"י קלוד: הוסר flatShading מיותר. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-roof-parapet',
    order: 175,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const wall = new T.Mesh(new T.BoxGeometry(0.15, 0.5, 14.0) /* משוער */, new T.MeshStandardMaterial({ color: 0xd9d4c7, roughness: 0.9, metalness: 0 }));
      wall.position.set(X - 0.075, 6.3, 11.0); /* משוער */

      g = new T.Group();
      g.name = 'lab-haerez-roof-parapet';
      g.add(wall);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N);
      else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); c.material.dispose(); } });
      g = null;
    }
  });
}());
