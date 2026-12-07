// כתם שמן על הכביש ברחוב הארז.
// טיוטת מודל ענן, כל המידות והמיקום משוער
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-oil-stain',
        order: 286,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.7 /* משוער */, 0.002 /* משוער */, 0.5 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x2e2c2a, roughness: 0.6, metalness: 0 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 3.8 /* משוער */, 0.001 /* משוער */, -3 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-oil-stain';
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
