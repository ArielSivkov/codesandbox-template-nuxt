// שער רחוב עם עמודים מטויחים ומשטח אבנים – טיוטת qwen2.5-coder (מודל ענן), תוקנה ע"י קלוד (dispose). כל המידות משוער.
(function () {
  'use strict';
  const E = 168132, N = 632713;
  let g = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.Mesh === 'function' && typeof T.InstancedMesh === 'function'
      && typeof T.BoxGeometry === 'function' && typeof T.PlaneGeometry === 'function'
      && typeof T.MeshStandardMaterial === 'function' && typeof T.Matrix4 === 'function');
  }
  function free(root) {
    if (!root) return;
    try {
      if (!root.userData) root.userData = {};
      if (!Object.isFrozen(root.userData)) root.userData.__disposed = true;
    } catch (_) {}
    try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
    const seen = new Set();
    try {
      if (typeof root.traverse === 'function') root.traverse(o => {
        if (!o) return;
        if (o.geometry && !seen.has(o.geometry)) { seen.add(o.geometry); try { if (typeof o.geometry.dispose === 'function') o.geometry.dispose(); } catch (_) {} }
        const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        for (const m of ms) if (m && !seen.has(m)) {
          seen.add(m);
          if (m.map && !seen.has(m.map)) { seen.add(m.map); try { if (typeof m.map.dispose === 'function') m.map.dispose(); } catch (_) {} }
          try { if (typeof m.dispose === 'function') m.dispose(); } catch (_) {}
        }
        if (o.isInstancedMesh && typeof o.dispose === 'function') try { o.dispose(); } catch (_) {}
      });
    } catch (_) {}
  }
  if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
  YZW.register({ id: 'lab-street-gate', order: 78,
    init(world) {
      free(g); g = null;
      const placeFn = getPlaceFn();
      const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
      if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
      let built = null;
      try {
        const T = THREE; built = new T.Group(); built.name = 'lab-street-gate';
        const pillarGeo = new T.BoxGeometry(0.4, 2.0, 0.4), pillarMat = new T.MeshStandardMaterial({ color: 0xefe4cc, roughness: 0.9 });
        for (const x of [-2.2, 2.2]) { const p = new T.Mesh(pillarGeo, pillarMat); p.position.set(x, 1.0, 0); p.castShadow = p.receiveShadow = true; built.add(p); }
        const metal = new T.MeshStandardMaterial({ color: 0x6b4a2b, metalness: 0.5, roughness: 0.6 });
        const railGeo = new T.BoxGeometry(4, 0.06, 0.06);
        for (const y of [0.1, 1.8]) { const r = new T.Mesh(railGeo, metal); r.position.set(0, y, 0); r.castShadow = true; built.add(r); }
        const bars = new T.InstancedMesh(new T.BoxGeometry(0.04, 1.7, 0.04), metal, 33), m = new T.Matrix4();
        for (let i = 0; i < 33; i++) { m.makeTranslation(-1.94 + i * 0.12, 0.95, 0); bars.setMatrixAt(i, m); }
        bars.castShadow = true; bars.frustumCulled = false; if (bars.instanceMatrix) bars.instanceMatrix.needsUpdate = true; built.add(bars);
        const pav = new T.Mesh(new T.PlaneGeometry(6, 4), new T.MeshStandardMaterial({ color: 0x786c3b, roughness: 0.95 }));
        pav.rotation.x = -Math.PI / 2; pav.position.set(0, 0.02, 2.2); pav.receiveShadow = true; built.add(pav);
        if (placeFn) placeFn(built, E, N); else world.scene.add(built);
        g = built;
      } catch (_) {
        free(built); g = null;
      }
    },
    update() {},
    dispose() { free(g); g = null; } });
})();
