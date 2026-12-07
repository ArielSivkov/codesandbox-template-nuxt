// פס מישושי צהוב במדרכה ברחוב הארז.
// טיוטת מודל ענן, כל המידות והמיקום משוער
(function () {
    'use strict';
    const E = 168112, N = 632718;
    let g = null;
    YZW.register({
        id: 'lab-haerez-tactile-strip',
        order: 271,
        init: function (world) {
            const T = THREE, X = -6.0;
            const geometry = new T.BoxGeometry(0.6 /* משוער */, 0.02 /* משוער */, 1.2 /* משוער */);
            const material = new T.MeshStandardMaterial({ color: 0xd8b23a, roughness: 0.8, metalness: 0 });
            const mesh = new T.Mesh(geometry, material);
            mesh.position.set(X + 2.4 /* משוער */, 0.01 /* משוער */, -5.0 /* משוער */);
            g = new T.Group();
            g.name = 'lab-haerez-tactile-strip';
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
