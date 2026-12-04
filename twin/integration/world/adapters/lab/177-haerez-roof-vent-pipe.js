// צינור אוורור על הגג ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-roof-vent-pipe), נבדק ע"י קלוד: חומר נפרד לכל רשת (שחרור כפול). כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-roof-vent-pipe',
    order: 177,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const pipe = new T.Mesh(new T.CylinderGeometry(0.05, 0.05, 0.6, 12) /* משוער */, new T.MeshStandardMaterial({ color: 0x9e9e9e, roughness: 0.6, metalness: 0.2 }));
      pipe.position.set(X - 2.0, 6.3, 16.0); /* משוער */
      const cap = new T.Mesh(new T.CylinderGeometry(0.08, 0.08, 0.03, 12) /* משוער */, new T.MeshStandardMaterial({ color: 0x9e9e9e, roughness: 0.6, metalness: 0.2 }));
      cap.position.set(X - 2.0, 6.615, 16.0); /* משוער */

      g = new T.Group();
      g.name = 'lab-haerez-roof-vent-pipe';
      g.add(pipe, cap);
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
