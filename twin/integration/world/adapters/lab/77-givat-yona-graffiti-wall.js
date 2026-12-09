// קיר תמך עם ציורי קיר ושביל אדום בגבעת יונה – טיוטת qwen2.5-coder (מודל ענן), נכתבה מחדש בחלקה ע"י קלוד
(function () {
  'use strict';
  const LEN = 30, H = 2.2, TH = 0.3, PATH_W = 2; // כל המידות משוערות
  const E = 166600, N = 635760;
  const COLORS = ['#e63946', '#f1c453', '#2a9d8f', '#457b9d', '#f4a261'];
  function mural() {
    const mkFallback = () => {
      if (typeof THREE.DataTexture !== 'function') return null;
      const dt = new THREE.DataTexture(new Uint8Array([189, 182, 168, 255]), 1, 1);
      dt.needsUpdate = true;
      return dt;
    };
    try {
      const c = (typeof document !== 'undefined' && document && document.createElement) ? document.createElement('canvas') : null;
      if (c) { c.width = 1024; c.height = 128; }
      const x = c && c.getContext && c.getContext('2d');
      if (!x) return mkFallback();
      let s = 77; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); // זרע קבוע – אותו ציור בכל טעינה
      x.fillStyle = '#bdb6a8'; x.fillRect(0, 0, 1024, 128);
      for (let i = 0; i < 70; i++) { x.beginPath(); x.ellipse(r() * 1024, r() * 128, 8 + r() * 40, 6 + r() * 28, r() * 3, 0, 7); x.fillStyle = COLORS[(r() * 5) | 0]; x.globalAlpha = 0.85; x.fill(); }
      x.lineCap = 'round';
      for (let i = 0; i < 25; i++) { x.beginPath(); x.moveTo(r() * 1024, r() * 128); x.quadraticCurveTo(r() * 1024, r() * 128, r() * 1024, r() * 128); x.lineWidth = 3 + r() * 9; x.strokeStyle = COLORS[(r() * 5) | 0]; x.stroke(); }
      if (typeof THREE.CanvasTexture !== 'function') return mkFallback();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace || t.colorSpace; t.anisotropy = 4; return t;
    } catch (_) { return mkFallback(); }
  }
  let grp = null, tex = null;
  function getPlaceFn() {
    try { return typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function' ? window.YZW_placeITM : null; } catch (_) { return null; }
  }
  function hasThree(T) {
    return !!(T && typeof T.Group === 'function' && typeof T.Mesh === 'function'
      && typeof T.BoxGeometry === 'function' && typeof T.PlaneGeometry === 'function'
      && typeof T.MeshStandardMaterial === 'function');
  }
  function free(root, extra) {
    const seen = new Set();
    const disp = o => {
      if (!o || seen.has(o)) return;
      seen.add(o);
      if (o.map && !seen.has(o.map)) { seen.add(o.map); try { if (typeof o.map.dispose === 'function') o.map.dispose(); } catch (_) {} }
      try { if (typeof o.dispose === 'function') o.dispose(); } catch (_) {}
    };
    if (tex) { disp(tex); tex = null; }
    if (root) {
      try {
        if (!root.userData) root.userData = {};
        if (!Object.isFrozen(root.userData)) root.userData.__disposed = true;
      } catch (_) {}
      try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
      try {
        if (typeof root.traverse === 'function') {
          root.traverse(o => {
            if (!o) return;
            if (o.geometry) disp(o.geometry);
            const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
            for (const m of ms) disp(m);
          });
        }
      } catch (_) {}
    }
    if (Array.isArray(extra)) for (const x of extra) disp(x);
  }
  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({ id: 'lab-givat-yona-graffiti-wall', order: 77,
      init(world) {
        free(grp); grp = null;
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        let g = null;
        const owned = [];
        const track = o => { if (o) owned.push(o); return o; };
        try {
          const T = THREE; g = new T.Group(); g.name = 'lab-givat-yona-graffiti-wall';
          const plain = track(new T.MeshStandardMaterial({ color: 0xbdb6a8, roughness: 0.95 }));
          tex = track(mural());
          const painted = track(new T.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
          const geo = track(new T.BoxGeometry(LEN, H, TH)); geo.translate(0, H / 2, 0);
          const wall = new T.Mesh(geo, [plain, plain, plain, plain, painted, plain]); // פאה 4 = ‎+z
          wall.castShadow = wall.receiveShadow = true; g.add(wall);
          const path = new T.Mesh(track(new T.PlaneGeometry(LEN, PATH_W)), track(new T.MeshStandardMaterial({ color: 0x9e3b2f, roughness: 0.95 })));
          path.rotation.x = -Math.PI / 2; path.position.set(0, 0.03, TH / 2 + PATH_W / 2); path.receiveShadow = true; g.add(path);
          if (placeFn) placeFn(g, E, N); else world.scene.add(g);
          grp = g;
        } catch (_) {
          free(g, owned); grp = null;
        }
      },
      update() {}, dispose() { free(grp); grp = null; } });
  } catch (_) {}
})();
