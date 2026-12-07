// מכסה מגוף מים במדרכה ברחוב הארז.
// טיוטת מודל ענן, כל המידות והמיקום משוער
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-valve-cover',
        order: 281,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.2 /* משוער */, 0.02 /* משוער */, 0.2 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0x5a5a58, roughness: 0.7, metalness: 0.6 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 1.2 /* משוער */, 0.01 /* משוער */, 3.5 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-valve-cover';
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
