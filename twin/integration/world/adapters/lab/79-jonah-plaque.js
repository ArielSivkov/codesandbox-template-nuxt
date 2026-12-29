// שלט 'גבעת יונה' על בסיס אבן ליד הפרגולה – טיוטת qwen2.5-coder (מודל ענן), תוקנה ע"י קלוד
(function () {
  'use strict';
  const PW = 1.2, PD = 0.9, PH = 0.4, SW = 0.8, SHh = 0.5, TILT = Math.PI / 6;
  const E = 166560, N = 635786;
  function getPlaceFn() { try { return (typeof window !== 'undefined' && typeof window.YZW_placeITM === 'function') ? window.YZW_placeITM : null; } catch (_) { return null; } }
  function hasThree(T) { return !!(T && typeof T.Group === 'function' && typeof T.Mesh === 'function' && typeof T.BoxGeometry === 'function' && typeof T.MeshStandardMaterial === 'function'); }
  function plaqueTex() {
    const mkFallback = () => {
      if (typeof THREE.DataTexture !== 'function') return null;
      const dt = new THREE.DataTexture(new Uint8Array([140, 106, 60, 255]), 1, 1);
      dt.needsUpdate = true;
      return dt;
    };
    let c = null, x = null;
    try {
      c = (typeof document !== 'undefined' && document && document.createElement) ? document.createElement('canvas') : null;
      if (c) { c.width = 512; c.height = 320; }
      x = c && c.getContext && c.getContext('2d');
    } catch (_) { x = null; }
    if (!x) return mkFallback();
    try {
      x.fillStyle = '#8c6a3c'; x.fillRect(0, 0, 512, 320); // רקע ברונזה – בלי רקע שקוף המפה מחשיכה את כל השלט
      x.strokeStyle = '#3b2a14'; x.lineWidth = 10; x.strokeRect(14, 14, 484, 292);
      x.fillStyle = '#2a1d0e'; x.font = 'bold 96px "Noto Sans Hebrew", Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl';
      x.fillText('גבעת יונה', 256, 160);
    } catch (_) {}
    if (typeof THREE.CanvasTexture !== 'function') return mkFallback();
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace || t.colorSpace; return t;
  }
  let grp = null, tex = null;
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
      try { (root.userData = root.userData || {}).__disposed = true; } catch (_) {}
      try { if (root.parent && typeof root.parent.remove === 'function') root.parent.remove(root); } catch (_) {}
      if (typeof root.traverse === 'function') {
        try {
          root.traverse(o => {
            if (!o) return;
            if (o.geometry) disp(o.geometry);
            const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
            for (const m of ms) disp(m);
            if (o.isInstancedMesh) disp(o);
          });
        } catch (_) {}
      }
    }
    if (Array.isArray(extra)) for (const x of extra) disp(x);
  }
  try {
    if (typeof YZW === 'undefined' || !YZW || typeof YZW.register !== 'function') return;
    YZW.register({ id: 'lab-jonah-plaque', order: 79,
      init(world) {
        free(grp); grp = null;
        const placeFn = getPlaceFn();
        const hasScene = !!(world && world.scene && typeof world.scene.add === 'function');
        if (typeof THREE === 'undefined' || !hasThree(THREE) || (!placeFn && !hasScene)) return;
        let g = null;
        const owned = [];
        const track = o => { if (o) owned.push(o); return o; };
        try {
          const T = THREE; g = new T.Group(); g.name = 'lab-jonah-plaque';
          const base = new T.Mesh(track(new T.BoxGeometry(PW, PH, PD)), track(new T.MeshStandardMaterial({ color: 0xcfc6b2, roughness: 0.95 })));
          base.position.y = PH / 2; base.castShadow = base.receiveShadow = true; g.add(base);
          tex = track(plaqueTex());
          const plate = new T.Mesh(track(new T.BoxGeometry(SW, SHh, 0.02)), track(new T.MeshStandardMaterial({ map: tex, metalness: 0.6, roughness: 0.45 })));
          plate.rotation.x = -(Math.PI / 2 - TILT); // משופע 30° מהאופק, פונה למעלה ול־+z
          plate.position.y = PH + Math.sin(TILT) * SHh / 2 + 0.01; plate.castShadow = true; g.add(plate);
          if (placeFn) placeFn(g, E, N); else world.scene.add(g);
          grp = g;
        } catch (_) { free(g, owned); grp = null; }
      },
      update() {}, dispose() { free(grp); grp = null; } });
  } catch (_) {}
})();
