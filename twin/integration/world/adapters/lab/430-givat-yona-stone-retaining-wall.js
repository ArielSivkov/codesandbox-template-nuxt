// קיר תמך אבן לאורך השביל · גבעת יונה · 12×0.8×0.4 מ', 3 שורות אבנים מוזזות חצי אבן, נדבך ראש. כל המידות והמיקום משוער.
// טיוטת qwen2.5-coder (t:lab-givat-yona-stone-retaining-wall-20261210c), תוקן ע"י קלוד (פריסת אבנים לכל 12 מ').
(function () {
  'use strict';
  const E = 163570, N = 635880; /* משוער */
  let g = null;
  YZW.register({ id: 'lab-givat-yona-stone-retaining-wall', order: 430,
    init(world) {
      const T = THREE;
      const W = 0.6, H = 0.27, L = 12, PER = 20, ROWS = 3;
      const mesh = new T.InstancedMesh(new T.BoxGeometry(W - 0.02, H - 0.02, 0.4), new T.MeshStandardMaterial({ roughness: 0.9 }), PER * ROWS);
      mesh.position.y = H / 2;
      const m = new T.Matrix4(), cols = [new T.Color(0xcbb89a), new T.Color(0xb8a584)];
      let i = 0;
      for (let r = 0; r < ROWS; r++) for (let c = 0; c < PER; c++) {
        const x = -L / 2 + W / 2 + c * W + (r % 2 ? W / 2 : 0);
        m.makeScale(r % 2 && c === PER - 1 ? 0.5 : 1, 1, 1);
        m.setPosition(r % 2 && c === PER - 1 ? L / 2 - W / 4 : x, r * H, 0);
        mesh.setMatrixAt(i, m); mesh.setColorAt(i, cols[(c + r) % 2]); i++;
      }
      const cap = new T.Mesh(new T.BoxGeometry(L, 0.06, 0.45), new T.MeshStandardMaterial({ color: 0xd8cdb5, roughness: 0.8 }));
      cap.position.y = ROWS * H + 0.03;
      g = new T.Group(); g.name = 'lab-givat-yona-stone-retaining-wall';
      g.add(mesh, cap);
      if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N); else world.scene.add(g);
    },
    dispose() {
      if (!g) return;
      if (g.parent) g.parent.remove(g);
      const geos = new Set(), mats = new Set();
      g.traverse(c => { if (c.isMesh) { geos.add(c.geometry); mats.add(c.material); } });
      geos.forEach(o => o.dispose()); mats.forEach(m => m.dispose());
      g = null;
    } });
})();
