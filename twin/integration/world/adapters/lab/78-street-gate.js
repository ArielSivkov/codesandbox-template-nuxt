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
  function free(root, extra) {
    const seen = new Set();
    const disp = o => {
      if (!o || seen.has(o)) return;
      seen.add(o);
      if (o.map && !seen.has(o.map)) { seen.add(o.map); try { if (typeof o.map.dispose === 'function') o.map.dispose(); } catch (_) {} }
      try { if (typeof o.dispose === 'function') o.dispose(); } catch (_) {}
    };
    if (root) {
      try {
        if (!root.userData) root.userData = {};
        if (!Object.isFrozen(root.userData)) root.userData.__disposed = true;
      } catch (_) {}
      try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
      try {
        if (typeof root.traverse === 'function') root.traverse(o => {
          if (!o) return;
          if (o.geometry) disp(o.geometry);
          const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
          for (const m of ms) disp(m);
          if (o.isInstancedMesh) disp(o);
        });
      } catch (_) {}
    }
    if (Array.isArray(extra)) for (const x of extra) disp(x);
  }
  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({ id: 'lab-street-gate', order: 78,
      init(world) {
        free(g); g = null;
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        let built = null;
        const owned = [];
        const track = o => { if (o) owned.push(o); return o; };
        try {
          const T = THREE; built = new T.Group(); built.name = 'lab-street-gate';
          const pillarGeo = track(new T.BoxGeometry(0.4, 2.0, 0.4)), pillarMat = track(new T.MeshStandardMaterial({ color: 0xefe4cc, roughness: 0.9 }));
          for (const x of [-2.2, 2.2]) { const p = new T.Mesh(pillarGeo, pillarMat); p.position.set(x, 1.0, 0); p.castShadow = p.receiveShadow = true; built.add(p); }
          const metal = track(new T.MeshStandardMaterial({ color: 0x6b4a2b, metalness: 0.5, roughness: 0.6 }));
          const railGeo = track(new T.BoxGeometry(4, 0.06, 0.06));
          for (const y of [0.1, 1.8]) { const r = new T.Mesh(railGeo, metal); r.position.set(0, y, 0); r.castShadow = true; built.add(r); }
          const bars = track(new T.InstancedMesh(track(new T.BoxGeometry(0.04, 1.7, 0.04)), metal, 33)), m = new T.Matrix4();
          for (let i = 0; i < 33; i++) { m.makeTranslation(-1.94 + i * 0.12, 0.95, 0); bars.setMatrixAt(i, m); }
          bars.castShadow = true; bars.frustumCulled = false; if (bars.instanceMatrix) bars.instanceMatrix.needsUpdate = true; built.add(bars);
          const pav = new T.Mesh(track(new T.PlaneGeometry(6, 4)), track(new T.MeshStandardMaterial({ color: 0x786c3b, roughness: 0.95 })));
          pav.rotation.x = -Math.PI / 2; pav.position.set(0, 0.02, 2.2); pav.receiveShadow = true; built.add(pav);
          if (placeFn) placeFn(built, E, N); else world.scene.add(built);
          g = built;
        } catch (_) {
          free(built, owned); g = null;
        }
      },
      update() {},
      dispose() { free(g); g = null; } });
  } catch (_) {}
})();
