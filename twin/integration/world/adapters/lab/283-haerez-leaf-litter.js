// ערימת עלים יבשים על המדרכה ברחוב הארז.
// טיוטת מודל ענן, כל המידות והמיקום משוער
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-leaf-litter',
        order: 283,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.6 /* משוער */, 0.004 /* משוער */, 0.4 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x7a6a3a, roughness: 1, metalness: 0 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 2 /* משוער */, 0.002 /* משוער */, 5 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-leaf-litter';
            g.add(mesh);
            if (typeof window.YZW_placeITM === 'function') window.YZW_placeITM(g, E, N);
            else world.scene.add(g);
        },
        dispose: function () {
            if (!g) return;
            if (g.parent) g.parent.remove(g);
            g.traverse(function (c) {
                if (c.isMesh) {
                    c.geometry.dispose();
                    c.material.dispose();
                }
            });
            g = null;
        }
    });
}());
