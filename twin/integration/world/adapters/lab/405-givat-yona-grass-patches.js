// משטחי דשא לא סדירים · ליד הפרגולה, גבעת יונה · כל המידות משוער (E≈163600 N≈635900 משוער).
// טיוטת qwen2.5-coder (t:lab-givat-yona-grass-patches-20261209g), נבדק ע"י קלוד.
(function () {
  'use strict';
  const E = 163600, N = 635900; /* משוער */
  let g = null;
  function blob(w, h) { /* משוער */
    const s = new THREE.Shape();
    s.moveTo(0, 0); s.lineTo(w, 0); s.quadraticCurveTo(w + 2, h / 2, w, h); s.lineTo(0, h); s.lineTo(0, 0);
    return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false });
  }
  YZW.register({ id: 'lab-jonah-grass-patches', order: 405,
    init(world) {
      const T = THREE;
      const mat = new T.MeshStandardMaterial({ color: 0x7fa64a, roughness: 0.95 });
      const spots = [[5, 4, 0, 0], [4, 6, 7, -3], [3, 8, -5, 2]]; /* משוער */
      g = new T.Group(); g.name = 'lab-jonah-grass-patches';
      for (const [w, h, x, z] of spots) {
        const p = new T.Mesh(blob(w, h), mat);
        p.rotation.x = -Math.PI / 2; p.position.set(x, 0.005, z); p.receiveShadow = true;
        g.add(p);
      }
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const mats = new Set();
      g.traverse(c => { if (c.isMesh) { c.geometry.dispose(); mats.add(c.material); } });
      mats.forEach(x => x.dispose());
      g = null;
    } });
})();
