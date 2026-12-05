// פס לשלשת ציפורים על הקיר ברחוב הארז.
// טיוטת qwen2.5-coder (מודל ענן, t:lab-haerez-bird-droppings), נבדק ע"י קלוד. כל המידות והמיקום משוער.
(function () {
  'use strict';
  const E = 168112, N = 632718;
  let g = null;
  YZW.register({
    id: 'lab-haerez-bird-droppings',
    order: 219,
    init(world) {
      const T = THREE, X = -6.0; /* משוער – מישור החזית */
      const m0 = new T.Mesh(new T.BoxGeometry(0.002, 0.12, 0.03) /* משוער */, new T.MeshStandardMaterial({ color: 0xe6e3da, roughness: 1.0, metalness: 0 }));
      m0.position.set(X + 0.001, 2.6, -4.0); /* משוער – צמוד לקיר */
      g = new T.Group();
      g.name = 'lab-haerez-bird-droppings';
      g.add(m0);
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
